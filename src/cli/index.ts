#!/usr/bin/env node

import { Command } from 'commander';
import { WebSocket } from 'ws';
import { AlertRecord, AlertStats, AlertLevel, AlertStatus } from '../types/index.js';

interface CliOptions {
  host: string;
  port: number;
}

interface ConnectionState {
  socket: WebSocket | null;
  connected: boolean;
}

interface AlertsResponse {
  type: string;
  payload: {
    activeAlerts: AlertRecord[];
    recentAlerts: AlertRecord[];
    stats: AlertStats;
  };
  timestamp: number;
}

const connectionState: ConnectionState = {
  socket: null,
  connected: false,
};

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',      // Critical
  orange: '\x1b[33m',   // Serious
  yellow: '\x1b[93m',  // Normal
  cyan: '\x1b[36m',
  white: '\x1b[37m',
  gray: '\x1b[90m',
  green: '\x1b[32m',
};

function colorForLevel(level: AlertLevel): string {
  switch (level) {
    case AlertLevel.CRITICAL:
      return colors.red;
    case AlertLevel.SERIOUS:
      return colors.orange;
    case AlertLevel.NORMAL:
      return colors.yellow;
    default:
      return colors.white;
  }
}

function colorForStatus(status: AlertStatus): string {
  switch (status) {
    case AlertStatus.TRIGGERED:
      return colors.red;
    case AlertStatus.ESCALATED:
      return colors.orange + colors.bright;
    case AlertStatus.CONFIRMED:
      return colors.yellow;
    case AlertStatus.MUTED:
      return colors.gray;
    case AlertStatus.RESOLVED:
      return colors.green;
    default:
      return colors.white;
  }
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleTimeString('zh-CN', { hour12: false });
}

function formatAlertForList(alert: AlertRecord): string {
  const levelColor = colorForLevel(alert.alertLevel);
  const statusColor = colorForStatus(alert.status);
  const reset = colors.reset;

  return [
    `${colors.dim}[${formatTimestamp(alert.timestamp)}]${reset}`,
    `${levelColor}${alert.alertLevel}${reset}`,
    `${statusColor}${alert.status}${reset}`,
    alert.alertId,
    alert.bedId,
    alert.equipmentId,
    alert.alertContent.substring(0, 30),
  ].join(' | ');
}

// Create main command
const program = new Command();

program
  .name('icu-alert-cli')
  .description('ICU Alert Router CLI - 告警路由命令行工具')
  .version('1.0.0')
  .option('-h, --host <host>', 'WebSocket 服务器地址', 'localhost')
  .option('-p, --port <port>', 'WebSocket 服务器端口', '8080');

// Connect function
function connect(host: string, port: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const url = `ws://${host}:${port}`;
    console.log(`正在连接 ${url}...`);

    const socket = new WebSocket(url);

    socket.on('open', () => {
      connectionState.socket = socket;
      connectionState.connected = true;
      resolve(socket);
    });

    socket.on('close', () => {
      connectionState.socket = null;
      connectionState.connected = false;
    });

    socket.on('error', (error) => {
      connectionState.connected = false;
      reject(error);
    });
  });
}

// Request alerts data from server
function requestAlerts(socket: WebSocket): Promise<AlertsResponse> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('请求超时'));
    }, 5000);

    socket.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString()) as AlertsResponse;
        if (message.type === 'alerts_response') {
          clearTimeout(timeout);
          resolve(message);
        }
      } catch (error) {
        // Ignore parse errors for other messages
      }
    });

    // Send request
    socket.send(JSON.stringify({ type: 'get_alerts' }));
  });
}

// Operation response interface
interface AlertActionResponse {
  type: string;
  payload: {
    success: boolean;
    alertId: string;
    action: string;
  };
  timestamp: number;
}

// Send operation command to server
function sendOperation(socket: WebSocket, action: string, alertId: string): Promise<{ success: boolean; alertId: string; action: string }> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('请求超时'));
    }, 5000);

    socket.on('message', (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString()) as AlertActionResponse;
        if (message.type === 'alert_action_response') {
          clearTimeout(timeout);
          resolve(message.payload);
        }
      } catch (error) {
        // Ignore parse errors for other messages
      }
    });

    // Send operation
    socket.send(JSON.stringify({ type: action, payload: alertId }));
  });
}

// Status command
program
  .command('status')
  .description('显示 WebSocket 连接状态')
  .action(() => {
    const opts = program.opts();
    const address = `ws://${opts.host}:${opts.port}`;
    console.log(`服务器地址: ${address}`);
    console.log(`连接状态: ${connectionState.connected ? '已连接 (connected)' : '未连接 (disconnected)'}`);
  });

// Connect command
program
  .command('connect')
  .description('测试 WebSocket 连接')
  .action(async () => {
    const opts = program.opts();
    try {
      await connect(opts.host, parseInt(opts.port));
      console.log('连接成功!');
    } catch (error) {
      console.error('连接失败:', (error as Error).message);
      process.exit(1);
    }
  });

// List command - show active alerts
program
  .command('list')
  .description('列出所有活跃告警')
  .option('--json', '输出原始 JSON 格式')
  .action(async (options: { json?: boolean }) => {
    const opts = program.opts();
    let socket: WebSocket | null = null;

    try {
      socket = await connect(opts.host, parseInt(opts.port));
      const response = await requestAlerts(socket);

      if (options.json) {
        console.log(JSON.stringify(response.payload.activeAlerts, null, 2));
      } else {
        const alerts = response.payload.activeAlerts;

        if (alerts.length === 0) {
          console.log(`${colors.green}暂无活跃告警${colors.reset}`);
        } else {
          console.log(`\n${colors.bright}活跃告警 (${alerts.length} 条)${colors.reset}\n`);
          console.log([
            colors.dim + '时间'.padEnd(12) + reset,
            '级别'.padEnd(10),
            '状态'.padEnd(12),
            '告警ID'.padEnd(25),
            '床位'.padEnd(12),
            '设备'.padEnd(14),
            '内容'
          ].join(' | '));
          console.log(colors.dim + '-'.repeat(120) + colors.reset);

          for (const alert of alerts) {
            console.log(formatAlertForList(alert));
          }
        }
      }

      socket.close();
      process.exit(0);
    } catch (error) {
      console.error('错误:', (error as Error).message);
      if (socket) socket.close();
      process.exit(1);
    }
  });

// Stats command - show statistics
program
  .command('stats')
  .description('显示告警统计摘要')
  .option('--json', '输出原始 JSON 格式')
  .action(async (options: { json?: boolean }) => {
    const opts = program.opts();
    let socket: WebSocket | null = null;

    try {
      socket = await connect(opts.host, parseInt(opts.port));
      const response = await requestAlerts(socket);

      if (options.json) {
        console.log(JSON.stringify(response.payload.stats, null, 2));
      } else {
        const stats = response.payload.stats;

        console.log(`\n${colors.bright}ICU 告警统计${colors.reset}\n`);
        console.log(`  ${colors.cyan}总告警数${colors.reset}:  ${colors.white}${stats.total}${colors.reset}`);
        console.log(`  ${colors.red}活跃告警${colors.reset}:  ${colors.white}${stats.active}${colors.reset}`);
        console.log(`  ${colors.orange}升级中${colors.reset}:   ${colors.white}${stats.escalated}${colors.reset}`);
        console.log(`  ${colors.gray}已静音${colors.reset}:   ${colors.white}${stats.muted}${colors.reset}`);
        console.log(`  ${colors.green}已解决${colors.reset}:   ${colors.white}${stats.resolved}${colors.reset}`);

        console.log(`\n${colors.bright}按级别分布${colors.reset}`);
        console.log(`  ${colors.red}危急${colors.reset}: ${stats.byLevel.critical}`);
        console.log(`  ${colors.orange}严重${colors.reset}: ${stats.byLevel.serious}`);
        console.log(`  ${colors.yellow}普通${colors.reset}: ${stats.byLevel.normal}`);
      }

      socket.close();
      process.exit(0);
    } catch (error) {
      console.error('错误:', (error as Error).message);
      if (socket) socket.close();
      process.exit(1);
    }
  });

// History command - show recent alerts
program
  .command('history')
  .description('显示最近告警历史 (最近20条)')
  .option('--json', '输出原始 JSON 格式')
  .option('--limit <number>', '限制显示条数', '20')
  .action(async (options: { json?: boolean; limit?: string }) => {
    const opts = program.opts();
    const limit = parseInt(options.limit || '20');
    let socket: WebSocket | null = null;

    try {
      socket = await connect(opts.host, parseInt(opts.port));
      const response = await requestAlerts(socket);

      const alerts = response.payload.recentAlerts.slice(0, limit);

      if (options.json) {
        console.log(JSON.stringify(alerts, null, 2));
      } else {
        if (alerts.length === 0) {
          console.log(`${colors.gray}暂无告警历史${colors.reset}`);
        } else {
          console.log(`\n${colors.bright}最近告警历史 (${alerts.length} 条)${colors.reset}\n`);
          console.log([
            colors.dim + '时间'.padEnd(12) + reset,
            '级别'.padEnd(10),
            '状态'.padEnd(12),
            '告警ID'.padEnd(25),
            '床位'.padEnd(12),
            '设备'.padEnd(14),
            '内容'
          ].join(' | '));
          console.log(colors.dim + '-'.repeat(120) + colors.reset);

          for (const alert of alerts) {
            console.log(formatAlertForList(alert));
          }
        }
      }

      socket.close();
      process.exit(0);
    } catch (error) {
      console.error('错误:', (error as Error).message);
      if (socket) socket.close();
      process.exit(1);
    }
  });

// Confirm command
program
  .command('confirm <alertId>')
  .description('确认告警')
  .action(async (alertId: string) => {
    const opts = program.opts();
    let socket: WebSocket | null = null;

    try {
      socket = await connect(opts.host, parseInt(opts.port));
      const result = await sendOperation(socket, 'alert_confirm', alertId);

      if (result.success) {
        console.log(`${colors.green}✓${colors.reset} 告警 ${alertId} 已确认`);
      } else {
        console.error(`${colors.red}✗${colors.reset} 告警 ${alertId} 确认失败（告警不存在或状态不允许）`);
      }

      socket.close();
      process.exit(result.success ? 0 : 1);
    } catch (error) {
      console.error('错误:', (error as Error).message);
      if (socket) socket.close();
      process.exit(1);
    }
  });

// Mute command
program
  .command('mute <alertId>')
  .description('静音告警')
  .action(async (alertId: string) => {
    const opts = program.opts();
    let socket: WebSocket | null = null;

    try {
      socket = await connect(opts.host, parseInt(opts.port));
      const result = await sendOperation(socket, 'alert_mute', alertId);

      if (result.success) {
        console.log(`${colors.green}✓${colors.reset} 告警 ${alertId} 已静音`);
      } else {
        console.error(`${colors.red}✗${colors.reset} 告警 ${alertId} 静音失败（告警不存在或状态不允许）`);
      }

      socket.close();
      process.exit(result.success ? 0 : 1);
    } catch (error) {
      console.error('错误:', (error as Error).message);
      if (socket) socket.close();
      process.exit(1);
    }
  });

// Resolve command
program
  .command('resolve <alertId>')
  .description('标记告警为已解决')
  .action(async (alertId: string) => {
    const opts = program.opts();
    let socket: WebSocket | null = null;

    try {
      socket = await connect(opts.host, parseInt(opts.port));
      const result = await sendOperation(socket, 'alert_resolve', alertId);

      if (result.success) {
        console.log(`${colors.green}✓${colors.reset} 告警 ${alertId} 已标记为已解决`);
      } else {
        console.error(`${colors.red}✗${colors.reset} 告警 ${alertId} 标记解决失败（告警不存在或状态不允许）`);
      }

      socket.close();
      process.exit(result.success ? 0 : 1);
    } catch (error) {
      console.error('错误:', (error as Error).message);
      if (socket) socket.close();
      process.exit(1);
    }
  });

// Escalate command
program
  .command('escalate <alertId>')
  .description('手动升级告警')
  .action(async (alertId: string) => {
    const opts = program.opts();
    let socket: WebSocket | null = null;

    try {
      socket = await connect(opts.host, parseInt(opts.port));
      const result = await sendOperation(socket, 'alert_escalate', alertId);

      if (result.success) {
        console.log(`${colors.green}✓${colors.reset} 告警 ${alertId} 已升级`);
      } else {
        console.error(`${colors.red}✗${colors.reset} 告警 ${alertId} 升级失败（告警不存在或已达最大升级级别）`);
      }

      socket.close();
      process.exit(result.success ? 0 : 1);
    } catch (error) {
      console.error('错误:', (error as Error).message);
      if (socket) socket.close();
      process.exit(1);
    }
  });

// Watch command - real-time alert monitoring
program
  .command('watch')
  .description('实时监听所有告警事件 (类似 tail -f)')
  .option('--json', '输出原始 JSON 格式')
  .action(async (options: { json?: boolean }) => {
    const opts = program.opts();
    let socket: WebSocket | null = null;

    // Flag for graceful shutdown
    let isShuttingDown = false;

    try {
      socket = await connect(opts.host, parseInt(opts.port));
      console.log(`${colors.cyan}已连接到 ws://${opts.host}:${opts.port}，开始监听告警事件...${colors.reset}`);
      console.log(`${colors.dim}按 Ctrl+C 退出监听${colors.reset}\n`);

      // Handle incoming messages
      socket.on('message', (data: Buffer) => {
        try {
          const message = JSON.parse(data.toString());

          if (options.json) {
            // Raw JSON output
            console.log(JSON.stringify(message));
          } else {
            // Formatted output with colors
            const timestamp = formatTimestamp(message.timestamp);
            const type = message.type;
            const payload = message.payload;

            // Get color based on message type
            let typeColor = colors.cyan;
            let prefix = '';

            switch (type) {
              case 'alert_created':
                typeColor = colorForLevel(payload.alertLevel);
                prefix = '🔔 新告警';
                break;
              case 'alert_escalated':
                typeColor = colors.orange + colors.bright;
                prefix = '⚠️ 升级';
                break;
              case 'alert_confirmed':
                typeColor = colors.yellow;
                prefix = '✔️ 已确认';
                break;
              case 'alert_muted':
                typeColor = colors.gray;
                prefix = '🔇 已静音';
                break;
              case 'alert_resolved':
                typeColor = colors.green;
                prefix = '✅ 已解决';
                break;
              case 'stats_update':
                // Stats update - just show briefly without full display
                typeColor = colors.dim;
                prefix = '📊 统计';
                break;
              default:
                prefix = type;
            }

            // Format output line
            const line = [
              `${colors.dim}[${timestamp}]${colors.reset}`,
              `${typeColor}${prefix}${colors.reset}`,
            ];

            // Add alert details if available
            if (payload.alertId) {
              line.push(`${colors.white}ID:${colors.reset}${payload.alertId}`);
            }
            if (payload.bedId) {
              line.push(`${colors.cyan}床位:${colors.reset}${payload.bedId}`);
            }
            if (payload.alertLevel) {
              line.push(`${colorForLevel(payload.alertLevel)}级别:${colors.reset}${payload.alertLevel}`);
            }
            if (payload.status) {
              line.push(`${colorForStatus(payload.status)}状态:${colors.reset}${payload.status}`);
            }
            if (payload.alertContent) {
              line.push(`${colors.dim}"${payload.alertContent}"${colors.reset}`);
            }

            // For stats_update, show summary
            if (type === 'stats_update' && payload.total !== undefined) {
              line.push(
                `${colors.white}总计:${colors.reset}${payload.total}`,
                `${colors.red}活跃:${payload.active}${colors.reset}`,
                `${colors.orange}升级:${payload.escalated}${colors.reset}`
              );
            }

            console.log(line.join(' '));
          }
        } catch (error) {
          // Ignore parse errors
        }
      });

      socket.on('close', () => {
        if (!isShuttingDown) {
          console.log(`\n${colors.red}连接已断开${colors.reset}`);
          process.exit(1);
        }
      });

      socket.on('error', (error) => {
        console.error(`${colors.red}连接错误:${colors.reset}`, (error as Error).message);
        if (!isShuttingDown) {
          process.exit(1);
        }
      });

      // Handle Ctrl+C gracefully
      const shutdown = () => {
        if (isShuttingDown) return;
        isShuttingDown = true;
        console.log(`\n${colors.yellow}正在停止监听...${colors.reset}`);
        if (socket) {
          socket.close();
        }
        process.exit(0);
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);

    } catch (error) {
      console.error(`${colors.red}错误:${colors.reset}`, (error as Error).message);
      if (socket) socket.close();
      process.exit(1);
    }
  });

// Export connection state for use by other commands
export { connectionState, connect };
export type { CliOptions };

// Parse command line arguments
program.parse(process.argv);

// If no command is passed, show help
if (process.argv.length === 2) {
  program.help();
}

// Helper for color reset
const reset = colors.reset;