$ErrorActionPreference = 'SilentlyContinue'
Write-Host '== drives =='
Get-PSDrive -PSProvider FileSystem | Select-Object Name, @{n='UsedGB';e={[math]::Round($_.Used/1GB,1)}}, @{n='FreeGB';e={[math]::Round($_.Free/1GB,1)}} | Format-Table -AutoSize | Out-String -Width 60 | Write-Host
Write-Host '== WSL distro paths =='
Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss' | ForEach-Object {
  $p = (Get-ItemProperty $_.PSPath).BasePath
  $n = (Get-ItemProperty $_.PSPath).DistributionName
  Write-Host "$n -> $p"
}
Write-Host '== vhdx on all fixed drives (depth-limited) =='
Get-PSDrive -PSProvider FileSystem | Where-Object { $_.Free -ne $null -and $_.Name -ne 'Temp' } | ForEach-Object {
  Get-ChildItem "$($_.Root)" -Filter *.vhdx -ErrorAction SilentlyContinue | Select-Object FullName, @{n='GB';e={[math]::Round($_.Length/1GB,1)}}
  Get-ChildItem "$($_.Root)wsl" -Recurse -Filter *.vhdx -ErrorAction SilentlyContinue -Depth 3 | Select-Object FullName, @{n='GB';e={[math]::Round($_.Length/1GB,1)}}
} | Format-Table -AutoSize | Out-String -Width 130 | Write-Host
Write-Host '== Program Files + Windows =='
foreach ($p in @('C:\Program Files','C:\Program Files (x86)','C:\Windows','C:\ProgramData')) {
  $gb = [math]::Round((Get-ChildItem $p -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum/1GB,1)
  Write-Host "$p : $gb GB"
}
