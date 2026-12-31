[CmdletBinding()]
param([string]$Compiler=(Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'))
$ErrorActionPreference='Stop'
if(-not(Test-Path -LiteralPath $Compiler -PathType Leaf)){throw 'Framework compiler unavailable'}
$stage=Join-Path ([IO.Path]::GetTempPath()) ('MAX-native-context-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $exe=Join-Path $stage 'MAX-NativeContextMock.exe'
    $library=Join-Path $stage 'MAX-NativeContextCompileOnly.dll'
    $proof=Split-Path -Parent $PSScriptRoot
    $sources=@((Join-Path $proof 'MAX-adb-typed-tracker-47/AdbSmartSocketFraming.cs'),(Join-Path $proof 'MAX-adb-typed-tracker-47/TypedUsbTracker.cs'),(Join-Path $proof 'MAX-adb-daemon-endpoint-48/DaemonEndpointIdentity.cs'),(Join-Path $PSScriptRoot 'NativeTrackerContext.cs'))
    & $Compiler /nologo /langversion:5 /target:library /platform:x64 /optimize+ "/out:$library" $sources
    if($LASTEXITCODE -ne 0){throw 'Native context compile-only failed'}
    & $Compiler /nologo /langversion:5 /define:MAX_NATIVE_CONTEXT_MOCK /target:exe /platform:x64 /optimize+ "/out:$exe" $sources (Join-Path $PSScriptRoot 'NativeTrackerContextTests.cs')
    if($LASTEXITCODE -ne 0){throw 'Context mock compile failed'}
    & $exe
    if($LASTEXITCODE -ne 0){throw 'Context mock failed'}
} finally {
    foreach($file in @($exe,$library)){if($file -and (Test-Path -LiteralPath $file)){[IO.File]::Delete($file)}}
    [IO.Directory]::Delete($stage,$false)
}
