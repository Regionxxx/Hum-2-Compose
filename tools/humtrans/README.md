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

## 复现时间对齐与开源模型对照

上文的 report.json 和第 09 篇文档记录旧版。当前版本对照见[第 11 篇](../../docs/11-pitch-comparison.md)。工作台运行本身不依赖 Python 或权重。

在仓库根目录打开 PowerShell 7。在本地独立 Python 3.12 环境准备依赖，确保已按上文准备 TEST，同时将抽中的 VALID 音频按键名放入同一 WAV 目录。也可以先生成 valid.json，再按键提取。下载地址与 SHA-256 在 [models.json](models.json)，运行前请检查相应项目的使用条款。

```powershell
python -m pip install numpy==2.3.5 scipy==1.15.3 onnxruntime==1.22.1
python tools/humtrans/prepare.py recordings/humtrans
python tools/humtrans/prepare.py recordings/humtrans --valid
$models = Get-Content tools/humtrans/models.json -Raw | ConvertFrom-Json
git show b233014:studio/pitch.js | Set-Content recordings/humtrans/baseline.cjs -Encoding utf8
Set-Location recordings/humtrans
$tools = "../../tools/humtrans"
$wav = "wav_data_sync_with_midi"
$thresholds = @{swift=0.7; crepe=0.5; basic=0.45}
$grid = @{swift=@(.5,.7,.85,.9,.95); crepe=@(.3,.5,.65,.8,.9); basic=@(.15,.25,.35,.45,.55)}
foreach ($m in $thresholds.Keys) {
    Invoke-WebRequest $models.$m.url -OutFile "$m.onnx"
    if ((Get-FileHash "$m.onnx").Hash -ne $models.$m.sha256) { throw "Hash mismatch" }
    python "$tools/infer.py" $m valid.json $wav "$m-v.jsonl"
    $values = $grid[$m]
    node "$tools/compare.cjs" valid.json "$m-v.jsonl" @values
    python "$tools/infer.py" $m scores.json $wav "$m-t.jsonl"
    node "$tools/compare.cjs" scores.json "$m-t.jsonl" $thresholds[$m]
}
foreach ($set in @("valid.json","scores.json")) {
    node "$tools/compare.cjs" $set $wav yin baseline.cjs
    node "$tools/compare.cjs" $set $wav yin
}
```

多阈值运行只计算逐音指标。按 VALID 的 relative100 选每个模型最高分阈值，TEST 只运行一次选定值。脚本按录音键核对重复和缺失。seconds 是本机累计计时，排除读取、模型加载和检索，受并发负载影响。不要用它推算浏览器响应时间。所有中间产物留在已忽略的 recordings 目录。
