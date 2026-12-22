# 成曲分轨对照实验

[实验报告](../../docs/14-separation-benchmark.md) · [250 次模型输出的分数](report/scores.csv) · [汇总](report/summary.json) · [配对比较](report/paired.json) · [推理计时](report/speed.json)

使用同一份发布混音，分离程序只读取每首的 `ref/mix.wav`。原始声部用于之后的测量与试听。音频、模型和第三方模型实现均按需下载，不纳入本仓库。

## 本地复现

在仓库根目录运行以下 PowerShell 命令。建议 Python 3.12，预留约 8 GB 磁盘空间。可以先检查 [来源清单和校验值](sources.json)，确认 [MUSDB18](https://sigsep.github.io/datasets/musdb.html) 和 [MedleyDB 样本](https://zenodo.org/records/1438309) 的使用条件适合自己的用途。这份实验仅用于本地研究试听。

```powershell
New-Item -ItemType Directory -Force -Path output/separation-run
Copy-Item -Path tools/separation/* -Destination output/separation-run -Recurse
Set-Location output/separation-run
py -3.12 -m venv env
./env/Scripts/python.exe -m pip install setuptools==75.8.0 wheel==0.45.1
./env/Scripts/python.exe -m pip install --no-build-isolation -r requirements.txt
./env/Scripts/python.exe fetch.py
./env/Scripts/python.exe fetch.py --verify
./env/Scripts/python.exe prepare.py
./env/Scripts/python.exe separate.py
./env/Scripts/python.exe evaluate.py
./env/Scripts/python.exe compare.py
./env/Scripts/python.exe timing.py
./env/Scripts/python.exe pack.py listen
./env/Scripts/python.exe quick.py listen
```

- 下载脚本只取清单指定文件。SCNet 的两个 Python 文件使用上游固定 Git blob。已下载文件须通过 SHA-256 校验。避免将其他来源的模型或代码放入实验目录。
- `prepare.py` 只解码官方样本包的 test 子集。保留原有 44.1 kHz 双声道，按文件名排序编号。分离结果为浮点 WAV。单独重跑可用 `separate.py scnet --start 1 --count 3`。完整报告需要全部 50 首与五套方案。
- `timing.py` 单进程逐模型复测，核对重新生成的每一轨与之前的浮点结果。首次模型加载、音频读写和预热不计入推理时间。
- 双击 `listen/listen.html` 试听，保留同目录的 `index.js` 和 `clips`。只读试听无需启动服务器。每首采用统一衰减并转换成 16 位 FLAC，逐文件解码核对。封装为本地脚本以支持浏览器直接打开。仅打开自己在本机生成的文件。
- `listen/quick` 有几份可直接听的 WAV。45-band 依次播放原曲、SCNet 的人声、鼓、贝斯、其他伴奏。11-vocals 与 25-vocals 按原始人声、SCNet、Demucs 四轨、Demucs 六轨、Spleeter 五轨、Open-Unmix 排列。每段约 6.8 秒，中间留 0.35 秒空隙。

## 可选的吉他对照

在上述目录中接着运行。两首补充曲目的混音由原始录音等增益叠加生成，便于控制目标和剩余声部。它们不进入主评测的统计。

```powershell
./env/Scripts/python.exe fetch.py --extra
./env/Scripts/python.exe extra.py supplement.tar.gz
./env/Scripts/python.exe separate.py --root extra
./env/Scripts/python.exe extra.py
./env/Scripts/python.exe pack.py listen --reuse --extra extra
./env/Scripts/python.exe quick.py listen
```

新增的 A-guitar-comparison 依次播放 A 片段合奏、原吉他分轨、六轨版吉他、用 SCNet 去人声后的伴奏。素材保留原属权利人信息。研究录音、剪辑、模型分离结果和试听页数据留在本机，注意不要把 `output` 内容加入提交。
