# ═══════════════════════════════════════════════════════════════════════════
#  KESSI WINDOWS SERVICE INSTALLER v1.0
#  Instaluje/usuwa Kessi jako Windows Service używając sc.exe (wbudowane)
#  Kessi startuje automatycznie z systemem, bez logowania użytkownika.
#
#  Użycie:
#    Install:   PowerShell -ExecutionPolicy Bypass -File Install-KessiService.ps1 -Action install
#    Uninstall: PowerShell -ExecutionPolicy Bypass -File Install-KessiService.ps1 -Action uninstall
#    Status:    PowerShell -ExecutionPolicy Bypass -File Install-KessiService.ps1 -Action status
# ═══════════════════════════════════════════════════════════════════════════

param(
    [ValidateSet('install', 'uninstall', 'status', 'start', 'stop', 'restart')]
    [string]$Action = 'status',
    [string]$KessiDir = 'E:\Kessi_Demon',
    [string]$ServiceName = 'DemonKessi'
)

$ErrorActionPreference = 'Continue'

# Sprawdź uprawnienia administratora
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host "[BŁĄD] Ten skrypt wymaga uprawnień Administratora." -ForegroundColor Red
    Write-Host "Uruchom ponownie jako Administrator." -ForegroundColor Yellow
    exit 1
}

function Write-OK { param([string]$m) Write-Host "  ✓ $m" -ForegroundColor Green }
function Write-FAIL { param([string]$m) Write-Host "  ✗ $m" -ForegroundColor Red }
function Write-INFO { param([string]$m) Write-Host "  → $m" -ForegroundColor Cyan }

Write-Host ""
Write-Host "╔══════════════════════════════════════════════════════════╗" -ForegroundColor DarkYellow
Write-Host "║      DEMON_KESSI — Windows Service Manager v1.0         ║" -ForegroundColor Yellow
Write-Host "╚══════════════════════════════════════════════════════════╝" -ForegroundColor DarkYellow
Write-Host ""

# Znajdź node.exe
$nodeExe = (Get-Command node -ErrorAction SilentlyContinue)?.Source
if (-not $nodeExe) {
    Write-FAIL "Node.js nie znaleziony w PATH. Zainstaluj Node.js v18+ i spróbuj ponownie."
    exit 1
}
Write-INFO "Node.js: $nodeExe"

$bridgeScript = Join-Path $KessiDir 'KessiBridge.js'

switch ($Action) {

    'status' {
        $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
        if ($svc) {
            Write-Host "  Serwis: $ServiceName" -ForegroundColor White
            Write-Host "  Status: $($svc.Status)" -ForegroundColor $(if ($svc.Status -eq 'Running') { 'Green' } else { 'Red' })
            Write-Host "  StartType: $($svc.StartType)" -ForegroundColor Cyan
        }
        else {
            Write-INFO "Serwis '$ServiceName' nie jest zainstalowany."
        }

        # Sprawdź czy port 11435 jest zajęty
        $portCheck = netstat -ano 2>$null | Select-String ":11435\s+.*LISTENING"
        if ($portCheck) {
            Write-OK "Port 11435 aktywny — Kessi odpowiada."
            try {
                $resp = Invoke-RestMethod -Uri 'http://127.0.0.1:11435/' -TimeoutSec 3 -ErrorAction Stop
                Write-OK "Kessi online: v$($resp.engine)"
            }
            catch {
                Write-INFO "Port zajęty ale brak odpowiedzi HTTP."
            }
        }
        else {
            Write-FAIL "Port 11435 — NIEAKTYWNY. Kessi nie działa."
        }
    }

    'install' {
        Write-INFO "Instaluję Kessi jako Windows Service: $ServiceName"

        # Sprawdź czy serwis już istnieje
        $existing = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
        if ($existing) {
            Write-INFO "Serwis już istnieje. Zatrzymuję go najpierw..."
            Stop-Service -Name $ServiceName -Force -ErrorAction SilentlyContinue
            sc.exe delete $ServiceName | Out-Null
            Start-Sleep -Seconds 2
        }

        # Sprawdź czy NSSM jest dostępny (preferowane — obsługuje stdout/stderr)
        $nssmExe = Get-Command nssm -ErrorAction SilentlyContinue
        
        if ($nssmExe) {
            Write-INFO "Używam NSSM (Non-Sucking Service Manager)..."
            
            nssm install $ServiceName $nodeExe "KessiBridge.js"
            nssm set $ServiceName AppDirectory $KessiDir
            nssm set $ServiceName DisplayName "Demon Kessi AI Daemon"
            nssm set $ServiceName Description "Demon_Kessi v10.7 — Autonomiczny Agent AI (Neural Architect)"
            nssm set $ServiceName Start SERVICE_AUTO_START
            nssm set $ServiceName AppStdout (Join-Path $KessiDir 'kessi_stdout.log')
            nssm set $ServiceName AppStderr (Join-Path $KessiDir 'kessi_stderr.log')
            nssm set $ServiceName AppRotateFiles 1
            nssm set $ServiceName AppRotateOnline 1
            nssm set $ServiceName AppRotateSeconds 86400
            nssm set $ServiceName AppRotateBytes 5242880
            nssm set $ServiceName AppEnvironmentExtra "NODE_ENV=production"
            
            Write-OK "Serwis zainstalowany przez NSSM."
        }
        else {
            Write-INFO "NSSM nie znaleziony. Używam sc.exe (ograniczone logowanie)..."
            Write-INFO "Zalecane: winget install NSSM.NSSM lub choco install nssm"
            
            # Utwórz wrapper .bat który uruchomi node z odpowiednim środowiskiem
            $wrapperBat = Join-Path $KessiDir 'kessi_service_wrapper.bat'
            @"
@echo off
cd /d "$KessiDir"
set NODE_ENV=production
"$nodeExe" KessiBridge.js >> kessi_stdout.log 2>> kessi_stderr.log
"@ | Out-File $wrapperBat -Encoding ASCII

            $binPath = "cmd.exe /c `"$wrapperBat`""
            sc.exe create $ServiceName binPath= $binPath start= auto DisplayName= "Demon Kessi AI Daemon" | Out-Null
            sc.exe description $ServiceName "Demon_Kessi v10.7 — Autonomiczny Agent AI (Neural Architect)" | Out-Null
            sc.exe failure $ServiceName reset= 60 actions= restart/5000/restart/10000/restart/30000 | Out-Null
            
            Write-OK "Serwis zainstalowany przez sc.exe."
        }

        # Skonfiguruj recovery (restart przy crash)
        sc.exe failure $ServiceName reset= 3600 actions= restart/3000/restart/5000/restart/10000 2>$null | Out-Null

        # Uruchom serwis
        Write-INFO "Uruchamiam serwis..."
        Start-Service -Name $ServiceName -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 5

        $svc = Get-Service -Name $ServiceName
        if ($svc.Status -eq 'Running') {
            Write-OK "Serwis '$ServiceName' działa!"
            Write-OK "Kessi startuje automatycznie z Windows."
            Write-OK "Interface: http://127.0.0.1:11435/kessi"
        }
        else {
            Write-FAIL "Serwis nie uruchomił się. Sprawdź logi:"
            Write-INFO (Join-Path $KessiDir 'kessi_stderr.log')
        }
    }

    'uninstall' {
        Write-INFO "Usuwam serwis: $ServiceName"
        $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
        if (-not $svc) { Write-INFO "Serwis '$ServiceName' nie istnieje."; return }

        Stop-Service -Name $ServiceName -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
        sc.exe delete $ServiceName | Out-Null
        Write-OK "Serwis '$ServiceName' usunięty."
    }

    'start' {
        Start-Service -Name $ServiceName -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 3
        $svc = Get-Service -Name $ServiceName
        if ($svc.Status -eq 'Running') { Write-OK "Kessi uruchomiona." } else { Write-FAIL "Nie udało się uruchomić." }
    }

    'stop' {
        Stop-Service -Name $ServiceName -Force -ErrorAction SilentlyContinue
        Write-OK "Kessi zatrzymana."
    }

    'restart' {
        Stop-Service -Name $ServiceName -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 3
        Start-Service -Name $ServiceName -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 3
        $svc = Get-Service -Name $ServiceName
        Write-OK "Kessi zrestartowana. Status: $($svc.Status)"
    }
}

Write-Host ""
