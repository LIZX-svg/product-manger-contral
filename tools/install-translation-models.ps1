$ErrorActionPreference = 'Stop'
$destination = Join-Path (Split-Path $PSScriptRoot -Parent) 'runtime\bergamot-models'
New-Item -ItemType Directory -Force $destination | Out-Null
$service = 'https://firefox.settings.services.mozilla.com/v1'
$cdn = ((curl.exe -fsSL --max-time 30 $service | ConvertFrom-Json).capabilities.attachments.base_url)
$en = ((curl.exe -fsSL --max-time 30 "$service/buckets/main/collections/translations-models/records?fromLang=en" | ConvertFrom-Json).data) |
  Where-Object { $_.toLang -eq 'zh-Hans' -and $_.version -eq '2.2' }
$ja = ((curl.exe -fsSL --max-time 30 "$service/buckets/main/collections/translations-models/records?fromLang=ja&toLang=en" | ConvertFrom-Json).data) |
  Where-Object { $_.version -eq '2.1' }
$files = @($en) + @($ja)
if ($files.Count -ne 7 -or !$cdn) { throw '官方语言包目录不完整，请稍后重试。' }
foreach ($file in $files) {
  $target = Join-Path $destination $file.name
  if ((Test-Path -LiteralPath $target) -and (Get-FileHash -LiteralPath $target).Hash -eq $file.attachment.hash) { continue }
  $partial = "$target.download"
  for ($attempt = 0; $attempt -lt 8; $attempt++) {
    & curl.exe -fsSL -C - --max-time 180 "$cdn$($file.attachment.location)" -o $partial
    if ($LASTEXITCODE -eq 0) { break }
  }
  if (!(Test-Path -LiteralPath $partial) -or (Get-FileHash -LiteralPath $partial).Hash -ne $file.attachment.hash) {
    throw "语言包下载未完成或校验失败：$($file.name)。重新运行可续传。"
  }
  Move-Item -LiteralPath $partial -Destination $target -Force
}
$files | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $destination 'provenance.json') -Encoding UTF8
Write-Host '英译中、日译中离线语言包已准备完毕。重启工作台后生效。'
