#Requires -RunAsAdministrator
<#
.SYNOPSIS
  Host Waitlist ETL Tool on IIS bound to this machine's IP and a port.

.EXAMPLE
  .\Setup-IIS-Waitlist.ps1
  .\Setup-IIS-Waitlist.ps1 -Port 8091 -SiteName WaitlistETL -IpAddress 10.242.226.22
#>
param(
  [int] $Port = 8090,
  [string] $SiteName = 'WaitlistETL',
  [string] $IpAddress = '',
  [string] $PhysicalPath = 'C:\apps\WaitlistTool\WaitlistTool\publish\iis',
  [string] $AppPoolName = 'WaitlistETL'
)

$ErrorActionPreference = 'Stop'
$appcmd = "$env:windir\system32\inetsrv\appcmd.exe"

if (-not (Test-Path $PhysicalPath)) {
  throw "Publish folder not found: $PhysicalPath. Run npm run build and refresh publish\iis first."
}

if (-not $IpAddress) {
  $IpAddress = (
    Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -notlike '127.*' -and $_.PrefixOrigin -ne 'WellKnown' } |
    Select-Object -First 1 -ExpandProperty IPAddress
  )
  if (-not $IpAddress) { throw 'No non-loopback IPv4 address found. Pass -IpAddress explicitly.' }
}

# Grant IIS read access to the site folder
icacls $PhysicalPath /grant 'IIS_IUSRS:(OI)(CI)RX' /T /C | Out-Null

& $appcmd list apppool $AppPoolName 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  & $appcmd add apppool /name:$AppPoolName /managedRuntimeVersion:'' /managedPipelineMode:Integrated
  & $appcmd set apppool $AppPoolName /processModel.identityType:ApplicationPoolIdentity
}

& $appcmd list site $SiteName 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) {
  & $appcmd set site $SiteName /physicalPath:$PhysicalPath
  & $appcmd set site $SiteName /bindings:[string]::Format('http/{0}:{1}:', $IpAddress, $Port)
} else {
  & $appcmd add site /name:$SiteName /physicalPath:$PhysicalPath /bindings:http/${IpAddress}:${Port}:
  & $appcmd set app "${SiteName}/" /applicationPool:$AppPoolName
}

# Optional: stop Default Web Site on port 80 if it blocks the same binding (not used here)

$ruleName = "Waitlist ETL IIS TCP $Port"
$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if (-not $existing) {
  New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $Port | Out-Null
}

& $appcmd start site $SiteName

Write-Host ""
Write-Host "Waitlist ETL site is running."
Write-Host "URL: http://${IpAddress}:${Port}/#/instructions"
Write-Host "Path: $PhysicalPath"
Write-Host ""
Write-Host "After code changes: npm run build, then robocopy dist\waitlist-app\browser publish\iis /MIR"