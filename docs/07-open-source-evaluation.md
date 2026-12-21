# 07 · GitHub 开源方案选型与前提检查

**调研日期** 2026-12-20　**结论状态** 技术建议，未决定采用任何仓库。以 [03 产品方向](03-product-direction.md)、[04 分轨交互](04-track-controls.md) 和 [06 二轮评审](06-m0-contracts.md) 为比较条件，[05 决策记录](05-m0-validation.md#decisions) 的事项仍待确认。

**建议先试 [Hum to Song](https://github.com/link-projects-x/hum-to-song) 的和声与编曲模块，保留自己的确认旋律和混音状态。** 它在本次检索里最接近目标。已有发布积累的候选更多集中在独立环节。我没有找到同时具备真实哼唱验证、确认后逐音锁定、可撤销分轨调整和长期维护证据的整套成品。

**证据分级**　“核实”指看过仓库文件、发布页面或本地数据。“项目自述”只代表作者的说明。“推断”说明取舍依据。“建议”均是待评估的设计选择。仅对 Hum to Song 的编曲与 MIDI 路径运行了局部试验，其余项目未安装或跑分。

## 1. 开工前要先纠正的前提

| 容易误判的前提 | 现有证据与缺口 | 对选型的影响 |
| --- | --- | --- |
| 看过一次试听反应，就确认了产品需求 | 一位试听者表达了“叫不出名字，但想自己调”的需要。尚不知道其他人能否顺利找到声部、是否会留下成品 | 这是有效线索。沿用 [05](05-m0-validation.md) 做无提示任务，记录失败与主动修改 |
| 自动编曲都会从哼唱开始 | 有的工具以和弦表为输入，有的只接收旋律 MIDI，有的还要求分句和调号 | 分开比较哼唱转音符、旋律配和弦、和弦配器、分轨混音，不能把其中任何一步算作完整链路 |
| 保留曲调就能保证旋律不变 | 本次 Dance 样例整体升高八度，旋律轮廓相同，绝对音高已变 | 在确认点冻结音高、起止 tick、力度。是否锁定主奏音色另定。比较时不要只比较音名或音符数量 |
| 有分轨开关就有目标混音器 | 上游有按轨增益节点和开关，但当前接口以开关量控制。D08–D12 还包含连续增益、独听、撤销与导出边界 | 试听与导出的混音规则放在我们自己的工程层。不要把音轨存在、能开关、能单独混音当成同一件事 |
| 在浏览器运行就已验证离线可用 | 下载和本地推理可以同时存在。模型、采样、字体、运行库可能在不同阶段访问网络 | 将“录音留在本机”“首次启动不联网”“可选外部模型”分开测试。首轮用全新配置断网复测 |
| 有模型就应该先训练 | 这次发现的问题出自规则里的八度选择，没有涉及模型预测 | 每种问题先定位到环节。只在确有转写错误且参数调整无效时讨论训练 |

检索以 GitHub 的中文与英文关键词为入口，包括“哼唱 编曲”“hum to song”“humming accompaniment”“melody harmonization”“MIDI accompaniment generator”。成熟度主要看发布和维护记录、许可证、示例或测试，以及目标任务的实际结果。公开可读、功能接近、可二次开发、长期可维护分别判断。未做穷尽检索。

## 2. 首选候选的代码与试验

### Hum to Song · 最贴近 M0 的改造候选

[仓库](https://github.com/link-projects-x/hum-to-song) · [固定提交](https://github.com/link-projects-x/hum-to-song/tree/4945d453d75d85a33055daf4833cbe84d7a2eb5c) · [作者演示](https://humtosong.vercel.app) · [MIT 许可](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/LICENSE) · [第三方声明](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/NOTICE)

**核实。** 本次查询默认分支返回 7 条提交，集中在 2026-11-21 至 22 日（UTC）。有可读的[编曲测试](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/arrange/styles.test.ts)与[整曲构建测试](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/song/build.test.ts)。[依赖文件](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/package.json) 使用 Next.js、React、TypeScript、Basic Pitch、Tone.js，要求 Node.js 22 或以上。与原规格的 React 技术方向接近，框架与后端结构有差异。NOTICE 单列 Basic Pitch 模型和钢琴采样等第三方材料，钢琴采样标为 CC BY 3.0。

**项目自述。** [说明和评测](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/README.md) 覆盖麦克风、短录音、节拍与调性、自动配和弦、三种风格、原声对照和 WAV/MIDI 导出。其量化指标来自合成哼唱，作者也提示这些结果偏乐观。我们没有验证真实人声识别率、离线首启、界面可用性或渲染听感。

**本地核实。** 从现有 [B 版 MIDI](examples/arrangement-ab/b.mid) 读取 31 个已确认音符，单独运行 9 个上游 TypeScript 模块，得到 8 套候选和声。固定第一套和声，三种风格分别做默认导出与强制保留旋律导出，同一输入共测六次。

| 配法 | 默认组相对于输入 | 保留旋律组相对于输入 |
| --- | --- | --- |
| Ballad | 31 个音符全相同 | 全相同 |
| Lo-fi | 31 个音符全相同 | 全相同 |
| Dance | 31 个音均升高 12 个半音 | 全相同 |

所有组的起止 tick、力度都与输入一致。同一配法两组的指挥、和声、贝斯和鼓组轨均逐字节一致。[查看复现步骤和四份去重后的 MIDI](examples/hum-to-song/README.md)。这是一次模块测试，没有用手工校正后的 MIDI 冒充哼唱转写成绩。

**推断。** 已能证明它的规则模块可用于这一个短段的伴奏原型。上游有意适配乐器音区，和我们拟采用的“确认后不自动改音”存在差异。短提交历史也不足以支撑“成熟整机”的评价。

### 哪些代码值得看，哪些需要改

| 位置与事实 | 改造建议 |
| --- | --- |
| [设置](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/hooks/useStudio.ts#L14-L21) 默认启用调内吸附，[构建歌曲](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/song/build.ts#L16-L30) 还会按选择变换调式 | 原始音高、待确认音符和已确认音符分开。吸附与大小调变化仅出预览，不能覆盖确认版本 |
| [和声候选](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/music/chords.ts#L154) 和 [配器规则](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/arrange/styles.ts#L144-L165) 可分开调用 | 作为纯计算模块接入。换节奏不重新选和弦。确认音符直接进入试听和 MIDI 导出 |
| [音轨总线](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/playback/schedule.ts#L10-L21) 与 [播放器](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/playback/player.ts#L75-L77) 通过增益值 0 或 1 切换 | 保留共用时钟和轨道总线。增加持久化音量、静音，另设临时独听，拖动提交一次可撤销修改 |
| [导出入口](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/hooks/useExport.ts#L20-L45) 将轨道开关传给 WAV，MIDI 从编曲数据构建 | 可沿用 D09 的分离思路。WAV 只读已提交混音。另存原声试听开关，避免用户的录音被意外混入成品 |
| [主输出](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/playback/player.ts#L31-L36) 用压缩器和限幅器，[离线导出](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/playback/render.ts#L16-L48) 有峰值处理 | 不要假设整套照搬就满足 D12。若保留动态处理，用同一组音轨验证实时与离线输出 |
| [样式和乐器](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/constants/styles.ts#L21-L78) 用固定声部和音色选项 | 上游三种风格不等于已有样例中的尼龙吉他编制。面向用户显示实际音色名、听感说明和角色，把鼓组第 10 秒进入作为交互测试 |

## 3. 其他仓库按用途筛选

### 有发布记录的组件

| 仓库与核实依据 | 能复用的部分 | 限制与建议 |
| --- | --- | --- |
| [Spotify Basic Pitch](https://github.com/spotify/basic-pitch) · [Python v0.4.0](https://github.com/spotify/basic-pitch/releases/tag/v0.4.0) · [TS 版](https://github.com/spotify/basic-pitch-ts) · [Apache-2.0](https://github.com/spotify/basic-pitch/blob/main/LICENSE) | 从音频提取音符。Hum to Song 已用浏览器版 | 先测现有路径，避免同时维护两套。TS 仓库本次查到的[默认分支提交](https://github.com/spotify/basic-pitch-ts/commit/2d498f82b61c71898edf0e8dd661b99076676c8b) 为 2023-01-10，须复核现代浏览器兼容性。单人哼唱需另测连音、重复音和弱起 |
| [Waveform Playlist](https://github.com/naomiaro/waveform-playlist) · [v18 发布](https://github.com/naomiaro/waveform-playlist/releases/tag/v18.0.0) · [分轨示例](https://naomiaro.github.io/waveform-playlist/examples/stem-tracks) · [MIT](https://github.com/naomiaro/waveform-playlist/blob/v18.0.0/LICENSE.md) | 对照分轨波形、独听、静音与音量控件 | M0 只有四轨时先沿用简单 Web Audio 方案。需要剪辑、缩放、移动片段再考虑引入。注意默认分支是 dev，试验要固定具体版本 |
| [JJazzLab Toolkit](https://github.com/jjazzboss/JJazzLabToolkit) · [5.2.1 依赖声明](https://github.com/jjazzboss/JJazzLabToolkit/blob/4d38b923166a43b0ca573093e235f0461b72f606/pom.xml) · [样例](https://github.com/jjazzboss/JJazzLabToolkit/blob/4d38b923166a43b0ca573093e235f0461b72f606/demo/README.md) · [LGPL-2.1](https://github.com/jjazzboss/JJazzLabToolkit/blob/4d38b923166a43b0ca573093e235f0461b72f606/LICENSE) | 无界面的 Java 伴奏引擎。与 [JJazzLab](https://github.com/jjazzboss/JJazzLab) 共用核心，可从歌曲、和弦和风格生成伴奏，导出 MIDI | 先试相同和弦下的伴奏质量。当前说明要求 Java 25+，不解决哼唱转写。引进前要证明听感收益值得增加运行时 |
| [FluidSynth](https://github.com/FluidSynth/fluidsynth) · [版本记录](https://github.com/FluidSynth/fluidsynth/releases) · [LGPL 许可](https://github.com/FluidSynth/fluidsynth/blob/master/LICENSE) | 用 SoundFont 演奏 MIDI，适合做本地渲染对照 | 不负责作曲。先用相同 MIDI 和固定音源听一轮。合成器与音源各自核对许可，检查分轨对齐、尾音和导出一致性 |

### 适合看交互、Agent 或研究实现

| 仓库 | 有价值的事实 | 取舍建议 |
| --- | --- | --- |
| [Hum2Score](https://github.com/chesliecheung/Hum2Score) · [MIT](https://github.com/chesliecheung/Hum2Score/blob/ea7498ecbf2bcdc609d5cb8176dff8284fce5e59/LICENSE) | [作者说明](https://github.com/chesliecheung/Hum2Score/blob/ea7498ecbf2bcdc609d5cb8176dff8284fce5e59/README.md) 包括本地单声部哼唱、CREPE 音高曲线、原声与音符联动、工程保存和纠错 | 优先参考“识别错了怎么改”，不承担编曲 |
| [humming-notes](https://github.com/dala00/humming-notes) · [MIT](https://github.com/dala00/humming-notes/blob/e7900951986dcec6a0c71dd2cd6868188d7a3a4d/LICENSE) | [使用说明](https://github.com/dala00/humming-notes/blob/e7900951986dcec6a0c71dd2cd6868188d7a3a4d/README.md) 描述逐轨叠录、按指令改声部、还原与导出，依赖 Claude Code 工作流，乐器样本另取 | 最值得参考的 Agent 交互之一。借鉴选中对象、局部修改和恢复，保留自己的命令校验，不把插件当作通用模型后端 |
| [Hummingbird](https://github.com/kevin12369/hummingbird) | 本次 GitHub 元数据显示已归档。[首页](https://github.com/kevin12369/hummingbird/blob/4cc8dfd2268d7b44a59aa0110339894f9424111f/apps/web/pages/index.tsx#L144-L146) 存在规则回退路径，[Player](https://github.com/kevin12369/hummingbird/blob/4cc8dfd2268d7b44a59aa0110339894f9424111f/apps/web/components/Player.tsx#L22) 排除了鼓通道。未在根目录核实明确的项目许可 | 看流程和失败回退。不能从“四轨 MIDI”推断“四轨均可试听”，也不能从公开可读推断可自由复制 |
| [AccoMontage2](https://github.com/billyblu2000/AccoMontage2) · [MIT](https://github.com/billyblu2000/AccoMontage2/blob/39184ae5cd8be1de289d116d12b69892a034f1b6/LICENSE) | 旋律配和弦与伴奏研究实现，文档要求分句，乐句长度限 4 或 8 小节。默认分支本次查到的提交停在 2023 年 | 可用 8 小节样例做听感对照。先确认外部素材、模型与依赖能否复现 |
| [HarmonyRL](https://github.com/HarmonyRL/HarmonyRL) · [模型与许可](https://github.com/HarmonyRL/HarmonyRL/blob/ec2858b9de76d5db09655d8ac605d8a4bc431924/README.md#license) | 可局部重配和弦。作者标注代码 MIT、权重 CC BY-NC-SA 3.0 | M1 研究选中小节重配与前后衔接，暂不列为默认依赖 |
| [OpenVPI GAME](https://github.com/openvpi/GAME) · [代码 MIT](https://github.com/openvpi/GAME/blob/69ba01ded0ddda5495e51ba373685f1be1a67ea2/LICENSE) · [1.0 权重说明](https://github.com/openvpi/GAME/releases/tag/v1.0.0) · [ONNX 发布](https://github.com/openvpi/GAME/releases/tag/v1.0.3) | 面向歌声转写，提供训练流程，1.0 预训练文件标注 CC BY-NC-SA 4.0 | 作为人声转写挑战者。真实无词哼唱效果待测。不要将代码许可套用到权重，分发前核对具体文件 |

[GitHub 的仓库许可说明](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository) 说明了公开可见与授权复用的区别。上述许可仅记录查到的声明。确定打包方案时按代码、权重、采样、风格资源逐项核查。

## 4. 对二轮评审的一处纠正

**[06 §4.4](06-m0-contracts.md) 的方案 1 需要增加一个条件。** 全轨 100% 下峰值有余量，并不足以保证任意调小一条轨后仍不削波。不同轨的波形可能相互抵消。

一个可直接复算的反例。某一通道同一时刻三轨采样值分别为 0.65、0.65、−0.60，合奏是 0.70，约 −3.10 dBFS。把第三轨静音，合奏变成 1.30，超过满刻度 1。降低单轨增益仍可能增加合奏峰值。

**本地检查。** 对 B 版四条 WAV 的每个声道、每个时刻，分别加总正值和负值，取两者绝对值的最大值，再取全段最大值。结果约 0.85999（−1.31 dBFS）。这是该组采样在线性相加、各轨幅度 0 至 1 时的上界，不代表其他作品或带压缩器的输出。

**建议。** 若采用固定余量，在每次生成或更换分轨时按上述上界确定一次主增益。拖动时不重新归一化，导出前再测峰值。若多轨经过动态效果器或允许超过 100%，需另作测试。把上述反例加入 D08、D12 的回归样本，原评审和待决项先保留。

## 5. 选型建议与待确认信息

**优先做代码适配。** 建议由本项目定义确认后的旋律、混音、撤销与导出规则。调用 Hum to Song 的和声与伴奏逻辑，返回候选伴奏。原型可以单独试跑其浏览器实现，暂不同时引入 Python 转写、Java 伴奏和第二套播放引擎。

**何时改换路线。** 若两种配法始终缺少听感差异，用同一和声表对照 JJazzLab。若音符正确但声音生硬，用同一 MIDI 对照音源。若问题集中在真实哼唱的重复音、滑音与断句，先对照 [librosa pYIN](https://github.com/librosa/librosa/blob/052e15f59e858bc32effb31323284a73314eb0c3/librosa/core/pitch.py#L708-L730) 加统一分段策略与 GAME。pYIN 给出逐帧基频，仍需将其分段为音符。各方案记录同样的错误类型和纠错次数。

**何时考虑训练。** 当前项目目录未见已标注的真实哼唱集，也没有确定哪一类错误值得训练。小样本先用于诊断，不能同时拿来调参和证明泛化。只有在独立测试集上反复出现同类错误，且现成方法、分段与交互纠错均解决不了时，再评估数据许可、算力与模型微调。自然语言调整音量和锁定声部不需要先训练音频模型。

**开始开发前应向负责人确认的三件事**

1. “锁定主旋律”是否要求绝对音高、起止时间和力度全部不变，还是允许换音色时自动移八度？目前试验按严格定义。
2. 首版主要用途是乐器演奏哼出的旋律，还是要保留用户原唱并只配伴奏？后者需要验证原声对齐、气口和导出。
3. 首发是否必须首次断网可用，是否考虑未来对外分发或商用？答案会影响前端资源、模型权重、音源和打包方式。

未确认这些问题前，本记录只建议候选和验证顺序，不改产品规格，不替项目负责人拍板。
