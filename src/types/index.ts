// Equipment Types
export enum EquipmentType {
  MONITOR = 'MONITOR',       // 监护仪
  VENTILATOR = 'VENTILATOR', // 呼吸机
  INFUSION_PUMP = 'INFUSION_PUMP' // 输液泵
}

// Alert Levels (severity)
export enum AlertLevel {
  CRITICAL = 'CRITICAL',     // 危急 - 危及生命，需立即处理
  SERIOUS = 'SERIOUS',       // 严重 - 可能危及生命
  NORMAL = 'NORMAL'          // 普通 - 一般性告警
}

// Alert Status (state machine states)
export enum AlertStatus {
  TRIGGERED = 'TRIGGERED',   // 触发
  CONFIRMED = 'CONFIRMED',   // 已确认
  MUTED = 'MUTED',           // 已静音
  RESOLVED = 'RESOLVED',     // 已解决
  ESCALATED = 'ESCALATED'    // 已升级（从TRIGGERED升级到更高一级）
}

// Equipment Event from simulators
export interface EquipmentEvent {
  eventId: string;           // 事件唯一ID
  equipmentId: string;        // 设备ID，如 M-ICU-01-A
  equipmentType: EquipmentType;
  bedId: string;             // 床位ID，如 ICU-1-01
  timestamp: number;         // Unix timestamp ms
  alertLevel: AlertLevel;
  alertContent: string;      // 告警内容描述
  alertCode: string;         // 告警代码，如 HR_STOP, SPO2_LOW
}

// Alert Record - internal tracking
export interface AlertRecord {
  alertId: string;           // 告警唯一ID（路由器分配）
  eventId: string;           // 对应的事件ID
  equipmentId: string;
  equipmentType: EquipmentType;
  bedId: string;
  timestamp: number;         // 触发时间
  alertLevel: AlertLevel;
  alertContent: string;
  alertCode: string;
  status: AlertStatus;
  escalatedFrom?: AlertLevel; // 升级前的级别
  confirmedAt?: number;       // 确认时间
  mutedAt?: number;            // 静音时间
  resolvedAt?: number;         // 解决时间
}

// Bed Information
export interface BedInfo {
  bedId: string;             // 床位ID，如 ICU-1-01
  roomId: string;            // 房间ID，如 ICU-ROOM-1
  roomName: string;          // 房间名称，如 ICU一病室
  row: number;               // 排（0-indexed）
  col: number;               // 列（0-indexed）
  equipmentIds: string[];    // 该床位设备列表
}

// Room Layout
export interface Room {
  id: string;
  name: string;
  beds: BedInfo[];
}

// Bed Layout for dashboard
export interface BedLayout {
  rooms: Room[];
}

// Equipment Configuration
export interface EquipmentConfig {
  confirmTimeout: number;   // 确认超时(ms)，超时未确认则升级
  escalateInterval: number;  // 升级间隔(ms)，每这么久升级一次
  maxEscalation: number;     // 最大升级次数
}

// Alert Statistics
export interface AlertStats {
  total: number;            // 总告警数
  active: number;           // 活跃告警数（未解决）
  escalated: number;         // 升级中告警数
  muted: number;             // 已静音数
  resolved: number;          // 已解决数
  byLevel: {
    critical: number;
    serious: number;
    normal: number;
  };
}

// WebSocket Message Types
export type AlertMessageType =
  | 'alert_created'
  | 'alert_escalated'
  | 'alert_confirmed'
  | 'alert_muted'
  | 'alert_resolved'
  | 'stats_update'
  | 'get_alerts';

export interface AlertMessage {
  type: AlertMessageType;
  payload: AlertRecord | AlertStats;
  timestamp: number;
}

// CLI Query Response Types
export interface AlertsResponsePayload {
  activeAlerts: AlertRecord[];
  recentAlerts: AlertRecord[];
  stats: AlertStats;
}

export interface AlertsResponse {
  type: 'alerts_response';
  payload: AlertsResponsePayload;
  timestamp: number;
}

// CLI Command Types
export interface CliCommand {
  name: string;
  args: string[];
  options: Record<string, string | boolean | number>;
}
