$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
$log = 'C:\Users\Gebruiker\atlas-os\hiberfil-result.txt'
if (-not $isAdmin) {
  Start-Process powershell -Verb RunAs -Wait -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File','C:\Users\Gebruiker\atlas-os\hiberfil-off.ps1')
  exit
}
"=== $(Get-Date -Format o) ===" | Out-File $log -Encoding utf8
$before = [math]::Round((Get-PSDrive C).Free/1GB,2)
powercfg /h off 2>&1 | Out-Null
$after = [math]::Round((Get-PSDrive C).Free/1GB,2)
"Hibernation off. C: free before=$before GB, after=$after GB" | Out-File $log -Append -Encoding utf8
