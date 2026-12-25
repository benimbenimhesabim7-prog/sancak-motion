$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$meta=(Get-Content Runtime/WebView2.txt).Split(' ')
$zip=Join-Path $env:TEMP 'sm71sdk.zip'
if(!(Test-Path $zip) -or (Get-FileHash $zip).Hash -ne $meta[1]){
 Invoke-WebRequest "$($meta[0])/microsoft.web.webview2.1.0.4402.50.nupkg" -OutFile $zip
}
if((Get-FileHash $zip).Hash -ne $meta[1]){throw 'WebView2 SDK checksum mismatch'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[IO.Compression.ZipFile]::OpenRead($zip)
try{
 foreach($file in 'Core','WinForms'){
  $dll="Microsoft.Web.WebView2.$file.dll"
  [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry("lib/net462/$dll"),"$PWD/Runtime/$dll",$true)
 }
 [IO.Compression.ZipFileExtensions]::ExtractToFile($archive.GetEntry('runtimes/win-x64/native/WebView2Loader.dll'),"$PWD/WebView2Loader.dll",$true)
}finally{$archive.Dispose()}
& ./Tools/compile71.ps1
