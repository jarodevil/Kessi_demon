# Kessi Hive Mind Agent Invoker v3.0 (Workaround Edition)
# FIX: Redirects all output to a temporary JSON file to bypass stdout bug.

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

    $response = @{}

    try {
        $requestBody = @{ agent = $Agent; prompt = $Prompt } | ConvertTo-Json -Depth 10 -Compress

        $pythonExecutable = "C:\Python314\python.exe"
        $mcpServerScript = "E:\Kessi_Demon\A2A-MCP-Server\Nowy folder\a2a_mcp_server.py"

        $processInfo = New-Object System.Diagnostics.ProcessStartInfo
        $processInfo.FileName = $pythonExecutable
        $processInfo.Arguments = "-u `"$mcpServerScript`""
        $processInfo.RedirectStandardInput = $true
        $processInfo.RedirectStandardOutput = $true
        $processInfo.RedirectStandardError = $true
        $processInfo.UseShellExecute = $false
        $processInfo.CreateNoWindow = $true

        $process = New-Object System.Diagnostics.Process
        $process.StartInfo = $processInfo
        $process.Start() | Out-Null

        $process.StandardInput.Write($requestBody)
        $process.StandardInput.Close()

        $output = $process.StandardOutput.ReadToEnd()
        $errorOutput = $process.StandardError.ReadToEnd()
        $process.WaitForExit()

        if ($process.ExitCode -ne 0) {
            $response = @{ status = 'error'; message = 'Agent process failed'; stderr = $errorOutput }
        } else {
            $response = $output | ConvertFrom-Json
        }
    } catch {
        $response = @{ status = 'error'; message = "PowerShell script exception: $($_.Exception.Message)" }
    }

    $response | ConvertTo-Json -Depth 10 | Out-File -FilePath $OutputFile -Encoding utf8
}
