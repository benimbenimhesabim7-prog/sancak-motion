$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$compiler="$env:windir/Microsoft.NET/Framework64/v4.0.30319/csc.exe"
& $compiler /nologo /win32icon:Studio71\app.ico /target:winexe /platform:x64 /codepage:65001 /optimize+ '/out:Sancak Motion 7.1.exe' /r:Microsoft.VisualBasic.dll /r:System.Web.Extensions.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:Runtime\Microsoft.Web.WebView2.Core.dll /r:Runtime\Microsoft.Web.WebView2.WinForms.dll Studio71\Host.cs Studio71\Kimodo.cs Studio71\Worker.cs Studio71\Movie.cs
if($LASTEXITCODE){throw 'Compilation failed'}



