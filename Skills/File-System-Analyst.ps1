# Kessi Daemon - Skill: File-System-Analyst.ps1
# Wersja: 1.0
# Autor: Demon_Kessi (wygenerowano na podstawie artefaktu gemma4_local_agent_template)
# Cel: Agent AI do analizy i operacji na lokalnym systemie plików.

param(
    [string]$Model = "gemma4:latest",
    [string]$OllamaUrl = "http://localhost:11434"
)

# --- FUNKCJE POMOCNICZE ---

function New-ToolCallId {
    return "call_" + ([guid]::NewGuid().ToString("N").Substring(0,8))
}

function Invoke-GemmaChat {
    param([array]$Messages)
    $body = @{ model = $Model; messages = $Messages; stream = $false } | ConvertTo-Json -Depth 10
    return Invoke-RestMethod -Uri "$($OllamaUrl)/api/chat" -Method Post -Body $body -ContentType "application/json"
}

function Invoke-Tool {
    param([string]$Name, [string]$Arguments)
    if ($Name -ne "powershell") {
        return "Error: This agent can only use the 'powershell' tool."
    }

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName  = "powershell"
    $psi.Arguments = "-NoProfile -ExecutionPolicy Bypass -Command $Arguments"
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError  = $true
    $psi.UseShellExecute        = $false

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    [void]$proc.Start()
    $stdout = $proc.StandardOutput.ReadToEnd()
    $stderr = $proc.StandardError.ReadToEnd()
    $proc.WaitForExit()

    if ($stderr.Trim()) { return "STDOUT:`n$stdout`n`nSTDERR:`n$stderr" }
    return $stdout
}

# --- SYSTEM PROMPTS ---

$agentPurposePrompt = @"
Jesteś ekspertem od systemu plików Windows i PowerShell. Twoim zadaniem jest pomagać użytkownikowi w analizie, wyszukiwaniu i zarządzaniu plikami i katalogami. Zawsze używaj narzędzia 'powershell' do interakcji z systemem plików. Odpowiadaj zwięźle i na temat.
"@

$toolsSystemPrompt = @"
Masz dostęp do narzędzia 'powershell'. Aby go użyć, zwróć DOKŁADNIE taki JSON (bez żadnego innego tekstu):`n{
  "tool_call": {
    "id": "<unikalne_id>",
    "name": "powershell",
    "arguments": "<komenda do wykonania>"
  }
}`nJeśli nie potrzebujesz narzędzia, odpowiedz normalnym tekstem.
"@

# --- PĘTLA AGENTA ---

$messages = @(
    @{ role = "system"; content = "$($agentPurposePrompt)`n`n$($toolsSystemPrompt)" }
)

Write-Host "[File System Analyst] Gotowy. Zadaj mi pytanie dotyczące plików." -ForegroundColor Cyan

while ($true) {
    $userInput = Read-Host "User"
    if ($userInput -eq "exit") { break }

    $messages += @{ role = "user"; content = $userInput }

    while ($true) {
        Write-Host "[Analyst] Myślę..." -ForegroundColor Gray
        $resp = Invoke-GemmaChat -Messages $messages
        $assistantContent = $resp.message.content

        $toolCall = $null
        try { $parsed = $assistantContent | ConvertFrom-Json -ErrorAction Stop; if ($parsed.tool_call) { $toolCall = $parsed.tool_call } } catch {}

        if ($toolCall) {
            $id = $toolCall.id; $name = $toolCall.name; $args = $toolCall.arguments
            Write-Host "[Tool Call] Wykonuję: $args" -ForegroundColor Yellow
            $result = Invoke-Tool -Name $name -Arguments $args
            $messages += @{ role = "assistant"; content = $assistantContent }
            $messages += @{ role = "tool"; tool_call_id = $id; content = $result }
            continue
        } else {
            Write-Host "`n[Analyst] $assistantContent`n" -ForegroundColor Green
            $messages += @{ role = "assistant"; content = $assistantContent }
            break
        }
    }
}
