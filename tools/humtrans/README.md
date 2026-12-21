# 复现 HumTrans 评测

使用 Python 3.8+ 和 Node.js 24 的标准库，无需模型或 API Key。数据来自 Liu 等人的 [HumTrans 固定版本](https://huggingface.co/datasets/dadinghh2/HumTrans/tree/c3c8504280cbdef0f00bb8119f16f034bea2bd9f)，数据集许可为 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)。只在符合该许可的场景中使用。请勿把数据提交进仓库。

1. 在已忽略的 `recordings/humtrans/` 目录放置官方 `train_valid_test_keys.json` 和 `all_midi.zip`。从 `all_wav.zip` 解出 `wav_data_sync_with_midi/` 至同一目录。可只取 TEST 键名对应的 WAV，保留同名文件和目录结构。
2. 从项目根目录运行下列命令。首个命令把固定速度 MIDI 转成以秒计的音符事件，第二个命令逐条执行实际工作台的音高检测与匹配。

```sh
python tools/humtrans/prepare.py recordings/humtrans
node tools/humtrans/evaluate.cjs recordings/humtrans
```

[汇总结果](report.json)按录音统计检索，按音符汇总转写指标。原有工作台使用 `originalHits`，`exact` 等字段是不同容差的一对一最大命中对照，`oracle` 前缀表示使用答案搜索时间偏移的诊断值。字段后缀数字为毫秒。脚本在缺少数据、分割数量不符或格式不支持时停止。它面向本次固定数据格式，不是通用 MIDI 阅读器。

[评测方法、结果解释及限制](../../docs/09-humtrans-evaluation.md)
