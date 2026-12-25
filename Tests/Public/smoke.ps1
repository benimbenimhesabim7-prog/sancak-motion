$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot/../.."
$p=Start-Process -FilePath './Sancak Motion 7.1.exe' -ArgumentList '--test qa7100' -PassThru -WindowStyle Hidden
if(!$p.WaitForExit(120000)){throw 'Smoke test timed out'}
if($p.ExitCode -ne 0 -or (Get-Content Logs/qa7100.log -Tail 1) -notmatch 'PASS qa7100'){throw 'Smoke test failed'}
Get-Content Logs/qa7100.log -Tail 1
