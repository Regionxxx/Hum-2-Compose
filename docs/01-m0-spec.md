# AI 音乐编曲 Agent（Hum-to-Music Agent）完整项目规格文档 v0.1

> **文档说明**：本文档汇总了项目的核心定位（PRD）、系统架构、前端交互设计、M0 最小闭环开发清单及 Agent 编排规范，适用于技术评审、架构分析及 AI 编程助手（如 Cursor / Claude Code）上下文投喂。

---

## 一、产品需求文档（PRD v0.1）

### 1.1 核心定位
* **一句话定义**：一款纯本地运行的 **AI 音乐编曲 Agent**。用户可接入自定义大模型 API，通过人声哼唱（或唱名/音阶输入）快速完成多乐器协同编曲，并在可视化界面中融合“音乐创作”与“Agent 编排”双重体验。
* **核心痛点与差异化**：现有 AI 音乐产品普遍依赖“纯文本提示词抽卡”，旋律不可控、试错成本高。本产品通过**人声哼唱锁定主旋律**，再由 Agent 调度乐器完成编曲，兼顾低门槛与高可控性。
* **合规与版权底线**：产品默认标注 **禁止商用（仅限个人创作、学习与非商业演示）**，规避版权与抄袭风险。未来若开放商用能力，必须前置引入旋律查重与版权合规检测模块。

### 1.2 用户分层（低门槛 vs 高上限）

| 维度 | 普通用户（极简模式 / 低门槛） | 专业用户（创作模式 / 高上限） |
| :--- | :--- | :--- |
| **输入方式** | 直接哼唱、“啦啦啦”录入主旋律 | 哼唱录入，或通过唱名（Do/Re/Mi/Fa/Sol/La/Si）及音高精准输入 |
| **核心操作** | 1. 哼唱录制 → 2. 选择乐器搭配（如钢琴+吉他） → 3. 一键生成 | 借鉴成熟音乐软件逻辑，对识别出的音调、和弦、乐器分轨与 Agent 编排节点进行精细调整 |
| **界面呈现** | 隐藏复杂乐理与底层参数，首屏仅保留 20% 高频核心操作 | 展开多轨编曲视图 + Agent 编排流程画布，支持深度干预与局部重生成 |

### 1.3 M0 最小闭环与边界
* **运行形态**：纯本地运行（单人优先，验证产品独特性后再考虑多人协作或云端化）。
* **M0 唯一主链路**：
  `本地录制/导入哼唱音频` → `主旋律音高识别与量化` → `用户选择乐器搭配` → `Agent 调用大模型完成编曲` → `本地音源合成并播放/导出完整乐曲`
* **M0 坚决不做（Non-Goals）**：
  * 不做账号体系、云端存储与多人在线协作。
  * 不做商用级版权查重/防抄袭引擎（M0 先用“禁止商用”协议与元数据声明兜底）。
  * 不做大而全的传统 DAW 混音功能，先聚焦“旋律识别 + 智能编曲”的核心体验。

---

## 二、系统核心架构（Architecture v0.1）

### 2.1 总体分层架构
采用**前后端分离的本地 Web 应用架构**，底层数据与上层界面完全解耦，确保极简模式与专业模式操作的是同一份工程数据：
1. **交互表现层（Frontend UI）**：提供极简三步流与专业双区联动工作台，支持浏览器端实时播放与单音试听。
2. **Agent 编排与调度层（Agent Engine）**：负责将主旋律组装成结构化提示词，按编曲步骤调用用户配置的大模型 API，并执行确定性规则校验。
3. **本地音频引擎层（Local Audio Engine）**：纯本地完成“听”（Audio-to-MIDI 音高提取与量化）和“唱”（MIDI-to-Audio 音源渲染）。
4. **统一工程数据层（Unified Project Schema）**：本地 JSON 文件存储，作为连接前端、大模型与音频引擎的唯一数据枢纽。

### 2.2 核心数据流
1. **阶段一（Audio → Melody JSON）**：前端录制/上传音频 → 本地 `Basic Pitch` 提取音高 → 节拍量化（1/8 拍）与半音吸附纠偏 → 输出干净的主旋律 JSON。
2. **阶段二（Melody JSON → Arrangement JSON）**：Agent 读取主旋律与所选乐器 → 依次调用大模型完成定调分析、和弦编排、并行分乐器伴奏生成。
3. **阶段三（Validation & Editing）**：纯代码校验 JSON 格式、乐器物理音域与小节对齐（失败自动重试）；专业模式可在此直接介入修改音符或节点。
4. **阶段四（Arrangement JSON → MIDI → WAV）**：多轨 JSON 转标准 MIDI → 本地 `FluidSynth` 加载通用音源库渲染 WAV → 写入“禁止商用”元数据。

### 2.3 统一工程数据结构（Unified Project Schema）

```json
{
  "project_meta": {
    "title": "未命名哼唱",
    "bpm": 100,
    "key": "C Major",
    "license": "NON_COMMERCIAL_ONLY"
  },
  "agent_pipeline": {
    "provider": "openai_compatible",
    "model": "deepseek-chat",
    "nodes": ["melody_analyzer", "chord_arranger", "instrument_generator"]
  },
  "tracks": [
    {
      "track_id": "t_melody",
      "role": "main_melody",
      "instrument": "acoustic_grand_piano",
      "gm_program": 0,
      "notes": [
        { "pitch": 60, "solfege": "Do", "start_beat": 0.0, "duration": 1.0, "velocity": 90 },
        { "pitch": 64, "solfege": "Mi", "start_beat": 1.0, "duration": 1.0, "velocity": 85 }
      ]
    },
    {
      "track_id": "t_guitar",
      "role": "accompaniment",
      "instrument": "acoustic_guitar_nylon",
      "gm_program": 24,
      "notes": []
    }
  ]
}
```

### 2.4 本地化技术选型
* **前端**：React + TypeScript + Vite + Tailwind CSS + Zustand
  * 音频实时发声：`Tone.js`（Web Audio API）
  * Agent 可视化画布：`React Flow`
* **后端**：Python + FastAPI
* **哼唱转 MIDI**：Spotify `Basic Pitch` + `pretty_midi` / `mido`
* **本地音源合成**：`FluidSynth` + `FluidR3_GM.sf2`（开源 GM 通用 128 乐器音源库）
* **大模型调用**：OpenAI Python SDK（兼容模式，支持 DeepSeek、OpenAI、本地 Ollama 等）

---

## 三、前端与交互设计（Frontend Design v0.1）

### 3.1 整体布局（单页应用，无刷新切换模式）
* **顶部导航栏（常驻）**：项目名、“非商用/个人创作版”标识、中央 **`极简模式 / 专业模式`** 切换开关、右侧 API 状态灯与导出按钮。
* **中央主舞台（动态切换）**：
  * **极简模式（M0 默认）**：居中三步流——① 哼唱录入区（大号录音键 + 4 拍预备拍 + 实时声波纹 + 上传音频）；② 乐器搭配池（可视化卡片多选 + 悬停 `Tone.js` 音色试听）；③ 轻量级 Agent 协同进度条（通过 SSE 实时播报编曲进度）。
  * **专业模式（M1 展开）**：上下分屏——上半区为多轨钢琴卷帘（支持拖拽改音高/时值、一键切换 `C4/D4` 与 `Do/Re/Mi` 唱名标注、底部虚拟唱名琴键）；下半区为可折叠的 `React Flow` Agent 编排画布（支持查看节点 JSON、微调 Prompt、局部重生成单条音轨）。
* **底部播控条（常驻）**：播放/暂停、循环、节拍器、BPM、当前调式显示与总音量。

### 3.2 核心前端组件清单

| 组件名称 | 所属区域 | 核心职责 | 阶段 |
| :--- | :--- | :--- | :--- |
| `AudioRecorder` | 通用 | 麦克风录音、实时波形、4 拍预备拍、本地 WAV 上传 | M0 |
| `InstrumentPicker` | 极简模式 | 乐器卡片多选、`Tone.js` 悬停试听 | M0 |
| `AgentStatusTicker` | 极简模式 | 监听后端 SSE，展示轻量级 Agent 编曲步骤动画 | M0 |
| `TransportBar` | 全局底栏 | 播放控制、进度条、BPM/调式展示、节拍器 | M0 |
| `ApiConfigModal` | 全局顶栏 | 配置 Base URL / API Key / Model，支持连通性测试 | M0 |
| `ExportComplianceModal` | 全局顶栏 | 选择导出 WAV/MIDI，强制勾选确认“禁止商用”声明 | M0 |
| `PianoRollEditor` | 专业模式 | 多轨音符网格编辑、`Do-Re-Mi` 唱名切换 | M1 |
| `SolfegeKeypad` | 专业模式 | 虚拟唱名琴键，毫秒级发声与步进录入 | M1 |
| `AgentFlowCanvas` | 专业模式 | 可视化 Agent 节点流与局部重生成 | M1 |

---

## 四、M0 需求开发点清单（Dev Breakdown v0.1）

### 4.1 核心前后端 API 接口（本地 `http://127.0.0.1:8000`）

| 接口路径 | 方法 | 用途 | 核心请求 / 响应 |
| :--- | :--- | :--- | :--- |
| `/api/v1/config/test` | `POST` | 测试大模型 API 连通性 | Req: `{ base_url, api_key, model }` → Res: `{ ok, latency_ms }` |
| `/api/v1/audio/transcribe` | `POST` | 哼唱音频转主旋律 JSON | Req: `multipart/form-data (file, bpm_hint)` → Res: `{ bpm, key, melody_track }` |
| `/api/v1/agent/arrange` | `POST` | 触发 Agent 编曲（**SSE 流式**） | Req: `{ project, instruments, llm_config }` → Res: SSE 推送节点进度与最终 `ProjectSchema` |
| `/api/v1/audio/render` | `POST` | 多轨 JSON 渲染 WAV/MIDI | Req: `{ project, format: "wav" \| "midi" }` → Res: 二进制文件流（含非商用 Metadata） |

### 4.2 后端任务拆解（Python + FastAPI）
* **BE-01 工程骨架与 Schema**：初始化 FastAPI + CORS；用 `Pydantic v2` 定义 `ProjectSchema`、`TrackSchema`、`NoteSchema`。
* **BE-02 大模型适配层**：封装 OpenAI 兼容异步客户端，实现 `/api/v1/config/test`。
* **BE-03 哼唱识别引擎**：集成 `Basic Pitch` + `pretty_midi`，实现单音主旋律提取、半音吸附、1/8 拍量化及 `Do-Re-Mi` 唱名计算。
* **BE-04 Agent 编排与校验**：实现“分析 → 配和弦 → 并行分乐器伴奏”三步编排、确定性校验与自动重试（最多 2 次），通过 SSE 推送进度。
* **BE-05 音源合成与导出**：集成 `FluidSynth` + `FluidR3_GM.sf2`，实现多轨 JSON 转 MIDI/WAV 导出并写入非商用版权元数据。

### 4.3 前端任务拆解（React + TS + Vite）
* **FE-01 全局框架与状态**：搭建 Vite + React + TS + Tailwind + Zustand `ProjectStore`，完成顶栏、模式切换占位与底栏框架。
* **FE-02 API 配置弹窗**：实现 `ApiConfigModal`（持久化至 `LocalStorage`）与顶栏连通性状态灯。
* **FE-03 哼唱录入组件**：实现 `AudioRecorder`（录音、声波纹、上传、对接 `/audio/transcribe`）。
* **FE-04 乐器搭配池**：实现 `InstrumentPicker`（5~6 种基础乐器多选 + `Tone.js` 试听）。
* **FE-05 Agent 进度反馈**：实现 `AgentStatusTicker`，对接 `/agent/arrange` SSE 流并处理超时/错误重试。
* **FE-06 播放与合规导出**：完善 `TransportBar` 合成音频回放，实现 `ExportComplianceModal` 非商用确认与下载。

---

## 五、Agent 编排与校验规范（BE-04 Spec）

### 5.1 三节点编排流转
1. **节点 1（串行）`melody_analyzer`**：输入主旋律音符 → 输出 `key`、`scale_pitch_classes`、`bpm`、`time_signature`、`total_bars`、`mood`。
2. **节点 2（串行）`chord_arranger`**：输入主旋律与调式信息 → 输出覆盖全部小节的 `chords` 列表（含 `bar`、`start_beat`、`duration`、`symbol`、`midi_pitches`）。
3. **节点 3（并行）`instrument_generator`**：使用 `asyncio.gather` 为每个选定乐器并发生成伴奏 `notes` 列表，动态注入对应乐器的物理音域与演奏织体要求。

### 5.2 确定性校验与自愈规则（`validators.py`）
* **格式校验**：强制要求大模型开启 `response_format={"type": "json_object"}`，并用 Pydantic 校验字段完整性。
* **时间截断**：丢弃 `start_beat >= total_beats` 的越界音符；截断超出总拍数的音符时长。
* **音域自愈**：非打击乐音符超出乐器物理音域时，自动按八度（`±12`）折回合法范围（如钢琴 `21~108`、木吉他 `40~84`、电贝斯 `28~67`）。
* **错误回传重试**：若 JSON 解析失败或有效音符过少，将精确报错信息追加至对话上下文，触发大模型局部修复（最多重试 2 次）。
* **唱名后置计算**：`solfege`（Do-Re-Mi）由后端 Python 根据调式与 MIDI `pitch` 批量计算，不消耗大模型 Token。

---

## 六、给其他 AI 的分析与评审建议

如果你将本文档发给其他 AI 进行二次分析，可以重点让它从以下几个维度提出挑战与优化建议：
1. **架构可行性评审**：评估 `Basic Pitch → 大模型 JSON 编曲 → FluidSynth` 这条纯本地链路在音准纠偏、大模型乐理稳定性及跨平台部署（尤其是 `FluidSynth` 在 Windows/macOS 上的安装门槛）上有哪些潜在坑点？
2. **大模型编曲质量优化**：针对节点 2（配和弦）和节点 3（多乐器伴奏），如何优化 Prompt 或引入轻量级规则引擎（如固定节奏型模板），以显著提升普通用户哼唱后的成曲听感？
3. **M0 范围收敛检查**：对照 M0 开发清单，是否有可以进一步裁剪或替换的模块，以最快速度跑通第一个可演示的本地原型？