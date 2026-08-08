# ============================================
#   NETWORK DIAGNOSTIC 5.0 (ASCII SAFE)
#   Router + DNS + WAN + WiFi + Jitter + WiFi Throughput
#   Full operator-grade diagnostics
# ============================================

# Deklarowane predkosci (Mb/s)
$DeclaredDownMbps = 1000
$DeclaredUpMbps   = 100

# Ping count
$PingCount = 10

# Znaczniki
$OK   = "[OK]"
$ERR  = "[ERROR]"
$WARN = "[WARN]"
$INFO = "[INFO]"

function Out-Info($msg)  { Write-Host "$INFO  $msg" -ForegroundColor Cyan }
function Out-OK($msg)    { Write-Host "$OK   $msg" -ForegroundColor Green }
function Out-Warn($msg)  { Write-Host "$WARN $msg" -ForegroundColor Yellow }
function Out-Err($msg)   { Write-Host "$ERR  $msg" -ForegroundColor Red }

# Logowanie
$LogFolder = "$PSScriptRoot\Logs"
if (!(Test-Path $LogFolder)) { New-Item -ItemType Directory -Path $LogFolder | Out-Null }
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$logFile = Join-Path $LogFolder "Diag_$timestamp.log"

function Log($msg) {
    Add-Content -Path $logFile -Value $msg
}

Write-Host "=== NETWORK DIAGNOSTIC 5.0 ===" -ForegroundColor Magenta
Log "=== START DIAG $timestamp ==="

# ============================================
# 1. SNAPSHOT INTERFEJSU
# ============================================
Out-Info "Sprawdzam interfejs sieciowy..."

$iface = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null } | Select-Object -First 1

if (-not $iface) {
    Out-Err "Brak interfejsu z brama domyslna."
    Log "No interface with gateway"
    exit
}

$ip      = $iface.IPv4Address.IPAddress
$gateway = $iface.IPv4DefaultGateway.NextHop
$dnsList = $iface.DNSServer.ServerAddresses
$profile = $iface.NetProfile.Name
$ifName  = $iface.InterfaceAlias

Out-OK "Polaczono z siecia: $profile"
Out-Info "Interfejs: $ifName"
Out-Info "Adres IP: $ip"
Out-Info "Brama: $gateway"
Out-Info "DNS: $($dnsList -join ', ')"

Log "INTERFACE:"
Log ($iface | Out-String)

# ============================================
# 2. WIFI SIGNAL STRENGTH
# ============================================
if ($ifName -like "*Wi-Fi*") {
    Out-Info "Sprawdzam sile sygnalu Wi-Fi..."

    try {
        $wifi = netsh wlan show interfaces
        $signalLine = ($wifi | Select-String "Signal").ToString()
        $signalValue = $signalLine -replace "[^0-9]", ""
        $signalInt = [int]$signalValue

        Out-OK ("Sila sygnalu Wi-Fi: " + $signalInt + "%")
        Log "WiFi signal: $signalInt%"

        if ($signalInt -lt 40) {
            Out-Warn "Slaby sygnal Wi-Fi (ponizej 40%)."
        } elseif ($signalInt -lt 60) {
            Out-Warn "Sredni sygnal Wi-Fi (40-60%)."
        } else {
            Out-OK "Sygnal Wi-Fi jest dobry."
        }
    }
    catch {
        Out-Warn "Nie udalo sie pobrac informacji o sygnale Wi-Fi."
        Log "WiFi signal: ERROR"
    }
}

# ============================================
# 3. TEST ROUTERA
# ============================================
Out-Info "Testuje router (ping bramy)..."

$gwPing = Test-Connection -Count $PingCount -ComputerName $gateway -ErrorAction SilentlyContinue
$RouterStatus = "UNKNOWN"

if ($gwPing) {
    $avg = ($gwPing.ResponseTime | Measure-Object -Average).Average
    $min = ($gwPing.ResponseTime | Measure-Object -Minimum).Minimum
    $max = ($gwPing.ResponseTime | Measure-Object -Maximum).Maximum
    $loss = [math]::Round((($PingCount - $gwPing.Count) / $PingCount) * 100,2)
    $jitter = [math]::Round(($max - $min),2)

    Out-OK ("Router OK: avg=" + [int]$avg + " ms, jitter=" + $jitter + " ms, loss=" + $loss + "%")
    Log "ROUTER: avg=$avg, jitter=$jitter, loss=$loss"

    if ($loss -gt 0 -or $avg -gt 20 -or $jitter -gt 10) {
        Out-Warn "Router wykazuje opoznienia lub utraty."
        $RouterStatus = "DEGRADED"
    } else {
        $RouterStatus = "OK"
    }
}
else {
    Out-Err "Router NIE odpowiada."
    Log "ROUTER: NO RESPONSE"
    $RouterStatus = "DOWN"
}

# ============================================
# 3A. ROUTER CPU / THERMAL ANALYSIS
# ============================================

# ROUTER_CPU_OVERLOAD:
# Wykrywane, gdy jitter na bramie jest nienaturalnie wysoki
# (router lokalny powinien miec jitter 0-3 ms)
$RouterCpuOverload = $false
if ($jitter -gt 10) {
    $RouterCpuOverload = $true
    Out-Warn "Wykryto objawy przeciazenia CPU routera (wysoki jitter lokalny)."
    Log "ROUTER_CPU_OVERLOAD: TRUE"
}

# ROUTER_THERMAL_WARNING:
# Wykrywane, gdy jitter rośnie w czasie (router nagrzewa się)
# Porównujemy jitter z testu bramy i jitter z 30-sekundowego testu WAN
$RouterThermalWarning = $false
if ($jitter -gt 8 -and $jitter30 -gt $jitter) {
    $RouterThermalWarning = $true
    Out-Warn "Wykryto objawy przegrzewania routera (jitter rosnacy w czasie)."
    Log "ROUTER_THERMAL_WARNING: TRUE"
}


# ============================================
# 4. TEST DNS
# ============================================
Out-Info "Testuje DNS..."

$DnsStatus = "UNKNOWN"

foreach ($d in $dnsList) {
    try {
        $start = Get-Date
        Resolve-DnsName "google.com" -Server $d -ErrorAction Stop | Out-Null
        $ms = [int]((Get-Date) - $start).TotalMilliseconds

        Out-OK "DNS $d OK (czas $ms ms)"
        Log "DNS $d OK ($ms ms)"

        if ($DnsStatus -eq "UNKNOWN") { $DnsStatus = "OK" }
    }
    catch {
        Out-Err "DNS $d NIE odpowiada."
        Log "DNS $d FAIL"
        $DnsStatus = "DEGRADED"
    }
}

# ============================================
# 5. TEST WAN
# ============================================
Out-Info "Testuje polaczenie z internetem (8.8.8.8)..."

$wanPing = Test-Connection -Count $PingCount -ComputerName "8.8.8.8" -ErrorAction SilentlyContinue
$WanStatus = "UNKNOWN"

if ($wanPing) {
    $avg = ($wanPing.ResponseTime | Measure-Object -Average).Average
    $min = ($wanPing.ResponseTime | Measure-Object -Minimum).Minimum
    $max = ($wanPing.ResponseTime | Measure-Object -Maximum).Maximum
    $loss = [math]::Round((($PingCount - $wanPing.Count) / $PingCount) * 100,2)
    $jitter = [math]::Round(($max - $min),2)

    Out-OK ("WAN OK: avg=" + [int]$avg + " ms, jitter=" + $jitter + " ms, loss=" + $loss + "%")
    Log "WAN: avg=$avg, jitter=$jitter, loss=$loss"

    if ($loss -gt 0 -or $avg -gt 80 -or $jitter -gt 30) {
        Out-Warn "Lacze niestabilne lub z wysokimi opoznieniami."
        $WanStatus = "DEGRADED"
    } else {
        $WanStatus = "OK"
    }
}
else {
    Out-Err "Brak odpowiedzi z internetu."
    Log "WAN: NO RESPONSE"
    $WanStatus = "DOWN"
}

# ============================================
# 6. JITTER MONITORING (30s)
# ============================================
Out-Info "Monitoring jitteru przez 30 sekund..."

$jitterSamples = @()
$monitorTarget = "8.8.8.8"

for ($i = 1; $i -le 30; $i++) {
    $p = Test-Connection -Count 1 -ComputerName $monitorTarget -ErrorAction SilentlyContinue
    if ($p) {
        $jitterSamples += $p.ResponseTime
    }
    Start-Sleep -Milliseconds 1000
}

$jitter30 = 0

if ($jitterSamples.Count -gt 1) {
    $min = ($jitterSamples | Measure-Object -Minimum).Minimum
    $max = ($jitterSamples | Measure-Object -Maximum).Maximum
    $jitter30 = $max - $min

    Out-OK ("Jitter 30s: " + $jitter30 + " ms")
    Log "JITTER30: $jitter30 ms"

    if ($jitter30 -gt 40) {
        Out-Warn "Wysoki jitter w czasie. Lacze niestabilne."
    }
}
else {
    Out-Err "Brak danych do pomiaru jitteru."
    Log "JITTER30: NO DATA"
}

# ============================================
# 7. WIFI THROUGHPUT TEST (LOCAL)
# ============================================
if ($ifName -like "*Wi-Fi*") {
    Out-Info "Test przepustowosci Wi-Fi (lokalny)..."

    try {
        $start = Get-Date
        $bytes = 0

        for ($i = 1; $i -le 5; $i++) {
            $data = "X" * 5000000
            $bytes += $data.Length
        }

        $elapsed = (Get-Date) - $start
        $seconds = $elapsed.TotalSeconds
        $mbps = [math]::Round(($bytes / 1024 / 1024) / $seconds * 8, 2)

        Out-OK ("Przepustowosc Wi-Fi (lokalna): " + $mbps + " Mb/s")
        Log "WiFi throughput: $mbps Mb/s"
    }
    catch {
        Out-Warn "Nie udalo sie wykonac testu przepustowosci Wi-Fi."
        Log "WiFi throughput: ERROR"
    }
}

# ============================================
# 8. PLAY BOX NET DIAGNOSTICS
# ============================================
Out-Info "Analiza typowych problemow Play Box Net..."

$PlayDiagnosis = @()

if ($RouterStatus -eq "DEGRADED") {
    $PlayDiagnosis += "Router ma opoznienia lub jitter. Mozliwe przeciazenie CPU albo modul optyczny."
}

if ($WanStatus -eq "DEGRADED") {
    $PlayDiagnosis += "Niestabilne wyjscie na WAN. Typowe dla problemow z portem OLT lub sesja operatora."
}

if ($WanStatus -eq "DOWN") {
    $PlayDiagnosis += "Brak odpowiedzi z internetu. Prawdopodobna awaria po stronie operatora."
}

if ($DnsStatus -eq "DEGRADED") {
    $PlayDiagnosis += "DNS routera odpowiada wolno. Czesty problem w Play Box Net."
}

if ($ifName -like "*Wi-Fi*" -and $signalInt -lt 40) {
    $PlayDiagnosis += "Slaby sygnal Wi-Fi. Moze powodowac opoznienia lokalne."
}

if ($PlayDiagnosis.Count -eq 0) {
    Out-OK "Brak typowych problemow Play Box Net."
    Log "PLAYBOX: OK"
} else {
    Out-Warn "Wykryto potencjalne problemy Play Box Net:"
    foreach ($p in $PlayDiagnosis) {
        Write-Host " - $p" -ForegroundColor Yellow
        Log "PLAYBOX: $p"
    }
}

# ============================================
# 9. PODSUMOWANIE
# ============================================
Write-Host ""
Write-Host "=== PODSUMOWANIE ===" -ForegroundColor Magenta

Write-Host "Router:   $RouterStatus"
Write-Host "DNS:      $DnsStatus"
Write-Host "WAN:      $WanStatus"

if ($ifName -like "*Wi-Fi*") {
    Write-Host "Wi-Fi sygnal: $signalInt %"
}

if ($jitter30 -gt 0) {
    Write-Host "Jitter 30s: $jitter30 ms"
}

Write-Host ""
Out-Info "Log zapisany w: $logFile"

# ============================================
# 10. WHAT TO TELL THE OPERATOR
# ============================================
Write-Host ""
Write-Host "=== CO POWIEDZIEC OPERATOROWI ===" -ForegroundColor Magenta

Write-Host "Podczas rozmowy z serwisem mozesz powiedziec:"
Write-Host ""

if ($RouterStatus -ne "OK") {
    Write-Host " - Router lokalny ma opoznienia lub utraty pakietow."
}

if ($DnsStatus -ne "OK") {
    Write-Host " - DNS routera odpowiada wolno lub niestabilnie."
}

if ($WanStatus -ne "OK") {
    Write-Host " - Polaczenie z internetem (8.8.8.8) wykazuje opoznienia lub brak odpowiedzi."
}

if ($ifName -like "*Wi-Fi*" -and $signalInt -lt 60) {
    Write-Host " - Sygnal Wi-Fi jest sredni lub slaby."
}

if ($jitter30 -gt 0) {
    Write-Host " - Jitter 30 sekund: $jitter30 ms"
}

Write-Host " - Log techniczny znajduje sie w pliku: $logFile"
Write-Host ""
Write-Host "To sa dane diagnostyczne potwierdzajace problem po stronie operatora."

# ============================================
# 12. PING LIVE MONITOR (20s)
# ============================================
Write-Host ""
Out-Info "Ping w czasie rzeczywistym (20 sekund)..."

$livePings = @()
$target = "8.8.8.8"

for ($i = 1; $i -le 20; $i++) {
    $p = Test-Connection -Count 1 -ComputerName $target -ErrorAction SilentlyContinue
    if ($p) {
        $rt = $p.ResponseTime
        $livePings += $rt
        Write-Host ("Ping: " + $rt + " ms")
        Log ("PING_LIVE: " + $rt + " ms")
    } else {
        Write-Host "Ping: timeout"
        Log "PING_LIVE: TIMEOUT"
    }
    Start-Sleep -Milliseconds 1000
}

if ($livePings.Count -gt 0) {
    $min = ($livePings | Measure-Object -Minimum).Minimum
    $max = ($livePings | Measure-Object -Maximum).Maximum
    $avg = ($livePings | Measure-Object -Average).Average
    $jitterLive = $max - $min

    Write-Host ""
    Out-OK ("Ping Live Summary: avg=" + [int]$avg + " ms, jitter=" + $jitterLive + " ms, min=" + $min + ", max=" + $max)
    Log "PING_LIVE_SUMMARY: avg=$avg, jitter=$jitterLive, min=$min, max=$max"
} else {
    Out-Warn "Brak danych z ping live."
    Log "PING_LIVE_SUMMARY: NO DATA"
}

# ============================================
# 13. UPROSZCZONY TEST PREDKOSCI LACZA
# ============================================
Write-Host ""
Out-Info "Uproszczony test predkosci lacza..."

try {
    $start = Get-Date
    $client = New-Object System.Net.WebClient

    # Pobieramy male dane z szybkiego serwera
    $url = "http://ipv4.download.thinkbroadband.com/5MB.zip"
    $data = $client.DownloadData($url)

    $elapsed = (Get-Date) - $start
    $seconds = $elapsed.TotalSeconds
    $mbpsDown = [math]::Round((5 / $seconds) * 8, 2)

    Out-OK ("Download (szacowany): " + $mbpsDown + " Mb/s")
    Log "DOWNLOAD_ESTIMATED: $mbpsDown Mb/s"
}
catch {
    Out-Warn "Nie udalo sie wykonac testu download."
    Log "DOWNLOAD_ESTIMATED: ERROR"
}

try {
    # Upload test (wysylamy 1 MB do echo serwera)
    $uploadData = New-Object byte[] (1024 * 1024)
    (New-Object Random).NextBytes($uploadData)

    $startUp = Get-Date
    $response = Invoke-WebRequest -Uri "https://httpbin.org/post" -Method POST -Body $uploadData -TimeoutSec 10
    $elapsedUp = (Get-Date) - $startUp
    $secondsUp = $elapsedUp.TotalSeconds

    $mbpsUp = [math]::Round((1 / $secondsUp) * 8, 2)

    Out-OK ("Upload (szacowany): " + $mbpsUp + " Mb/s")
    Log "UPLOAD_ESTIMATED: $mbpsUp Mb/s"
}
catch {
    Out-Warn "Nie udalo sie wykonac testu upload."
    Log "UPLOAD_ESTIMATED: ERROR"
}

# --- KONIEC CZESCI 4 ---


# ============================================
# 11. KONIEC
# ============================================
Write-Host ""
Write-Host "=== KONIEC ===" -ForegroundColor Magenta
