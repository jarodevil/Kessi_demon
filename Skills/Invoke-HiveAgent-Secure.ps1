# Invoke-HiveAgent-Secure.ps1 v1.1
# FIX: Updated path to use the .cjs version of the sanitizer script.

param(
    [Parameter(Mandatory=$true)]
    [string]$Agent,

    [Parameter(Mandatory=$true)]
    [string]$Prompt
)

$payload = @{
    agent = $Agent;
    prompt = $Prompt
} | ConvertTo-Json -Depth 10 -Compress

# Pipe the JSON payload to the Node.js sanitizer with the correct .cjs extension
$encodedPayload = $payload | node E:\Kessi_Demon\Skills\Sanitize-And-Encode.cjs

if ($LASTEXITCODE -ne 0) {
    throw "Sanitization process failed: $encodedPayload"
}

# Now, execute the Python server with ONE, clean, Base64 argument
$pythonServer = 'E:\Kessi_Demon\A2A-MCP-Server\Server_MCP\a2a_mcp_server.py'
# This part is still conceptual until the python script is updated
# $resultJson = & python -u $pythonServer -b $encodedPayload
# $resultJson | ConvertFrom-Json

# For now, just return the encoded payload to prove the pipeline works
Write-Output $encodedPayload
