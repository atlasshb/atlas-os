# Atlas OS — build locally and publish to atlas-01
# Usage: .\build-and-publish.ps1 [-Version "1.0.1"]
param([string]$Version = "")

Set-Location $PSScriptRoot

# Bump version if provided
if ($Version) {
    $pkg = Get-Content package.json | ConvertFrom-Json
    $pkg.version = $Version
    $pkg | ConvertTo-Json -Depth 10 | Set-Content package.json
    Write-Host "Version bumped to $Version"
}

# Install deps
Write-Host "Installing dependencies..."
npm install 2>&1 | Select-Object -Last 3

# Build
Write-Host "Building Windows installer..."
npm run build:win

if ($LASTEXITCODE -ne 0) { Write-Error "Build failed"; exit 1 }

# Find artifacts
$distFiles = Get-ChildItem dist -Filter "*.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$ymlFile   = Get-ChildItem dist -Filter "latest.yml" | Select-Object -First 1

if (!$distFiles) { Write-Error "No .exe found in dist/"; exit 1 }

Write-Host "Built: $($distFiles.Name)"

# Push to atlas-01
Write-Host "Uploading to atlas-01..."
ssh atlas-01 "mkdir -p /var/www/html/downloads"
scp $distFiles.FullName "atlas-01:/var/www/html/downloads/"
if ($ymlFile) { scp $ymlFile.FullName "atlas-01:/var/www/html/downloads/latest.yml" }

# Verify
$check = ssh atlas-01 "curl -so /dev/null -w '%{http_code}' http://localhost/downloads/$($distFiles.Name)"
if ($check -eq "200") {
    Write-Host "✓ Published: http://178.105.85.200/downloads/$($distFiles.Name)"
} else {
    Write-Warning "Upload may have failed (HTTP $check)"
}

# Update download page
ssh atlas-01 @"
cat > /var/www/html/downloads/index.html << 'HTML'
<!DOCTYPE html>
<html><head><meta charset=UTF-8><title>Atlas OS Download</title>
<style>
  body{font-family:-apple-system,sans-serif;background:#0d1117;color:#e6edf3;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
  .card{background:#161b22;border:1px solid #21262d;border-radius:12px;padding:40px;max-width:480px;text-align:center}
  h1{color:#3b82f6;margin-bottom:8px}
  p{color:#8b949e;margin-bottom:24px}
  .btn{display:inline-block;background:#3b82f6;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:6px}
  .btn:hover{background:#1d4ed8}
  .btn.secondary{background:#21262d;color:#e6edf3}
  small{color:#484f58}
</style></head>
<body><div class=card>
  <h1>⚡ Atlas OS</h1>
  <p>Unified operator shell — Atlas Corporation</p>
  <a class=btn href="$($distFiles.Name)">⬇ Download for Windows</a>
  <a class=btn secondary href="http://100.93.16.81/setup/m.html">📱 Web App (Tailnet)</a>
  <br><small>v$((Get-Content package.json | ConvertFrom-Json).version) · Auto-updates via this server</small>
</div></body></html>
HTML
"@

Write-Host "Done. Download page: http://178.105.85.200/downloads/"
