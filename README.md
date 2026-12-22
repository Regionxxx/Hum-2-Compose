# Hum 2 Compose

从一段哼唱或一首已有的歌出发，听清每个声部，动手改出自己的版本。

**现在可以导入自己的歌曲分轨。** Windows 安装 Python 3.12 后双击 [start-studio.cmd](start-studio.cmd)，首次联网安装依赖和模型。打开[本机歌曲分轨](http://127.0.0.1:8765/#songs)，拖入音频，SCNet 自动分出人声、鼓组、贝斯和其他伴奏。点「独听」找声音，调音量或静音后点「导出合奏 WAV」。想试着提取吉他或钢琴，点「尝试细分」生成独立的 Demucs 六轨版。两版可随时切换。详见[操作与限制](studio/README.md)。

**听几轨可以直接多选。** 六轨版点「只听吉他＋钢琴」，或点任一轨「独听」后用「同听」加入其他轨。可选的 [PaSST 乐器识别](studio/README.md#乐器候选)会列出可能听到的乐器和试听位置，安装时双击 [setup-instruments.cmd](setup-instruments.cmd)。候选类别和实际能编辑的轨道分开显示。

[成曲分轨与编辑设计](docs/13-song-editing.md)还包括选区混音、乐器重奏和人声改编等后续计划。[交互设计稿](docs/examples/song-editing/README.md)可用现成分轨试听操作。哼唱创作保留，暂停迭代。

**分轨实验已完成首轮实测。** [五种方案同测 50 段真实音乐](docs/14-separation-benchmark.md)，SCNet 的四类综合分最高。按[本地复现步骤](tools/separation/README.md)生成对照试听页，可同位置切换原轨与模型输出、去掉某一轨或试听调轻后的合奏。公开仓库只提供工具与统计。

## 现有的哼唱原型

**单声部本地实验版已可试用。** Windows 安装 Python 3.12 后双击 [start-studio.cmd](start-studio.cmd)，首次联网安装依赖和 SwiftF0，之后在本机运行双引擎。直接用桌面 Chrome 或 Edge 打开 [studio/index.html](studio/index.html) 可免安装使用 YIN。两种方式均支持录音、估速、节奏建议、编曲与 WAV / MIDI 导出。

点「开始哼唱」录下一段旋律，或点「体验示例」。转成音符后，点击钢琴、木吉他、小提琴、竹笛、萨克斯或合成器，直接听同一段旋律的不同音色。可切换简谱、五线谱和钢琴卷帘，直接导出独奏。添加伴奏是可选步骤。项目只在当前页面保留，刷新前请先导出。

想对比节奏修正，可在项目内点「加载节奏纠错示例」，依次听原声、A 和 B。[双引擎与节拍实测](docs/12-dual-engine.md)

[使用说明](studio/README.md) · [真人哼唱基线](docs/09-humtrans-evaluation.md) · [Agent 与独立编曲需求](docs/10-agent-arrangement.md) · [四种方案实测与时间对齐](docs/11-pitch-comparison.md)

确认旋律后，在编曲助手里试试“吉他换成扫弦”。可以单听新声部、预听合奏，满意后再采用。当前使用本地规则，支持三种伴奏乐器分别改编。建议先用 5 到 10 秒的无伴奏短句。

## 先听一段

[听两种伴奏的对比](docs/examples/arrangement-ab/compare.wav) · [下载多轨 MIDI](docs/examples/arrangement-ab/b.mid) · [分开听电钢琴、吉他、贝斯和鼓](docs/examples/arrangement-ab/README.md)

两版使用相同的 31 个旋律音符。第 5 小节开始，B 版加入鼓组并改变吉他和贝斯的节奏。这个例子用手写音符验证编曲能否保留旋律。

## 哼唱原型的原定方向（暂停迭代）

1. 导入一段单人哼唱，提取音符，让创作者试听、纠错并确认主旋律。
2. 基于确认后的旋律生成伴奏。换伴奏时检查主旋律的音高和起止位置有没有变化。
3. 列出每件乐器，支持独听、静音和调节音量，再导出混音与多轨 MIDI。

第一个待验证的问题是短句转写是否容易修正。跟拍和自由哼唱分开测试，记录错音、漏音和用户需要修改的次数。具体实现与验收条件见[验证计划](docs/05-m0-validation.md)和[接口与验收讨论](docs/06-m0-contracts.md)。

## 本地复现编曲样例

使用 Python 3 和 NumPy，在仓库根目录执行以下命令。

```sh
python -m pip install -r experiments/arrangement/requirements.txt
python experiments/arrangement/demo.py
python -m unittest discover -s tests -v
```

生成文件位于 `build/arrangement/`。测试只依赖 Python 标准库，也可以单独运行。

## 资料导航

- [设计文档与决策记录](docs/README.md) 收录原始规格、用户体验讨论、技术评审和开源选型。
- [Hum to Song 对照实验](docs/examples/hum-to-song/README.md) 展示自动调整音区可能引起的八度变化。
- [后续模块 · 中文填词和歌声合成](docs/08-lyrics-and-voicebanks.md) 保留已完成的短句试验。**试唱为 AI 合成演唱 · 绮萱 · DiffSinger**。[听歌曲和分轨](docs/examples/chinese-lyrics/qixuan/README.md)时，可将仓库下载到本地并用浏览器打开该目录中的 `listen.html`。

仓库不包含声库权重、声码器、编辑器安装包或私人录音。
