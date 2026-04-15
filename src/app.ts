/**
 * ICU Alert Router - Main Application Entry Point
 *
 * Initializes all components and orchestrates the alert routing system:
 * 1. BedLayout - ICU bed configuration
 * 2. AlertRouter - Alert state machine and routing
 * 3. WebSocketServer - WebSocket server for dashboard connections
 * 4. AlertBroadcaster - Broadcasts alert updates to dashboards
 * 5. EventSimulator - Generates simulated alert events
 */
import { WebSocketServer } from './websocket-server/index.js';
import { AlertRouter } from './routing-engine/index.js';
import { AlertBroadcaster } from './websocket-server/index.js';
import { EventSimulator } from './event-simulator/index.js';
import { ICUBedSimulator } from './event-simulator/bed-config.js';

interface AppConfig {
  port: number;
  eventInterval: number;
}

const DEFAULT_CONFIG: AppConfig = {
  port: 8080,
  eventInterval: 5000,
};

/**
 * Parse command line arguments
 */
function parseArgs(): AppConfig {
  const args = process.argv.slice(2);
  const config: AppConfig = { ...DEFAULT_CONFIG };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' && i + 1 < args.length) {
      config.port = parseInt(args[i + 1], 10);
      i++;
    } else if (arg === '--event-interval' && i + 1 < args.length) {
      config.eventInterval = parseInt(args[i + 1], 10);
      i++;
    } else if (arg === '--help') {
      printHelp();
      process.exit(0);
    } else if (arg === '--version') {
      console.log('icu-alert-router v1.0.0');
      process.exit(0);
    }
  }

  return config;
}

/**
 * Print help message
 */
function printHelp(): void {
  console.log(`
ICU Alert Router - Main Application

Usage: npm run dev [-- options]
       npm start [-- options]

Options:
  --port <number>        WebSocket server port (default: 8080)
  --event-interval <ms>  Base event generation interval in ms (default: 5000)
  --help                 Show this help message
  --version              Show version information

Example:
  npm run dev -- --port 9000 --event-interval 3000
  `);
}

/**
 * Main Application Class
 */
class Application {
  private config: AppConfig;
  private bedSimulator: ICUBedSimulator;
  private router: AlertRouter;
  private wsServer: WebSocketServer;
  private broadcaster: AlertBroadcaster;
  private simulator: EventSimulator;
  private isShuttingDown: boolean = false;

  constructor(config: AppConfig) {
    this.config = config;
    this.bedSimulator = new ICUBedSimulator();
    this.wsServer = new WebSocketServer({ port: config.port });
    // Create broadcaster without router first (will be set after router creation)
    this.broadcaster = new AlertBroadcaster(null as any, this.wsServer);
    // Create router with broadcaster's callbacks so alert updates get broadcast
    this.router = new AlertRouter({}, this.broadcaster.getRouterCallbacks());
    // Now set the router reference in broadcaster (needed for stats broadcast)
    (this.broadcaster as any).router = this.router;
    this.simulator = new EventSimulator();
  }

  /**
   * Initialize and start all components
   */
  start(): void {
    console.log('='.repeat(50));
    console.log('ICU Alert Router Starting...');
    console.log('='.repeat(50));

    // 1. Initialize bed layout
    const bedLayout = this.bedSimulator.getBedLayout();
    console.log(`[App] Initialized ${bedLayout.rooms.length} ICU rooms with ${bedLayout.rooms.reduce((sum, r) => sum + r.beds.length, 0)} beds`);

    // 2. Initialize WebSocket server
    this.wsServer.start(this.config.port);
    console.log(`[App] WebSocket server started on port ${this.config.port}`);

    // 3. Subscribe broadcaster to router events
    this.broadcaster.subscribeToRouter();

    // 3a. Register query handler for CLI queries
    this.broadcaster.registerQueryHandler();

    // 4. Create router with broadcaster callbacks
    // Note: Router is already created with empty callbacks, but we need to
    // connect it to the broadcaster. The AlertBroadcaster.getRouterCallbacks()
    // returns callbacks that both notify internal handlers AND broadcast.
    // For this architecture, we rely on the broadcaster's startStatsBroadcast
    // to push stats periodically.

    // 5. Start stats broadcast
    this.broadcaster.startStatsBroadcast();
    console.log('[App] Alert broadcaster started');

    // 6. Start event simulator
    this.simulator.start((event) => {
      // Route the event through the alert router
      const alertId = this.router.route(event);
      console.log(`[App] Alert routed: ${alertId} for event ${event.eventId}`);
    });
    console.log('[App] Event simulator started');

    // 7. Print startup summary
    console.log('='.repeat(50));
    console.log('ICU Alert Router Running');
    console.log(`WebSocket: ws://localhost:${this.config.port}`);
    console.log(`Dashboard: Open dashboard/index.html in browser`);
    console.log('Press Ctrl+C to stop');
    console.log('='.repeat(50));
  }

  /**
   * Graceful shutdown
   */
  shutdown(): void {
    if (this.isShuttingDown) {
      return;
    }
    this.isShuttingDown = true;

    console.log('\n[App] Shutting down gracefully...');

    // Stop event simulator
    this.simulator.stop();

    // Stop broadcaster
    this.broadcaster.destroy();

    // Stop WebSocket server
    this.wsServer.stop();

    // Destroy router (cleanup)
    this.router.destroy();

    console.log('[App] Shutdown complete');
  }
}

// Main entry point
function main(): void {
  const config = parseArgs();

  const app = new Application(config);

  // Handle SIGINT (Ctrl+C)
  process.on('SIGINT', () => {
    console.log('\n[App] Received SIGINT');
    app.shutdown();
    process.exit(0);
  });

  // Handle SIGTERM (docker stop, etc.)
  process.on('SIGTERM', () => {
    console.log('\n[App] Received SIGTERM');
    app.shutdown();
    process.exit(0);
  });

  // Handle uncaught errors
  process.on('uncaughtException', (error) => {
    console.error('[App] Uncaught exception:', error);
    app.shutdown();
    process.exit(1);
  });

  process.on('unhandledRejection', (reason, promise) => {
    console.error('[App] Unhandled rejection at:', promise, 'reason:', reason);
  });

  // Start the application
  app.start();
}

// Run main if this is the main module
main();