$ErrorActionPreference = 'Stop'
$file = Join-Path $env:LOCALAPPDATA 'Tallyleaf\bot.secure'
if (!(Test-Path -LiteralPath $file)) { & "$PSScriptRoot\Connect-Telegram.ps1" }
if (!(Test-Path -LiteralPath $file)) { return }
$key = (Get-Content -Raw -LiteralPath $file).Trim() | ConvertTo-SecureString
$env:TELEGRAM_BOT_TOKEN = [Net.NetworkCredential]::new('', $key).Password
try { node "$PSScriptRoot\telegram.cjs" }
finally { Remove-Item Env:TELEGRAM_BOT_TOKEN }
