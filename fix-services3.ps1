$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$log = 'C:\Users\Gebruiker\atlas-os\fix-services3-result.txt'
if (-not $isAdmin) {
  Write-Host 'Elevating (approve the UAC prompt)...'
  Start-Process powershell -Verb RunAs -Wait -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','C:\Users\Gebruiker\atlas-os\fix-services3.ps1')
  exit
}

"=== run $(Get-Date -Format o) ===" | Out-File $log -Encoding utf8
function L($m) { [System.IO.File]::AppendAllText($log, "$m`r`n") }

# DWService = fallback remote access on vendor cloud (independent of Atlas infra)
& sc.exe config dwagent start= delayed-auto | Out-Null
& sc.exe start dwagent | Out-Null
Start-Sleep 3
L "dwagent: $((Get-Service dwagent).Status) / $((Get-Service dwagent).StartType) (fallback, restored)"

# sanity: the primary remote-assist lines must stay up
L "rustdesk: $((Get-Service rustdesk).Status)"
L "mesh: $((Get-Service 'Mesh Agent').Status)"
L 'done'
