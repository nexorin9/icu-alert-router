import {
  EquipmentEvent,
  AlertRecord,
  AlertStats,
  AlertStatus,
  AlertLevel,
} from '../types/index.js';
import { AlertStateMachine } from './state-machine.js';

export interface RouterConfig {
  confirmTimeout: number;
  escalateInterval: number;
  maxEscalation: number;
}

const DEFAULT_ROUTER_CONFIG: RouterConfig = {
  confirmTimeout: 15000,
  escalateInterval: 15000,
  maxEscalation: 2,
};

export interface AlertRouterCallbacks {
  onAlertCreated?: (alert: AlertRecord) => void;
  onAlertEscalated?: (alert: AlertRecord, newLevel: AlertLevel, oldLevel: AlertLevel) => void;
  onAlertConfirmed?: (alert: AlertRecord) => void;
  onAlertMuted?: (alert: AlertRecord) => void;
  onAlertResolved?: (alert: AlertRecord) => void;
  onStatsUpdate?: (stats: AlertStats) => void;
}

export class AlertRouter {
  private alerts: Map<string, AlertStateMachine> = new Map();
  private alertRecords: Map<string, AlertRecord> = new Map();
  private eventMap: Map<string, EquipmentEvent> = new Map();
  private config: RouterConfig;
  private callbacks: AlertRouterCallbacks;
  private alertCounter: number = 0;

  constructor(
    config: Partial<RouterConfig> = {},
    callbacks: AlertRouterCallbacks = {}
  ) {
    this.config = { ...DEFAULT_ROUTER_CONFIG, ...config };
    this.callbacks = callbacks;
  }

  /**
   * Generate a unique alert ID
   */
  private generateAlertId(): string {
    this.alertCounter++;
    return `ALT-${Date.now()}-${this.alertCounter.toString(36).toUpperCase()}`;
  }

  /**
   * Route a new alert event - creates a new AlertStateMachine for it
   * @returns the assigned alertId
   */
  route(event: EquipmentEvent): string {
    const alertId = this.generateAlertId();

    const stateMachine = new AlertStateMachine(event, {
      confirmTimeout: this.config.confirmTimeout,
      escalateInterval: this.config.escalateInterval,
      maxEscalation: this.config.maxEscalation,
    }, {
      onStateChange: (state) => {
        const record = this.rebuildRecord(alertId, event, stateMachine);
        this.alertRecords.set(alertId, record);
        this.notifyStateChange(alertId, record, state.status);
      },
      onEscalate: (newLevel, oldLevel) => {
        const record = this.rebuildRecord(alertId, event, stateMachine);
        this.callbacks.onAlertEscalated?.(record, newLevel, oldLevel);
      },
    });

    this.alerts.set(alertId, stateMachine);
    this.eventMap.set(alertId, event);

    const record = stateMachine.toAlertRecord(event, alertId);
    this.alertRecords.set(alertId, record);

    this.callbacks.onAlertCreated?.(record);
    return alertId;
  }

  /**
   * Rebuild AlertRecord from current state
   */
  private rebuildRecord(
    alertId: string,
    event: EquipmentEvent,
    sm: AlertStateMachine
  ): AlertRecord {
    return sm.toAlertRecord(event, alertId);
  }

  /**
   * Notify callbacks based on state change
   */
  private notifyStateChange(alertId: string, record: AlertRecord, newStatus: AlertStatus): void {
    switch (newStatus) {
      case AlertStatus.ESCALATED:
        // Escalation is handled separately in onEscalate callback
        break;
      case AlertStatus.CONFIRMED:
        this.callbacks.onAlertConfirmed?.(record);
        break;
      case AlertStatus.MUTED:
        this.callbacks.onAlertMuted?.(record);
        break;
      case AlertStatus.RESOLVED:
        this.callbacks.onAlertResolved?.(record);
        break;
    }
  }

  /**
   * Confirm an alert by alertId
   * @returns true if successful, false if alert not found or transition invalid
   */
  confirm(alertId: string): boolean {
    const sm = this.alerts.get(alertId);
    if (!sm) {
      return false;
    }
    const event = this.eventMap.get(alertId);
    if (!event) {
      return false;
    }

    const success = sm.confirm();
    if (success) {
      const record = sm.toAlertRecord(event, alertId);
      this.alertRecords.set(alertId, record);
    }
    return success;
  }

  /**
   * Mute an alert by alertId
   * @returns true if successful, false if alert not found or transition invalid
   */
  mute(alertId: string): boolean {
    const sm = this.alerts.get(alertId);
    if (!sm) {
      return false;
    }
    const event = this.eventMap.get(alertId);
    if (!event) {
      return false;
    }

    const success = sm.mute();
    if (success) {
      const record = sm.toAlertRecord(event, alertId);
      this.alertRecords.set(alertId, record);
    }
    return success;
  }

  /**
   * Resolve an alert by alertId
   * @returns true if successful, false if alert not found or transition invalid
   */
  resolve(alertId: string): boolean {
    const sm = this.alerts.get(alertId);
    if (!sm) {
      return false;
    }
    const event = this.eventMap.get(alertId);
    if (!event) {
      return false;
    }

    const success = sm.resolve();
    if (success) {
      const record = sm.toAlertRecord(event, alertId);
      this.alertRecords.set(alertId, record);
    }
    return success;
  }

  /**
   * Manually escalate an alert by alertId
   * @returns true if successful, false if alert not found or already at max level
   */
  escalate(alertId: string): boolean {
    const sm = this.alerts.get(alertId);
    if (!sm) {
      return false;
    }
    const event = this.eventMap.get(alertId);
    if (!event) {
      return false;
    }

    const success = sm.escalate();
    if (success) {
      const record = sm.toAlertRecord(event, alertId);
      this.alertRecords.set(alertId, record);
    }
    return success;
  }

  /**
   * Get an alert record by alertId
   */
  getAlert(alertId: string): AlertRecord | undefined {
    return this.alertRecords.get(alertId);
  }

  /**
   * Get all active (non-resolved) alerts
   */
  getActiveAlerts(): AlertRecord[] {
    const active: AlertRecord[] = [];
    for (const [alertId, sm] of this.alerts) {
      if (sm.isActive()) {
        const event = this.eventMap.get(alertId);
        if (event) {
          active.push(sm.toAlertRecord(event, alertId));
        }
      }
    }
    // Sort by timestamp descending (newest first)
    active.sort((a, b) => b.timestamp - a.timestamp);
    return active;
  }

  /**
   * Get all escalated alerts
   */
  getEscalatedAlerts(): AlertRecord[] {
    const escalated: AlertRecord[] = [];
    for (const [alertId, sm] of this.alerts) {
      if (sm.getStatus() === AlertStatus.ESCALATED) {
        const event = this.eventMap.get(alertId);
        if (event) {
          escalated.push(sm.toAlertRecord(event, alertId));
        }
      }
    }
    return escalated;
  }

  /**
   * Get all alerts (including resolved)
   */
  getAllAlerts(): AlertRecord[] {
    const all: AlertRecord[] = [];
    for (const [alertId, sm] of this.alerts) {
      const event = this.eventMap.get(alertId);
      if (event) {
        all.push(sm.toAlertRecord(event, alertId));
      }
    }
    all.sort((a, b) => b.timestamp - a.timestamp);
    return all;
  }

  /**
   * Get alert statistics
   */
  getStats(): AlertStats {
    let total = 0;
    let active = 0;
    let escalated = 0;
    let muted = 0;
    let resolved = 0;
    let critical = 0;
    let serious = 0;
    let normal = 0;

    for (const [alertId, sm] of this.alerts) {
      total++;
      const state = sm.getState();
      const level = state.alertLevel;

      switch (state.status) {
        case AlertStatus.RESOLVED:
          resolved++;
          break;
        case AlertStatus.MUTED:
          muted++;
          active++;
          break;
        case AlertStatus.ESCALATED:
          escalated++;
          active++;
          break;
        case AlertStatus.TRIGGERED:
        case AlertStatus.CONFIRMED:
          active++;
          break;
      }

      switch (level) {
        case AlertLevel.CRITICAL:
          critical++;
          break;
        case AlertLevel.SERIOUS:
          serious++;
          break;
        case AlertLevel.NORMAL:
          normal++;
          break;
      }
    }

    return {
      total,
      active,
      escalated,
      muted,
      resolved,
      byLevel: {
        critical,
        serious,
        normal,
      },
    };
  }

  /**
   * Get recent alerts (for history display)
   * @param limit maximum number of alerts to return
   */
  getRecentAlerts(limit: number = 20): AlertRecord[] {
    const all = this.getAllAlerts();
    return all.slice(0, limit);
  }

  /**
   * Get alerts for a specific bed
   */
  getAlertsByBed(bedId: string): AlertRecord[] {
    const alerts: AlertRecord[] = [];
    for (const [alertId, sm] of this.alerts) {
      const event = this.eventMap.get(alertId);
      if (event && event.bedId === bedId && sm.isActive()) {
        alerts.push(sm.toAlertRecord(event, alertId));
      }
    }
    return alerts;
  }

  /**
   * Get alerts for a specific equipment
   */
  getAlertsByEquipment(equipmentId: string): AlertRecord[] {
    const alerts: AlertRecord[] = [];
    for (const [alertId, sm] of this.alerts) {
      const event = this.eventMap.get(alertId);
      if (event && event.equipmentId === equipmentId && sm.isActive()) {
        alerts.push(sm.toAlertRecord(event, alertId));
      }
    }
    return alerts;
  }

  /**
   * Cleanup resolved alerts (remove old resolved alerts to save memory)
   * @param maxResolved maximum number of resolved alerts to keep
   */
  cleanupResolved(maxResolved: number = 100): void {
    const resolved: Array<{ alertId: string; resolvedAt: number }> = [];

    for (const [alertId, sm] of this.alerts) {
      const state = sm.getState();
      if (state.status === AlertStatus.RESOLVED && state.resolvedAt) {
        resolved.push({ alertId, resolvedAt: state.resolvedAt });
      }
    }

    // Sort by resolvedAt descending (newest first), keep only the newest maxResolved
    resolved.sort((a, b) => b.resolvedAt - a.resolvedAt);

    const toRemove = resolved.slice(maxResolved);
    for (const { alertId } of toRemove) {
      const sm = this.alerts.get(alertId);
      if (sm) {
        sm.destroy();
      }
      this.alerts.delete(alertId);
      this.alertRecords.delete(alertId);
      this.eventMap.delete(alertId);
    }
  }

  /**
   * Destroy all alerts and cleanup resources
   */
  destroy(): void {
    for (const sm of this.alerts.values()) {
      sm.destroy();
    }
    this.alerts.clear();
    this.alertRecords.clear();
    this.eventMap.clear();
  }
}
