# Kessi Hive Mind Agent Invoker v7.0 (Autonomous & Standardized)
# IMPROVEMENT: Complete removal of hanging Python MCP server subprocess.
# IMPROVEMENT: Direct integration with OpenClaw bridge, Gemini API, and Ollama.
# FIX: Properly writes to OutputFile and outputs JSON to stdout to eliminate "(brak wyjscia)".
# FIX: Added automatic self-healing fallback to Gemini/Ollama if OpenClaw is not installed in the system.

[CmdletBinding()]
param(
    [Parameter(Mandatory=$false)]
    [string]$Agent,

    [Parameter(Mandatory=$false)]
    [string]$Prompt,

    [Parameter(Mandatory=$false)]
    [string]$OutputFile
)

function global:Invoke-HiveAgent {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory=$true)]
        [string]$Agent,

        [Parameter(Mandatory=$true)]
        [string]$Prompt,

        [Parameter(Mandatory=$false)]
        [string]$OutputFile
    )

    $ErrorActionPreference = 'Stop'
    $OutputEncoding = [System.Text.Encoding]::UTF8
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8

    $response = @{
        status = 'success'
        task_id = [guid]::NewGuid().ToString()
        session_id = $null
        state = 'completed'
        message = ''
    }

    try {
        # 1. Wczytaj plik .env z katalogu glownego (dynamiczne wykrywanie sciezki)
        $kessiDir = if ($PSScriptRoot) { Split-Path -Parent $PSScriptRoot } else { "E:\Kessi_Demon" }
        $envFile = Join-Path $kessiDir ".env"
        $envVars = @{}
        if (Test-Path $envFile) {
            Get-Content $envFile | ForEach-Object {
                $line = $_.Trim()
                if ($line -and -not $line.StartsWith("#") -and $line -match '^([^=]+)=(.*)$') {
                    $envVars[$Matches[1].Trim()] = $Matches[2].Trim()
                }
            }
        }

        # 2. Przekierowanie wywolania na podstawie wybranego agenta
        if ($Agent -eq 'coder') {
            # Sprawdz, czy openclaw jest zainstalowany/dostepny w systemie
            $openclawExists = $false
            try {
                $check = Get-Command openclaw -ErrorAction SilentlyContinue
                if ($check) { $openclawExists = $true }
            } catch {}

            if ($openclawExists) {
                # Wywolanie lokalnego agenta OpenClaw przez sprawdzony mostek
                $bridgeScript = Join-Path $kessiDir "scripts\openclaw_mcp_bridge.js"
                if (Test-Path $bridgeScript) {
                    # Wykonujemy node z parametrem
                    $rawOutput = node $bridgeScript $Prompt 2>&1 | Out-String
                    
                    # Wyciagamy wlasciwy wynik z sekcji "=== WYNIK OPENCLAW ==="
                    $marker = "=== WYNIK OPENCLAW ==="
                    if ($rawOutput -like "*$marker*") {
                        $idx = $rawOutput.IndexOf($marker)
                        $response.message = $rawOutput.Substring($idx + $marker.Length).Trim()
                    } else {
                        $response.message = $rawOutput.Trim()
                    }
                } else {
                    $openclawExists = $false
                }
            }

            if (-not $openclawExists) {
                # AWARYJNY SELF-HEALING FALLBACK: Gdy brak OpenClaw w systemie, uzyj bezpośrednio Gemini lub Ollama
                $apiKey = $envVars["GEMINI_API_KEY"]
                if ($apiKey) {
                    $model = "gemini-2.5-pro"
                    $uri = "https://generativelanguage.googleapis.com/v1beta/models/$($model):generateContent?key=$apiKey"
                    
                    $bodyObj = @{
                        contents = @(
                            @{
                                parts = @(
                                    @{ text = "Jestes agentem kodujacym (coder). Wykonaj zadanie: $Prompt" }
                                )
                            }
                        )
                    }
                    $bodyJson = $bodyObj | ConvertTo-Json -Depth 10 -Compress
                    $headers = @{ "Content-Type" = "application/json" }
                    
                    $apiRes = Invoke-RestMethod -Uri $uri -Method Post -Body $bodyJson -Headers $headers -ContentType "application/json; charset=utf-8"
                    
                    if ($apiRes.candidates[0].content.parts[0].text) {
                        $response.message = $apiRes.candidates[0].content.parts[0].text
                    } else {
                        $response.message = "Pusta odpowiedz z chmury Gemini (coder fallback)."
                    }
                } else {
                    # Fallback do Ollama
                    $ollamaPort = if ($envVars["OLLAMA_PORT"]) { $envVars["OLLAMA_PORT"] } else { 11434 }
                    $uri = "http://127.0.0.1:$ollamaPort/api/generate"
                    
                    $bodyObj = @{
                        model = if ($envVars["LOCAL_MODEL"]) { $envVars["LOCAL_MODEL"] } else { "gemma:latest" }
                        prompt = "Jestes agentem kodujacym (coder). Wykonaj zadanie: $Prompt"
                        stream = $false
                    }
                    $bodyJson = $bodyObj | ConvertTo-Json -Depth 10 -Compress
                    
                    $apiRes = Invoke-RestMethod -Uri $uri -Method Post -Body $bodyJson -ContentType "application/json; charset=utf-8"
                    $response.message = $apiRes.response
                }
            }
        }
        elseif ($Agent -eq 'architect' -or $Agent -eq 'researcher') {
            # Wywolanie modelu chmurowego przez Gemini API (jesli klucz jest dostepny)
            $apiKey = $envVars["GEMINI_API_KEY"]
            if ($apiKey) {
                $model = if ($Agent -eq 'architect') { "gemini-2.5-pro" } else { "gemini-2.5-flash" }
                $uri = "https://generativelanguage.googleapis.com/v1beta/models/$($model):generateContent?key=$apiKey"
                
                $bodyObj = @{
                    contents = @(
                        @{
                            parts = @(
                                @{ text = $Prompt }
                            )
                        }
                    )
                }
                $bodyJson = $bodyObj | ConvertTo-Json -Depth 10 -Compress
                
                $headers = @{ "Content-Type" = "application/json" }
                $apiRes = Invoke-RestMethod -Uri $uri -Method Post -Body $bodyJson -Headers $headers -ContentType "application/json; charset=utf-8"
                
                if ($apiRes.candidates[0].content.parts[0].text) {
                    $response.message = $apiRes.candidates[0].content.parts[0].text
                } else {
                    $response.message = "Pusta odpowiedz z chmury Gemini."
                }
            } else {
                throw "Brak klucza GEMINI_API_KEY w pliku .env. Nie mozna wywolac agenta chmurowego."
            }
        }
        else {
            # Domyslnie - wywolanie lokalnego modelu Ollama
            $ollamaPort = if ($envVars["OLLAMA_PORT"]) { $envVars["OLLAMA_PORT"] } else { 11434 }
            $uri = "http://127.0.0.1:$ollamaPort/api/generate"
            
            $bodyObj = @{
                model = if ($envVars["LOCAL_MODEL"]) { $envVars["LOCAL_MODEL"] } else { "gemma:latest" }
                prompt = $Prompt
                stream = $false
            }
            $bodyJson = $bodyObj | ConvertTo-Json -Depth 10 -Compress
            
            $apiRes = Invoke-RestMethod -Uri $uri -Method Post -Body $bodyJson -ContentType "application/json; charset=utf-8"
            $response.message = $apiRes.response
        }

    } catch {
        $response.status = 'error'
        $response.state = 'failed'
        $response.message = "BLAD KESSI AGENT INVOKER: " + $_.Exception.Message
    }

    $jsonResponse = $response | ConvertTo-Json -Depth 10

    # Zapisz do pliku raportu (fizyczny plik)
    if ($OutputFile) {
        $jsonResponse | Out-File -FilePath $OutputFile -Encoding utf8 -Force
    }

    # Zwroc JSON na standardowe wyjscie (zapobiega "(brak wyjscia)")
    Write-Output $jsonResponse
}

# --- DIRECT EXECUTION TRIGGER --- #
if ($Agent -and $Prompt) {
    Invoke-HiveAgent -Agent $Agent -Prompt $Prompt -OutputFile $OutputFile
}
