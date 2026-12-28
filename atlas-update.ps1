# AtlasOS daily self-update: upgrade managed apps, keep tailscale alive,
# refresh local tooling from the repo. Registered by bootstrap.ps1 as the
# 'AtlasUpdater' scheduled task. No admin required for per-user winget wins.
$ErrorActionPreference = 'Continue'
$dir = Join-Path $env:LOCALAPPDATA 'Atlas'
$log = Join-Path $dir 'update-log.txt'
"=== $(Get-Date -Format o) ===" | Out-File $log -Append -Encoding utf8

# 1. upgrade the app set the bootstrap installed (idempotent, silently skips up-to-date)
$ids = @(
  'Git.Git','GitHub.cli','Microsoft.VisualStudioCode','Mozilla.Thunderbird',
  '7zip.7zip','Google.Chrome','Bitwarden.Bitwarden','Nextcloud.NextcloudDesktop',
  'Notepad++.Notepad++','JohannesMillan.superProductivity'
)
$winget = Get-Command winget -ErrorAction SilentlyContinue
if ($winget) {
  foreach ($id in $ids) {
    try { winget upgrade --id $id -e --silent --accept-package-agreements --accept-source-agreements 2>$null | Out-Null } catch {}
  }
  "winget: $($ids.Count) ids checked" | Out-File $log -Append -Encoding utf8
}

# 2. tailscale: always connected to home nebula - reconnect if dropped
$ts = 'C:\Program Files\Tailscale\tailscale.exe'
if (Test-Path $ts) {
  $st = (& $ts status 2>&1 | Out-String)
  if ($st -notmatch '100\.') {
    & $ts up 2>&1 | Out-Null
    "tailscale: reconnected" | Out-File $log -Append -Encoding utf8
  } else { "tailscale: ok" | Out-File $log -Append -Encoding utf8 }
}

# 3. refresh local tooling from the repo (always latest scripts)
try {
  Invoke-WebRequest 'https://raw.githubusercontent.com/atlasshb/atlas-os/main/bootstrap.ps1' -OutFile (Join-Path $dir 'bootstrap-latest.ps1') -UseBasicParsing
  "bootstrap refreshed" | Out-File $log -Append -Encoding utf8
} catch { "bootstrap refresh failed: $($_.Exception.Message)" | Out-File $log -Append -Encoding utf8 }

"done" | Out-File $log -Append -Encoding utf8
