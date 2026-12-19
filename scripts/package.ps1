# Gera o .zip para enviar à Chrome Web Store: dist/zapdump-v<versão>.zip
# Leva só o que a extensão usa (manifest, src, icons, popup). Fica de fora:
# .env, assets/ (logo grande e variações), docs, scripts.
# Uso: powershell -ExecutionPolicy Bypass -File scripts/package.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content (Join-Path $root "manifest.json") -Raw | ConvertFrom-Json
$version = $manifest.version
$dist = Join-Path $root "dist"
$stage = Join-Path $dist "stage"
$zip = Join-Path $dist "zapdump-v$version.zip"

if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force $stage | Out-Null
foreach ($item in @("manifest.json", "src", "icons", "popup")) {
  Copy-Item (Join-Path $root $item) -Destination $stage -Recurse
}
if (Test-Path $zip) { Remove-Item $zip -Force }
# Compress-Archive do Windows PowerShell grava caminhos com "\" (a Web Store recusa);
# por isso o zip é montado à mão, sempre com "/".
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::Open($zip, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  Get-ChildItem $stage -Recurse -File | ForEach-Object {
    $rel = $_.FullName.Substring($stage.Length + 1).Replace("\", "/")
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally { $archive.Dispose() }
Remove-Item $stage -Recurse -Force
$size = [math]::Round((Get-Item $zip).Length / 1KB)
Write-Output "Pacote: $zip ($size KB)"
