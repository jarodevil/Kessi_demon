# ═══════════════════════════════════════════════════════════════════════════
#  KESSI BOOTSTRAP v1.0 — Samoinstalator systemu na świeżym Windows
#  Autor: Demon_Kessi Architect
#  Użycie: PowerShell -ExecutionPolicy Bypass -File Kessi_Bootstrap.ps1
#  
#  Co robi:
#    1. Wykrywa i testuje dostępne połączenia internetowe
#    2. Instaluje Node.js (winget lub ręczny download)
#    3. Instaluje Ollama (opcjonalnie)
#    4. Uruchamia npm install w katalogu projektu
#    5. Weryfikuje klucze API w .env
#    6. Uruchamia Kessi przez Start-Kessi.ps1
# ═══════════════════════════════════════════════════════════════════════════

param(
    [string]$KessiDir = "E:\Kessi_Demon",
    [switch]$SkipOllama = $false,
    [switch]$ForceReinstall = $false
)

$ErrorActionPreference = 'Continue'
$Host.UI.RawUI.WindowTitle = "Kessi Bootstrap v1.0"

# ── Kolory i helper funkcje ───────────────────────────────────────────────
function Write-Banner {
    Write-Host ""
    Write-Host "╔══════════════════════════════════════════════════════════╗" -ForegroundColor DarkYellow
    Write-Host "║        DEMON_KESSI — BOOTSTRAP INSTALLER v1.0           ║" -ForegroundColor Yellow
    Write-Host "║   Samoinstalacja na świeżym systemie Windows            ║" -ForegroundColor Cyan
    Write-Host "╚══════════════════════════════════════════════════════════╝" -ForegroundColor DarkYellow
    Write-Host ""
}

function OK { param([string]$m) Write-Host "  ✓ $m" -ForegroundColor Green }
function FAIL { param([string]$m) Write-Host "  ✗ $m" -ForegroundColor Red }
function INFO { param([string]$m) Write-Host "  → $m" -ForegroundColor Cyan }
function WARN { param([string]$m) Write-Host "  ⚠ $m" -ForegroundColor Yellow }
function STEP { param([string]$m) Write-Host "`n[ $m ]" -ForegroundColor Magenta }

Write-Banner

# ═══════════════════════════════════════════════════════════════════════════
#  KROK 1: WYKRYWANIE POŁĄCZEŃ INTERNETOWYCH
# ═══════════════════════════════════════════════════════════════════════════
STEP "1/8 WYKRYWANIE POŁĄCZEŃ INTERNETOWYCH"

$netAdapters = Get-NetAdapter | Where-Object { $_.Status -eq 'Up' }
INFO "Aktywne interfejsy sieciowe:"
foreach ($adapter in $netAdapters) {
    $ip = (Get-NetIPAddress -InterfaceIndex $adapter.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue).IPAddress
    OK "$($adapter.Name): $ip ($($adapter.MediaType))"
}

# Test ping do różnych celów
$pingTargets = @(
    @{ Host = "8.8.8.8"; Name = "Google DNS" },
    @{ Host = "1.1.1.1"; Name = "Cloudflare" },
    @{ Host = "www.google.com"; Name = "Google Web" },
    @{ Host = "api.gemini.google.com"; Name = "Gemini API" }
)

$internetOK = $false
foreach ($target in $pingTargets) {
    $ping = Test-Connection -ComputerName $target.Host -Count 1 -Quiet -ErrorAction SilentlyContinue
    if ($ping) {
        OK "$($target.Name) ($($target.Host)) — DOSTĘPNY"
        $internetOK = $true
    }
    else {
        WARN "$($target.Name) ($($target.Host)) — niedostępny"
    }
}

if (-not $internetOK) {
    FAIL "Brak połączenia z internetem. Bootstrap wymaga internetu do pobrania zależności."
    WARN "Sprawdź: WiFi/LAN, ustawienia proxy, firewall korporacyjny."
    Read-Host "Naciśnij Enter aby kontynuować bez internetu (tylko weryfikacja lokalna)"
}
else {
    OK "Połączenie internetowe POTWIERDZONE"
}

# ═══════════════════════════════════════════════════════════════════════════
#  KROK 1.5: GIT CLONE (Auto-Pobieranie Kessi)
# ═══════════════════════════════════════════════════════════════════════════
STEP "2/8 AUTO-KLONOWANIE REPOZYTORIUM Z GIT"

$GitRepo = "https://github.com/jarodevil/Kessi_demon.git" # Dopasuj do prawdziwego repo

if (-not (Test-Path $KessiDir) -or (Get-ChildItem $KessiDir -Force | Measure-Object).Count -eq 0) {
    INFO "Katalog docelowy ($KessiDir) nie istnieje lub jest pusty."
    if ($internetOK) {
        try {
            $gitVer = (git --version 2>&1).ToString().Trim()
            OK "Git zainstalowany: $gitVer"
        }
        catch {
            WARN "Git nie znaleziony. Próbuję zainstalować przez winget..."
            winget install --id Git.Git -e --source winget --silent --accept-package-agreements --accept-source-agreements | Out-Null
            $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
        }
        
        INFO "Klonowanie repozytorium do $KessiDir..."
        if (-not (Test-Path $KessiDir)) { New-Item -ItemType Directory -Path $KessiDir | Out-Null }
        
        try {
            git clone $GitRepo $KessiDir
            OK "Repozytorium sklonowane pomyślnie."
        }
        catch {
            FAIL "Błąd klonowania repozytorium. Skopiuj pliki Kessi ręcznie."
            exit 1
        }
    }
    else {
        FAIL "Brak internetu — nie można pobrać repozytorium."
        exit 1
    }
}
else {
    OK "Katalog Kessi ($KessiDir) już istnieje i zawiera pliki (pomijam klonowanie)."
}

# ═══════════════════════════════════════════════════════════════════════════
#  KROK 2: NODE.JS
# ═══════════════════════════════════════════════════════════════════════════
STEP "2/7 SPRAWDZANIE / INSTALACJA NODE.JS"

$nodeOK = $false
try {
    $nodeVer = (node --version 2>&1).ToString().Trim()
    if ($nodeVer -match "^v(\d+)") {
        $major = [int]$Matches[1]
        if ($major -ge 18) {
            OK "Node.js $nodeVer (spełnia wymagania v18+)"
            $nodeOK = $true
        }
        else {
            WARN "Node.js $nodeVer — za stary! Wymagany v18+. Próbuję zaktualizować..."
        }
    }
}
catch {
    WARN "Node.js nie znaleziony w PATH."
}

if (-not $nodeOK -and $internetOK) {
    INFO "Próba instalacji przez winget..."
    $wingetOK = $false
    try {
        winget install --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements 2>&1 | Out-Null
        # Odśwież PATH
        $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
        $nodeVer = (node --version 2>&1).ToString().Trim()
        if ($nodeVer -match "^v") { OK "Node.js zainstalowany: $nodeVer"; $nodeOK = $true; $wingetOK = $true }
    }
    catch { WARN "winget niedostępny." }

    if (-not $wingetOK) {
        INFO "Próba pobrania instalatora Node.js LTS bezpośrednio..."
        $nodeMsi = "$env:TEMP\nodejs_lts.msi"
        try {
            $nodeUrl = "https://nodejs.org/dist/latest-v22.x/node-v22.15.0-x64.msi"
            Invoke-WebRequest -Uri $nodeUrl -OutFile $nodeMsi -UseBasicParsing
            Start-Process msiexec.exe -ArgumentList "/i `"$nodeMsi`" /qn" -Wait
            $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
            $nodeVer = (node --version 2>&1).ToString().Trim()
            if ($nodeVer -match "^v") { OK "Node.js zainstalowany z MSI: $nodeVer"; $nodeOK = $true }
        }
        catch {
            FAIL "Nie udało się zainstalować Node.js: $($_.Exception.Message)"
            FAIL "Zainstaluj ręcznie z https://nodejs.org/ i uruchom bootstrap ponownie."
            exit 1
        }
    }
}

if (-not $nodeOK) {
    FAIL "Node.js wymagany do uruchomienia Kessi. Zainstaluj v18+ z nodejs.org"
    exit 1
}

# Sprawdź npm
try {
    $npmVer = (npm --version 2>&1).ToString().Trim()
    OK "npm $npmVer"
}
catch { FAIL "npm niedostępny (powinien być razem z Node.js)"; exit 1 }

# ═══════════════════════════════════════════════════════════════════════════
#  KROK 3: PYTHON (opcjonalny, ale używany przez Kessi do skryptów)
# ═══════════════════════════════════════════════════════════════════════════
STEP "3/7 SPRAWDZANIE PYTHON"

$pythonOK = $false
foreach ($pyCmd in @("python", "python3", "py")) {
    try {
        $pyVer = (& $pyCmd --version 2>&1).ToString().Trim()
        if ($pyVer -match "Python (\d+)\.(\d+)") {
            $major = [int]$Matches[1]; $minor = [int]$Matches[2]
            if ($major -ge 3 -and $minor -ge 8) {
                OK "Python $pyVer (komenda: $pyCmd)"
                $pythonOK = $true; $global:pyCmd = $pyCmd
                break
            }
        }
    }
    catch { }
}

if (-not $pythonOK) {
    WARN "Python 3.8+ nie znaleziony. Skrypty Python będą niedostępne."
    if ($internetOK) {
        INFO "Próba instalacji Python przez winget..."
        try {
            winget install --id Python.Python.3.12 --silent --accept-package-agreements --accept-source-agreements 2>&1 | Out-Null
            $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
            $pyVer = (python --version 2>&1).ToString().Trim()
            if ($pyVer -match "Python") { OK "Python zainstalowany: $pyVer"; $pythonOK = $true }
        }
        catch { WARN "Nie udało się zainstalować Python przez winget." }
    }
}
else {
    # Sprawdź pip
    try {
        $pipVer = (pip --version 2>&1).ToString().Trim()
        OK "pip: $pipVer"
    }
    catch { WARN "pip niedostępny." }
}

# ═══════════════════════════════════════════════════════════════════════════
#  KROK 4: OLLAMA (lokalny silnik LLM)
# ═══════════════════════════════════════════════════════════════════════════
STEP "4/7 SPRAWDZANIE OLLAMA (lokalny LLM)"

if (-not $SkipOllama) {
    $ollamaOK = $false
    try {
        $ollamaVer = (ollama --version 2>&1).ToString().Trim()
        if ($ollamaVer -match "ollama") { OK "Ollama: $ollamaVer"; $ollamaOK = $true }
    }
    catch { WARN "Ollama nie znaleziona w PATH." }

    if (-not $ollamaOK -and $internetOK) {
        INFO "Próba instalacji Ollama..."
        try {
            $ollamaInstaller = "$env:TEMP\ollama_setup.exe"
            Invoke-WebRequest -Uri "https://ollama.com/download/ollama-windows-amd64.exe" -OutFile $ollamaInstaller -UseBasicParsing
            Start-Process $ollamaInstaller -ArgumentList "/silent" -Wait
            $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
            $ollamaVer = (ollama --version 2>&1).ToString().Trim()
            if ($ollamaVer -match "ollama") { OK "Ollama zainstalowana: $ollamaVer"; $ollamaOK = $true }
        }
        catch { WARN "Instalacja Ollama nie powiodła się. Kessi użyje tylko cloud." }
    }

    if ($ollamaOK) {
        # Uruchom ollama serve w tle
        INFO "Uruchamiam ollama serve..."
        Start-Process "ollama" -ArgumentList "serve" -WindowStyle Hidden -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 3
        try {
            $r = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 5 -ErrorAction Stop
            OK "Ollama API aktywne. Dostępne modele: $($r.models.Count)"
        }
        catch { WARN "Ollama serve nie odpowiada (sprawdź ręcznie: ollama serve)" }
    }
}
else {
    INFO "Ollama pominięta (-SkipOllama)"
}

# ═══════════════════════════════════════════════════════════════════════════
#  KROK 5: NPM INSTALL (node_modules)
# ═══════════════════════════════════════════════════════════════════════════
STEP "5/7 INSTALACJA ZALEŻNOŚCI NPM"

if (-not (Test-Path $KessiDir)) {
    FAIL "Katalog Kessi nie znaleziony: $KessiDir"
    FAIL "Sklonuj repozytorium lub skopiuj pliki do $KessiDir"
    exit 1
}

$modulesDir = Join-Path $KessiDir "node_modules"
$packageJson = Join-Path $KessiDir "package.json"

if (-not (Test-Path $packageJson)) {
    FAIL "Brak package.json w $KessiDir — to nie jest katalog projektu Kessi!"
    exit 1
}

if ($ForceReinstall -and (Test-Path $modulesDir)) {
    INFO "ForceReinstall: usuwam stare node_modules..."
    Remove-Item $modulesDir -Recurse -Force
}

if (Test-Path $modulesDir) {
    OK "node_modules istnieje (pomijam npm install)"
    INFO "Aby wymusić reinstalację użyj: -ForceReinstall"
}
else {
    INFO "Uruchamiam npm install w $KessiDir..."
    Push-Location $KessiDir
    $npmOutput = npm install 2>&1
    Pop-Location
    
    if ($LASTEXITCODE -eq 0) {
        OK "npm install zakończony pomyślnie."
    }
    else {
        FAIL "npm install zwrócił błąd:"
        $npmOutput | Select-Object -Last 10 | ForEach-Object { Write-Host "    $_" -ForegroundColor Red }
        WARN "Spróbuj ręcznie: cd $KessiDir && npm install"
    }
}

# ═══════════════════════════════════════════════════════════════════════════
#  KROK 6: WERYFIKACJA .env I KLUCZY API
# ═══════════════════════════════════════════════════════════════════════════
STEP "6/7 WERYFIKACJA KONFIGURACJI .env"

$envPath = Join-Path $KessiDir ".env"
$envTemplatePath = Join-Path $KessiDir ".env.template"

if (-not (Test-Path $envPath)) {
    WARN "Brak pliku .env! Tworzę z szablonu..."
    if (Test-Path $envTemplatePath) {
        Copy-Item $envTemplatePath $envPath
        WARN "Skopiowano .env.template → .env. Uzupełnij klucze API!"
    }
    else {
        # Utwórz minimalny .env
        @"
PORT=11435
LOCAL_LLM_API=http://127.0.0.1:1337
LOCAL_MODEL=kessi-brain
OLLAMA_API=http://127.0.0.1:11434
FALLBACK_LOCAL_MODEL=gemma3:latest
# GEMINI_API_KEY=WKLEJ_TUTAJ — https://aistudio.google.com/apikey
GEMINI_MODEL=gemini-2.5-pro
GEMINI_FALLBACK_MODEL=gemini-2.5-flash
SCRUB_FACES=true
INJECT_EXIF=true
MEDIAPIPE_MODE=local
GDRIVE_FOLDER_ID=198QVSPfo2UCKiWXuL98ZOGNag7qI12XM
"@ | Out-File $envPath -Encoding UTF8
        WARN "Utworzono minimalny .env. Uzupełnij GEMINI_API_KEY!"
    }
}
else {
    OK ".env istnieje"
}

# Sprawdź klucze
$envContent = Get-Content $envPath -Raw
$geminiKey = if ($envContent -match "GEMINI_API_KEY=([^\r\n]+)") { $Matches[1].Trim() } else { "" }
$groqKey = if ($envContent -match "GROQ_API_KEY=([^\r\n]+)") { $Matches[1].Trim() } else { "" }

if ($geminiKey -and $geminiKey -notmatch "WKLEJ|#|TWOJ") {
    OK "GEMINI_API_KEY: skonfigurowany"
    # Test połączenia z Gemini API
    if ($internetOK) {
        try {
            $testUrl = "https://generativelanguage.googleapis.com/v1beta/models?key=$geminiKey"
            $resp = Invoke-RestMethod -Uri $testUrl -TimeoutSec 5 -ErrorAction Stop
            OK "Gemini API: POŁĄCZENIE POTWIERDZONE ($($resp.models.Count) modeli)"
        }
        catch {
            WARN "Gemini API: błąd połączenia ($($_.Exception.Message))"
        }
    }
}
else {
    WARN "GEMINI_API_KEY: BRAK lub nieprawidłowy!"
    WARN "Ustaw go w: $envPath"
    WARN "Klucz API: https://aistudio.google.com/apikey (DARMOWY)"
}

if ($groqKey -and $groqKey -notmatch "#") { OK "GROQ_API_KEY: skonfigurowany" }

# ═══════════════════════════════════════════════════════════════════════════
#  KROK 7: START KESSI
# ═══════════════════════════════════════════════════════════════════════════
STEP "7/7 URUCHOMIENIE KESSI"

$startScript = Join-Path $KessiDir "Start-Kessi.ps1"
if (Test-Path $startScript) {
    OK "Znaleziono Start-Kessi.ps1"
    Write-Host ""
    Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor DarkGreen
    Write-Host "  Bootstrap zakończony! Uruchamiam Kessi..." -ForegroundColor Green
    Write-Host "═══════════════════════════════════════════════════════════" -ForegroundColor DarkGreen
    Write-Host ""
    
    & $startScript
}
else {
    FAIL "Brak Start-Kessi.ps1 w $KessiDir"
    INFO "Uruchamiam bezpośrednio KessiBridge.js..."
    Push-Location $KessiDir
    Start-Process "node" -ArgumentList "KessiBridge.js" -WorkingDirectory $KessiDir -PassThru | Out-Null
    Pop-Location
    Start-Sleep -Seconds 5
    Start-Process "http://127.0.0.1:11435/kessi"
}
