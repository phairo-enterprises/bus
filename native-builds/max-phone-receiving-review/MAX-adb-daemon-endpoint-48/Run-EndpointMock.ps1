[CmdletBinding()]
param([string]$Compiler=(Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'))
$ErrorActionPreference='Stop'
if(-not(Test-Path -LiteralPath $Compiler -PathType Leaf)){throw 'Framework compiler unavailable'}
$stage=Join-Path ([IO.Path]::GetTempPath()) ('MAX-endpoint-owner-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $exe=Join-Path $stage 'MAX-EndpointMock.exe'
    $library=Join-Path $stage 'MAX-EndpointCompileOnly.dll'
    $source=Join-Path $PSScriptRoot 'DaemonEndpointIdentity.cs'
    & $Compiler /nologo /langversion:5 /target:library /platform:x64 /optimize+ "/out:$library" $source
    if($LASTEXITCODE -ne 0){throw 'Endpoint source compile-only failed'}
    & $Compiler /nologo /langversion:5 /target:exe /platform:x64 /optimize+ "/out:$exe" $source (Join-Path $PSScriptRoot 'DaemonEndpointIdentityTests.cs')
    if($LASTEXITCODE -ne 0){throw 'Endpoint mock compile failed'}
    & $exe
    if($LASTEXITCODE -ne 0){throw 'Endpoint mock failed'}
} finally {
    foreach($file in @($exe,$library)){if($file -and (Test-Path -LiteralPath $file)){[IO.File]::Delete($file)}}
    [IO.Directory]::Delete($stage,$false)
}
