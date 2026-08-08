# Wersja 4 - Użycie standardu AES-GCM dla pełnej kompatybilności
function New-VeilFile {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory=$true)]
        [string]$SourcePath,

        [Parameter(Mandatory=$true)]
        [string]$DestinationPath,

        [Parameter(Mandatory=$true)]
        [string]$Key
    )

    if ($Key.Length -ne 32) {
        throw "Key must be 32 characters long."
    }

    $keyBytes = [System.Text.Encoding]::UTF8.GetBytes($Key)
    $contentBytes = [System.IO.File]::ReadAllBytes($SourcePath)

    # GCM wymaga 'nonce' (wektor inicjujący), który musi być unikalny dla każdej operacji
    $nonce = New-Object byte[](12) # Standardowy rozmiar nonce dla GCM to 12 bajtów
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($nonce)

    $aesGcm = New-Object System.Security.Cryptography.AesGcm($keyBytes)
    $cipherText = New-Object byte[]($contentBytes.Length)
    $tag = New-Object byte[](16) # Standardowy rozmiar tagu dla GCM to 16 bajtów

    $aesGcm.Encrypt($nonce, $contentBytes, $cipherText, $tag)

    # Zapisujemy w formacie: nonce (12B) + tag (16B) + ciphertext (reszta)
    $finalPayload = $nonce + $tag + $cipherText
    [System.IO.File]::WriteAllBytes($DestinationPath, $finalPayload)

    $rng.Dispose()

    Write-Host "Successfully created GCM-standard veiled file at: $DestinationPath"
}