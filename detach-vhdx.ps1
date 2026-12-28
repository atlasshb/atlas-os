$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$log = 'C:\Users\Gebruiker\atlas-os\detach-result.txt'
if (-not $isAdmin) {
  Start-Process powershell -Verb RunAs -Wait -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','C:\Users\Gebruiker\atlas-os\detach-vhdx.ps1')
  exit
}
$vhdx = 'C:\Users\Gebruiker\AppData\Local\wsl\{3c1ec614-fcbf-44d7-ab50-62a87e510fe0}\ext4.vhdx'
"=== detach $(Get-Date -Format o) ===" | Out-File $log -Encoding utf8
wsl.exe --shutdown 2>&1 | Out-File $log -Append -Encoding utf8
Start-Sleep 8
$dp = "list vdisk`r`nselect vdisk file=`"$vhdx`"`r`ndetach vdisk`r`nlist vdisk`r`nexit"
$dp | Out-File 'C:\Users\Gebruiker\atlas-os\detach.dp' -Encoding ascii
diskpart /s 'C:\Users\Gebruiker\atlas-os\detach.dp' 2>&1 | Out-String | Out-File $log -Append -Encoding utf8
L = $null
"done" | Out-File $log -Append -Encoding utf8
