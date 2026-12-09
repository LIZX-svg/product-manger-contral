$ErrorActionPreference = 'Stop'
$configPath = Join-Path $PSScriptRoot '.env'
if (!(Test-Path -LiteralPath $configPath)) { throw '未找到本地 .env 配置文件。' }
Write-Host '请输入 OpenAI API 密钥。输入时不会显示；请勿将密钥发送到聊天。'
Write-Host '程序将使用一条简短请求验证密钥和模型，可能产生少量 API 费用。'
$secureKey = Read-Host 'OpenAI API 密钥' -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try { $apiKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer).Trim() }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
if ($apiKey -notmatch '^sk-[A-Za-z0-9_-]+$') { throw '密钥格式不正确；没有修改配置。' }
$headers = @{ Authorization = "Bearer $apiKey" }
$payload = @{ model = 'gpt-6.1-terra'; messages = @(@{role='user';content='请回复 OK'}) } | ConvertTo-Json -Depth 5
try {
  $result = Invoke-RestMethod -Method Post -Uri 'https://api.openai.com/v1/chat/completions' -Headers $headers -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($payload)) -TimeoutSec 90
  if (!$result.choices[0].message.content) { throw '接口未返回有效内容' }
} catch {
  $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
  Remove-Variable apiKey, headers, payload -ErrorAction SilentlyContinue
  if ($status -eq 401) { throw 'OpenAI 未接受该密钥（401）；配置未修改。请检查密钥及所属项目。' }
  if ($status -eq 403 -or $status -eq 404) { throw "该账号可能没有模型权限（HTTP $status）；配置未修改。" }
  if ($status -eq 429) { throw 'API 额度不足或请求受限（429）；配置未修改。请检查 API 余额与限额。' }
  throw "连接或验证失败（HTTP $status）；配置未修改。请检查网络和 API 服务状态。"
}
$config = [IO.File]::ReadAllText($configPath, [Text.Encoding]::UTF8)
foreach ($entry in @(@('OPENAI_API_KEY', $apiKey), @('OPENAI_BASE_URL', 'https://api.openai.com/v1'), @('OPENAI_MODEL', 'gpt-6.1-terra'))) {
  $name = $entry[0]; $value = $entry[1]
  $pattern = '(?m)^\s*' + [regex]::Escape($name) + '\s*=.*$'
  $line = "$name=$value"
  if ([regex]::IsMatch($config, $pattern)) { $config = [regex]::Replace($config, $pattern, [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $line }) }
  else { $config = $config.TrimEnd("`r", "`n") + "`r`n" + $line + "`r`n" }
}
[IO.File]::WriteAllText($configPath, $config, (New-Object Text.UTF8Encoding($false)))
Remove-Variable apiKey, headers, payload, config, result, value, line -ErrorAction SilentlyContinue
Write-Host 'GPT 服务验证成功，配置已保存。请返回聊天告知我，我会重启工作台并验证。'
