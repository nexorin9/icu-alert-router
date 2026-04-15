# ICU 设备告警路由大屏

## 项目背景

ICU 是医院监护设备最密集的单元——一张ICU床位往往同时接入监护仪、呼吸机、输液泵等多台设备。当患者病情变化时，各类设备可能同时触发告警，值班医护面临「告警风暴」：数十条告警信息在短时间内集中涌来，导致告警疲劳（Alarm Fatigue）——重要告警被淹没，或被习惯性忽略。

**核心痛点**：

- 监护仪、呼吸机、输液泵各自独立告警，缺乏统一路由与升级机制
- 告警触发后无人确认/处理时，无法自动升级到高一级处理权限
- 值班室大屏无法实时反映全科告警态势，医护需频繁巡床查看设备状态
- 夜间值班人手有限时，重要告警可能延迟响应

本项目用**纯状态机**替代 LLM，实现轻量边缘程序：监听设备事件流、用状态机驱动告警路由与超时升级、WebSocket 实时推送至值班室大屏，并提供 CLI 工具进行告警确认/静音/解决操作。

## 核心功能

- **设备事件模拟**：支持监护仪（心电/血氧/血压）、呼吸机、输液泵三类 ICU 设备的事件生成，含危急/严重/普通三级告警
- **告警状态机路由**：基于状态机的告警生命周期管理（触发→确认→静音→解决），支持超时自动升级（告警触发后 N 秒未确认自动升级到上一级，最高级别后不再升级）
- **WebSocket 实时推送**：所有告警状态变化（新增/升级/确认/静音/解决）实时广播至所有已连接的 Dashboard 客户端
- **HTML 大屏可视化**：ECharts 渲染 ICU 床位平面图（颜色实时反映告警状态）+ 告警列表与趋势图，适合值班室大屏展示
- **CLI 交互工具**：list / stats / history / confirm / mute / resolve / watch 等命令，支持脚本调用

## 技术架构

```
设备事件模拟器                          WebSocket 服务端
  (EventSimulator)                           (ws)
       │                                         │
       │ EquipmentEvent                          │ broadcast
       ▼                                         ▼
  告警路由器                               Dashboard 大屏
(AlertRouter) ────────────────────────── (HTML + ECharts)
       │
       │ state transition
       ▼
  告警状态机
(AlertStateMachine)
```

**数据流**：

1. **EventSimulator** 按配置的间隔（默认 3-8 秒）随机生成设备告警事件
2. **AlertRouter** 接收事件，分配唯一 alertId，交给 **AlertStateMachine** 管理生命周期
3. **AlertBroadcaster** 监听 AlertRouter 的所有状态变化，通过 WebSocket 广播到所有 Dashboard 客户端
4. **Dashboard**（HTML + ECharts）接收广播，更新床位颜色、告警列表、统计数字
5. **CLI** 通过 WebSocket 连接可查询告警状态、执行确认/静音/解决操作

## 快速开始

```bash
# 安装依赖
npm install

# 启动模拟器 + WebSocket 服务（默认端口 8080）
npm run dev

# 浏览器打开大屏（见下方「大屏访问」）
```

## 示例数据

`data/` 目录下包含以下示例数据文件，可用于测试和演示：

### 床位配置 (data/bed-layout.json)

ICU 病区配置：2间ICU，每间8床，共16个床位。

```bash
# 查看床位配置
cat data/bed-layout.json | jq '.rooms[0].beds | length'  # 输出: 8
```

### 示例告警事件 (data/sample-events.json)

包含 10 条不同级别的示例告警事件：

- **3 条危急告警**：心搏停止（监护仪）、窒息（呼吸机）、输液阻塞（输液泵）
- **3 条严重告警**：心动过速、气道压力过高、电池电量低
- **4 条普通告警**：心率不稳、分钟通气量低、输液即将完成、血压波动

```bash
# 查看示例事件
cat data/sample-events.json | jq '.[].alertLevel' | sort | uniq -c
```

### 设备超时配置 (data/equipment-config.json)

各类设备的告警确认超时和升级间隔配置（单位：毫秒）：

| 设备类型 | 确认超时 | 升级间隔 |
|----------|----------|----------|
| 监护仪 | 15秒 | 15秒 |
| 呼吸机 | 12秒 | 12秒 |
| 输液泵 | 20秒 | 20秒 |

**告警级别优先级**：普通(30秒) → 严重(15秒) → 危急(10秒)

## 大屏访问

Dashboard 为纯静态 HTML 文件，访问方式：

```bash
# 方式一：直接打开文件（推荐）
# 启动 dev 服务器后，浏览器访问
open http://localhost:8080/dashboard

# 方式二：直接打开 HTML 文件
# 在浏览器中打开 src/dashboard/index.html 文件
```

大屏布局：

- **顶部**：实时时钟 + 告警统计摘要（总告警/活跃/升级/已解决/已静音）
- **中央**：ICU 床位平面图（2间ICU × 8床，床位颜色实时反映告警级别）
- **左侧**：告警实时列表（最新 50 条，支持按级别筛选）
- **右侧**：选中床位的告警详情面板
- **底部**：告警级别分布与趋势图

## CLI 命令

```bash
# 列出活跃告警
npm run cli -- list

# 显示统计摘要
npm run cli -- stats

# 监听实时告警流（类似 tail -f）
npm run cli -- watch

# 确认告警
npm run cli -- confirm <alertId>

# 静音告警
npm run cli -- mute <alertId>

# 解决告警
npm run cli -- resolve <alertId>

# 手动升级告警
npm run cli -- escalate <alertId>

# 查看历史告警
npm run cli -- history

# JSON 格式输出（便于脚本处理）
npm run cli -- list --json
npm run cli -- stats --json
```

## 目录结构

```
icu-alert-router/
├── src/
│   ├── app.ts                      # 主程序入口（初始化并启动所有组件）
│   ├── types/                       # TypeScript 类型定义
│   │   ├── index.ts                # 核心类型导出
│   │   └── alert.ts                # 告警状态机状态定义
│   ├── routing-engine/             # 告警路由与状态机
│   │   ├── state-machine.ts        # AlertStateMachine 类
│   │   └── router.ts               # AlertRouter 类
│   ├── event-simulator/            # 设备事件模拟器
│   │   ├── index.ts                # EventSimulator 主类
│   │   ├── bed-config.ts           # ICU床位配置
│   │   ├── equipment-types.ts      # 设备类型枚举
│   │   ├── monitors.ts             # 监护仪事件生成器
│   │   ├── ventilators.ts          # 呼吸机事件生成器
│   │   └── infusion-pumps.ts       # 输液泵事件生成器
│   ├── websocket-server/           # WebSocket 服务端
│   │   ├── server.ts               # WebSocketServer 类
│   │   └── alert-broadcaster.ts    # AlertBroadcaster（路由→WS广播）
│   ├── dashboard/                  # 大屏 HTML 页面
│   │   └── index.html              # ICU大屏（ECharts 渲染）
│   └── cli/                        # CLI 工具
│       └── index.ts                # commander.js CLI 主入口
├── data/                           # 示例数据
│   ├── bed-layout.json             # ICU床位配置
│   ├── sample-events.json          # 示例告警事件
│   └── equipment-config.json       # 设备超时阈值配置
├── package.json
├── tsconfig.json
└── README.md
```

## 告警级别与状态

**告警级别**：

| 级别 | 颜色 | 说明 |
|------|------|------|
| 危急 | 红色 | 危及生命，如心率停止、窒息、输液阻塞 |
| 严重 | 橙色 | 需立即处理，如心率过快/过慢、气道压力异常 |
| 普通 | 黄色 | 需关注，如心率不稳、输液即将完成 |

**告警状态**：

- **触发（Triggered）**：告警初始状态
- **确认（Confirmed）**：值班人员已确认，停止声音提示
- **静音（Muted）**：临时静音，不计入活跃告警
- **解决（Resolved）**：问题已处理，告警结束
- **升级（Escalated）**：超时未确认，自动升级到更高级别

## 部署

```bash
# Docker 部署（推荐）
docker-compose up -d

# 验证服务运行
curl http://localhost:8080/dashboard
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
