[CmdletBinding()]
param([Parameter(Mandatory)][string]$Archive, [string]$WebViewSdkPackage,[string]$ScrcpyPackage)
$ErrorActionPreference = 'Stop'
$destination = [IO.Path]::GetFullPath($Archive)
$bundle = Join-Path ([IO.Path]::GetTempPath()) ('backup-strats-package-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $bundle | Out-Null
try {
  & (Join-Path $PSScriptRoot 'desktop/build.ps1') -Destination $bundle -SdkPackage $WebViewSdkPackage -ScrcpyPackage $ScrcpyPackage
  # Production contains the native host, WebView2 libraries, notices and pinned Windows-only screen copy.
  $allowed = @(
    'MAX.exe', 'WebView2Loader.dll', 'Microsoft.Web.WebView2.Core.dll',
    'Microsoft.Web.WebView2.WinForms.dll', 'licenses/WebView2-LICENSE.txt', 'licenses/WebView2-NOTICE.txt',
    'phone-bridge.js','scrcpy/disconnected.png','scrcpy/LICENSE.txt',
    'scrcpy/scrcpy.png','scrcpy/AdbWinApi.dll','scrcpy/libusb-1.0.dll',
    'scrcpy/avcodec-63.dll','scrcpy/avutil-61.dll','scrcpy/avformat-63.dll','scrcpy/scrcpy.exe','scrcpy/SDL3.dll',
    'scrcpy/swresample-7.dll','scrcpy/AdbWinUsbApi.dll','scrcpy/scrcpy-server','scrcpy/adb.exe','scrcpy/MAX-UPSTREAM.txt'
  )
  $staged = @(Get-ChildItem -LiteralPath $bundle -Recurse -File -Force | ForEach-Object {
    $_.FullName.Substring($bundle.Length + 1).Replace('\', '/')
  })
  if (Compare-Object $allowed $staged -CaseSensitive) { throw 'Unexpected Windows shell contents.' }
  $identity = [Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $bundle 'MAX.exe'))
  if ($identity.ProductName -cne 'MAX' -or $identity.FileDescription -cne 'MAX') { throw 'Incorrect MAX executable branding.' }
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::CreateFromDirectory($bundle, $destination)
  Write-Host "Created $destination"
} finally {
  $stage = (Resolve-Path -LiteralPath $bundle).Path
  $temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)
  if ([IO.Path]::GetDirectoryName($stage) -eq $temp -and [IO.Path]::GetFileName($stage) -match '^backup-strats-package-[a-f0-9-]{36}$') {
    Remove-Item -LiteralPath $stage -Recurse -Force
  }
}
