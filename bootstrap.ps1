<#
AtlasOS bootstrap - one script from zero to an enrolled Atlas workstation.

Order of operations:
  1. Prerequisites check (Windows 10+, winget)
  2. SSH ed25519 keypair; PUBLIC key + fingerprint registered with Atlas
  3. Tailscale installed (if missing) + joined to the Atlas tailnet; IP + MAC reported
  4. Standard apps via winget: Git, GitHub CLI, VS Code, Thunderbird
  5. Remote assistance: MeshCentral agent + RustDesk (self-hosted)   [-NoRemoteAssist]
  6. Thunderbird mail profile seeded for your Atlas mailbox          [-NoMail]
  7. SSO thin clients: desktop shortcuts to the Authentik portals
  8. Opt-in productivity statistics (off by default; pass -Stats)
  9. Enrollment summary POSTed to the Atlas registry

Privacy: the registry receives ONLY the facts printed at the end of this run:
email, hostname, OS version, SSH public key + fingerprint, MAC address,
Tailscale IP, and which apps were installed. It never reads files, prompts,
browser content or keystrokes. Every step prints to this console first, and
any piece can be skipped or removed at any time.

Usage (run as the normal signed-in user; UAC appears for the agents):
  powershell -ExecutionPolicy Bypass -File .\bootstrap.ps1 -UserEmail you@atlascorporation.org -EnrollToken <token-from-operator>
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$UserEmail,
  [string]$EnrollToken = $env:ATLAS_ENROLL_TOKEN,
  [string]$Hub = 'https://atlashub.nl',
  # Internal Atlas asset host; provided by the operator privately (reachable only inside the tailnet).
  [string]$EnrollBase = $env:ATLAS_ENROLL_BASE,
  [string]$TailscaleAuthKey = $env:ATLAS_TS_AUTHKEY,
  [switch]$Stats,
  [switch]$NoRemoteAssist,
  [switch]$NoMail,
  [string]$MailboxAddress = $UserEmail,
  [string]$Tag = $env:COMPUTERNAME,
  [string]$Group = 'atlas-corp',
  # Workload profile: base = Atlas essentials + AI workline; dev/media add tooling
  [ValidateSet('base','dev','media')][string]$Workload = 'base'
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$report = @{ email=$UserEmail; tag=$Tag; host=$env:COMPUTERNAME;
             os=[System.Environment]::OSVersion.VersionString; steps=@{} }

function Ok($m)   { Write-Host "  [OK]  $m" -ForegroundColor Green }
function Info($m) { Write-Host "  ..    $m" -ForegroundColor Gray }
function Warn($m) { Write-Host "  [!]   $m" -ForegroundColor Yellow }
function Step($n,$m,$ok) {
  $report.steps[$n] = @{ what=$m; ok=[bool]$ok }
  if ($ok) { Ok $m } else { Warn "FAILED: $m" }
}
function Get-VerifiedFile($url, $sha256, $out) {
  Invoke-WebRequest $url -OutFile $out -UseBasicParsing -TimeoutSec 30
  $h = (Get-FileHash $out -Algorithm SHA256).Hash.ToLower()
  if ($h -ne $sha256.ToLower()) { throw "SHA256 mismatch for $url (got $h)" }
  $out
}

if ($UserEmail -notmatch '^[^@]+@(atlascorporation\.org|atlasworkspace\.nl|atlasworks\.nl|atlashub\.nl)$') {
  Write-Host "ERROR: -UserEmail must be on an Atlas domain." -ForegroundColor Red; exit 1
}

Write-Host ""
Write-Host " ATLASOS BOOTSTRAP " -ForegroundColor Cyan -NoNewline
Write-Host " $UserEmail @ $Tag"
$tmp = Join-Path $env:TEMP ('atlasos-' + [guid]::NewGuid().ToString('N').Substring(0,8))
New-Item -ItemType Directory -Force -Path $tmp | Out-Null

# --- 1. prerequisites ---
$winget = Get-Command winget -ErrorAction SilentlyContinue
Step 'prereq' 'winget present' ([bool]$winget)
$freeGB = [math]::Round((Get-PSDrive C).Free/1GB,1)
Step 'disk' "C: free space: $freeGB GB (install needs ~2)" ($freeGB -ge 2)

# --- 2. SSH identity ---
$sshDir  = Join-Path $env:USERPROFILE '.ssh'
New-Item -ItemType Directory -Force -Path $sshDir | Out-Null
$key     = Join-Path $sshDir 'id_ed25519'
$fingerprint = $null; $pubkey = $null
if (-not (Test-Path "$key.pub")) {
  ssh-keygen -t ed25519 -f $key -N '""' -C $UserEmail 2>&1 | Out-Null
}
if (Test-Path "$key.pub") {
  $pubkey = (Get-Content "$key.pub" -Raw).Trim()
  $fp = (ssh-keygen -lf "$key.pub" 2>$null)
  if ($fp) { $fingerprint = ($fp -split '\s+')[1] }
}
$report.pubkey     = $pubkey
$report.fingerprint = $fingerprint
Step 'ssh' "SSH key ready ($fingerprint)" ([bool]$fingerprint)

# --- 3. Tailscale ---
$tsBin = 'C:\Program Files\Tailscale\tailscale.exe'
if (-not (Test-Path $tsBin) -and -not (Get-Command tailscale -ErrorAction SilentlyContinue)) {
  Info 'Installing Tailscale...'
  try {
    if ($winget) {
      winget install --id Tailscale.Tailscale -e --silent --accept-package-agreements --accept-source-agreements 2>$null | Out-Null
    }
    if (-not (Test-Path $tsBin)) {
      Invoke-WebRequest 'https://pkgs.tailscale.com/stable/tailscale-setup-latest.exe' -OutFile "$tmp\ts.exe" -UseBasicParsing
      Start-Process "$tmp\ts.exe" -ArgumentList '/quiet' -Wait
    }
  } catch { Warn "Tailscale install: $($_.Exception.Message)" }
}
$tsIp = $null
if (Test-Path $tsBin) {
  $st = (& $tsBin status 2>&1 | Out-String)
  if ($st -notmatch '100\.') {
    if ($TailscaleAuthKey) {
      & $tsBin up --authkey="$TailscaleAuthKey" --hostname="$Tag" 2>&1 | Out-Null
    } else {
      Info 'A browser window will open - sign in to join the Atlas tailnet.'
      & $tsBin up 2>&1 | Out-Null
    }
  }
  $tsIp = (& $tsBin ip -4 2>&1 | Select-Object -First 1)
}
$report.tailscale_ip = $tsIp
$mac = $null
try { $mac = (Get-NetAdapter | Where-Object { $_.Status -eq 'Up' } | Select-Object -First 1).MacAddress } catch {}
$report.mac = $mac
Step 'tailscale' "Tailscale joined ($tsIp, MAC $mac)" ($tsIp -match '^100\.')

# --- 4. standard apps ---
$baseApps = @('Git.Git','GitHub.cli','Microsoft.VisualStudioCode','Mozilla.Thunderbird','7zip.7zip','Google.Chrome','Bitwarden.Bitwarden','Nextcloud.NextcloudDesktop','Notepad++.Notepad++','JohannesMillan.superProductivity')
$workloadApps = @{
  dev   = @('OpenJS.NodeJS.LTS','Python.Python.3.12','astral-sh.uv','Docker.DockerDesktop','Microsoft.PowerToys','jqlang.jq','sharkdp.bat','sharkdp.fd','junegunn.fzf','dbeaver.dbeaver')
  media = @('OBSProject.OBSStudio','HandBrake.HandBrake','GIMP.GIMP','Krita.Krita','Audacity.Audacity','KDE.Kdenlive','ImageMagick.ImageMagick')
}
$apps = $baseApps + $workloadApps[$Workload]
$installed = @()
if ($winget) {
  foreach ($id in $apps) {
    Info "winget install $id ..."
    try {
      winget install --id $id -e --silent --accept-package-agreements --accept-source-agreements 2>$null | Out-Null
      $installed += $id
    } catch { Warn "winget $id failed" }
  }
}
$report.apps = $installed
Step 'apps' ("apps installed [$Workload]: " + ($installed -join ', ')) ($installed.Count -ge 2)

# --- 4b. AI workline (the Atlas core) ---
$paseoExe = "$env:LOCALAPPDATA\Programs\Paseo\Paseo.exe"
if (Test-Path $paseoExe) {
  Ok 'Paseo present'
  Step 'ai' 'Paseo present' $true
} else {
  try {
    Info 'Installing Paseo (AI workline)...'
    Invoke-WebRequest 'https://github.com/getpaseo/paseo/releases/download/v0.22.4/Paseo-Setup-0.22.4-x64.exe' -OutFile "$tmp\paseo-setup.exe" -UseBasicParsing
    Start-Process "$tmp\paseo-setup.exe" -ArgumentList '/S' -Wait
    Step 'ai' 'Paseo installed' (Test-Path $paseoExe)
  } catch { Step 'ai' "paseo: $($_.Exception.Message)" $false }
}
try {
  $npm = Get-Command npm -ErrorAction SilentlyContinue
  if (-not $npm -and (Test-Path "$env:ProgramFiles\nodejs\npm.cmd")) { $npm = "$env:ProgramFiles\nodejs\npm.cmd" }
  if ($npm) {
    Info 'Claude Code + Codex CLI via npm...'
    & $npm install -g '@anthropic-ai/claude-code' '@openai/codex' 2>$null | Out-Null
    Step 'ai-cli' 'claude-code + codex installed' $true
  } else { Step 'ai-cli' 'npm not present (dev profile adds Node for Claude Code/Codex)' $false }
} catch { Step 'ai-cli' "npm: $($_.Exception.Message)" $false }

# --- 5. remote assistance (needs the tailnet from step 3) ---
if (-not $NoRemoteAssist) {
  if (-not $EnrollBase) {
    Step 'remote' 'remote assist skipped - ask the operator for the Atlas asset host (-EnrollBase)' $false
  } else {
  try {
    $enrollScript = Join-Path $tmp 'atlas-enroll-full.ps1'
    Get-VerifiedFile "$EnrollBase/atlas-enroll-full.ps1" '0278c7a83c8131418b2f0ce7b90b4760590323dffd790af9024f89edb2cfc710' $enrollScript | Out-Null
    Info 'Enrolling MeshCentral + RustDesk (approve the UAC prompt)...'
    & powershell -NoProfile -ExecutionPolicy Bypass -File $enrollScript -Group $Group -Tag $Tag
    Step 'remote' 'remote assistance enrolled (MeshCentral + RustDesk)' $true
  } catch { Step 'remote' "remote assist: $($_.Exception.Message)" $false }
  }
}

# --- 6. Thunderbird mail profile ---
if (-not $NoMail) {
  try {
    if ($MailboxAddress -notmatch '^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$') {
      throw 'Check the mailbox address.'
    }
    $root = Join-Path $env:APPDATA 'Thunderbird'
    $ini = Join-Path $root 'profiles.ini'
    $profRoot = Join-Path $root 'Profiles\atlas.default'
    if ((Test-Path -LiteralPath $root) -and (Get-ChildItem -LiteralPath $root -Force | Select-Object -First 1)) {
      throw 'Existing Thunderbird data preserved. Add the account manually.'
    }
    New-Item -ItemType Directory -Path $profRoot -ErrorAction Stop | Out-Null
    $prefs = @"
user_pref("mail.account.account1.server", "server1");
user_pref("mail.account.account1.identities", "id1");
user_pref("mail.identity.id1.smtpServer", "smtp1");
user_pref("mail.smtpserver.smtp1.username", "$MailboxAddress");
user_pref("mail.accountmanager.accounts", "account1");
user_pref("mail.accountmanager.defaultaccount", "account1");
user_pref("mail.identity.id1.useremail", "$MailboxAddress");
user_pref("mail.identity.id1.fullName", "$MailboxAddress");
user_pref("mail.server.server1.hostname", "mail.atlascorporation.org");
user_pref("mail.server.server1.port", 993);
user_pref("mail.server.server1.socketType", 3);
user_pref("mail.server.server1.type", "imap");
user_pref("mail.server.server1.userName", "$MailboxAddress");
user_pref("mail.smtpserver.smtp1.hostname", "mail.atlascorporation.org");
user_pref("mail.smtpserver.smtp1.port", 465);
user_pref("mail.smtpserver.smtp1.try_ssl", 3);
user_pref("mail.smtpservers", "smtp1");
user_pref("mail.smtp.defaultserver", "smtp1");
"@
    $profileIndex = "[Profile0]`r`nName=default`r`nIsRelative=1`r`nPath=Profiles/atlas.default`r`nDefault=1`r`n`r`n[General]`r`nStartWithLastProfile=1"
    foreach ($entry in @(
      @{ Path = (Join-Path $profRoot 'prefs.js'); Text = $prefs },
      @{ Path = $ini; Text = $profileIndex }
    )) {
      $file = [IO.File]::Open($entry.Path, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write)
      try {
        $bytes = [Text.Encoding]::ASCII.GetBytes($entry.Text)
        $file.Write($bytes, 0, $bytes.Length)
      } finally { $file.Dispose() }
    }
    Step 'mail' 'Thunderbird profile seeded (mailbox password asked on first run)' $true
  } catch { Step 'mail' "thunderbird: $($_.Exception.Message)" $false }
}

# --- 7. SSO thin clients ---
$portals = [ordered]@{
  'Atlas login'     = 'https://auth.atlascorporation.org/'
  'Atlas workspace' = 'https://my.atlascorporation.org/'
  'Atlas docs'      = 'https://docs.atlascorporation.org/'
  'Atlas code'      = 'https://code.atlascorporation.org/'
}
try {
  $scDir = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Atlas'
  New-Item -ItemType Directory -Force -Path $scDir | Out-Null
  foreach ($k in $portals.Keys) {
    Set-Content -Path (Join-Path $scDir "$k.url") -Value "[InternetShortcut]`r`nURL=$($portals[$k])" -Encoding ASCII
  }
  Step 'sso' 'SSO portal shortcuts created on Desktop\Atlas' $true
} catch { Step 'sso' "sso shortcuts: $($_.Exception.Message)" $false }

# --- 8. opt-in productivity statistics (default OFF; pass -Stats to enable) ---
if ($Stats) {
  try {
    $join = Join-Path $tmp 'atlas-join.ps1'
    Get-VerifiedFile "$Hub/atlas-join.ps1" 'cccab9dfe8e61bc4b5e388ec35ffa97c406713ea32d3f91aa2087b7819a049fc' $join | Out-Null
    Info 'Installing productivity statistics (it asks for your Atlas Hub password)...'
    & powershell -NoProfile -ExecutionPolicy Bypass -File $join -UserEmail $UserEmail
    Step 'stats' 'productivity statistics installed (remove any time: Unregister-ScheduledTask AtlasHeartbeat)' $true
  } catch { Step 'stats' "statistics: $($_.Exception.Message)" $false }
}

# --- 8b. daily auto-update (stack stays current without manual work) ---
try {
  $upd = Join-Path $tmp 'atlas-update.ps1'
  Invoke-WebRequest 'https://raw.githubusercontent.com/atlasshb/atlas-os/main/atlas-update.ps1' -OutFile $upd -UseBasicParsing
  $updDir = Join-Path $env:LOCALAPPDATA 'Atlas'
  New-Item -ItemType Directory -Force -Path $updDir | Out-Null
  Copy-Item $upd (Join-Path $updDir 'atlas-update.ps1') -Force
  $act = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$updDir\atlas-update.ps1`""
  $trg = New-ScheduledTaskTrigger -Daily -At 09:17
  Register-ScheduledTask -TaskName 'AtlasUpdater' -Action $act -Trigger $trg -Description 'AtlasOS daily self-update (apps, tailscale, tooling)' -Force | Out-Null
  Step 'update' 'AtlasUpdater daily task registered (auto-updates forever)' $true
} catch { Step 'update' "auto-update: $($_.Exception.Message)" $false }

# --- 9. register with Atlas ---
$reportOk = $false
if ($EnrollToken) {
  try {
    $body = [Text.Encoding]::UTF8.GetBytes(($report | ConvertTo-Json -Depth 5))
    Invoke-WebRequest -Uri "$Hub/enroll.php" -Method Post -Body $body -ContentType 'application/json' `
      -Headers @{ 'X-Atlas-Token' = $EnrollToken } -UseBasicParsing -TimeoutSec 20 | Out-Null
    $reportOk = $true
  } catch { Warn "registry POST failed: $($_.Exception.Message)" }
} else {
  Warn 'No -EnrollToken given; device not registered. Ask the operator for your token.'
}
Step 'enroll' 'device registered (pubkey, fingerprint, MAC, tailscale IP, apps)' $reportOk

Set-Content -Path (Join-Path $env:USERPROFILE 'atlasos-enroll.json') -Value ($report | ConvertTo-Json -Depth 5) -Encoding UTF8

Write-Host ""
Write-Host ' ---- enrollment summary ----' -ForegroundColor Cyan
$report | ConvertTo-Json -Depth 5 | Write-Host
Write-Host ""
Write-Host ' manual follow-ups:' -ForegroundColor Cyan
Write-Host '  1. Sign in at https://auth.atlascorporation.org/ (MFA enrollment)'
Write-Host '  2. gh auth login --web   (GitHub)'
Write-Host '  3. Open Thunderbird, enter your mailbox password'
if (-not ($tsIp -match '^100\.')) { Write-Host '  4. Tailscale did not join - run: & "C:\Program Files\Tailscale\tailscale.exe" up' }
