$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$log = 'C:\Users\Gebruiker\atlas-os\compact-result.txt'
if (-not $isAdmin) {
  Write-Host 'Elevating (approve the UAC prompt) - WSL will shut down for a few minutes...'
  Start-Process powershell -Verb RunAs -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','C:\Users\Gebruiker\atlas-os\compact-wsl.ps1')
  exit
}

$vhdx = 'C:\Users\Gebruiker\AppData\Local\wsl\{3c1ec614-fcbf-44d7-ab50-62a87e510fe0}\ext4.vhdx'
"=== compact start $(Get-Date -Format o) ===" | Out-File $log -Encoding utf8
function L($m) { [System.IO.File]::AppendAllText($log, "$m`r`n") }
L ("C: free before: " + [math]::Round((Get-PSDrive C).Free/1GB,2) + " GB")

wsl.exe --shutdown
Start-Sleep 10
L 'WSL shut down'

Select-String -Path $log -Pattern 'x' -Quiet | Out-Null
$dp = "select vdisk file=`"$vhdx`"`r`nattach vdisk readonly`r`ncompact vdisk`r`ndetach vdisk`r`nexit"
$dp | Out-File 'C:\Users\Gebruiker\atlas-os\compact.dp' -Encoding ascii
$d = diskpart /s 'C:\Users\Gebruiker\atlas-os\compact.dp' 2>&1 | Out-String
L $d
L ("C: free after: " + [math]::Round((Get-PSDrive C).Free/1GB,2) + " GB")
L ("vhdx size now: " + [math]::Round((Get-Item $vhdx).Length/1GB,1) + " GB")
L 'done - start WSL from the session, docker auto-starts'
