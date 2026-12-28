$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$out = 'C:\Users\Gebruiker\atlas-os\fix-services-result.txt'
if (-not $isAdmin) {
  Write-Host 'Elevating (approve the UAC prompt)...'
  Start-Process powershell -Verb RunAs -Wait -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-Command',"& 'C:\Users\Gebruiker\atlas-os\fix-services.ps1' *> '$out'")
  exit
}

$ErrorActionPreference = 'Continue'
"=== run $(Get-Date -Format o) ===" | Out-File $out -Encoding utf8

function Log($m) { $m | Add-Content $out }

# 1. RustDesk: self-hosted config per atlas-enroll-full standard, then start
$rdCfg = 'C:\Windows\ServiceProfiles\LocalService\AppData\Roaming\RustDesk\config\RustDesk2.toml'
if (-not (Test-Path $rdCfg)) {
  New-Item -ItemType Directory -Force (Split-Path $rdCfg) | Out-Null
  Set-Content -Path $rdCfg -Encoding ascii -Value "[options]`r`ncustom-rendezvous-server = '100.109.245.16'`r`nrelay-server = '100.109.245.16'`r`nkey = 'mcQK3LCzLJgu5hbAqpvqFVfLGb2eLYRreuJr9DqVFAo='`r`n"
  Log 'rustdesk: self-hosted config written'
} else { Log 'rustdesk: config already present' }
Start-Service rustdesk -ErrorAction Continue
Start-Service 'Mesh Agent' -ErrorAction Continue

# 2. DWService: kept as vendor-cloud fallback (independent of Atlas servers)
Set-Service dwagent -StartupType Automatic -ErrorAction Continue
Start-Service dwagent -ErrorAction Continue

Get-Service rustdesk, 'Mesh Agent', dwagent |
  Select-Object Name, Status, StartType |
  Format-Table -AutoSize | Out-String -Width 50 | Log

# 3. ActivityWatch: locate, start, autostart
$aw = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter 'aw-qt.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $aw) { $aw = Get-ChildItem "$env:ProgramFiles\ActivityWatch" -Recurse -Filter 'aw-qt.exe' -ErrorAction SilentlyContinue | Select-Object -First 1 }
if ($aw) {
  Start-Process $aw.FullName
  $run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
  if (-not (Get-ItemProperty $run -Name ActivityWatch -ErrorAction SilentlyContinue)) {
    Set-ItemProperty $run -Name ActivityWatch -Value $aw.FullName
    Log 'activitywatch: autostart entry added'
  }
  Log "activitywatch: started $($aw.FullName)"
} else { Log 'activitywatch: exe not found' }
Log 'done'
