# 小音桌面增量发布。用 -WhatIf 查看差异，默认仅新增或替换，不清理目标目录。
[CmdletBinding(SupportsShouldProcess = $true)]
param()

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$app = Join-Path $root '小音桌面版\resources\app'
$backups = Join-Path $root 'backups'

# 保持与 build-desktop.ps1 发布的根文件一致。从不递归复制项目根目录。
$entryFiles = @(
    'package.json', 'desktop-main.cjs', 'desktop-preload.cjs', 'index.html',
    'styles.css', 'ambience.js', 'desk-pet.js', 'timer.js', 'app.js',
    'chat.js', 'storage.js', 'chat-server.mjs', 'chat-protocol.mjs', 'project-data.mjs', 'credential-store.mjs'
)
$extensions = '.js','.css','.png','.jpg','.jpeg','.ico','.webp','.svg','.gif','.mp3','.wav','.ogg','.m4a','.woff','.woff2'
function Assert-PlainPath([string]$Path) {
    # 逐级检查，避免经由目录联接或符号链接写出项目。
    $full = [IO.Path]::GetFullPath($Path)
    if (-not $full.StartsWith(($root + '\'), [StringComparison]::OrdinalIgnoreCase)) {
        throw "路径越界 $full"
    }
    $candidate = $root
    foreach ($part in $full.Substring($root.Length + 1).Split('\')) {
        $candidate = Join-Path $candidate $part
        if (-not (Test-Path -LiteralPath $candidate)) { break }
        if ((Get-Item -LiteralPath $candidate -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
            throw "发现链接或联接，已停止同步 $candidate"
        }
    }
}
function Get-ContentHash([string]$Path) {
    if (Test-Path -LiteralPath $Path -PathType Leaf) {
        $stream = [IO.File]::OpenRead($Path)
        $sha = [Security.Cryptography.SHA256]::Create()
        try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
        finally { $sha.Dispose(); $stream.Dispose() }
    }
    if (Test-Path -LiteralPath $Path) { throw "目标应为文件 $Path" }
    return ''
}
function Get-ReleaseAssets([string]$Folder) {
    foreach ($item in Get-ChildItem -LiteralPath $Folder -Force) {
        if ($item.Name.StartsWith('.') -or ($item.Attributes -band [IO.FileAttributes]::Hidden)) { continue }
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "资源中发现链接 $($item.FullName)" }
        if ($item.PSIsContainer) {
            if ($item.Name -notin 'data','credentials','backups','node_modules') {
                Get-ReleaseAssets $item.FullName
            }
        } elseif ($item.Extension -in $extensions) {
            $item.FullName.Substring($root.Length + 1)
        } else {
            Write-Warning "未列入发布类型，跳过 $($item.FullName)"
        }
    }
}

Assert-PlainPath $app
Assert-PlainPath $backups
Assert-PlainPath (Join-Path $root 'assets')
foreach ($folder in @($root,$app)) {
    $pkg = Join-Path $folder 'package.json'
    Assert-PlainPath $pkg
    if (-not (Test-Path -LiteralPath $pkg -PathType Leaf) -or
        (Get-Content -LiteralPath $pkg -Raw -Encoding UTF8 | ConvertFrom-Json).name -ne 'xiaoyin-desktop') {
        throw "未找到正确的小音工程或桌面安装目录 $folder"
    }
}

$paths = $entryFiles + @(Get-ReleaseAssets (Join-Path $root 'assets'))
$changes = @(
    foreach ($rel in $paths) {
        $source = Join-Path $root $rel
        $target = Join-Path $app $rel
        Assert-PlainPath $source
        Assert-PlainPath $target
        $newHash = Get-ContentHash $source
        if (-not $newHash) { throw "发布源缺失 $rel" }
        $oldHash = Get-ContentHash $target
        if ($newHash -eq $oldHash) { continue }
        $action = if ($oldHash) { '更新' } else { '新增' }
        Write-Host "  $action  $rel"
        [pscustomobject]@{ Path=$rel; Before=$oldHash; After=$newHash }
    }
)
Write-Host ("检查 {0} 项，跳过相同 {1} 项，待同步 {2} 项。" -f $paths.Count,($paths.Count-$changes.Count),$changes.Count)
if ($changes.Count -eq 0) { return }
if (-not $PSCmdlet.ShouldProcess($app, "将根目录的 $($changes.Count) 项变更发布到桌面版")) { return }

$save = Join-Path $backups ('sync-' + (Get-Date -Format 'yyyyMMdd-HHmmss-fff') + '-' + [guid]::NewGuid().ToString('N').Substring(0,6))
$pending = Join-Path $save 'pending'
$prior = Join-Path $save 'original'
$done = [Collections.Generic.List[object]]::new()
[void][IO.Directory]::CreateDirectory($save)
Write-Host "备份与清单 $save"
ConvertTo-Json -InputObject $changes -Depth 3 | Set-Content -LiteralPath (Join-Path $save 'changes.json') -Encoding UTF8
try {
    # 全部文件暂存并校验成功后才修改桌面版。
    foreach ($change in $changes) {
        $rel = $change.Path
        $stage = Join-Path $pending $rel
        [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($stage))
        [IO.File]::Copy((Join-Path $root $rel), $stage, $false)
        if ((Get-ContentHash $stage) -ne $change.After) { throw "暂存校验失败 $rel" }
    }
    foreach ($change in $changes) {
        $rel = $change.Path
        $target = Join-Path $app $rel
        $stage = Join-Path $pending $rel
        $previous = Join-Path $prior $rel
        Assert-PlainPath $target
        if ((Get-ContentHash $target) -ne $change.Before) { throw "桌面文件已被改动 $rel" }
        if ($change.Before) {
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($previous))
            # 同卷原子替换时由系统保存覆盖前的文件。
            [IO.File]::Replace($stage, $target, $previous)
        } else {
            [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
            [IO.File]::Move($stage, $target)
        }
        $done.Add($change)
        if ($change.Before -and (Get-ContentHash $previous) -ne $change.Before) { throw "备份校验失败 $rel" }
        if ((Get-ContentHash $target) -ne $change.After) { throw "发布校验失败 $rel" }
    }
    foreach ($change in $changes) {
        if ((Get-ContentHash (Join-Path $root $change.Path)) -ne $change.After) {
            throw "同步期间源文件有变化 $($change.Path)"
        }
    }
} catch {
    $reason = $_.Exception.Message
    for ($i = $done.Count-1; $i -ge 0; $i--) {
        $change = $done[$i]
        try {
            $target = Join-Path $app $change.Path
            $stage = Join-Path $pending $change.Path
            Assert-PlainPath $target
            if ((Get-ContentHash $target) -ne $change.After) { throw '目标内容有变化，保留现场' }
            if ($change.Before) {
                $previous = Join-Path $prior $change.Path
                if ((Get-ContentHash $previous) -ne $change.Before) { throw '备份内容不符' }
                [IO.File]::Replace($previous, $target, $stage)
            } else {
                [IO.File]::Move($target, $stage)
            }
            if ((Get-ContentHash $target) -ne $change.Before) { throw '恢复校验失败' }
            Write-Host "已还原 $($change.Path)"
        } catch {
            Write-Warning "需要手动检查 $($change.Path)  $($_.Exception.Message)"
        }
    }
    throw "同步失败，$reason。请检查 $save"
}
Write-Host "成功同步 $($done.Count) 项并通过 SHA-256 校验。请从托盘退出小音后重新打开。"
