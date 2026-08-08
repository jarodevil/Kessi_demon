function Invoke-ClawAgent {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory=$true)]
        [string]$Command
    )

    $configPath = "E:\Kessi_Demon\Skills\OpenClaw\config.json"
    if (-not (Test-Path $configPath)) {
        throw "Nie znaleziono pliku konfiguracyjnego dla Agenta Claw!"
    }

    $config = Get-Content $configPath | ConvertFrom-Json
    $botToken = $config.telegram_bot_token
    $chatId = $config.telegram_chat_id

    $uri = "https://api.telegram.org/bot$botToken/sendMessage"
    $body = @{
        chat_id = $chatId
        text    = $Command
    } | ConvertTo-Json

    Write-Host "Wysyłam polecenie do Agenta Claw w piaskownicy OpenClaw..."
    Invoke-RestMethod -Uri $uri -Method Post -Body $body -ContentType 'application/json' | Out-Null
    Write-Host "Polecenie wysłane. Nasłuchuj na odpowiedź w kliencie Telegrama."
}