$ErrorActionPreference = 'Stop'
$runtimeName = 'electron-v45.6.1-win32-x64.zip'
$runtimeDir = Join-Path $PSScriptRoot '.build'
$runtimeZip = Join-Path $runtimeDir $runtimeName
$hashFile = Join-Path $runtimeDir 'SHASUMS256.txt'
$outputDir = Join-Path $PSScriptRoot '小音桌面版'
if (Test-Path -LiteralPath $outputDir) {
    throw 'The desktop folder already exists. Move it before building so its local data stays intact.'
}
if (-not (Test-Path -LiteralPath $runtimeZip) -or -not (Test-Path -LiteralPath $hashFile)) {
    throw 'Place the pinned Electron Windows zip and its official SHASUMS256.txt in .build first.'
}
$line = Select-String -LiteralPath $hashFile -SimpleMatch $runtimeName | Select-Object -First 1
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $runtimeZip).Hash
if (-not $line -or ($line.Line -split '\s+')[0] -ne $hash) {
    throw 'The Electron runtime checksum does not match.'
}
New-Item -ItemType Directory -Path $outputDir | Out-Null
tar.exe -xf $runtimeZip -C $outputDir
if ($LASTEXITCODE -ne 0) { throw 'Could not unpack the Electron runtime.' }
$appFolder = New-Item -ItemType Directory -Path (Join-Path $outputDir 'resources\app')
$appFiles = @(
    'package.json', 'desktop-main.cjs', 'desktop-preload.cjs', 'index.html',
    'styles.css', 'ambience.js', 'desk-pet.js', 'timer.js', 'app.js',
    'chat.js', 'storage.js', 'chat-server.mjs', 'chat-protocol.mjs', 'project-data.mjs', 'credential-store.mjs', 'assets'
)
foreach ($appFile in $appFiles) {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $appFile) -Destination $appFolder.FullName -Recurse
}
Rename-Item -LiteralPath (Join-Path $outputDir 'electron.exe') -NewName '小音.exe'
Get-Item -LiteralPath (Join-Path $outputDir '小音.exe') | Select-Object FullName,Length
