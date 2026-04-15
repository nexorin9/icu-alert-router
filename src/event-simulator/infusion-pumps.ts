import {
  EquipmentType,
  EquipmentEvent,
  AlertLevel
} from '../types/index.js';
import {
  randomPick,
  generateId
} from './equipment-types.js';

/**
 * 输液泵参数类型
 */
export enum InfusionPumpParameter {
  FLOW_RATE = 'FLOW_RATE',     // 流速
  VOLUME = 'VOLUME',           // 输液量
  PRESSURE = 'PRESSURE',       // 管路压力
  BATTERY = 'BATTERY',        // 电池状态
  AIR = 'AIR'                 // 空气检测
}

/**
 * 输液泵告警代码及其描述
 */
export interface InfusionPumpAlertCode {
  code: string;
  parameter: InfusionPumpParameter;
  description: string;
  alertLevel: 'CRITICAL' | 'SERIOUS' | 'NORMAL';
}

/**
 * 预定义的输液泵告警代码
 */
export const INFUSION_PUMP_ALERT_CODES: InfusionPumpAlertCode[] = [
  // 危急告警
  { code: 'OCCLUSION', parameter: InfusionPumpParameter.PRESSURE, description: '输液阻塞', alertLevel: 'CRITICAL' },
  { code: 'AIR_DETECT', parameter: InfusionPumpParameter.AIR, description: '空气报警', alertLevel: 'CRITICAL' },
  { code: 'PUMP_FAILURE', parameter: InfusionPumpParameter.FLOW_RATE, description: '输液泵故障', alertLevel: 'CRITICAL' },

  // 严重告警
  { code: 'FLOW_HIGH', parameter: InfusionPumpParameter.FLOW_RATE, description: '流速异常（过快）', alertLevel: 'SERIOUS' },
  { code: 'FLOW_LOW', parameter: InfusionPumpParameter.FLOW_RATE, description: '流速异常（过慢）', alertLevel: 'SERIOUS' },
  { code: 'BATTERY_LOW', parameter: InfusionPumpParameter.BATTERY, description: '电池电量低', alertLevel: 'SERIOUS' },
  { code: 'PRESSURE_HIGH', parameter: InfusionPumpParameter.PRESSURE, description: '管路压力过高', alertLevel: 'SERIOUS' },
  { code: 'INFUSION_PAUSE', parameter: InfusionPumpParameter.FLOW_RATE, description: '输液暂停', alertLevel: 'SERIOUS' },

  // 普通告警
  { code: 'NEAR_COMPLETE', parameter: InfusionPumpParameter.VOLUME, description: '输液即将完成', alertLevel: 'NORMAL' },
  { code: 'FLOW_UNSTABLE', parameter: InfusionPumpParameter.FLOW_RATE, description: '滴速不稳', alertLevel: 'NORMAL' },
  { code: 'BATTERY_WARNING', parameter: InfusionPumpParameter.BATTERY, description: '电池需充电', alertLevel: 'NORMAL' },
  { code: 'DOOR_OPEN', parameter: InfusionPumpParameter.PRESSURE, description: '泵门未关闭', alertLevel: 'NORMAL' },
  { code: 'TEMPERATURE_HIGH', parameter: InfusionPumpParameter.PRESSURE, description: '设备温度过高', alertLevel: 'NORMAL' },
  { code: 'VOLUME_COMPLETE', parameter: InfusionPumpParameter.VOLUME, description: '输液已完成', alertLevel: 'NORMAL' }
];

/**
 * 输液泵事件生成器
 * 生成 ICU 输液泵的告警事件
 *
 * 支持的告警类型：
 * - 危急：输液阻塞、空气报警、输液泵故障
 * - 严重：流速异常（过快/过慢）、电池电量低、管路压力过高、输液暂停
 * - 普通：输液即将完成、滴速不稳、电池需充电、泵门未关闭、设备温度过高、输液已完成
 */
export class InfusionPumpEventGenerator {
  private bedId: string;

  /**
   * 创建输液泵事件生成器
   * @param bedId 床位ID，如 "ICU-1-01"（与 ICUBedSimulator 兼容）
   */
  constructor(bedId: string) {
    this.bedId = bedId;
  }

  /**
   * 生成设备ID
   * 格式：I-ICU-1-01（I=输液泵）
   */
  getEquipmentId(): string {
    return `I-${this.bedId}`;
  }

  /**
   * 获取床位ID
   * 格式：ICU-1-01
   */
  getBedId(): string {
    return this.bedId;
  }

  /**
   * 生成随机输液泵告警事件
   * 告警级别分布：危急10%、严重40%、普通50%
   */
  generateEvent(): EquipmentEvent {
    const alertLevel = this.pickAlertLevel();
    const alertCodeInfo = this.pickAlertCode(alertLevel);
    const eventId = generateId('EVT');

    return {
      eventId,
      equipmentId: this.getEquipmentId(),
      equipmentType: EquipmentType.INFUSION_PUMP,
      bedId: this.getBedId(),
      timestamp: Date.now(),
      alertLevel: this.toAlertLevel(alertLevel),
      alertContent: this.buildAlertContent(alertCodeInfo),
      alertCode: alertCodeInfo.code
    };
  }

  /**
   * 根据告警级别分布随机选择级别
   * 危急10%、严重40%、普通50%
   */
  private pickAlertLevel(): 'CRITICAL' | 'SERIOUS' | 'NORMAL' {
    const rand = Math.random() * 100;
    if (rand < 10) return 'CRITICAL';
    if (rand < 50) return 'SERIOUS'; // 10 + 40
    return 'NORMAL'; // 50+
  }

  /**
   * 根据级别从预定义告警代码中选择
   */
  private pickAlertCode(level: 'CRITICAL' | 'SERIOUS' | 'NORMAL'): InfusionPumpAlertCode {
    const codes = INFUSION_PUMP_ALERT_CODES.filter(c => c.alertLevel === level);
    return randomPick(codes);
  }

  /**
   * 将字符串级别转换为 AlertLevel 枚举
   */
  private toAlertLevel(level: 'CRITICAL' | 'SERIOUS' | 'NORMAL'): AlertLevel {
    switch (level) {
      case 'CRITICAL': return AlertLevel.CRITICAL;
      case 'SERIOUS': return AlertLevel.SERIOUS;
      case 'NORMAL': return AlertLevel.NORMAL;
    }
  }

  /**
   * 构建告警内容描述
   */
  private buildAlertContent(alertCodeInfo: InfusionPumpAlertCode): string {
    const bedId = this.getBedId();
    return `[${bedId}] ${alertCodeInfo.description} (${alertCodeInfo.code})`;
  }

  /**
   * 生成指定数量的随机事件（用于测试）
   */
  static generateBatch(count: number): EquipmentEvent[] {
    // 使用默认配置生成
    const generator = new InfusionPumpEventGenerator('ICU-1-01');
    const events: EquipmentEvent[] = [];
    for (let i = 0; i < count; i++) {
      events.push(generator.generateEvent());
    }
    return events;
  }
}

// 测试入口
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('=== 输液泵事件模拟器测试 ===\n');
  console.log('生成 10 个随机输液泵告警事件：\n');

  const events = InfusionPumpEventGenerator.generateBatch(10);

  events.forEach((event, index) => {
    console.log(`事件 ${index + 1}:`);
    console.log(JSON.stringify(event, null, 2));
    console.log('---');
  });

  console.log(`\n共生成 ${events.length} 条事件`);
  console.log(`级别分布：危急=${events.filter(e => e.alertLevel === AlertLevel.CRITICAL).length}, ` +
    `严重=${events.filter(e => e.alertLevel === AlertLevel.SERIOUS).length}, ` +
    `普通=${events.filter(e => e.alertLevel === AlertLevel.NORMAL).length}`);
}
