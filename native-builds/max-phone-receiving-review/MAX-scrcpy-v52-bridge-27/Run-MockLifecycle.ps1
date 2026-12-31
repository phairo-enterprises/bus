[CmdletBinding()]
param([string]$Compiler = (Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'))
$ErrorActionPreference = 'Stop'
if (-not (Test-Path -LiteralPath $Compiler -PathType Leaf)) { throw "Framework x64 C# compiler not available." }
$stage = Join-Path ([IO.Path]::GetTempPath()) ('MAX-private-transport-mock-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $manager = Join-Path $PSScriptRoot 'ScrcpyViewTransport.cs'
    $mocks = Join-Path $PSScriptRoot 'MockLifecycleTests.cs'
    $bridge = Join-Path $PSScriptRoot 'TrustedViewBridge.cs'
    $message = Join-Path $PSScriptRoot 'ViewMessageReceiver.cs'
    $adapter = Join-Path $PSScriptRoot 'WindowsAdbOperations.cs'
    $exe = Join-Path $stage 'MAX-Transport-Mock.exe'
    $library = Join-Path $stage 'MAX-Transport-CompileOnly.dll'
    # Same Framework64/v4.0.30319/csc.exe and x64/optimize target as current MAX,
    # but a console entry point whose only operations are deterministic mocks.
    & $Compiler /nologo /langversion:5 /target:exe /platform:x64 /optimize+ "/out:$exe" $manager $bridge $message $mocks
    if ($LASTEXITCODE -ne 0) { throw 'Mock transport source did not compile.' }
    # Separately compile native adapter syntax and Framework dependencies.
    # This DLL is never loaded or executed by the mock executable.
    & $Compiler /nologo /langversion:5 /target:library /platform:x64 /optimize+ "/out:$library" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll $manager $bridge $message $adapter
    if ($LASTEXITCODE -ne 0) { throw 'Native adapter source did not compile.' }
    & $exe
    if ($LASTEXITCODE -ne 0) { throw 'Private mocked transport lifecycle failed.' }
    Write-Output 'PASS mock executable and compile-only native adapter.'
} finally {
    foreach($file in @('MAX-Transport-Mock.exe','MAX-Transport-CompileOnly.dll')) {
        $owned = Join-Path $stage $file
        if (Test-Path -LiteralPath $owned) { [IO.File]::Delete($owned) }
    }
    [IO.Directory]::Delete($stage,$false)
}
