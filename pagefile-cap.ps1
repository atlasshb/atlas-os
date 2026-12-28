$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$log = 'C:\Users\Gebruiker\atlas-os\pagefile-result.txt'
if (-not $isAdmin) {
  Start-Process powershell -Verb RunAs -Wait -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','C:\Users\Gebruiker\atlas-os\pagefile-cap.ps1')
  exit
}
"=== $(Get-Date -Format o) ===" | Out-File $log -Encoding utf8
$cs = Get-CimInstance Win32_ComputerSystem
if ($cs.AutomaticManagedPagefile) {
  Set-CimInstance -InputObject $cs -Property @{AutomaticManagedPagefile = $false}
  "automatic pagefile disabled" | Out-File $log -Append -Encoding utf8
}
$pf = Get-CimInstance Win32_PageFileSetting -ErrorAction SilentlyContinue
if (-not $pf) {
  New-CimInstance -ClassName Win32_PageFileSetting -Property @{Name = 'C:\pagefile.sys'} | Out-Null
  $pf = Get-CimInstance Win32_PageFileSetting
}
Set-CimInstance -InputObject $pf -Property @{InitialSize = 8192; MaximumSize = 16384}
$free = [math]::Round((Get-PSDrive C).Free/1GB, 2)
"C: pagefile fixed at 8-16 GB (was auto ~29 GB). Frees ~13 GB at next reboot. C: free now: $free GB" | Out-File $log -Append -Encoding utf8
