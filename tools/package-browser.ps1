[CmdletBinding()]
param([Parameter(Mandatory)][string]$Archive)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$stage = New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ('world-browser-' + [guid]::NewGuid()))
try {
    & (Join-Path $root 'local-world/copy-public.ps1') -Destination $stage.FullName
    foreach ($entry in @('browser-preview.mjs','Preview Browser.cmd')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $entry) -Destination $stage.FullName
    }
    $manifest = Get-Content (Join-Path $root 'map-stream-manifest.json') -Raw | ConvertFrom-Json
    foreach ($property in $manifest.files.PSObject.Properties) {
        $name = $property.Name.TrimStart('/')
        $target = Join-Path $stage.FullName $name
        if (Test-Path -LiteralPath $target) { continue }
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
        Copy-Item -LiteralPath (Join-Path $root $name) -Destination $target
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory($stage.FullName,[IO.Path]::GetFullPath($Archive))
} finally {
    $path = (Resolve-Path -LiteralPath $stage.FullName).Path
    if ([IO.Path]::GetDirectoryName($path) -eq [IO.Path]::GetTempPath().TrimEnd('\') -and
        [IO.Path]::GetFileName($path) -match '^world-browser-[a-f0-9-]{36}$') {
        Remove-Item -LiteralPath $path -Recurse -Force
    }
}
