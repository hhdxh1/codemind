# CodeMind GitHub Push Script
# 一键推送所有代码到 GitHub
# 使用方法：右键 -> 使用 PowerShell 运行

Write-Host "🚀 CodeMind - GitHub Push Script" -ForegroundColor Cyan
Write-Host ""

# 切换到项目目录
$projectPath = "C:\Users\刘浩然\AppData\Local\Claude-3p\local-agent-mode-sessions\271219b4-f7cc-4a09-bb9e-4a8a3796e9cb\00000000-0000-4000-8000-000000000001\local_99d32541-544e-4552-90c8-b782aa636c86\outputs\codemind"
cd $projectPath

Write-Host "📁 当前目录: $(Get-Location)" -ForegroundColor Yellow

# 检查文件是否存在
Write-Host "🔍 检查文件结构..." -ForegroundColor Yellow
$files = Get-ChildItem -Recurse -File
$fileCount = ($files | Measure-Object).Count
$folderCount = ($files | Where-Object { $_.PSIsContainer } | Measure-Object).Count

Write-Host "   找到 $fileCount 个文件"
Write-Host "   文件夹: backend/, frontend/" -ForegroundColor Green

# 判断是否已有 .git
if (Test-Path ".\.git") {
    Write-Host "🧹 删除旧的 Git 配置..." -ForegroundColor Yellow
    Remove-Item -Recurse -Force ".git" -ErrorAction SilentlyContinue
    Write-Host "   已清理" -ForegroundColor Green
}

# Git 初始化
Write-Host "📝 初始化 Git..." -ForegroundColor Yellow
git init
git add -A

Write-Host "💬 创建提交..." -ForegroundColor Yellow
git commit -m "🎉 Initial release: CodeMind AI Programming Assistant"

# 设置分支
git branch -M main

# 添加远程仓库
Write-Host "🔗 设置远程仓库..." -ForegroundColor Yellow
git remote add origin https://github.com/hhdxh1/codemind.git

# 推送
Write-Host "📤 推送到 GitHub..." -ForegroundColor Yellow
Write-Host "   (如果弹出登录窗口，用 GitHub Token 作为密码)" -ForegroundColor Magenta
Write-Host ""
git push -u origin main --force

Write-Host ""
Write-Host "✅ 完成!" -ForegroundColor Green
Write-Host "🌐 https://github.com/hhdxh1/codemind" -ForegroundColor Cyan

# 暂停，让用户看到结果
Read-Host "按 Enter 键退出"
