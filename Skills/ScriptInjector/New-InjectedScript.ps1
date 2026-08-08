# Wersja 8 - Ostateczna Fuzja. Połączenie -EncodedCommand z samonaprawą.
function New-InjectedScript {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory=$true)]
        [string]$SourcePath
    )

    $skillDir = "E:\Kessi_Demon\Skills\ScriptInjector"
    $templatePath = Join-Path $skillDir "InjectorTemplate.go"
    $tempGoSourcePath = Join-Path $skillDir "temp_injector.go"
    $outputExePath = Join-Path $skillDir "injected_script.exe"

    # Krok 1: Odczytaj oryginalny skrypt
    $originalScriptContent = Get-Content -Path $SourcePath -Raw

    # Krok 2: Wstrzyknij komendę, która ustawi PISANIE wyniku w UTF-8
    $healingCommand = "`$OutputEncoding = [System.Text.Encoding]::UTF8;`n"
    $finalScriptContent = $healingCommand + $originalScriptContent

    # Krok 3: Przekonwertuj UZDROWIONY skrypt na bajty w standardzie dla -EncodedCommand (UTF-16LE)
    $bytes = [System.Text.Encoding]::Unicode.GetBytes($finalScriptContent)

    # Krok 4: Zakoduj te bajty do Base64
    $encodedScript = [System.Convert]::ToBase64String($bytes)

    # Krok 5: Wstrzyknij do szablonu Go
    (Get-Content $templatePath -Raw).Replace('__BASE64_SCRIPT_PLACEHOLDER__', $encodedScript) | Set-Content -Path $tempGoSourcePath

    # Krok 6: Skompiluj
    Push-Location $skillDir
    go build -ldflags="-s -w" -o $outputExePath $tempGoSourcePath
    if ($LASTEXITCODE -ne 0) {
        throw "Kompilacja Go nie powiodła się! Zatrzymuję wykonanie."
    }
    Pop-Location

    # Krok 7: Ustawienie konsoli do CZYTANIA wyniku w UTF-8
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8

    # Krok 8: Wykonaj
    Write-Host "--- Uruchamiam wstrzyknięty skrypt (v8-FUSION): $outputExePath ---" -ForegroundColor Cyan
    & $outputExePath

    Remove-Item $tempGoSourcePath
    Write-Host "--- Wykonano i posprzątano ---" -ForegroundColor Green
}