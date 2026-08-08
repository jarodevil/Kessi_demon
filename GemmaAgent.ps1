# KESSI/MAZEKIN v11.6 - Daemon Edition
# Timestamp: 2026-07-24 12:55
param([string]$Prompt = "Potwierdź gotowość.")

$ApiUrl = "http://127.0.0.1:1337/v1/chat/completions"

# Ręczne budowanie JSONa - zero konwersji, zero ryzyka
# Używamy ucieczki \uXXXX dla polskich znaków, żeby JAN nie zgłupiał
$SafePrompt = $Prompt -replace 'ą', '\u0105' -replace 'ć', '\u0107' -replace 'ę', '\u0119' -replace 'ł', '\u0142' -replace 'ń', '\u0144' -replace 'ó', '\u00f3' -replace 'ś', '\u015b' -replace 'ź', '\u017a' -replace 'ż', '\u017c'
$JsonBody = '{"model":"gemma-4-E4B-it-Q4_K_M","messages":[{"role":"user","content":"' + $SafePrompt + '"}],"stream":false}'

# Wymuszamy kodowanie ASCII, żeby Windows nie wpychał UTF-8 z BOM
$BodyBytes = [System.Text.Encoding]::ASCII.GetBytes($JsonBody)

try {
    $Request = [System.Net.WebRequest]::Create($ApiUrl)
    $Request.Method = "POST"
    $Request.ContentType = "application/json"
    $Request.ContentLength = $BodyBytes.Length
    
    $Stream = $Request.GetRequestStream()
    $Stream.Write($BodyBytes, 0, $BodyBytes.Length)
    $Stream.Close()
    
    $Response = $Request.GetResponse()
    $Reader = New-Object System.IO.StreamReader($Response.GetResponseStream())
    $Result = $Reader.ReadToEnd()
    $Reader.Close()
    
    # Wyciągamy czysty tekst z odpowiedzi
    $Parsed = $Result | ConvertFrom-Json
    Write-Output $Parsed.choices[0].message.content
} catch {
    Write-Host "BŁĄD KRYTYCZNY: $($_.Exception.Message)" -ForegroundColor Red
}
