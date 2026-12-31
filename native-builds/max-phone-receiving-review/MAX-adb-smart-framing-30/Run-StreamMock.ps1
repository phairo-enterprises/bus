[CmdletBinding()]
param([string]$Compiler=(Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'))
$ErrorActionPreference='Stop'
if(-not(Test-Path -LiteralPath $Compiler -PathType Leaf)){throw 'Framework x64 compiler unavailable'}
$stage=Join-Path ([IO.Path]::GetTempPath()) ('MAX-adb-stream-mock-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $exe=Join-Path $stage 'MAX-AdbStreamMock.exe'
    & $Compiler /nologo /langversion:5 /target:exe /platform:x64 /optimize+ "/out:$exe" (Join-Path $PSScriptRoot 'AdbSmartSocketFraming.cs') (Join-Path $PSScriptRoot 'AdbSmartSocketFramingTests.cs')
    if($LASTEXITCODE -ne 0){throw 'Stream mock compile failed'}
    & $exe
    if($LASTEXITCODE -ne 0){throw 'Stream mock failed'}
} finally {
    if(Test-Path -LiteralPath $exe){[IO.File]::Delete($exe)}
    [IO.Directory]::Delete($stage,$false)
}
