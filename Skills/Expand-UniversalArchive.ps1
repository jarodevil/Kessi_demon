# Kessi Daemon - Skill: Expand-UniversalArchive.ps1
# Wersja: 1.0
# Autor: Demon_Kessi (autonomiczna generacja)
# Cel: Rozpakowuje archiwa .zip i .rar przy użyciu odpowiednich narzędzi.

param(
    [Parameter(Mandatory=$true)]
    [string]$Path,

    [Parameter(Mandatory=$true)]
    [string]$DestinationPath,

    [switch]$Force
)

# --- Weryfikacja zasobów ---
if (-not (Test-Path $Path)) {
    Write-Error "Plik archiwum nie istnieje: $Path"
    exit 1
}

# Upewnij się, że katalog docelowy istnieje
if (-not (Test-Path $DestinationPath)) {
    Write-Host "Tworzę katalog docelowy: $DestinationPath" -ForegroundColor Gray
    New-Item -Path $DestinationPath -ItemType Directory -Force | Out-Null
}

$sevenZipPath = "C:\Program Files\7-Zip\7z.exe"
$extension = [System.IO.Path]::GetExtension($Path).ToLower()

# --- Główna logika ---
Write-Host "Rozpoczynam rozpakowywanie pliku: $Path"

switch ($extension) {
    '.zip' {
        try {
            Write-Host "Wykryto format .zip, używam wbudowanego Expand-Archive..."
            Expand-Archive -Path $Path -DestinationPath $DestinationPath -Force:$Force -ErrorAction Stop
            Write-Host "Rozpakowywanie .zip zakończone sukcesem." -ForegroundColor Green
        } catch {
            Write-Error "Wystąpił błąd podczas rozpakowywania pliku .zip: $_"
        }
    }
    '.rar' {
        if (-not (Test-Path $sevenZipPath)) {
            Write-Error "Nie znaleziono 7z.exe w lokalizacji: $sevenZipPath. Nie mogę rozpakować pliku .rar"
            exit 1
        }
        try {
            Write-Host "Wykryto format .rar, używam 7-Zip..."
            # Argumenty dla 7-Zip: 'x' (extract with full paths), '-o' (output directory), '-y' (yes to all)
            $arguments = "x `"$Path`" -o`"$DestinationPath`" -y"
            Start-Process -FilePath $sevenZipPath -ArgumentList $arguments -Wait -NoNewWindow
            Write-Host "Rozpakowywanie .rar zakończone sukcesem." -ForegroundColor Green
        } catch {
            Write-Error "Wystąpił błąd podczas rozpakowywania pliku .rar przy użyciu 7-Zip: $_"
        }
    }
    default {
        Write-Error "Nieobsługiwany format archiwum: $extension. Potrafię obsługiwać tylko .zip i .rar."
    }
}
