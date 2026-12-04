[CmdletBinding()]
param([Parameter(Mandatory)][string]$Archive)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$bundle = Join-Path ([System.IO.Path]::GetTempPath()) ('backup-strats-package-' + [guid]::NewGuid())
$local = Join-Path $bundle 'local-world'
$runtime = Join-Path $local 'runtime'
$licenses = Join-Path $local 'licenses'
New-Item -ItemType Directory -Path $runtime, $licenses | Out-Null

foreach ($folder in @('plate','world','revive','vendor','axiom-gauge')) {
  Copy-Item -LiteralPath (Join-Path $root $folder) -Destination $bundle -Recurse
}
Get-ChildItem -LiteralPath $root -File | Where-Object {
  $_.Extension -in @('.css','.html','.js','.mjs','.webmanifest','.png','.ico') -or
    $_.Name -eq 'map-stream-manifest.json' -or
    $_.Name -match '^(?:(?:c4d?|i[123])(?:\.(?:SOURCE|NOTICES)\.txt)?|INSTALLERS\.txt|INSTALLER-VARIANTS\.json)$'
} | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $bundle }
Copy-Item -LiteralPath (Join-Path $root 'Play-Local-World.cmd') -Destination $bundle
Copy-Item -LiteralPath (Join-Path $root 'Play with Frankenstein GPT.cmd') -Destination $bundle
New-Item -ItemType Directory -Path (Join-Path $bundle 'docs') | Out-Null
Copy-Item -LiteralPath (Join-Path $root 'docs/frankenstein-arena.md') -Destination (Join-Path $bundle 'docs')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'cards') -Destination $local -Recurse
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'fgpt') -Destination $local -Recurse
foreach ($file in @('start.ps1','server.mjs','demo-api.mjs','guest-forward.mjs','hollow-soul-library.mjs','guest-authority.mjs')) {
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $local
}
foreach ($file in @('spacetimedb-standalone.exe','world.js')) {
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot "runtime/$file") -Destination $runtime
}

$node = (Get-Command 'node.exe' -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source
if ((& $node -p 'process.arch') -ne 'x64') { throw 'The Windows game needs the x64 Node.js runtime.' }
Copy-Item -LiteralPath $node -Destination (Join-Path $runtime 'node.exe')
$nodeLicense = Join-Path (Split-Path -Parent $node) 'LICENSE'
if (Test-Path -LiteralPath $nodeLicense -PathType Leaf) {
  Copy-Item -LiteralPath $nodeLicense -Destination (Join-Path $licenses 'Node-LICENSE.txt')
} else {
  $version = & $node -p 'process.version'
  Invoke-WebRequest -UseBasicParsing -Uri "https://raw.githubusercontent.com/nodejs/node/$version/LICENSE" -OutFile (Join-Path $licenses 'Node-LICENSE.txt')
}
$dbLicense = Join-Path $licenses 'SpacetimeDB-LICENSE.txt'
Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/clockworklabs/SpacetimeDB/v2.14.1/LICENSE.txt' -OutFile $dbLicense
if ((& git hash-object --no-filters -- $dbLicense) -ne '2e74e5c7f0f90f0e2174bd6c5370913ee5ed43c3') {
  throw 'The SpacetimeDB license did not match release 2.14.1.'
}
Copy-Item -LiteralPath (Join-Path $root 'spacetimedb/src/vendor/whatwg-url/LICENSE.txt') -Destination (Join-Path $licenses 'whatwg-url-LICENSE.txt')
$moduleRoot = Join-Path $root 'spacetimedb'
$dependencies = @(& npm.cmd ls --prefix $moduleRoot --omit=dev --parseable --all)
if ($LASTEXITCODE -ne 0) { throw 'Could not enumerate the database runtime dependencies.' }
foreach ($dependency in $dependencies) {
  $metadata = Join-Path $dependency 'package.json'
  if ($dependency -eq $moduleRoot -or -not (Test-Path -LiteralPath $metadata -PathType Leaf)) { continue }
  $package = Get-Content -LiteralPath $metadata -Raw | ConvertFrom-Json
  $prefix = $package.name.Replace('/','_') + '-' + $package.version
  Get-ChildItem -LiteralPath $dependency -File | Where-Object { $_.Name -match '^(?:LICENSE|LICENCE|NOTICE|COPYING)(?:$|[.-])' } |
    ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $licenses ($prefix+'-'+$_.Name)) }
}

$destination = [IO.Path]::GetFullPath($Archive)
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($bundle, $destination)
Write-Host "Created $destination"
