# 同一旋律换两套中文歌词

**先听成品**　[哈基米与晚风分轨试听](qixuan/listen.html) · [四份混音、独唱与已绑定绮萱的工程](qixuan/README.md)。AI 合成演唱 · 绮萱 · DiffSinger。

**用途**　用已经确定的乐谱测试中文歌声合成，暂时跳过歌曲分离和旋律识别。本目录的两个原始工程保留为空歌手模板，三个 WAV 均为乐器声。已合成的版本单独保存在 qixuan 子目录。

## 对照内容

| 工程 | 第一句 | 第二句 |
| --- | --- | --- |
| [A · 原创填词](a-original.ustx) | 晚　风　轻　轻 | 陪　我　唱　首　歌 |
| [B · 趣味改词](b-remix.ustx) | 哈　基　米　呀 | 菲　比　啾　比　呀 |
| 旋律 | F♯4　A4　B4　D5 | C♯5　B4　A4　F♯4　E4 |

[听伴奏和参考旋律](reference.wav) · [只听伴奏](backing.wav) · [只听电钢琴导唱](guide.wav)

素材来自 [B 版原创演示](../arrangement-ab/README.md)。取原片 7.5 至 15 秒，首尾做短淡入淡出，结尾另留 0.5 秒静音。原第 4 小节用作引子，原第 5、6 小节各唱一句。两个文件均为 96 BPM、4/4 拍。按每四分音符 480 tick，演唱从工程第 1920 tick 即 2.5 秒开始。

两版都用一音一字，以减少第一次对照的变量。“呀”是本例为了凑齐九个音主动加的字。产品中不应擅自给用户的歌词加字。下一轮可改为“哈基米｜菲比啾比”，将两句末字分别跨两个音延长，对比是否更顺口。

## 使用原始模板自行试唱

1. 在 [OpenUtau](https://github.com/openutau/OpenUtau/releases) 中装好可用的中文 DiffSinger 声库及配套声码器。候选 [绮萱 v2.7.0](https://github.com/yqzhishen/qixuan-diffsinger/releases/tag/v2.7.0) 发布页指定了社区声码器版本。请按选用版本的说明与[声库使用条款](https://github.com/yqzhishen/qixuan-diffsinger/blob/main/terms_of_use/Terms_of_Use.zh-CN.md)处理。
2. 将两个工程与 WAV 放在同一目录，分别打开。第一轨没有绑定特定电脑上的歌手 ID，需要选同一名歌手和中文音素器。绮萱的[多语言说明](https://github.com/yqzhishen/qixuan-diffsinger/blob/main/multilingual_usage_guidance/Multilingual_Usage_Guidance.zh-CN.md)建议汉语轨使用 DIFFS-ZH，可输入汉字或拼音。
3. 第二轨是吉他、贝斯、鼓组混成的伴奏。第三轨是默认静音的电钢琴导唱。第一次只听人声，第二次加回伴奏，必要时再打开导唱核对音高。人声没响时先检查声库、音素器、渲染器与声码器，避免把导唱当成人声。
4. 记录“菲、比、啾”是否能听清，最后两字是否挤在一起，以及长音是否自然。两版必须使用同一声库和配平，比较完歌词再换歌手。

## 已核对与未验证

依据 OpenUtau 的 [USTX 加载逻辑](https://github.com/openutau/OpenUtau/blob/cea842e339524dc9ecd6de44585d6645b51f39a6/OpenUtau.Core/Format/USTx.cs) 和 [音符结构](https://github.com/openutau/OpenUtau/blob/cea842e339524dc9ecd6de44585d6645b51f39a6/OpenUtau.Core/Ustx/UNote.cs) 构造样例。已用独立 YAML 解析器读回工程，检查音频引用、音高与起止 tick。删除歌词字段后两份数据一致。2026-12-21 已经用 OpenUtau.Core 加载绑定绮萱的工程副本、导出并试听两套中文人声。分轨取自生成时保留的声部，不构成 AI 分离效果测试。

[返回设计讨论](../../08-lyrics-and-voicebanks.md) · [返回项目目录](../../README.md)
