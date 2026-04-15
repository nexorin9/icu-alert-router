import { WebSocket, WebSocketServer as WSServer } from 'ws';
import { AlertMessage } from '../types/index.js';

export interface WebSocketServerConfig {
  port: number;
}

// Message types for CLI queries
export type ServerMessageType = AlertMessage['type'] | 'alerts_response' | 'stats_response';

export interface AlertsResponse {
  type: 'alerts_response';
  payload: {
    activeAlerts: import('../types/index.js').AlertRecord[];
    recentAlerts: import('../types/index.js').AlertRecord[];
    stats: import('../types/index.js').AlertStats;
  };
  timestamp: number;
}

export interface QueryHandler {
  (request: { type: string; payload?: unknown }, sendResponse: (responseType: string, payload: unknown) => void): void;
}

const DEFAULT_CONFIG: WebSocketServerConfig = {
  port: 8080,
};

export class WebSocketServer {
  private wss: WSServer | null = null;
  private clients: Set<WebSocket> = new Set();
  private config: WebSocketServerConfig;
  private isRunning: boolean = false;
  private queryHandler: QueryHandler | null = null;

  constructor(config: Partial<WebSocketServerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Set a handler for query messages (e.g., get_alerts)
   */
  setQueryHandler(handler: QueryHandler): void {
    this.queryHandler = handler;
  }

  /**
   * Start the WebSocket server
   * @param port optional port override
   */
  start(port?: number): void {
    if (this.isRunning) {
      console.log('[WebSocketServer] Server is already running');
      return;
    }

    const listenPort = port ?? this.config.port;

    this.wss = new WSServer({ port: listenPort });

    this.wss.on('connection', (ws: WebSocket) => {
      this.handleConnection(ws);
    });

    this.wss.on('error', (error: Error) => {
      console.error('[WebSocketServer] Server error:', error.message);
    });

    this.isRunning = true;
    console.log(`[WebSocketServer] WebSocket server started on port ${listenPort}`);
  }

  /**
   * Handle new dashboard connection
   */
  private handleConnection(ws: WebSocket): void {
    console.log('[WebSocketServer] New client connected');

    this.clients.add(ws);

    // Send welcome message
    const welcomeMsg: AlertMessage = {
      type: 'stats_update',
      payload: {
        total: 0,
        active: 0,
        escalated: 0,
        muted: 0,
        resolved: 0,
        byLevel: { critical: 0, serious: 0, normal: 0 },
      },
      timestamp: Date.now(),
    };
    ws.send(JSON.stringify(welcomeMsg));

    ws.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleMessage(ws, message);
      } catch (error) {
        console.error('[WebSocketServer] Failed to parse message:', error);
      }
    });

    ws.on('close', () => {
      console.log('[WebSocketServer] Client disconnected');
      this.clients.delete(ws);
    });

    ws.on('error', (error: Error) => {
      console.error('[WebSocketServer] Client error:', error.message);
      this.clients.delete(ws);
    });
  }

  /**
   * Handle incoming message from client
   */
  private handleMessage(ws: WebSocket, message: Record<string, unknown>): void {
    // Handle client commands like confirm, mute, resolve
    console.log('[WebSocketServer] Received message:', message);

    // Handle query messages if a handler is set
    if (this.queryHandler && message.type) {
      const sendResponse = (responseType: string, payload: unknown) => {
        const response = {
          type: responseType,
          payload: payload,
          timestamp: Date.now(),
        };
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(response));
        }
      };

      this.queryHandler(message as { type: string; payload?: unknown }, sendResponse);
    }
  }

  /**
   * Broadcast a message to all connected clients
   */
  broadcast(message: object): void {
    if (!this.isRunning || this.clients.size === 0) {
      return;
    }

    const data = JSON.stringify(message);

    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(data);
      }
    }
  }

  /**
   * Get the number of connected clients
   */
  getClientCount(): number {
    return this.clients.size;
  }

  /**
   * Check if server is running
   */
  isServerRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Stop the WebSocket server
   */
  stop(): void {
    if (!this.isRunning || !this.wss) {
      console.log('[WebSocketServer] Server is not running');
      return;
    }

    // Close all client connections
    for (const client of this.clients) {
      client.close();
    }
    this.clients.clear();

    // Close server
    this.wss.close(() => {
      console.log('[WebSocketServer] Server stopped');
    });

    this.wss = null;
    this.isRunning = false;
  }
}
