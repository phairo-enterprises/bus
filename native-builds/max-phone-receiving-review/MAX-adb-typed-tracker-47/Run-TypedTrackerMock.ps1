[CmdletBinding()]
param([string]$Compiler=(Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'))
$ErrorActionPreference='Stop'
if(-not(Test-Path -LiteralPath $Compiler -PathType Leaf)){throw 'Framework compiler unavailable'}
$stage=Join-Path ([IO.Path]::GetTempPath()) ('MAX-typed-tracker-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $exe=Join-Path $stage 'MAX-TypedTrackerMock.exe'
    $library=Join-Path $stage 'MAX-TypedTrackerCompileOnly.dll'
    $sources=@('AdbSmartSocketFraming.cs','TypedUsbTracker.cs') | ForEach-Object { Join-Path $PSScriptRoot $_ }
    & $Compiler /nologo /langversion:5 /target:library /platform:x64 /optimize+ "/out:$library" $sources
    if($LASTEXITCODE -ne 0){throw 'Typed tracker compile-only failed'}
    & $Compiler /nologo /langversion:5 /target:exe /platform:x64 /optimize+ "/out:$exe" $sources (Join-Path $PSScriptRoot 'TypedUsbTrackerTests.cs')
    if($LASTEXITCODE -ne 0){throw 'Typed tracker mock compile failed'}
    & $exe
    if($LASTEXITCODE -ne 0){throw 'Typed tracker mock failed'}
} finally {
    foreach($file in @($exe,$library)){if($file -and (Test-Path -LiteralPath $file)){[IO.File]::Delete($file)}}
    [IO.Directory]::Delete($stage,$false)
}
