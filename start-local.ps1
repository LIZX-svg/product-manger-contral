$ErrorActionPreference = 'Stop'
$project = $PSScriptRoot
$root = 'C:\Users\admin\.codex\visualizations\2026\11\03\01a1a0b1-f216-7d00-b891-82b24ed25cde\fmcg-local'
$pgBin = Join-Path $root 'postgresql\pgsql\bin'
$pgData = Join-Path $root 'local-db'
$pgLog = Join-Path $root 'local-db.log'
$port = 55432
if (!(Test-Path (Join-Path $pgData 'PG_VERSION'))) { throw '本地数据库尚未初始化，请查看交接说明。' }
& (Join-Path $pgBin 'pg_ctl.exe') -D $pgData status | Out-Null
if ($LASTEXITCODE -ne 0) {
  & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -l $pgLog -o "-h 127.0.0.1 -p $port" -w start
  if ($LASTEXITCODE -ne 0) { throw '本地数据库启动失败，请查看 local-db.log。' }
}
$listener = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($listener) { Write-Host '端口 3000 已在使用，请先确认是否为工作台。'; exit 1 }
$node = (Get-Command node.exe).Source
Start-Process -FilePath $node -ArgumentList 'dist/server/server/main.js' -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardOutput (Join-Path $root 'local-app.log') -RedirectStandardError (Join-Path $root 'local-app-error.log')
Write-Host '工作台已尝试启动，请访问 http://127.0.0.1:3000。'
