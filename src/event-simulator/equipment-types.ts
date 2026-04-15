/**
 * 设备类型枚举及其描述
 * 用于标识 ICU 内各类医疗设备
 */
export enum EquipmentTypeEnum {
  MONITOR = 'MONITOR',       // 监护仪：心电、血氧、血压等
  VENTILATOR = 'VENTILATOR', // 呼吸机：通气支持
  INFUSION_PUMP = 'INFUSION_PUMP' // 输液泵：静脉输液、注射
}

/**
 * 设备类型描述
 */
export const EQUIPMENT_TYPE_DESCRIPTIONS: Record<EquipmentTypeEnum, string> = {
  [EquipmentTypeEnum.MONITOR]: '多参数监护仪',
  [EquipmentTypeEnum.VENTILATOR]: '呼吸机',
  [EquipmentTypeEnum.INFUSION_PUMP]: '输液泵'
};

/**
 * 监护仪可检测的参数类型
 */
export enum MonitorParameter {
  HR = 'HR',           // 心率 (Heart Rate)
  SPO2 = 'SPO2',       // 血氧饱和度 (Oxygen Saturation)
  BP = 'BP',           // 血压 (Blood Pressure)
  RESP = 'RESP',       // 呼吸频率 (Respiration)
  TEMP = 'TEMP',       // 体温 (Temperature)
  ECG = 'ECG'          // 心电图 (Electrocardiogram)
}

/**
 * 监护仪告警代码及其描述
 */
export interface MonitorAlertCode {
  code: string;
  parameter: MonitorParameter;
  description: string;
  alertLevel: 'CRITICAL' | 'SERIOUS' | 'NORMAL';
}

/**
 * 预定义的监护仪告警代码
 */
export const MONITOR_ALERT_CODES: MonitorAlertCode[] = [
  // 危急告警
  { code: 'HR_STOP', parameter: MonitorParameter.HR, description: '心搏停止', alertLevel: 'CRITICAL' },
  { code: 'SPO2_ZERO', parameter: MonitorParameter.SPO2, description: '血氧探头脱落', alertLevel: 'CRITICAL' },
  { code: 'BP_ERR', parameter: MonitorParameter.BP, description: '血压测量错误', alertLevel: 'CRITICAL' },

  // 严重告警
  { code: 'HR_FAST', parameter: MonitorParameter.HR, description: '心动过速', alertLevel: 'SERIOUS' },
  { code: 'HR_SLOW', parameter: MonitorParameter.HR, description: '心动过缓', alertLevel: 'SERIOUS' },
  { code: 'SPO2_LOW', parameter: MonitorParameter.SPO2, description: '低血氧', alertLevel: 'SERIOUS' },
  { code: 'BP_HIGH', parameter: MonitorParameter.BP, description: '高血压', alertLevel: 'SERIOUS' },
  { code: 'BP_LOW', parameter: MonitorParameter.BP, description: '低血压', alertLevel: 'SERIOUS' },
  { code: 'RESP_HIGH', parameter: MonitorParameter.RESP, description: '呼吸过速', alertLevel: 'SERIOUS' },
  { code: 'RESP_LOW', parameter: MonitorParameter.RESP, description: '呼吸过缓', alertLevel: 'SERIOUS' },

  // 普通告警
  { code: 'HR_UNSTABLE', parameter: MonitorParameter.HR, description: '心率不稳', alertLevel: 'NORMAL' },
  { code: 'BP_FLUCTUATION', parameter: MonitorParameter.BP, description: '血压波动', alertLevel: 'NORMAL' },
  { code: 'SPO2_DECLINE', parameter: MonitorParameter.SPO2, description: '血氧下降', alertLevel: 'NORMAL' },
  { code: 'TEMP_HIGH', parameter: MonitorParameter.TEMP, description: '体温偏高', alertLevel: 'NORMAL' },
  { code: 'ECG_ARTIFACT', parameter: MonitorParameter.ECG, description: '心电图干扰', alertLevel: 'NORMAL' }
];

/**
 * 根据告警级别筛选告警代码
 */
export function getAlertCodesByLevel(level: 'CRITICAL' | 'SERIOUS' | 'NORMAL'): MonitorAlertCode[] {
  return MONITOR_ALERT_CODES.filter(c => c.alertLevel === level);
}

/**
 * 随机选择一个数组元素
 */
export function randomPick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * 生成随机 ID
 */
export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
}
