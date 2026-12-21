param([Parameter(Mandatory)][string]$OpenUtauDir)
$ErrorActionPreference = 'Stop'
$dir=(Resolve-Path $OpenUtauDir).Path
$root=$PSScriptRoot
$source = [IO.File]::ReadAllText("$root\qixuan-render.cs")
$tree = [Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText($source)
$refs = [Collections.Generic.List[Microsoft.CodeAnalysis.MetadataReference]]::new()
$lib='System.Private.CoreLib','netstandard','System.Runtime','System.Collections','System.Collections.Concurrent','System.Console','System.Linq','System.IO','System.Threading','System.Threading.Thread','System.Threading.Tasks','System.Text.Encoding.CodePages','System.Runtime.Extensions','OpenUtau.Core','Serilog','Serilog.Sinks.Console','NAudio.Core','YamlDotNet','System.ObjectModel','System.ComponentModel','System.ComponentModel.Primitives'
foreach ($name in $lib) { $refs.Add([Microsoft.CodeAnalysis.MetadataReference]::CreateFromFile("$dir\$name.dll")) }
$opts = [Microsoft.CodeAnalysis.CSharp.CSharpCompilationOptions]::new([Microsoft.CodeAnalysis.OutputKind]::ConsoleApplication)
$compilation = [Microsoft.CodeAnalysis.CSharp.CSharpCompilation]::Create('MusicAgentDemo',[Microsoft.CodeAnalysis.SyntaxTree[]]@($tree),$refs,$opts)
$buffer = [IO.MemoryStream]::new()
$result = $compilation.Emit($buffer)
if (!$result.Success) { $result.Diagnostics | ForEach-Object { $_.ToString() }; throw "Compile failed." }
[IO.File]::WriteAllBytes("$dir\MusicAgentDemo.dll",$buffer.ToArray())
