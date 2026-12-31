[CmdletBinding()]
param([string]$Compiler=(Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'))
$ErrorActionPreference='Stop'
if(-not(Test-Path -LiteralPath $Compiler -PathType Leaf)){throw 'Framework x64 compiler unavailable'}
$stage=Join-Path ([IO.Path]::GetTempPath()) ('MAX-adb-sync-mock-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $exe=Join-Path $stage 'MAX-AdbSyncMock.exe'
    $library=Join-Path $stage 'MAX-AdbSyncCompileOnly.dll'
    $source=Join-Path $PSScriptRoot 'AdbSyncUploadFraming.cs'
    $tests=Join-Path $PSScriptRoot 'AdbSyncUploadFramingTests.cs'
    & $Compiler /nologo /langversion:5 /target:library /platform:x64 /optimize+ "/out:$library" $source
    if($LASTEXITCODE -ne 0){throw 'Ordinary proof source compile failed'}
    & $Compiler /nologo /langversion:5 /define:MAX_SYNC_MOCK /target:exe /platform:x64 /optimize+ "/out:$exe" $source $tests
    if($LASTEXITCODE -ne 0){throw 'Sync mock compile failed'}
    & $exe
    if($LASTEXITCODE -ne 0){throw 'Sync mock failed'}
} finally {
    foreach($file in @($exe,$library)){if($file -and (Test-Path -LiteralPath $file)){[IO.File]::Delete($file)}}
    [IO.Directory]::Delete($stage,$false)
}
