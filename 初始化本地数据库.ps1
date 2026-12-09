$ErrorActionPreference = 'Stop'
$project = $PSScriptRoot
$root = 'C:\Users\admin\.codex\visualizations\2026\11\03\01a1a0b1-f216-7d00-b891-82b24ed25cde\fmcg-local'
$bin = Join-Path $root 'postgresql\pgsql\bin'
$data = Join-Path $root 'local-db'
if (Test-Path $data) { throw '本地数据库目录已存在，停止以保护数据。' }
if (Test-Path (Join-Path $project '.env')) { throw '.env 已存在，停止以保护现有配置。' }
if (!(Test-Path (Join-Path $bin 'initdb.exe'))) { throw '找不到 PostgreSQL 程序。' }
$busy = Get-NetTCPConnection -LocalPort 55432 -State Listen -ErrorAction SilentlyContinue
if ($busy) { throw '端口 55432 已被占用，停止以避免连接错误的数据库。' }
$dbPassword = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(24)).ToLower()
$jwt = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLower()
$adminPassword = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(10)).ToLower()
$pwfile = Join-Path $root 'local-db-init-password.tmp'
[IO.File]::WriteAllText($pwfile, $dbPassword, [Text.UTF8Encoding]::new($false))
try {
 & (Join-Path $bin 'initdb.exe') -D $data -U fmcg_local --pwfile=$pwfile --auth=scram-sha-256 --encoding=UTF8 --locale=C
 if ($LASTEXITCODE -ne 0) { throw '数据库初始化失败。' }
 & (Join-Path $bin 'pg_ctl.exe') -D $data -l (Join-Path $root 'local-db.log') -o '-h 127.0.0.1 -p 55432' -w start
 if ($LASTEXITCODE -ne 0) { throw '数据库启动失败。' }
 $env:PGPASSWORD = $dbPassword
 & (Join-Path $bin 'createdb.exe') -h 127.0.0.1 -p 55432 -U fmcg_local fmcg_local
 if ($LASTEXITCODE -ne 0) { throw '创建数据库失败。' }
 & (Join-Path $bin 'pg_restore.exe') -h 127.0.0.1 -p 55432 -U fmcg_local -d fmcg_local --no-owner --no-acl --exit-on-error (Join-Path $root 'business.dump')
 if ($LASTEXITCODE -ne 0) { throw '恢复数据库失败，请勿重复运行初始化。' }
 $envText = @"
DATABASE_URL=postgresql://fmcg_local:${dbPassword}@127.0.0.1:55432/fmcg_local
JWT_SECRET=$jwt
JWT_EXPIRES_IN=7d
PORT=3000
HOST=127.0.0.1
UPLOAD_DIR=./uploads
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=$adminPassword
OPENAI_API_KEY=
OPENAI_MODEL=
CRON_DAILY_TIME=AUDIT_DISABLED
INTELLIGENCE_SCHEDULER_ENABLED=false
INTELLIGENCE_AUTO_TRANSLATE=false
SOCIAL_HEADLESS_LOGIN=false
"@
 [IO.File]::WriteAllText((Join-Path $project '.env'), $envText, [Text.UTF8Encoding]::new($false))
 Push-Location $project
 try { node tools/reset-admin.cjs; if ($LASTEXITCODE -ne 0) { throw '管理员密码重设失败。' } } finally { Pop-Location }
 $envText = $envText -replace '(?m)^ADMIN_PASSWORD=.*\r?\n',''
 [IO.File]::WriteAllText((Join-Path $project '.env'), $envText, [Text.UTF8Encoding]::new($false))
 [IO.File]::WriteAllText((Join-Path (Split-Path -Parent $project) '本地登录信息.txt'), "仅适用于本机快照`r`n地址：http://127.0.0.1:3000`r`n账号：admin@example.com`r`n密码：$adminPassword`r`n", [Text.UTF8Encoding]::new($true))
 New-Item -ItemType Directory -Path (Join-Path $project 'runtime\social') -Force | Out-Null
 Copy-Item (Join-Path $project 'config\social-state.example.json') (Join-Path $project 'runtime\social\state.json')
 Write-Host '数据库已恢复，本地管理员密码已单独保存。'
} finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue; Remove-Item -LiteralPath $pwfile -ErrorAction SilentlyContinue }
