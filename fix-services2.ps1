$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$log = 'C:\Users\Gebruiker\atlas-os\fix-services2-result.txt'
if (-not $isAdmin) {
  Write-Host 'Elevating (approve the UAC prompt)...'
  Start-Process powershell -Verb RunAs -Wait -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','C:\Users\Gebruiker\atlas-os\fix-services2.ps1')
  exit
}

"=== run $(Get-Date -Format o) ===" | Out-File $log -Encoding utf8
function L($m) { [System.IO.File]::AppendAllText($log, "$m`r`n") }

$rdCfg = 'C:\Windows\ServiceProfiles\LocalService\AppData\Roaming\RustDesk\config\RustDesk2.toml'
if (-not (Test-Path $rdCfg)) {
  New-Item -ItemType Directory -Force (Split-Path $rdCfg) | Out-Null
  Set-Content -Path $rdCfg -Encoding ascii -Value "[options]`r`ncustom-rendezvous-server = '100.109.245.16'`r`nrelay-server = '100.109.245.16'`r`nkey = 'mcQK3LCzLJgu5hbAqpvqFVfLGb2eLYRreuJr9DqVFAo='`r`n"
  L 'rustdesk: self-hosted config written'
} else { L 'rustdesk: config present' }

& sc.exe config rustdesk start= auto | Out-Null
& sc.exe start rustdesk | Out-Null
Start-Sleep 2
L "rustdesk: $((Get-Service rustdesk).Status)"

& sc.exe config 'Mesh Agent' start= auto | Out-Null
& sc.exe start 'Mesh Agent' | Out-Null
Start-Sleep 2
L "mesh: $((Get-Service 'Mesh Agent').Status)"

L "dwagent: $((Get-Service dwagent).Status) / $((Get-Service dwagent).StartType) (retired, stays off)"
L 'done'
