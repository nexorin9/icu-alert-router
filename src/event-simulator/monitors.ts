import {
  EquipmentType,
  EquipmentEvent,
  AlertLevel
} from '../types/index.js';
import {
  MONITOR_ALERT_CODES,
  MonitorAlertCode,
  randomPick,
  generateId
} from './equipment-types.js';

/**
 * 监护仪事件生成器
 * 生成 ICU 多参数监护仪的告警事件
 *
 * 支持的告警类型：
 * - 危急：心搏停止、血氧探头脱落、血压测量错误
 * - 严重：心动过速/过缓、低血氧、高/低血压、呼吸过速/过缓
 * - 普通：心率不稳、血压波动、血氧下降、体温偏高、心电图干扰
 */
export class MonitorEventGenerator {
  private bedId: string;

  /**
   * 创建监护仪事件生成器
   * @param bedId 床位ID，如 "ICU-1-01"（与 ICUBedSimulator 兼容）
   */
  constructor(bedId: string) {
    this.bedId = bedId;
  }

  /**
   * 生成设备ID
   * 格式：M-ICU-1-01（M=监护仪）
   */
  getEquipmentId(): string {
    return `M-${this.bedId}`;
  }

  /**
   * 获取床位ID
   * 格式：ICU-1-01
   */
  getBedId(): string {
    return this.bedId;
  }

  /**
   * 生成随机监护仪告警事件
   * 告警级别分布：危急10%、严重40%、普通50%
   */
  generateEvent(): EquipmentEvent {
    const alertLevel = this.pickAlertLevel();
    const alertCodeInfo = this.pickAlertCode(alertLevel);
    const eventId = generateId('EVT');

    return {
      eventId,
      equipmentId: this.getEquipmentId(),
      equipmentType: EquipmentType.MONITOR,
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
  private pickAlertCode(level: 'CRITICAL' | 'SERIOUS' | 'NORMAL'): MonitorAlertCode {
    const codes = MONITOR_ALERT_CODES.filter(c => c.alertLevel === level);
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
  private buildAlertContent(alertCodeInfo: MonitorAlertCode): string {
    const bedId = this.getBedId();
    return `[${bedId}] ${alertCodeInfo.description} (${alertCodeInfo.code})`;
  }

  /**
   * 生成指定数量的随机事件（用于测试）
   */
  static generateBatch(count: number): EquipmentEvent[] {
    // 使用默认配置生成
    const generator = new MonitorEventGenerator('ICU-1-01');
    const events: EquipmentEvent[] = [];
    for (let i = 0; i < count; i++) {
      events.push(generator.generateEvent());
    }
    return events;
  }
}

// 测试入口
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('=== 监护仪事件模拟器测试 ===\n');
  console.log('生成 10 个随机监护仪告警事件：\n');

  const events = MonitorEventGenerator.generateBatch(10);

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
