[CmdletBinding()]
param([Parameter(Mandatory)][string]$Archive, [string]$WebViewSdkPackage)
$ErrorActionPreference = 'Stop'
$destination = [IO.Path]::GetFullPath($Archive)
$bundle = Join-Path ([IO.Path]::GetTempPath()) ('backup-strats-package-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $bundle | Out-Null
try {
  & (Join-Path $PSScriptRoot 'desktop/build.ps1') -Destination $bundle -SdkPackage $WebViewSdkPackage
  # Production contains only the native host, its WebView2 runtime libraries and notices.
  $allowed = @(
    'World Desktop.exe', 'WebView2Loader.dll', 'Microsoft.Web.WebView2.Core.dll',
    'Microsoft.Web.WebView2.WinForms.dll', 'licenses/WebView2-LICENSE.txt', 'licenses/WebView2-NOTICE.txt'
  )
  $staged = @(Get-ChildItem -LiteralPath $bundle -Recurse -File -Force | ForEach-Object {
    $_.FullName.Substring($bundle.Length + 1).Replace('\', '/')
  })
  if (Compare-Object $allowed $staged -CaseSensitive) { throw 'Unexpected Windows shell contents.' }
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
