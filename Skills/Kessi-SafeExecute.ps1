# Kessi Safe Execution Wrapper v1.0
# Purpose: Executes a script and reliably captures all output streams (stdout, stderr, exit code) into a JSON object.

param(
    [Parameter(Mandatory=$true)]
    [string]$ScriptPath,

    [Parameter(Mandatory=$true)]
    [string]$Arguments,

    [Parameter(Mandatory=$true)]
    [string]$OutputFile
)

$ErrorActionPreference = 'Continue'
$result = @{
    stdout = ''
    stderr = ''
    exitCode = -1
}

try {
    $process = Start-Process -FilePath "powershell.exe" -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$ScriptPath`" $Arguments" -PassThru -RedirectStandardOutput -RedirectStandardError -NoNewWindow
    $process.WaitForExit()

    $result.stdout = $process.StandardOutput.ReadToEnd()
    $result.stderr = $process.StandardError.ReadToEnd()
    $result.exitCode = $process.ExitCode
} catch {
    $result.stderr = "SafeExecute Wrapper Exception: $($_.Exception.Message)"
    $result.exitCode = -1
}

$result | ConvertTo-Json -Depth 5 | Out-File -FilePath $OutputFile -Encoding utf8 -Force
