# Kessi Hive Mind Agent Invoker v5.0 (Final Version)
# FIX: Corrected the path to the a2a_mcp_server.py script.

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

    $ErrorActionPreference = 'Stop'
    $response = @{}

    try {
        $requestBody = @{ agent = $Agent; prompt = $Prompt } | ConvertTo-Json -Depth 10 -Compress

        $pythonExecutable = "C:\Python314\python.exe"
        # --- THE ONE TRUE FIX --- #
        $mcpServerScript = "E:\Kessi_Demon\A2A-MCP-Server\Server_MCP\a2a_mcp_server.py"

        if (-not (Test-Path $pythonExecutable)) { throw "Python executable not found at: $pythonExecutable" }
        if (-not (Test-Path $mcpServerScript)) { throw "MCP Server script not found at: $mcpServerScript" }

        $process = Start-Process -FilePath $pythonExecutable -ArgumentList "-u `"$mcpServerScript`"" -PassThru -RedirectStandardInput -RedirectStandardOutput -RedirectStandardError -NoNewWindow

        $process.StandardInput.Write($requestBody)
        $process.StandardInput.Close()

        $output = $process.StandardOutput.ReadToEnd()
        $errorOutput = $process.StandardError.ReadToEnd()
        $process.WaitForExit()

        if ($process.ExitCode -ne 0) { throw "Agent process failed with exit code $($process.ExitCode). Stderr: $errorOutput" }

        $response = $output | ConvertFrom-Json

    } catch {
        $response = @{ status = 'FATAL_ERROR'; stage = 'PowerShell Execution'; message = $_.Exception.Message; }
    }

    $response | ConvertTo-Json -Depth 10 | Out-File -FilePath $OutputFile -Encoding utf8 -Force
}
