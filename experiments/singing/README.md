# 歌声合成试验

后续模块留档。**AI 合成演唱 · 绮萱 · DiffSinger**。[查看试唱文件](../../docs/examples/chinese-lyrics/qixuan/README.md)。

这个命令行工具针对 OpenUtau 0.1.576 的 Windows x64 便携版和本项目的九字短句。它调用该版本的内部接口，要求一个人声片段和完整的音频引用。它不执行哼唱识别。

在可写的便携版目录安装对应声库与声码器，使用带 Roslyn 的 PowerShell 7 和 dotnet，从仓库根目录运行下列命令。将第一行替换为你的便携版路径。构建会在该目录写入 MusicAgentDemo.dll，导出时使用独立的输出目录。

```powershell
$ou = 'C:\OpenUtau'
./experiments/singing/build.ps1 -OpenUtauDir $ou
$project = (Resolve-Path './docs/examples/chinese-lyrics/qixuan/b-legato.ustx').Path
$out = Join-Path (Get-Location) 'build/singing'
Push-Location $ou
try {
    dotnet exec --runtimeconfig OpenUtau.runtimeconfig.json --depsfile OpenUtau.deps.json MusicAgentDemo.dll $project $out
} finally {
    Pop-Location
}
```

请按[声库使用条款](https://github.com/yqzhishen/qixuan-diffsinger/blob/main/terms_of_use/Terms_of_Use.zh-CN.md)保留公开试唱的署名。
