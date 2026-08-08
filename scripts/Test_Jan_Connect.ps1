# test-jan-api.ps1
# Skrypt testowy dla lokalnego serwera API Jan
# Autor: Leo (dla Jarka - Fotograf, Grafik, Analityk)

$serverUrl = "http://127.0.0.1:1337"
$modelId = "Jan-v3.5-4B-Q4_K_XL"
$apiEndpoint = "$serverUrl/v1/chat/completions"

# Kodowanie UTF-8 bez BOM
$utf8NoBom = New-Object System.Text.UTF8Encoding $false

Write-Host "=== Test API Serwera Jan ===" -ForegroundColor Cyan

# 1. Sprawdzenie, czy serwer jest dostępny
Write-Host "`n[1] Sprawdzam dostępność serwera..." -ForegroundColor Yellow
try {
    $test = Invoke-WebRequest -Uri $serverUrl -Method GET -TimeoutSec 5 -ErrorAction Stop
    Write-Host "   ✓ Serwer odpowiada (status: $($test.StatusCode))" -ForegroundColor Green
}
catch {
    Write-Host "   ✗ Błąd: Serwer nie odpowiada. Upewnij się, że Jan jest uruchomiony." -ForegroundColor Red
    Write-Host "   Szczegóły: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# 2. Sprawdzenie dostępności modelu
Write-Host "`n[2] Sprawdzam listę modeli..." -ForegroundColor Yellow
try {
    $models = Invoke-RestMethod -Uri "$serverUrl/v1/models" -Method GET -ErrorAction Stop
    $modelNames = $models.data | ForEach-Object { $_.id }
    
    if ($modelNames -contains $modelId) {
        Write-Host "   ✓ Model '$modelId' jest dostępny." -ForegroundColor Green
    }
    else {
        Write-Host "   ⚠ Model '$modelId' nie został znaleziony. Dostępne modele:" -ForegroundColor Yellow
        $modelNames | ForEach-Object { Write-Host "      - $_" }
        Write-Host "   Kontynuuję z pierwszym dostępnym modelem..." -ForegroundColor Yellow
        $modelId = $modelNames[0]
    }
}
catch {
    Write-Host "   ✗ Błąd pobierania listy modeli: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# 3. Przygotowanie żądania (Przykład: opis zdjęcia dla portfolio)
Write-Host "`n[3] Wysyłanie testowego żądania..." -ForegroundColor Yellow

$prompt = @"
Jesteś asystentem fotografa i grafika.
Opisz poniższą scenę w sposób artystyczny i techniczny, używając języka polskiego.
Zwróć uwagę na:
- Kompozycję i kadr
- Oświetlenie (kierunek, jakość, barwa)
- Kolorystykę i nastroj
- Potencjalne zastosowanie w projektach graficznych

Scena: "Portret kobiety w świetle zachodzącego słońca, złote godziny, miękkie cienie, tło rozmyte (bokeh), ciepłe odcienie pomarańczu i fioletu."
"@

$body = @{
    model = $modelId
    messages = @(
        @{
            role = "system"
            content = "Jesteś ekspertem od fotografii i grafiki komputerowej. Odpowiadasz w języku polskim."
        },
        @{
            role = "user"
            content = $prompt
        }
    )
    temperature = 0.7
    max_tokens = 512
    top_p = 0.9
} | ConvertTo-Json -Depth 10

$headers = @{
    "Content-Type" = "application/json; charset=utf-8"
}

# Wysyłanie żądania
try {
    $response = Invoke-RestMethod -Uri $apiEndpoint `
        -Method POST `
        -Headers $headers `
        -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) `
        -ErrorAction Stop

    Write-Host "`n[4] Odpowiedź modelu:" -ForegroundColor Cyan
    Write-Host "----------------------------------------" -ForegroundColor Gray
    $generatedText = $response.choices[0].message.content
    Write-Host $generatedText -ForegroundColor White
    Write-Host "----------------------------------------" -ForegroundColor Gray
    Write-Host "Użyto modelu: $modelId" -ForegroundColor Gray
    Write-Host "Tokeny użyte: $($response.usage.total_tokens)" -ForegroundColor Gray
}
catch {
    Write-Host "`n✗ Błąd podczas wysyłania żądania:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader $_.Exception.Response.GetResponseStream()
        $reader.BaseStream.Position = 0
        $reader.DiscardBufferedData()
        $responseBody = $reader.ReadToEnd()
        Write-Host "Szczegóły błędu serwera:" -ForegroundColor Yellow
        Write-Host $responseBody -ForegroundColor Red
    }
}

Write-Host "`n=== Test zakończony ===" -ForegroundColor Cyan