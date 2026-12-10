param([Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
foreach ($folder in @('plate','world','revive','vendor','axiom-gauge','update','games')) {
    Copy-Item -LiteralPath (Join-Path $root $folder) -Destination $Destination -Recurse
}
Get-ChildItem -LiteralPath $root -File | Where-Object {
    $_.Extension -in @('.css','.html','.js','.mjs','.webmanifest','.png','.ico') -or
        $_.Name -eq 'map-stream-manifest.json' -or
        $_.Name -match '^(?:(?:c4d?|c4-trails|i[123])(?:\.(?:SOURCE|NOTICES)\.txt)?|INSTALLERS\.txt|INSTALLER-VARIANTS\.json)$'
} | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $Destination }
