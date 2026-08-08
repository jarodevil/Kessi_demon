# Kessi Daemon - Skill: Verify-UrlList.ps1
# Wersja: 1.0
# Autor: Demon_Kessi (autonomiczna generacja)
# Cel: Weryfikuje listę adresów URL z pliku tekstowego i zwraca wynik w formacie JSON.

param(
    [Parameter(Mandatory=$true)]
    [string]$Path
)

if (-not (Test-Path $Path)) {
    Write-Error "Plik nie istnieje: $Path"
    exit 1
}

$urlList = Get-Content $Path

$validUrls = [System.Collections.Generic.List[string]]::new()
$deadUrls = [System.Collections.Generic.List[string]]::new()

foreach ($url in $urlList) {
    $trimmedUrl = $url.Trim()
    if (-not [string]::IsNullOrWhiteSpace($trimmedUrl) -and $trimmedUrl.StartsWith('http')) {
        try {
            Invoke-WebRequest -Uri $trimmedUrl -Method Head -TimeoutSec 10 -UseBasicParsing -ErrorAction Stop -Headers @{"User-Agent"="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"}
            $validUrls.Add($trimmedUrl)
            Write-Host "[OK] $trimmedUrl"
        } catch {
            $deadUrls.Add($trimmedUrl)
            Write-Host "[FAIL] $trimmedUrl"
        }
    }
}

[PSCustomObject]@{ 
    status = 'completed';
    source_file = $Path;
    valid_count = $validUrls.Count;
    dead_count = $deadUrls.Count;
    valid_urls = $validUrls;
    dead_urls = $deadUrls
} | ConvertTo-Json