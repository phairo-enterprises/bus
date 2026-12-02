[CmdletBinding()]
param([switch]$PrepareOnly, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$module = Join-Path $root 'spacetimedb'
$bin = Join-Path $PSScriptRoot 'runtime'
$bundle = Join-Path $bin 'world.js'
$standalone = Join-Path $bin 'spacetimedb-standalone.exe'
$node = Join-Path $bin 'node.exe'
if (-not (Test-Path -LiteralPath $node)) { $node = (Get-Command 'node.exe' -ErrorAction Stop).Source }
if (-not (Test-Path -LiteralPath $standalone) -or -not (Test-Path -LiteralPath $bundle)) {
  New-Item -ItemType Directory -Path $bin -Force | Out-Null
  $cli = Join-Path $bin 'spacetimedb-cli.exe'
  if (-not (Test-Path -LiteralPath $cli) -or -not (Test-Path -LiteralPath $standalone)) {
    $stage = Join-Path ([System.IO.Path]::GetTempPath()) ('backup-strats-' + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $stage | Out-Null
    $download = Join-Path $stage 'spacetime.zip'
    Write-Host 'Downloading SpacetimeDB 2.14.1 for Windows x64.'
    Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/clockworklabs/SpacetimeDB/releases/download/v2.14.1/spacetime-x86_64-pc-windows-msvc.zip' -OutFile $download
    if ((Get-FileHash -LiteralPath $download -Algorithm SHA256).Hash -ne '71adfafd162c996695c4f28a5cdc7b659de1511b21336bdacc8fd8ca98b6dd47') { throw 'SpacetimeDB archive checksum mismatch.' }
    Expand-Archive -LiteralPath $download -DestinationPath $stage
    foreach ($file in @('spacetimedb-cli.exe','spacetimedb-standalone.exe')) {
      $native = Get-ChildItem -LiteralPath $stage -Filter $file -Recurse -File | Select-Object -First 1
      if (-not $native) { throw "The SpacetimeDB archive is missing $file." }
      Copy-Item -LiteralPath $native.FullName -Destination (Join-Path $bin $file)
    }
    Remove-Item -LiteralPath $download
  }
  Push-Location -LiteralPath $module
  try {
    if (Test-Path -LiteralPath 'package-lock.json') { & npm.cmd ci --ignore-scripts --no-audit --no-fund }
    else { & npm.cmd install --ignore-scripts --no-audit --no-fund }
    if ($LASTEXITCODE -ne 0) { throw 'Unable to install the pinned database build dependencies.' }
    & $cli build --module-path $module
    if ($LASTEXITCODE -ne 0) { throw 'SpacetimeDB could not build the world module.' }
    Copy-Item -LiteralPath (Join-Path $module 'dist/bundle.js') -Destination ($bundle+'.new') -Force
    Move-Item -LiteralPath ($bundle+'.new') -Destination $bundle -Force
  } finally { Pop-Location }
}
if ($PrepareOnly) { exit 0 }
$params = @((Join-Path $PSScriptRoot 'server.mjs'))
if ($NoBrowser) { $params += '--no-browser' }
& $node @params
exit $LASTEXITCODE
