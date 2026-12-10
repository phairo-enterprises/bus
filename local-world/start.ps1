[CmdletBinding()]
param([switch]$PrepareOnly, [switch]$NoBrowser, [ValidateSet('Auto','Local','Website')][string]$Title='Auto')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$module = Join-Path $root 'spacetimedb'
$bin = Join-Path $PSScriptRoot 'runtime'
$bundle = Join-Path $bin 'world.js'
$standalone = Join-Path $bin 'spacetimedb-standalone.exe'
$node = Join-Path $bin 'node.exe'
if (-not (Test-Path -LiteralPath $node)) { $node = (Get-Command 'node.exe' -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source }
$sourceKey = $null
$stamp = Join-Path $bin 'world.sources'
if (Test-Path -LiteralPath (Join-Path $module 'src')) {
  $sources = @(Get-ChildItem -LiteralPath (Join-Path $module 'src') -Recurse -File)
  $sources += @(Get-Item -LiteralPath (Join-Path $module 'package.json'), (Join-Path $module 'tsconfig.json'))
  $sources += Get-Item -LiteralPath (Join-Path $root 'axiom-gauge/community.mjs'), (Join-Path $root 'axiom-gauge/game-lexicon.js')
  $sources += Get-Item -LiteralPath (Join-Path $root 'axiom-gauge/works-lexicon.js'), (Join-Path $root 'axiom-gauge/works-news.js'), (Join-Path $root 'axiom-gauge/outside-bulletins.js'), (Join-Path $root 'plate/replay-digest.js')
  foreach ($shared in @(
    'actor-inks.js','arcade-court.js','arcade-look.js','arcade-palette.js','chamber-collision.js',
    'dev-spiral-path.js','dev-spiral-strip.js','city-example-layout.js','city-footprint.js','city-steering.js','city-tectonic-entries.js','city-tectonics.js',
    'community-assembly.js','community-drift.js','community-geometry.js','community-plate-names.js','community-workshop-geometry.js','course-depth.js','digital-portals.js',
    'editor-document.js','editor-face-contact.js','editor-mesh.js','gauge-city-roster.js','gravy-run.js','museum-anchors.js',
    'network-tariff.js','newsroom-readers.js','pack-contact.js','plate-materials.js','plate-movement.js',
    'rat-maps.js','restaurant-sections.js','shared-jungle.js','starting-district.js','tectonic-plates.js','tutorial-rooms.js',
    'revive/arena-layout.js','revive/combat.js','revive/round-arena.js','revive/reverse-tag.js',
    'wait-rooms.js','dire-custody.js','textme-records.js','source-receipt.js','workshop-contacts.js','workshop-parts.js','world-coordinates.js','zero-cast.js','zero-jumps.js','zero-maps.js',
    'courtyard-catalog.js','light-revision.js','light-hub-cells.js','light-votes.js','peer-sector.js',
    'room-light-catalog.js','strawman-turn.js','course-cell.js','world-movement.mjs','gear-program.mjs'
  )) {
    $sources += Get-Item -LiteralPath (Join-Path $root "plate/$shared")
  }
  $sourceKey = ($sources | Sort-Object FullName | ForEach-Object {
    $_.FullName.Substring($root.Length) + ' ' + (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash
  }) -join "`n"
}
$sourceChanged = $sourceKey -and (-not (Test-Path -LiteralPath $stamp) -or [IO.File]::ReadAllText($stamp) -ne $sourceKey)
if ($sourceChanged -or -not (Test-Path -LiteralPath $standalone) -or -not (Test-Path -LiteralPath $bundle)) {
  New-Item -ItemType Directory -Path $bin -Force | Out-Null
  $cli = Join-Path $bin 'spacetimedb-cli.exe'
  if (-not (Test-Path -LiteralPath $cli) -or -not (Test-Path -LiteralPath $standalone)) {
    $stage = Join-Path ([System.IO.Path]::GetTempPath()) ('backup-strats-' + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $stage | Out-Null
    $download = Join-Path $stage 'spacetime.zip'
    Write-Host 'Downloading SpacetimeDB 2.14.1 for Windows x64.'
    Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/clockworklabs/SpacetimeDB/releases/download/v2.14.1/spacetime-x86_64-pc-windows-msvc.zip' -OutFile $download
    if ((Get-FileHash -LiteralPath $download -Algorithm SHA256).Hash -ne '71adfafd162c996695c4f28a5cdc7b659de1511b21336bdacc8fd8ca98b6dd47') { throw 'SpacetimeDB archive checksum mismatch.' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($download)
    try {
      foreach ($file in @('spacetimedb-cli.exe','spacetimedb-standalone.exe')) {
        $native = @($archive.Entries | Where-Object { $_.Name -eq $file })
        if ($native.Count -ne 1) { throw "The SpacetimeDB archive has no unique $file." }
        $destination = Join-Path $bin $file
        [IO.Compression.ZipFileExtensions]::ExtractToFile($native[0], $destination+'.new', $true)
        Move-Item -LiteralPath ($destination+'.new') -Destination $destination -Force
      }
    } finally {
      $archive.Dispose()
      Remove-Item -LiteralPath $download
      [IO.Directory]::Delete($stage, $false)
    }
  }
  Push-Location -LiteralPath $module
  try {
    # A previous source launch can leave a lockfile for an older module.
    # Reconcile it with this release's pinned direct dependencies before building.
    & npm.cmd install --ignore-scripts --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'Unable to install the pinned database build dependencies.' }
    & $cli build --module-path $module
    if ($LASTEXITCODE -ne 0) { throw 'SpacetimeDB could not build the world module.' }
    Copy-Item -LiteralPath (Join-Path $module 'dist/bundle.js') -Destination ($bundle+'.new') -Force
    Move-Item -LiteralPath ($bundle+'.new') -Destination $bundle -Force
    if ($sourceKey) { [IO.File]::WriteAllText($stamp, $sourceKey) }
  } finally { Pop-Location }
}
if ($PrepareOnly) { exit 0 }
$params = @((Join-Path $PSScriptRoot 'server.mjs'))
if ($NoBrowser) { $params += '--no-browser' }
if ($Title -eq 'Local') { $params += '--local-title' }
if ($Title -eq 'Website') { $params += '--website-profile' }
& $node @params
exit $LASTEXITCODE
