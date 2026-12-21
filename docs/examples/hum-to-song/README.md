# 用 B 版主旋律复核 Hum to Song

**日期** 2026-12-20　**范围** 本地模块级试验，输入一段已确认的 MIDI 旋律。完整应用、音频识别、合成音色与听感均未评测。

目的很具体。用户只想换伴奏时，软件会不会顺带改变他已经确认的音高？

## 先对照两份文件

[Dance 默认版](dance-default.mid) 和 [Dance 锁定旋律版](dance-locked.mid) 的和弦、贝斯、鼓组以及指挥轨逐轨字节相同。默认版的主旋律比输入高一个八度，锁定版和输入同高。建议在同一个 MIDI 播放器中切换，或在多轨软件里只听名为 Melody 的轨道。

另外两份是 [Ballad](ballad-default.mid) 和 [Lo-fi](lofi-default.mid)。这两种风格在本例中未移调，锁定前后文件逐字节相同，所以每种只保留一份。

| 配法 | 主旋律音符数 | 和声 / 贝斯 / 鼓事件数（发声） | 默认音高变化 | 锁定后变化 |
| --- | ---: | ---: | --- | --- |
| Ballad | 31 | 64 / 9 / 64 | 无 | 无 |
| Lo-fi | 31 | 64 / 16 / 104 | 无 | 无 |
| Dance | 31 | 27 / 32 / 144 | 31 个均 +12 半音 | 无 |

六次导出均有一条指挥轨与四条发声轨。三种配法的主旋律起止 tick、力度均与输入一致。这里锁定的是音符，主奏音色仍跟随风格。对比对象只包括原始确认旋律与各输出的主旋律。三种配法之间的伴奏本就不同。

## 怎样复现

1. **固定版本。** 取 [link-projects-x/hum-to-song 对应提交](https://github.com/link-projects-x/hum-to-song/tree/4945d453d75d85a33055daf4833cbe84d7a2eb5c)。上游 [MIT 许可](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/LICENSE) 和 [第三方材料清单](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/NOTICE) 分列。这里保留输入链接和生成的 MIDI，没有把上游源码、音源或模型放入项目。
2. **取输入。** 从 [B 版 MIDI](../arrangement-ab/b.mid) 的第 1 个 MIDI 通道读取 31 对起止事件，按原始时间排序。保留音高、力度，起点和时长以 tick 除以 480 换成四分音符拍数。速度 96 BPM，4/4，8 小节。音高范围 61 至 74，中位数 66。原有伴奏不作为输入。
3. **跑上游模块。** 本次用 Node.js 24.15.0 单独运行 9 个纯计算模块。移除仅用于类型的导入，调整本地模块路径和扩展名，保留算法。涉及 `src/constants/styles`、`src/lib/music/{meter,pitch,key,chords}`、`src/lib/arrange/{voicing,styles}`、`src/lib/midi/{write,song}`。没有安装或启动上游 Web 应用。
4. **固定和声。** 用 [detectKey](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/music/key.ts) 推得 D 大调，[harmonize](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/music/chords.ts#L154) 返回 8 个候选。三种配法统一选第一套，按时间顺序为 `D → A → A → D → Bm → A → G → A → D`，相邻相同符号表示两个时段。该和声由上游重新计算，与最初小样的和声无须相同。
5. **每种配法运行两次导出。** [arrange](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/arrange/styles.ts#L144-L165) 取自动主奏，默认组直接交给 [songMidi](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/midi/song.ts#L52-L58)。实验组只将编曲结果中的主旋律事件列表换回输入，再导出。对两组使用相同的标题 `B fixture`。
6. **独立读回。** 用 Python 标准库读取 MIDI 的事件增量并累加为绝对 tick。逐项比较通道、事件类型、起止时间、音高和力度。另按 MIDI 轨道块对照两组，确认除主旋律外没有其他变化。

## 为什么 Dance 会变高

[配器设置](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/constants/styles.ts#L21-L69) 中，Dance 自动选用拨弦音色，目标音区中心为 72。与本例中位音高 66 相差 6 个半音。[八度调整函数](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/arrange/styles.ts#L26-L31) 将这个差距按整八度四舍五入，故上移 12 个半音。另两档中心为 69 和 67，均未触发移调。这是上游有意设计的音区适配，其 [测试](https://github.com/link-projects-x/hum-to-song/blob/4945d453d75d85a33055daf4833cbe84d7a2eb5c/src/lib/arrange/styles.test.ts#L81-L85) 也检查了整体移八度。

**限制**　本例绕过转写、吸附、量化和调式切换。对任意录音和音域没有保证。锁定时应让播放器和导出共用同一份确认音符。若确认旋律超出所选音色的可用范围，提示更换音色或显式同意移调。

[返回 GitHub 选型记录](../../07-open-source-evaluation.md) · [回到项目目录](../../README.md)
