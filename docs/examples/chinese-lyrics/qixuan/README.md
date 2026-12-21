# 绮萱试唱 · 哈基米与晚风

**AI 合成演唱 · 绮萱 v2.7.0 · DiffSinger**　2026-12-21

[打开分轨试听页](listen.html)　点「直达演唱」跳过前奏。播放时可以切换两套歌词和两种唱法，或者只听绮萱、尼龙吉他、电贝斯、鼓组中的一轨。音量调整仅用于试听，下载链接提供该版本原混音。

[听哈基米四种唱法对照](hachimi/README.md) · [返回项目](../../../../README.md)

## 直接听

| 歌词 | 唱法 | 混音 | 只听绮萱 | 可编辑工程 |
| --- | --- | --- | --- | --- |
| 哈基米呀，菲比啾比呀 | 连唱 | [试听](b-legato-mix.wav) | [独唱](b-legato-vocal.wav) | [打开](b-legato.ustx) |
| 哈基米呀，菲比啾比呀 | 原谱 | [试听](b-remix-mix.wav) | [独唱](b-remix-vocal.wav) | [打开](b-remix.ustx) |
| 晚风轻轻，陪我唱首歌 | 连唱 | [试听](a-legato-mix.wav) | [独唱](a-legato-vocal.wav) | [打开](a-legato.ustx) |
| 晚风轻轻，陪我唱首歌 | 原谱 | [试听](a-original-mix.wav) | [独唱](a-original-vocal.wav) | [打开](a-original.ustx) |

四个版本都沿用项目原有的九个音符、96 BPM 和同一段伴奏。片长 8 秒，首音在 2.5 秒，声母会稍早出现。哈基米版借用网络拟声词，旋律来自本项目，演唱使用绮萱。没有采样动画原声。

**原谱版**只在工程副本里绑定歌手和渲染器并更新说明，保留两个原工程的歌词、音高、起点和时长。**连唱版**保持歌词、音高和起点，延长同一句内的音符到下一字，保留两句之间原有的空隙，将最后一音从 197 tick 延至 240 tick，另用绮萱的音高预测生成可编辑的音高曲线。两项调整一起生效，试听差异无法单独归因于其中一项。

**试听建议**　先独听哈基米版，留意“米呀”之间的过渡和“啾比呀”的收尾，再切到晚风听“轻轻”是否容易辨认。我更喜欢连唱版的衔接。末尾两个字很短，仍有合成感。产品里可以保留“按原谱唱”和“连起来唱”两种预览，让用户选择是否调整时值。

## 打开与复现

1. 安装下方列出的 OpenUtau、绮萱和声码器。用「文件 → 打开」选择上表中的 USTX。移动工程时一起带上同目录的 [伴奏](backing.wav) 和 [电钢琴导唱](guide.wav)。
2. 第一轨为绮萱、中文音素器 DIFFS ZH 和 DIFFSINGER 渲染器。第二轨是合并的伴奏，第三轨导唱默认静音。试听页另从项目保存的乐器分轨读取同一段音频，可分开调三件乐器。
3. 本次用本机小程序调用 OpenUtau.Core 的工程加载、音素转换、音高预测和音频导出接口。采用 [OpenUtau 0.1.576 便携版](https://github.com/openutau/OpenUtau/releases/tag/0.1.576) 自带的 DiffSinger 推理器、[绮萱 2.7.0](https://github.com/yqzhishen/qixuan-diffsinger/releases/tag/v2.7.0) 和 [OpenVPI 社区声码器 PC-NSF-HiFiGAN 2025.02](https://github.com/openvpi/vocoders/releases/tag/pc-nsf-hifigan-44.1k-hop512-128bin-2025.02)。三个发布包均已核对 SHA-256。声库和声码器分别安装在程序目录下的 Singers 和 Dependencies，样例中仅提供工程与音频。

**核验范围**　两套歌词各九字，中文音素器将“菲、比、啾”解析为 fei、bi、jiu。四份混音均为 44.1 kHz、16 位、双声道，未削波。人声单轨在结尾补静音到 8 秒，便于对齐。用独唱与伴奏核对混音，未检出电钢琴导唱混入。此次验证覆盖已知音符上的中文填词合成，成品歌曲分离、主旋律提取和更多音库仍待测试。

**发布说明**　按[绮萱使用条款](https://github.com/yqzhishen/qixuan-diffsinger/blob/main/terms_of_use/Terms_of_Use.zh-CN.md)，公开发布时请在显眼处保留“AI 合成演唱 · 绮萱 · DiffSinger”标注。
