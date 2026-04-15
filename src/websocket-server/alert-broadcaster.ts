import { AlertRouter, AlertRouterCallbacks } from '../routing-engine/router.js';
import { WebSocketServer } from './server.js';
import { AlertMessage, AlertMessageType, AlertRecord, AlertStats } from '../types/index.js';

/**
 * AlertBroadcaster integrates AlertRouter with WebSocketServer
 * to broadcast alert state changes to all connected dashboard clients.
 */
export class AlertBroadcaster {
  private router: AlertRouter;
  private wsServer: WebSocketServer;
  private statsInterval: ReturnType<typeof setInterval> | null = null;
  private statsIntervalMs: number;

  constructor(router: AlertRouter, wsServer: WebSocketServer, statsIntervalMs: number = 1000) {
    this.router = router;
    this.wsServer = wsServer;
    this.statsIntervalMs = statsIntervalMs;
  }

  /**
   * Subscribe to router callbacks and start broadcasting
   */
  subscribeToRouter(): void {
    const callbacks: AlertRouterCallbacks = {
      onAlertCreated: (alert: AlertRecord) => {
        this.broadcastAlertUpdate('alert_created', alert);
      },
      onAlertEscalated: (alert: AlertRecord) => {
        this.broadcastAlertUpdate('alert_escalated', alert);
      },
      onAlertConfirmed: (alert: AlertRecord) => {
        this.broadcastAlertUpdate('alert_confirmed', alert);
      },
      onAlertMuted: (alert: AlertRecord) => {
        this.broadcastAlertUpdate('alert_muted', alert);
      },
      onAlertResolved: (alert: AlertRecord) => {
        this.broadcastAlertUpdate('alert_resolved', alert);
      },
    };

    // Register callbacks with the router
    // Note: Since AlertRouter uses callback pattern in constructor,
    // we need to pass them during router creation.
    // The router is already created before this broadcaster, so we
    // listen to the router's internal events differently.
    // Instead, we'll rely on the router having been created with callbacks
    // that we can intercept through a wrapper approach.

    // Actually, looking at AlertRouter, the callbacks are set in constructor
    // and there's no way to change them after. So we'll use a different approach:
    // We create a proxy/wrapper that intercepts calls to router methods.

    // For now, we implement this by calling router methods and tracking changes
    // But the cleaner approach is that app.ts creates router WITH broadcaster callbacks
    // So let's just store our callbacks and provide a method for the app to call us
    this.routerCallbacks = callbacks;
  }

  // Store callbacks for external use (app.ts will call these via router wrapper)
  private routerCallbacks: AlertRouterCallbacks = {};

  /**
   * Get the callbacks to pass to AlertRouter during construction
   */
  getRouterCallbacks(): AlertRouterCallbacks {
    return {
      onAlertCreated: (alert: AlertRecord) => {
        this.routerCallbacks.onAlertCreated?.(alert);
        this.broadcastAlertUpdate('alert_created', alert);
      },
      onAlertEscalated: (alert: AlertRecord, newLevel: any, oldLevel: any) => {
        this.routerCallbacks.onAlertEscalated?.(alert, newLevel, oldLevel);
        this.broadcastAlertUpdate('alert_escalated', alert);
      },
      onAlertConfirmed: (alert: AlertRecord) => {
        this.routerCallbacks.onAlertConfirmed?.(alert);
        this.broadcastAlertUpdate('alert_confirmed', alert);
      },
      onAlertMuted: (alert: AlertRecord) => {
        this.routerCallbacks.onAlertMuted?.(alert);
        this.broadcastAlertUpdate('alert_muted', alert);
      },
      onAlertResolved: (alert: AlertRecord) => {
        this.routerCallbacks.onAlertResolved?.(alert);
        this.broadcastAlertUpdate('alert_resolved', alert);
      },
    };
  }

  /**
   * Broadcast an alert update message to all connected clients
   */
  broadcastAlertUpdate(type: AlertMessageType, alert: AlertRecord): void {
    const message: AlertMessage = {
      type,
      payload: alert,
      timestamp: Date.now(),
    };
    this.wsServer.broadcast(message);
  }

  /**
   * Broadcast current stats to all connected clients
   */
  broadcastStatsUpdate(): void {
    const stats = this.router.getStats();
    const message: AlertMessage = {
      type: 'stats_update',
      payload: stats,
      timestamp: Date.now(),
    };
    this.wsServer.broadcast(message);
  }

  /**
   * Send alerts data to a specific client (for CLI queries)
   */
  sendAlertsToClient(sendFn: (response: { type: string; payload: unknown; timestamp: number }) => void): void {
    const activeAlerts = this.router.getActiveAlerts();
    const recentAlerts = this.router.getRecentAlerts(20);
    const stats = this.router.getStats();

    sendFn({
      type: 'alerts_response',
      payload: {
        activeAlerts,
        recentAlerts,
        stats,
      },
      timestamp: Date.now(),
    });
  }

  /**
   * Register query handlers with the WebSocket server
   */
  registerQueryHandler(): void {
    const broadcaster = this;
    this.wsServer.setQueryHandler((request, sendResponse) => {
      if (request.type === 'get_alerts') {
        broadcaster.sendAlertsToClient((response) => {
          sendResponse(response.type, response.payload);
        });
      } else if (request.type === 'alert_confirm') {
        const alertId = request.payload as string;
        const success = this.router.confirm(alertId);
        const result = { success, alertId, action: 'confirm' };
        sendResponse('alert_action_response', result);
        this.broadcastStatsUpdate();
      } else if (request.type === 'alert_mute') {
        const alertId = request.payload as string;
        const success = this.router.mute(alertId);
        const result = { success, alertId, action: 'mute' };
        sendResponse('alert_action_response', result);
        this.broadcastStatsUpdate();
      } else if (request.type === 'alert_resolve') {
        const alertId = request.payload as string;
        const success = this.router.resolve(alertId);
        const result = { success, alertId, action: 'resolve' };
        sendResponse('alert_action_response', result);
        this.broadcastStatsUpdate();
      } else if (request.type === 'alert_escalate') {
        const alertId = request.payload as string;
        const success = this.router.escalate(alertId);
        const result = { success, alertId, action: 'escalate' };
        sendResponse('alert_action_response', result);
        this.broadcastStatsUpdate();
      }
    });
  }

  /**
   * Start periodic stats broadcasting
   */
  startStatsBroadcast(): void {
    if (this.statsInterval) {
      return; // Already running
    }

    // Broadcast immediately
    this.broadcastStatsUpdate();

    // Then broadcast every interval
    this.statsInterval = setInterval(() => {
      this.broadcastStatsUpdate();
    }, this.statsIntervalMs);

    console.log(`[AlertBroadcaster] Started stats broadcast every ${this.statsIntervalMs}ms`);
  }

  /**
   * Stop periodic stats broadcasting
   */
  stopStatsBroadcast(): void {
    if (this.statsInterval) {
      clearInterval(this.statsInterval);
      this.statsInterval = null;
      console.log('[AlertBroadcaster] Stopped stats broadcast');
    }
  }

  /**
   * Stop all broadcasting and cleanup
   */
  destroy(): void {
    this.stopStatsBroadcast();
  }
}
