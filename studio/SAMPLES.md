# 主旋律音色与校音

`samples.js` 随工作台离线加载。按实测音高就近选取样本，按目标音与采样音之差调整读出速率。演奏倍速独立决定事件起止时间，不改变这个读出速率。竹笛与合成器使用本地合成。伴奏仍使用原来的合成器。

## 来源与修改

- 钢琴和次中音萨克斯来自 Versilian Studios 的 [VCSL](https://github.com/sgossner/VCSL/tree/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。使用 Kawai Grand Piano Sustains v3 与 Brett Tenor Non-Vibrato vl2，分别取 11、9 个单音。
- 小提琴来自 Versilian Studios 的 [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e/Strings/Solo%20Violin/Arco%20Vib)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。取 Solo Violin Arco Vib p 的 C4、E4、G4、C5、E5、G5、C6。
- 木吉他取自 Nicholaus P. Brosowsky 的 [Tonejs-Instruments · guitar-acoustic](https://github.com/nbrosowsky/tonejs-instruments/tree/master/samples/guitar-acoustic)，[样本许可](https://github.com/nbrosowsky/tonejs-instruments/blob/master/LICENSE.md)为 [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。[来源清单](https://github.com/nbrosowsky/tonejs-instruments/blob/master/sample-source-info.txt)指向 Lawrence Fritts、University of Iowa [Musical Instrument Samples](https://theremin.music.uiowa.edu/mis.html)。取 E2、G2、C3、E3、G3、C4、E4、G4、B4。再分发相关素材请保留署名、许可及修改说明。

所有选用单音均转为 22.05 kHz 单声道，裁掉前导空白、截取约 2.3 秒、调整电平、测量音高、以 8 位对数 PCM 编码。小提琴另裁剪慢起音并平滑响度。长音使用循环交叉淡化和释放包络。超出常用音域的移调、极短的音及持续长音可能产生不自然的音色。

## 音高验证

从仓库根目录运行 `python tools/measure_tuning.py`，需要 Node.js 与 NumPy。每种音色测 C3 至 C6 的 37 个单音，每音 1 秒。取 120–880 毫秒加 Hann 窗，按 A4 = 440 Hz 的十二平均律，在前五个目标谐波附近 ±2.3% 内查找频谱峰，抛物线插值后以幅度的 1.5 次方加权估计偏差。100 音分为一个半音。

| 音色 | 旧版 A4（Hz） | 本版 A4（Hz） | 本版绝对偏差中位数（音分） | 最大绝对偏差（音分） |
| --- | ---: | ---: | ---: | ---: |
| 钢琴 | 439.98 | 440.05 | 0.10 | 0.89 |
| 木吉他 | 440.19 | 439.96 | 0.22 | 1.15 |
| 小提琴 | 440.10 | 440.24 | 0.21 | 2.87 |
| 竹笛 | 440.00 | 440.00 | 0.02 | 0.20 |
| 萨克斯 | 440.00 | 439.99 | 0.02 | 0.08 |
| 合成器 | 439.99 | 439.99 | 0.17 | 1.55 |

旧版采用提交 `adcbe96`。这是对已知音符的局部频谱检查，只观察目标附近的调音偏差，不能独立排除错八度、错误音符或判断音色是否逼真。实录音色的起音、颤音、泛音强度随时间变化。哼唱识别还可能在转成音符时发生偏差，应与原声比较。
