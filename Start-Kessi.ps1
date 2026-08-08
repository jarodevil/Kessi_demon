param (
    [switch]$BypassErrors = $true
)

$reportPath = "e:\Kessi_Demon\Kessi_Diagnostic_Report.txt"
$bridgeLog = "e:\Kessi_Demon\bridge_console.log"
$bridgeErr = "e:\Kessi_Demon\bridge_error.log"
$kessiDir = "e:\Kessi_Demon"
$hasErrors = $false
$reportLines = @(
    "==================================================",
    "    KESSI DAEMON - DIAGNOSTIC REPORT (v10.7.3)   ",
    "    Date: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')",
    "=================================================="
)

function Log-Error { param([string]$m) Write-Host "[ERROR] $m" -ForegroundColor Red; $script:reportLines += "[ERROR] $m"; $script:hasErrors = $true }
function Log-Success { param([string]$m) Write-Host "[OK]    $m" -ForegroundColor Green; $script:reportLines += "[OK] $m" }
function Log-Info { param([string]$m) Write-Host "[INFO]  $m" -ForegroundColor Cyan }
function Log-Warn { param([string]$m) Write-Host "[WARN]  $m" -ForegroundColor Yellow; $script:reportLines += "[WARN] $m" }

Write-Host ""
Write-Host "============================================" -ForegroundColor DarkYellow
Write-Host "     KESSI DAEMON v10.7.3  - START SEQUENCE " -ForegroundColor Yellow
Write-Host "============================================" -ForegroundColor DarkYellow
Write-Host ""

# 1. Dynamiczny skaner srodowiska AI
Log-Info "Uruchamiam skan srodowiska AI..."

$localProviders = @(
    @{ Name = "Ollama"; Port = 11434; Path = "/api/tags"; StartCmd = "ollama serve" },
    @{ Name = "LM Studio"; Port = 1234; Path = "/v1/models"; StartCmd = $null },
    @{ Name = "llama.cpp"; Port = 8080; Path = "/v1/models"; StartCmd = $null }
)

$detectedLocal = @()
foreach ($p in $localProviders) {
    try {
        $r = Invoke-RestMethod -Uri "http://127.0.0.1:$($p.Port)$($p.Path)" -Method Get -TimeoutSec 2 -ErrorAction Stop
        Log-Success "$($p.Name) ONLINE (port $($p.Port))"
        $detectedLocal += $p.Name
    }
    catch {
        if ($p.StartCmd -and $p.Name -eq "Ollama") {
            Log-Warn "$($p.Name) offline - proba uruchomienia..."
            Start-Process "ollama" -ArgumentList "serve" -WindowStyle Hidden -ErrorAction SilentlyContinue
            Start-Sleep -Seconds 3
            try {
                Invoke-RestMethod -Uri "http://127.0.0.1:$($p.Port)$($p.Path)" -Method Get -TimeoutSec 2 -ErrorAction Stop | Out-Null
                Log-Success "$($p.Name) uruchomiony pomyslnie."
                $detectedLocal += $p.Name
            }
            catch {
                Log-Warn "$($p.Name) niedostepny (mozna uruchomic recznie)."
            }
        }
        else {
            Log-Warn "$($p.Name) offline (port $($p.Port)) - pominiety."
        }
    }
}

if ($detectedLocal.Count -eq 0) {
    Log-Warn "Zaden lokalny provider nie odpowiada. Kessi uzyje wylacznie cloud."
}
else {
    Log-Success "Lokalni agenci wykryci: $($detectedLocal -join ', ')"
}

# 2. Skaner kluczy API (cloud providers)
$envPath = "$kessiDir\.env"
$cloudKeys = @()
if (Test-Path $envPath) {
    $envContent = Get-Content $envPath
    if ($envContent | Where-Object { $_ -match "^GEMINI_API_KEY=.+" }) { $cloudKeys += "Gemini" }
    if ($envContent | Where-Object { $_ -match "^GROQ_API_KEY=.+" }) { $cloudKeys += "Groq" }
    if ($envContent | Where-Object { $_ -match "^ANTHROPIC_API_KEY=.+" }) { $cloudKeys += "Anthropic" }
    if ($envContent | Where-Object { $_ -match "^HF_TOKEN=.+" }) { $cloudKeys += "HuggingFace" }
    if ($envContent | Where-Object { $_ -match "^OPENROUTER_API_KEY=.+" }) { $cloudKeys += "OpenRouter" }
}
if ($cloudKeys.Count -gt 0) {
    Log-Success "Chmurowe API skonfigurowane: $($cloudKeys -join ', ')"
}
else {
    Log-Warn "Brak kluczy cloud API w .env - tryb tylko-lokalny."
}

# 3. Node.js + node_modules
Log-Info "Sprawdzam Node.js..."
try {
    $nodeVer = node -v 2>&1
    Log-Success "Node.js: $nodeVer"
}
catch {
    Log-Error "Brak Node.js w PATH - zainstaluj z https://nodejs.org/"
}

if (Test-Path "$kessiDir\node_modules") {
    Log-Success "node_modules OK"
}
else {
    Log-Error "Brak node_modules! Uruchamiam 'npm install'..."
    Push-Location $kessiDir
    npm install 2>&1 | Out-Null
    Pop-Location
}

# 4. Dysk E (Pamiec L2/L3)
Log-Info "Sprawdzam pamiec Dysk E..."
if (Test-Path "E:\Kessi_Demon") {
    Log-Success "Dysk E dostepny - pamiec L2/L3 aktywna."
}
else {
    Log-Warn "Dysk E niedostepny - pamiec sesji moze byc ograniczona."
}

# Zapis raportu
if ($hasErrors) {
    $reportLines += "=================================================="
    $reportLines += "BYPASS AKTYWNY: start kontynuuje mimo bledow."
    $reportLines | Out-File -FilePath $reportPath -Encoding UTF8
    Log-Info "Raport diagnostyczny: $reportPath"
}

# 5. Zatrzymanie starego Bridge (tylko port 11435)
Log-Info "Sprawdzam czy port 11435 jest zajety..."
$listening = netstat -ano 2>$null | Select-String ":11435\s+.*LISTENING"
if ($listening) {
    $oldPidStr = ($listening -replace '.+LISTENING\s+', '').Trim() | Select-Object -First 1
    if ($oldPidStr -match '^\d+$') {
        $oldPidInt = [int]$oldPidStr
        Log-Info "Zamykam poprzedni Bridge (PID: $oldPidInt)..."
        Stop-Process -Id $oldPidInt -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
}
else {
    Log-Info "Port 11435 wolny."
}

# 6. Start KessiBridge
Log-Info "Uruchamianie KessiBridge.js..."

# Wyczysc stare logi
"" | Out-File $bridgeLog -Encoding UTF8
"" | Out-File $bridgeErr -Encoding UTF8

# Uruchom przez cmd /c zeby miec prawdziwy shell i przekierowanie stdout/stderr
$bridgeProcess = Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c node KessiBridge.js >> `"$bridgeLog`" 2>> `"$bridgeErr`"" `
    -WorkingDirectory $kessiDir `
    -PassThru `
    -WindowStyle Hidden

Log-Info "Bridge PID: $($bridgeProcess.Id)"

# 7. Oczekiwanie na odpowiedz Bridge
$bridgeReady = $false
Log-Info "Oczekuje na port 11435 (max 20s)..."
for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Seconds 1
    $check = netstat -ano 2>$null | Select-String ":11435\s+.*LISTENING"
    if ($check) {
        try {
            $resp = Invoke-RestMethod -Uri "http://127.0.0.1:11435/api/agents/live" -TimeoutSec 2 -ErrorAction Stop
            Log-Success "KessiBridge ONLINE - Local:$($resp.local.Count) Cloud:$($resp.cloud.Count)"
            $bridgeReady = $true
            break
        }
        catch { }
    }
    Write-Host "  ... czekam ($($i+1)/20)" -ForegroundColor DarkGray
}

if (-not $bridgeReady) {
    $errContent = Get-Content $bridgeErr -Tail 10 -ErrorAction SilentlyContinue
    Log-Error "Bridge nie odpowiedzial w 20s. Ostatnie bledy:"
    if ($errContent) { $errContent | ForEach-Object { Write-Host "    $_" -ForegroundColor Red } }
}

# 8. Otworz interfejs
Log-Info "Otwieranie interfejsu Kessi..."
Start-Process "http://127.0.0.1:11435/kessi"

Write-Host ""
Write-Host "============================================" -ForegroundColor DarkGreen
Write-Host "  Kessi uruchomiona. Log: bridge_console.log" -ForegroundColor Green
Write-Host "============================================" -ForegroundColor DarkGreen
Write-Host ""
Start-Sleep -Seconds 2
