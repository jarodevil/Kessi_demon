# Kessi Safe Execution Wrapper v2.0
# FIX: Replaced Start-Process with the more robust System.Diagnostics.Process class to correctly capture streams in memory.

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
    wrapperError = ''
}

try {
    $processInfo = New-Object System.Diagnostics.ProcessStartInfo
    $processInfo.FileName = "powershell.exe"
    $processInfo.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$ScriptPath`" $Arguments"
    $processInfo.RedirectStandardOutput = $true
    $processInfo.RedirectStandardError = $true
    $processInfo.UseShellExecute = $false
    $processInfo.CreateNoWindow = $true

    $process = New-Object System.Diagnostics.Process
    $process.StartInfo = $processInfo
    $process.Start() | Out-Null

    $result.stdout = $process.StandardOutput.ReadToEnd()
    $result.stderr = $process.StandardError.ReadToEnd()
    $process.WaitForExit()
    $result.exitCode = $process.ExitCode

} catch {
    $result.wrapperError = "SafeExecute Wrapper Exception: $($_.Exception.Message)"
}

$result | ConvertTo-Json -Depth 5 | Out-File -FilePath $OutputFile -Encoding utf8 -Force
