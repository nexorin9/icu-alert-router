/**
 * 事件总模拟器
 * 整合所有设备事件生成器，支持启动/停止事件流
 */
import { EquipmentEvent, BedLayout } from '../types/index.js';
import { ICUBedSimulator } from './bed-config.js';
import { MonitorEventGenerator } from './monitors.js';
import { VentilatorEventGenerator } from './ventilators.js';
import { InfusionPumpEventGenerator } from './infusion-pumps.js';
import { EquipmentType } from '../types/index.js';

/**
 * 设备生成器接口
 */
interface EquipmentGenerator {
  getEquipmentId(): string;
  getBedId(): string;
  generateEvent(): EquipmentEvent;
}

/**
 * 事件总模拟器
 * 从 ICU 床位配置初始化所有设备事件生成器，
 * 按随机间隔（3-8秒）生成告警事件
 */
export class EventSimulator {
  private bedSimulator: ICUBedSimulator;
  private generators: EquipmentGenerator[];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: boolean = false;
  private eventCount: number = 0;

  constructor() {
    this.bedSimulator = new ICUBedSimulator();
    this.generators = this.initializeGenerators();
  }

  /**
   * 从床位配置初始化所有设备生成器
   */
  private initializeGenerators(): EquipmentGenerator[] {
    const gens: EquipmentGenerator[] = [];
    const beds = this.bedSimulator.getBeds();

    beds.forEach((bed) => {
      // 每床位 3 台设备：监护仪、呼吸机、输液泵
      // 监护仪
      gens.push(new MonitorEventGenerator(bed.bedId));
      // 呼吸机
      gens.push(new VentilatorEventGenerator(bed.bedId));
      // 输液泵
      gens.push(new InfusionPumpEventGenerator(bed.bedId));
    });

    return gens;
  }

  /**
   * 生成随机间隔（3-8秒）
   */
  private randomInterval(): number {
    return Math.floor(Math.random() * 5000) + 3000; // 3000-8000ms
  }

  /**
   * 随机选择设备生成器
   */
  private pickRandomGenerator(): EquipmentGenerator {
    const idx = Math.floor(Math.random() * this.generators.length);
    return this.generators[idx];
  }

  /**
   * 启动事件流
   * @param onAlert 告警事件回调函数
   */
  start(onAlert: (event: EquipmentEvent) => void): void {
    if (this.running) return;
    this.running = true;

    const scheduleNext = () => {
      if (!this.running) return;

      this.timer = setTimeout(() => {
        if (!this.running) return;

        // 随机选择一个设备生成器生成事件
        const generator = this.pickRandomGenerator();
        const event = generator.generateEvent();
        this.eventCount++;

        console.log(`[EventSimulator] 事件 #${this.eventCount}: ${event.equipmentType} - ${event.alertContent}`);

        onAlert(event);

        // 继续调度下一个事件
        scheduleNext();
      }, this.randomInterval());
    };

    scheduleNext();
    console.log(`[EventSimulator] 已启动，共 ${this.generators.length} 个设备生成器`);
  }

  /**
   * 停止生成
   */
  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    console.log(`[EventSimulator] 已停止，共生成 ${this.eventCount} 条事件`);
  }

  /**
   * 获取床位布局
   */
  getBedLayout(): BedLayout {
    return this.bedSimulator.getBedLayout();
  }

  /**
   * 获取设备生成器数量
   */
  getGeneratorCount(): number {
    return this.generators.length;
  }

  /**
   * 获取已生成事件数
   */
  getEventCount(): number {
    return this.eventCount;
  }

  /**
   * 是否正在运行
   */
  isRunning(): boolean {
    return this.running;
  }
}

// 测试入口
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('=== 事件总模拟器测试 ===\n');

  const simulator = new EventSimulator();
  let count = 0;
  const maxEvents = 20;

  simulator.start((event) => {
    count++;
    console.log(`\n[事件 ${count}]`);
    console.log(JSON.stringify(event, null, 2));

    if (count >= maxEvents) {
      simulator.stop();
      console.log(`\n测试完成：共生成 ${count} 条事件`);
      process.exit(0);
    }
  });

  // 超时保护
  setTimeout(() => {
    if (simulator.isRunning()) {
      simulator.stop();
      console.log(`\n超时停止：共生成 ${count} 条事件`);
      process.exit(0);
    }
  }, 30000);
}
