param([Parameter(Mandatory)][string]$Destination,[string]$PythonRoot=$env:MAX_LIGHTING_RUNTIME)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
# The desktop ray worker uses the Vulkan backend and the compiler's SPIR-V emitter.
# Development headers, compiler backends for other targets and test assets stay in the build environment.
$downloadRoot=$null
try {
if (!$PythonRoot) {
  $prepared=Join-Path $PSScriptRoot '../runtime/lighting-python'
  if (Test-Path -LiteralPath (Join-Path $prepared 'python.exe')) { $PythonRoot=$prepared }
}
if (!$PythonRoot) {
  $downloadRoot=Join-Path ([IO.Path]::GetTempPath()) ('world-ray-sdk-'+[guid]::NewGuid())
  $PythonRoot=Join-Path $downloadRoot 'python'
  New-Item -ItemType Directory -Path $downloadRoot | Out-Null
  $archive=Join-Path $downloadRoot 'python.zip'
  Invoke-WebRequest -UseBasicParsing 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip' -OutFile $archive
  if ((Get-FileHash -LiteralPath $archive).Hash -ne '4acbed6dd1c744b0376e3b1cf57ce906f9dc9e95e68824584c8099a63025a3c3') {throw 'Unexpected CPython runtime digest.'}
  [IO.Compression.ZipFile]::ExtractToDirectory($archive,$PythonRoot)
  $packages=Join-Path $PythonRoot 'Lib/site-packages'
  New-Item -ItemType Directory -Path $packages -Force | Out-Null
  $wheels=@(
    @('numpy-2.5.5-cp312-cp312-win_amd64.whl','d1/71/b1ce51834c21020d189332979d38ba7350eb6cd7ca8c8ec424a663b0ca6f','919eb420662b0b4ba34889df503f3d5329775b0c1d5f7e5f5af4fba8315b1e30'),
    @('slangpy-0.43.1-cp312-cp312-win_amd64.whl','a7/af/81eaf29a574e27c143da02653fc82cdeb97ab1047bba61b76c772d223bbf','878021bd2a8dad27eae9aae4f252b6ebbd7d29f3ae545c02bce6c619968720eb'),
    @('typing_extensions-4.16.0-py3-none-any.whl','49/d3/b8441a820a491ddfc024b0b0cf0393375b75ea13866d9c66727e54c2fc80','481caa481374e813c1b176ada14e97f1f67a4539ce9cfeb3f350d78d6370c2e8')
  )
  foreach($wheel in $wheels) {
    $wheelArchive=Join-Path $downloadRoot $wheel[0]
    Invoke-WebRequest -UseBasicParsing "https://files.pythonhosted.org/packages/$($wheel[1])/$($wheel[0])" -OutFile $wheelArchive
    if ((Get-FileHash -LiteralPath $wheelArchive).Hash -ne $wheel[2]) {throw "Unexpected digest for $($wheel[0])."}
    [IO.Compression.ZipFile]::ExtractToDirectory($wheelArchive,$packages)
  }
}
$PythonRoot=(Resolve-Path -LiteralPath $PythonRoot).Path
$packages=Join-Path $PythonRoot 'Lib/site-packages'
if (!(Test-Path -LiteralPath "$packages/slangpy-0.43.1.dist-info/METADATA") -or !(Test-Path -LiteralPath "$packages/numpy-2.5.5.dist-info/METADATA")) {
  throw 'The lighting runtime requires CPython 3.12 x64, NumPy 2.5.5 and SlangPy 0.43.1.'
}
function Copy-RuntimeFile([IO.FileInfo]$file) {
  $relative=$file.FullName.Substring($PythonRoot.Length+1)
  $target=Join-Path $Destination $relative
  [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
  [IO.File]::Copy($file.FullName,$target,$true)
}
foreach ($name in @('python.exe','python3.dll','python312.dll','python312.zip','vcruntime140.dll','vcruntime140_1.dll',
    '_ctypes.pyd','_hashlib.pyd','_wmi.pyd','libffi-8.dll','libcrypto-3.dll','LICENSE.txt')) {
  Copy-RuntimeFile (Get-Item -LiteralPath (Join-Path $PythonRoot $name))
}
@('python312.zip','.','Lib/site-packages','import site') | Set-Content -LiteralPath (Join-Path $Destination 'python312._pth') -Encoding Ascii
foreach($pkg in @('numpy','slangpy')) {
  Get-ChildItem -LiteralPath (Join-Path $packages $pkg) -Filter '*.py' -Recurse -File |
    Where-Object { $_.FullName.Replace('\','/') -notmatch '/(tests|benchmarks|__pycache__)/' } | ForEach-Object { Copy-RuntimeFile $_ }
}
foreach ($pattern in @('numpy/_core/_multiarray_umath*.pyd','numpy/linalg/_umath_linalg*.pyd','numpy.libs/*.dll',
    'slangpy/slangpy_ext*.pyd','slangpy/sgl.dll','slangpy/slang-compiler.dll','slangpy/slang-glslang.dll','typing_extensions.py')) {
  $files=@(Get-Item -Path (Join-Path $packages $pattern) -ErrorAction Stop)
  if(!$files.Count){throw "Missing runtime file $pattern"}
  $files | ForEach-Object { Copy-RuntimeFile $_ }
}
Get-ChildItem -LiteralPath $packages -Directory -Filter '*.dist-info' | Where-Object { $_.Name -match '^(numpy-|slangpy-|typing_extensions-)' } | ForEach-Object {
  Copy-RuntimeFile (Get-Item -LiteralPath (Join-Path $_.FullName 'METADATA'))
  Get-ChildItem -LiteralPath (Join-Path $_.FullName 'licenses') -File -Recurse | ForEach-Object { Copy-RuntimeFile $_ }
}
} finally {
  if($downloadRoot -and (Test-Path -LiteralPath $downloadRoot)){
    $resolved=(Resolve-Path -LiteralPath $downloadRoot).Path
    $temp=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)
    if([IO.Path]::GetDirectoryName($resolved) -eq $temp -and [IO.Path]::GetFileName($resolved) -match '^world-ray-sdk-[0-9a-f-]{36}$'){
      Remove-Item -LiteralPath $resolved -Recurse -Force
    }
  }
}
