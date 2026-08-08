# Kessi Hive Mind Agent Invoker v4.0 (Paranoid Edition)
# FIX: Captures every possible error stream into the final output file.

function Invoke-HiveAgent {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory=$true)]
        [string]$Agent,

        [Parameter(Mandatory=$true)]
        [string]$Prompt,

        [Parameter(Mandatory=$true)]
        [string]$OutputFile
    )

    $ErrorActionPreference = 'Stop' # Make all errors terminating
    $response = @{}

    try {
        $requestBody = @{ agent = $Agent; prompt = $Prompt } | ConvertTo-Json -Depth 10 -Compress

        $pythonExecutable = "C:\Python314\python.exe"
        $mcpServerScript = "E:\Kessi_Demon\A2A-MCP-Server\Nowy folder\a2a_mcp_server.py"

        # --- CORE DEBUGGING STEP ---
        if (-not (Test-Path $pythonExecutable)) {
            throw "Python executable not found at: $pythonExecutable"
        }
        if (-not (Test-Path $mcpServerScript)) {
            throw "MCP Server script not found at: $mcpServerScript"
        }

        $process = Start-Process -FilePath $pythonExecutable -ArgumentList "-u `"$mcpServerScript`"" -PassThru -RedirectStandardInput -RedirectStandardOutput -RedirectStandardError -NoNewWindow

        $process.StandardInput.Write($requestBody)
        $process.StandardInput.Close()

        $output = $process.StandardOutput.ReadToEnd()
        $errorOutput = $process.StandardError.ReadToEnd()
        $process.WaitForExit()

        if ($process.ExitCode -ne 0) {
            throw "Agent process failed with exit code $($process.ExitCode). Stderr: $errorOutput"
        }

        $response = $output | ConvertFrom-Json

    } catch {
        $response = @{
            status = 'FATAL_ERROR';
            stage = 'PowerShell Execution';
            message = $_.Exception.Message;
            stacktrace = $_.ScriptStackTrace
        }
    }

    # Ensure the output file is ALWAYS written
    $response | ConvertTo-Json -Depth 10 | Out-File -FilePath $OutputFile -Encoding utf8 -Force
}
