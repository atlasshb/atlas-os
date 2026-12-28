$ErrorActionPreference = 'SilentlyContinue'
Write-Host '== vhdx files =='
Get-ChildItem 'C:\Users\Gebruiker\AppData\Local\Packages','C:\Users\Gebruiker\AppData\Local\Docker' -Recurse -Filter *.vhdx |
  Select-Object @{n='GB';e={[math]::Round($_.Length/1GB,1)}}, FullName |
  Sort-Object GB -Descending | Format-Table -AutoSize | Out-String -Width 130 | Write-Host
Write-Host '== system files =='
Get-Item 'C:\pagefile.sys','C:\hiberfil.sys','C:\swapfile.sys' -Force |
  Select-Object Name, @{n='GB';e={[math]::Round($_.Length/1GB,1)}} |
  Format-Table -AutoSize | Out-String -Width 60 | Write-Host
Write-Host '== top user dirs =='
foreach ($d in @('Downloads','Documents','Videos','Pictures','Desktop','Music')) {
  $p = "C:\Users\Gebruiker\$d"
  if (Test-Path $p) {
    $gb = [math]::Round((Get-ChildItem $p -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum/1GB,1)
    Write-Host "$d : $gb GB"
  }
}
$adb = 'C:\Users\Gebruiker\AppData\Local'
foreach ($d in @('Docker','Packages','Temp','npm-cache','pip','Programs')) {
  $p = Join-Path $adb $d
  if (Test-Path $p) {
    $gb = [math]::Round((Get-ChildItem $p -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum/1GB,1)
    Write-Host "AppData\Local\$d : $gb GB"
  }
}
