[CmdletBinding()]
param([Parameter(Mandatory)][string]$Archive, [string]$WebViewSdkPackage, [string]$LightingPythonRoot=$env:MAX_LIGHTING_RUNTIME)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
& node (Join-Path $root 'tools/build-map-stream.mjs') --check
if ($LASTEXITCODE -ne 0) { throw 'Regenerate the browser release before packaging the desktop build.' }
& (Join-Path $PSScriptRoot 'start.ps1') -PrepareOnly
if ($LASTEXITCODE -ne 0) { throw 'Preparing the matching local world module failed.' }
$bundle = Join-Path ([System.IO.Path]::GetTempPath()) ('backup-strats-package-' + [guid]::NewGuid())
$local = Join-Path $bundle 'local-world'
$runtime = Join-Path $local 'runtime'
$licenses = Join-Path $local 'licenses'
New-Item -ItemType Directory -Path $runtime, $licenses | Out-Null

try {
& (Join-Path $PSScriptRoot 'copy-public.ps1') -Destination $bundle
Copy-Item -LiteralPath (Join-Path $root 'Play-Local-World.cmd') -Destination $bundle
& (Join-Path $PSScriptRoot 'desktop/build.ps1') -Destination $bundle -SdkPackage $WebViewSdkPackage
& (Join-Path $PSScriptRoot 'lighting/stage.ps1') -Destination (Join-Path $runtime 'lighting-python') -PythonRoot $LightingPythonRoot
New-Item -ItemType Directory -Path (Join-Path $local 'lighting') -Force | Out-Null
foreach($file in @('bake.py','bake.slang')) {Copy-Item -LiteralPath (Join-Path $PSScriptRoot "lighting/$file") -Destination (Join-Path $local 'lighting')}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'cards') -Destination $local -Recurse
foreach ($file in @('start.ps1','server.mjs','actor-light.mjs','demo-api.mjs','guest-forward.mjs','hollow-soul-library.mjs','guest-authority.mjs','guest-journal.mjs','tinwater-journal.mjs','preserve-journal.mjs')) {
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
} finally {
  $stage = (Resolve-Path -LiteralPath $bundle).Path
  $temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)
  if ([IO.Path]::GetDirectoryName($stage) -eq $temp -and [IO.Path]::GetFileName($stage) -match '^backup-strats-package-[a-f0-9-]{36}$') {
    Remove-Item -LiteralPath $stage -Recurse -Force
  }
}
