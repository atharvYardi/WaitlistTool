<#
.SYNOPSIS
  Runs Setup-IIS-Waitlist.ps1 in an elevated session (UAC). Use this from a normal PowerShell window.

.EXAMPLE
  .\Setup-IIS-Waitlist-AsAdmin.ps1
  .\Setup-IIS-Waitlist-AsAdmin.ps1 -Port 8090 -IpAddress 10.242.226.22
#>
param(
  [int] $Port = 8090,
  [string] $SiteName = 'WaitlistETL',
  [string] $IpAddress = '',
  [string] $PhysicalPath = 'C:\apps\WaitlistTool\WaitlistTool\publish\iis',
  [string] $AppPoolName = 'WaitlistETL'
)

$scriptPath = Join-Path $PSScriptRoot 'Setup-IIS-Waitlist.ps1'
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
  [Security.Principal.WindowsBuiltInRole]::Administrator
)

$params = @{
  Port         = $Port
  SiteName     = $SiteName
  PhysicalPath = $PhysicalPath
  AppPoolName  = $AppPoolName
}
if ($IpAddress) { $params.IpAddress = $IpAddress }

if ($isAdmin) {
  & $scriptPath @params
  exit $LASTEXITCODE
}

$argList = @(
  '-NoProfile',
  '-ExecutionPolicy', 'Bypass',
  '-File', $scriptPath,
  '-Port', $Port,
  '-SiteName', $SiteName,
  '-PhysicalPath', $PhysicalPath,
  '-AppPoolName', $AppPoolName
)
if ($IpAddress) {
  $argList += @('-IpAddress', $IpAddress)
}

$shell = Get-Command pwsh -ErrorAction SilentlyContinue
if (-not $shell) { $shell = Get-Command powershell.exe }

Write-Host 'Administrator approval is required to configure IIS and firewall.'
Write-Host 'Approve the UAC prompt, then read the output in the elevated window.'

Start-Process -FilePath $shell.Source -Verb RunAs -ArgumentList $argList -Wait