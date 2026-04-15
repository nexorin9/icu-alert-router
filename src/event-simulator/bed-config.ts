/**
 * ICU床位配置模拟器
 * 模拟 ICU 病区（2间ICU，每间8床），生成床位 Map
 */
import { BedInfo, BedLayout, Room } from '../types/index.js';
import { EquipmentType } from '../types/index.js';

export class ICUBedSimulator {
  private beds: Map<string, BedInfo>;
  private bedLayout: BedLayout;

  constructor() {
    this.beds = new Map();
    this.bedLayout = this.buildBedLayout();
  }

  /**
   * 生成床位 ID
   * @param roomNum 房间号 (1-2)
   * @param bedNum 床位号 (01-08)
   */
  private generateBedId(roomNum: number, bedNum: number): string {
    return `ICU-${roomNum}-${bedNum.toString().padStart(2, '0')}`;
  }

  /**
   * 生成设备 ID
   * @param roomNum 房间号
   * @param bedNum 床位号
   * @param equipmentType 设备类型
   */
  private generateEquipmentId(roomNum: number, bedNum: number, equipmentType: EquipmentType): string {
    const prefix = {
      [EquipmentType.MONITOR]: 'M',
      [EquipmentType.VENTILATOR]: 'V',
      [EquipmentType.INFUSION_PUMP]: 'I'
    }[equipmentType];
    const bedCode = `${roomNum}-${bedNum.toString().padStart(2, '0')}`;
    return `${prefix}-ICU-${bedCode}`;
  }

  /**
   * 构建床位布局
   */
  private buildBedLayout(): BedLayout {
    const rooms: Room[] = [];

    for (let roomNum = 1; roomNum <= 2; roomNum++) {
      const roomId = `ICU-ROOM-${roomNum}`;
      const roomName = roomNum === 1 ? 'ICU一病室' : 'ICU二病室';
      const beds: BedInfo[] = [];

      // 每间ICU 8床，2行4列布局
      for (let bedNum = 1; bedNum <= 8; bedNum++) {
        // 计算行列位置（0-indexed）
        // 第1-4床在第0行，第5-8床在第1行
        const row = bedNum <= 4 ? 0 : 1;
        // 计算列（1-4循环）
        const col = ((bedNum - 1) % 4);

        const bedId = this.generateBedId(roomNum, bedNum);

        // 为每床分配设备：1台监护仪、1台呼吸机、1台输液泵
        const equipmentIds = [
          this.generateEquipmentId(roomNum, bedNum, EquipmentType.MONITOR),
          this.generateEquipmentId(roomNum, bedNum, EquipmentType.VENTILATOR),
          this.generateEquipmentId(roomNum, bedNum, EquipmentType.INFUSION_PUMP)
        ];

        const bedInfo: BedInfo = {
          bedId,
          roomId,
          roomName,
          row,
          col,
          equipmentIds
        };

        beds.push(bedInfo);
        this.beds.set(bedId, bedInfo);
      }

      rooms.push({ id: roomId, name: roomName, beds });
    }

    return { rooms };
  }

  /**
   * 获取所有床位 Map
   */
  getBeds(): Map<string, BedInfo> {
    return this.beds;
  }

  /**
   * 获取床位布局
   */
  getBedLayout(): BedLayout {
    return this.bedLayout;
  }

  /**
   * 根据 bedId 获取床位信息
   */
  getBed(bedId: string): BedInfo | undefined {
    return this.beds.get(bedId);
  }

  /**
   * 根据 roomId 获取该房间所有床位
   */
  getBedsByRoom(roomId: string): BedInfo[] {
    const beds: BedInfo[] = [];
    this.beds.forEach(bed => {
      if (bed.roomId === roomId) {
        beds.push(bed);
      }
    });
    return beds;
  }
}

// 测试：打印床位布局 JSON
const simulator = new ICUBedSimulator();
console.log('=== 床位 Map ===');
console.log(JSON.stringify(simulator.getBeds(), null, 2));

console.log('\n=== 床位布局 ===');
console.log(JSON.stringify(simulator.getBedLayout(), null, 2));

console.log('\n=== 测试 getBed ===');
console.log(simulator.getBed('ICU-1-01'));
console.log(simulator.getBed('ICU-2-08'));
