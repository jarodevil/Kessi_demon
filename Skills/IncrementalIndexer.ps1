# Definicja zmiennych
$knowledgePath = "E:\Kessi_Demon\Knowledge"
$logFilePath = "E:\Kessi_Demon\L4_Permanent\_indexed_files.log"
$batchSize = 20

# Upewnij się, że plik logu istnieje
if (-not (Test-Path $logFilePath)) {
    New-Item -Path $logFilePath -ItemType File | Out-Null
}

# Pobierz listę wszystkich plików źródłowych
$allFiles = Get-ChildItem -Path $knowledgePath -Recurse -File | ForEach-Object { $_.FullName }

# Pobierz listę już zindeksowanych plików (Z POPRAWKĄ ANTY-NULL)
$indexedFiles = @()
if ((Get-Item $logFilePath).Length -gt 0) {
    $indexedFiles = Get-Content $logFilePath -ErrorAction SilentlyContinue
}

# Znajdź pliki do zindeksowania
$filesToIndex = Compare-Object -ReferenceObject $indexedFiles -DifferenceObject $allFiles | Where-Object { $_.SideIndicator -eq '=>' } | ForEach-Object { $_.InputObject }

if ($filesToIndex.Count -eq 0) {
    Write-Output "[INFO] Wszystkie pliki są już zindeksowane. Baza wiedzy jest aktualna."
    exit
}

# Weź pierwszą paczkę
$currentBatch = $filesToIndex | Select-Object -First $batchSize

Write-Output "[INFO] Pozostało $($filesToIndex.Count) plików. Przetwarzam paczkę $($currentBatch.Count) plików..."

# Zwróć listę plików z paczki do przetworzenia przez Kessi
Write-Output "KESSI_BATCH_START"
$currentBatch | ForEach-Object { Write-Output $_ }
Write-Output "KESSI_BATCH_END"