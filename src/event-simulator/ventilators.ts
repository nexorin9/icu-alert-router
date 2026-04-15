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
 * 呼吸机参数类型
 */
export enum VentilatorParameter {
  PRESSURE = 'PRESSURE',       // 气道压力
  VOLUME = 'VOLUME',           // 潮气量/分钟通气量
  RR = 'RR',                   // 呼吸频率
  FIO2 = 'FIO2',               // 吸入氧浓度
  GAS = 'GAS'                  // 气体流量
}

/**
 * 呼吸机告警代码及其描述
 */
export interface VentilatorAlertCode {
  code: string;
  parameter: VentilatorParameter;
  description: string;
  alertLevel: 'CRITICAL' | 'SERIOUS' | 'NORMAL';
}

/**
 * 预定义的呼吸机告警代码
 */
export const VENTILATOR_ALERT_CODES: VentilatorAlertCode[] = [
  // 危急告警
  { code: 'APNEA', parameter: VentilatorParameter.RR, description: '窒息（呼吸暂停）', alertLevel: 'CRITICAL' },
  { code: 'TUBE_DETACH', parameter: VentilatorParameter.GAS, description: '气管脱落', alertLevel: 'CRITICAL' },
  { code: 'VENT_FAILURE', parameter: VentilatorParameter.PRESSURE, description: '呼吸机故障', alertLevel: 'CRITICAL' },

  // 严重告警
  { code: 'PRESSURE_HIGH', parameter: VentilatorParameter.PRESSURE, description: '气道压力过高', alertLevel: 'SERIOUS' },
  { code: 'PRESSURE_LOW', parameter: VentilatorParameter.PRESSURE, description: '气道压力过低', alertLevel: 'SERIOUS' },
  { code: 'FIO2_HIGH', parameter: VentilatorParameter.FIO2, description: '氧浓度过高', alertLevel: 'SERIOUS' },
  { code: 'FIO2_LOW', parameter: VentilatorParameter.FIO2, description: '氧浓度过低', alertLevel: 'SERIOUS' },
  { code: 'RR_HIGH', parameter: VentilatorParameter.RR, description: '呼吸频率过快', alertLevel: 'SERIOUS' },
  { code: 'RR_LOW', parameter: VentilatorParameter.RR, description: '呼吸频率过慢', alertLevel: 'SERIOUS' },

  // 普通告警
  { code: 'MV_LOW', parameter: VentilatorParameter.VOLUME, description: '分钟通气量低', alertLevel: 'NORMAL' },
  { code: 'LEAK', parameter: VentilatorParameter.GAS, description: '气路泄漏', alertLevel: 'NORMAL' },
  { code: 'TUBE_OBSTRUCT', parameter: VentilatorParameter.GAS, description: '气管阻塞', alertLevel: 'NORMAL' },
  { code: 'BATTERY_LOW', parameter: VentilatorParameter.VOLUME, description: '电池电量低', alertLevel: 'NORMAL' },
  { code: 'TEMP_HIGH', parameter: VentilatorParameter.PRESSURE, description: '设备过热', alertLevel: 'NORMAL' }
];

/**
 * 呼吸机事件生成器
 * 生成 ICU 呼吸机的告警事件
 *
 * 支持的告警类型：
 * - 危急：窒息（呼吸暂停）、气管脱落、呼吸机故障
 * - 严重：气道压力过高/过低、氧浓度过高/过低、呼吸频率过快/过慢
 * - 普通：分钟通气量低、气路泄漏、气管阻塞、电池电量低、设备过热
 */
export class VentilatorEventGenerator {
  private bedId: string;

  /**
   * 创建呼吸机事件生成器
   * @param bedId 床位ID，如 "ICU-1-01"（与 ICUBedSimulator 兼容）
   */
  constructor(bedId: string) {
    this.bedId = bedId;
  }

  /**
   * 生成设备ID
   * 格式：V-ICU-1-01（V=呼吸机）
   */
  getEquipmentId(): string {
    return `V-${this.bedId}`;
  }

  /**
   * 获取床位ID
   * 格式：ICU-1-01
   */
  getBedId(): string {
    return this.bedId;
  }

  /**
   * 生成随机呼吸机告警事件
   * 告警级别分布：危急10%、严重40%、普通50%
   */
  generateEvent(): EquipmentEvent {
    const alertLevel = this.pickAlertLevel();
    const alertCodeInfo = this.pickAlertCode(alertLevel);
    const eventId = generateId('EVT');

    return {
      eventId,
      equipmentId: this.getEquipmentId(),
      equipmentType: EquipmentType.VENTILATOR,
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
  private pickAlertCode(level: 'CRITICAL' | 'SERIOUS' | 'NORMAL'): VentilatorAlertCode {
    const codes = VENTILATOR_ALERT_CODES.filter(c => c.alertLevel === level);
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
  private buildAlertContent(alertCodeInfo: VentilatorAlertCode): string {
    const bedId = this.getBedId();
    return `[${bedId}] ${alertCodeInfo.description} (${alertCodeInfo.code})`;
  }

  /**
   * 生成指定数量的随机事件（用于测试）
   */
  static generateBatch(count: number): EquipmentEvent[] {
    // 使用默认配置生成
    const generator = new VentilatorEventGenerator('ICU-1-01');
    const events: EquipmentEvent[] = [];
    for (let i = 0; i < count; i++) {
      events.push(generator.generateEvent());
    }
    return events;
  }
}

// 测试入口
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('=== 呼吸机事件模拟器测试 ===\n');
  console.log('生成 10 个随机呼吸机告警事件：\n');

  const events = VentilatorEventGenerator.generateBatch(10);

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