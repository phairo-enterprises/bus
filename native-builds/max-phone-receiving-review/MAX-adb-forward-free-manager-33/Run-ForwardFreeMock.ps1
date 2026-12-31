[CmdletBinding()]
param([string]$Compiler=(Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'))
$ErrorActionPreference='Stop'
if(-not(Test-Path -LiteralPath $Compiler -PathType Leaf)){throw 'Framework x64 compiler unavailable'}
$stage=Join-Path ([IO.Path]::GetTempPath()) ('MAX-forward-free-mock-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $exe=Join-Path $stage 'MAX-ForwardFreeMock.exe'
    $library=Join-Path $stage 'MAX-ForwardFreeCompileOnly.dll'
    $sources=@('AdbSmartSocketFraming.cs','AdbSyncUploadFraming.cs','ForwardFreeViewManager.cs') | ForEach-Object { Join-Path $PSScriptRoot $_ }
    & $Compiler /nologo /langversion:5 /target:library /platform:x64 /optimize+ "/out:$library" $sources
    if($LASTEXITCODE -ne 0){throw 'Ordinary disabled source compile failed'}
    & $Compiler /nologo /langversion:5 /define:MAX_SYNC_MOCK,MAX_FORWARD_FREE_MOCK /target:exe /platform:x64 /optimize+ "/out:$exe" $sources (Join-Path $PSScriptRoot 'ForwardFreeViewManagerTests.cs')
    if($LASTEXITCODE -ne 0){throw 'Memory lifecycle mock compile failed'}
    & $exe
    if($LASTEXITCODE -ne 0){throw 'Memory lifecycle mock failed'}
} finally {
    foreach($file in @($exe,$library)){if($file -and (Test-Path -LiteralPath $file)){[IO.File]::Delete($file)}}
    [IO.Directory]::Delete($stage,$false)
}
