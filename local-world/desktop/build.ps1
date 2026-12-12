[CmdletBinding()]
param([Parameter(Mandatory)][string]$Destination, [string]$SdkPackage)
$ErrorActionPreference = 'Stop'
$target = [IO.Path]::GetFullPath($Destination)
New-Item -ItemType Directory -Force $target | Out-Null
$stage = Join-Path ([IO.Path]::GetTempPath()) ('backupstrats-webview-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    if (-not $SdkPackage) {
        $SdkPackage = Join-Path $stage 'webview.nupkg'
        $version = '1.0.3537.50'
        $package = 'microsoft.web.webview2'
        Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/$package/$version/$package.$version.nupkg" -OutFile $SdkPackage
    }
    if ((Get-FileHash -LiteralPath $SdkPackage).Hash -ne '5EA526BBD728ADDA0DA4D31219267E96460494A427E4894C4E09D9F320F4B9AA') {
        throw 'Unexpected WebView2 SDK archive.'
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead([IO.Path]::GetFullPath($SdkPackage))
    try {
        $licenses = New-Item -ItemType Directory -Force (Join-Path $target 'local-world/licenses')
        foreach ($library in @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll')) {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry("lib/net462/$library"),(Join-Path $target $library),$true)
        }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry('build/native/x64/WebView2Loader.dll'),(Join-Path $target 'WebView2Loader.dll'),$true)
        foreach ($name in @('LICENSE.txt','NOTICE.txt')) {
            [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($name),(Join-Path $licenses.FullName ('WebView2-'+$name)),$true)
        }
    } finally { $zip.Dispose() }
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    $refs = @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll') | ForEach-Object { '/reference:'+(Join-Path $target $_) }
    $exe = Join-Path $target 'World Desktop.exe'
    & $compiler /nologo /target:winexe /platform:x64 /optimize+ "/out:$exe" @refs /reference:System.Windows.Forms.dll /reference:System.Drawing.dll (Join-Path $PSScriptRoot 'Desktop.cs')
    if ($LASTEXITCODE -ne 0) { throw 'Compiling the Windows host failed.' }
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'Benchmark Windows.cmd') -Destination $target -Force
    foreach ($resolution in @('4K','8K')) {
        $launcher = Join-Path $target ("Initiate Immersion " + $resolution + ".cmd")
        $command = 'start "" "%~dp0World Desktop.exe" --' + $resolution.ToLowerInvariant()
        [IO.File]::WriteAllLines($launcher, @('@echo off', $command), [Text.Encoding]::ASCII)
    }
    $scripts = New-Item -ItemType Directory -Force (Join-Path $target 'local-world/desktop')
    foreach ($name in @('server-bridge.mjs','benchmark.js')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination $scripts.FullName -Force
    }
} finally {
    # Only the uniquely created stage and its optional downloaded package are owned here.
    $download = Join-Path $stage 'webview.nupkg'
    if (Test-Path -LiteralPath $download) { [IO.File]::Delete($download) }
    [IO.Directory]::Delete($stage,$false)
}
