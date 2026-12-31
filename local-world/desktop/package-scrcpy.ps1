[CmdletBinding()]
param([Parameter(Mandatory)][string]$Destination,[string]$Archive)
$ErrorActionPreference='Stop'
$download=$null
try {
  if(-not $Archive){
    $download=Join-Path ([IO.Path]::GetTempPath()) ('max-scrcpy-'+[guid]::NewGuid()+'.zip')
    $Archive=$download
    Invoke-WebRequest -UseBasicParsing -Uri 'https://github.com/Genymobile/scrcpy/releases/download/v5.2/scrcpy-win64-v5.2.zip' -OutFile $Archive
  }
  if((Get-FileHash -LiteralPath $Archive -Algorithm SHA256).Hash -ne 'F5F70ED1F7FA09577F1B6D79743623BFD52F325C5E4D3C37EEC6771D8234E0FA'){throw 'Unexpected scrcpy archive.'}
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $parts=@('disconnected.png','LICENSE.txt','open_a_terminal_here.bat','scrcpy.png','AdbWinApi.dll','scrcpy-noconsole.vbs','libusb-1.0.dll','avcodec-63.dll','avutil-61.dll','avformat-63.dll','scrcpy.exe','SDL3.dll','swresample-7.dll','AdbWinUsbApi.dll','scrcpy-server','adb.exe')
  $target=New-Item -ItemType Directory -Force (Join-Path $Destination 'scrcpy')
  $zip=[IO.Compression.ZipFile]::OpenRead([IO.Path]::GetFullPath($Archive))
  try{
    $members=@($zip.Entries|Where-Object {$_.Name}|ForEach-Object {$_.FullName})
    $expected=@($parts|ForEach-Object {"scrcpy-win64-v5.2/$_"})
    if(Compare-Object $members $expected -CaseSensitive){throw 'Unexpected scrcpy archive members.'}
    foreach($part in ($parts | Where-Object {$_ -notin @('open_a_terminal_here.bat','scrcpy-noconsole.vbs')})){[IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry("scrcpy-win64-v5.2/$part"),(Join-Path $target.FullName $part),$true)}
  }finally{$zip.Dispose()}
  @'
MAX bundles the upstream Genymobile scrcpy 5.2 Windows distribution (unmodified binaries; two convenience launch scripts omitted).
Source & release: https://github.com/Genymobile/scrcpy/tree/v5.2
Archive: https://github.com/Genymobile/scrcpy/releases/tag/v5.2
Archive SHA256: f5f70ed1f7fa09577f1b6d79743623bfd52f325c5e4d3c37eec6771d8234e0fa
scrcpy license: LICENSE.txt (Apache 2.0).
Corresponding pinned dependency sources and build recipes:
https://github.com/Genymobile/scrcpy/blob/v5.2/release/build_windows.sh
https://github.com/Genymobile/scrcpy/tree/v5.2/app/deps
FFmpeg 9.1 (license information https://ffmpeg.org/legal.html):
https://ffmpeg.org/releases/ffmpeg-9.1.tar.xz
SHA256 1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433
dav1d 1.5.5:
https://downloads.videolan.org/pub/videolan/dav1d/1.5.5/dav1d-1.5.5.tar.xz
SHA256 ca96b1d0ba3f01f55de7231d775892b64994ba061aaeeaaa4f662a390b3abf9e
SDL 3.4.22:
https://github.com/libsdl-org/SDL/archive/refs/tags/release-3.4.22.tar.gz
SHA256 57f2e10625fcc9190e3393d1c28dc9162e86c72414c50fff679d3e3c3519c349
libusb 1.0.30:
https://github.com/libusb/libusb/archive/refs/tags/v1.0.30.tar.gz
SHA256 2ae28adb0bb9558c86135c4e1c11b320b0805461e207a64a6e520a114094bf07
Android platform tools 37.0.4:
https://dl.google.com/android/repository/platform-tools_r37.0.4-win.zip
SHA256 03970b47fa3fa4115287c1ed1a47226bbee4d7af467abf42b31ddcdbac02722a
Android source: https://android.googlesource.com/platform/packages/modules/adb/
'@ | Set-Content -LiteralPath (Join-Path $target.FullName 'MAX-UPSTREAM.txt') -Encoding utf8
}finally{if($download -and (Test-Path -LiteralPath $download)){[IO.File]::Delete($download)}}
