<#
  Orca Deck - Windows installer
  Installs the plugin into Ulanzi Studio and creates the "Orca" preset linked to Orca.exe.

  Usage (from the repository root, in PowerShell):
    powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1          # copy plugin + install preset
    powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1 -Dev     # junction (live edits) + preset
    powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1 -NoProfile
    powershell -ExecutionPolicy Bypass -File scripts\install-windows.ps1 -Uninstall
#>
param(
  [switch]$Dev,
  [switch]$NoProfile,
  [switch]$Uninstall
)
$ErrorActionPreference = 'Stop'

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$PluginName = 'com.ulanzi.orcadeck.ulanziPlugin'
$PluginSource = Join-Path $RepoRoot "plugin\$PluginName"
$StudioDir = Join-Path $env:APPDATA 'Ulanzi\UlanziDeck'
$PluginsDir = Join-Path $StudioDir 'Plugins'
$PluginDest = Join-Path $PluginsDir $PluginName

function Find-Node {
  $candidates = @(
    "${env:ProgramFiles(x86)}\Ulanzi Studio\nodejs\node.exe",
    "$env:ProgramFiles\Ulanzi Studio\nodejs\node.exe"
  )
  foreach ($c in $candidates) { if ($c -and (Test-Path -LiteralPath $c)) { return $c } }
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  throw 'Node.js not found. Install Ulanzi Studio (it ships Node) or Node.js 18+.'
}

function Remove-PluginDest {
  if (-not (Test-Path -LiteralPath $PluginDest)) { return }
  $item = Get-Item -LiteralPath $PluginDest -Force
  if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { $item.Delete() }
  else { Remove-Item -LiteralPath $PluginDest -Recurse -Force }
}

if (-not (Test-Path -LiteralPath $StudioDir)) {
  throw "Ulanzi Studio data folder not found: $StudioDir. Install and open Ulanzi Studio once first."
}

if ($Uninstall) {
  Remove-PluginDest
  Write-Output "Plugin removed. Delete the 'Orca' preset inside Ulanzi Studio if you no longer need it."
  exit 0
}

New-Item -ItemType Directory -Force -Path $PluginsDir | Out-Null
Remove-PluginDest

if ($Dev) {
  New-Item -ItemType Junction -Path $PluginDest -Target $PluginSource | Out-Null
  Write-Output "Plugin linked (dev): $PluginDest -> $PluginSource"
} else {
  New-Item -ItemType Directory -Force -Path $PluginDest | Out-Null
  Get-ChildItem -LiteralPath $PluginSource -Force | Where-Object { $_.Name -notin @('debug.log') } |
    ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $PluginDest -Recurse -Force }
  $runtime = Join-Path $PluginDest 'libs\bridge-port.js'
  if (Test-Path -LiteralPath $runtime) { Remove-Item -LiteralPath $runtime -Force }
  Write-Output "Plugin installed: $PluginDest"
}

if (-not $NoProfile) {
  $node = Find-Node
  & $node (Join-Path $RepoRoot 'scripts\build-profiles.js') --install
  if ($LASTEXITCODE -ne 0) { throw 'Preset build failed.' }
}

Write-Output ''
Write-Output 'Done. Restart Ulanzi Studio (close it from the tray and open again).'
Write-Output 'The "Orca" preset opens automatically whenever Orca is the focused window.'
