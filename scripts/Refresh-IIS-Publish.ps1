# Copy latest production build into the IIS publish folder (no admin required).
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'dist\waitlist-app\browser'
$dest = Join-Path $root 'publish\iis'

if (-not (Test-Path (Join-Path $src 'index.html'))) {
  throw "Missing build output. From $root run: npm run build"
}

New-Item -ItemType Directory -Force -Path $dest | Out-Null
robocopy $src $dest /MIR /XF web.config /NFL /NDL /NJH /NJS | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed with exit code $LASTEXITCODE" }

Write-Host "Published to $dest (web.config preserved). Restart IIS site if needed."