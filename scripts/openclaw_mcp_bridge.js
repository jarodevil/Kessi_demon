import { spawn } from 'child_process';

const prompt = process.argv[2];

if (!prompt) {
    console.error("BŁĄD: Brak promptu. Użycie: node openclaw_mcp_bridge.js \"Twoje zadanie\"");
    process.exit(1);
}

console.log(`[MCP Bridge] Inicjalizacja efemerycznego agenta OpenClaw...`);
console.log(`[MCP Bridge] Przekazane zadanie: "${prompt.substring(0, 50)}..."\n`);

// Odpalamy instancję CLI OpenClaw (efemeryczny sub-agent)
// Używamy --json aby łatwiej przetworzyć wynik jeśli to możliwe
const child = spawn('openclaw', ['agent', '--message', prompt, '--json'], {
    shell: true
});

let stdoutData = '';
let stderrData = '';

child.stdout.on('data', (data) => {
    stdoutData += data.toString();
});

child.stderr.on('data', (data) => {
    stderrData += data.toString();
});

child.on('close', (code) => {
    if (code !== 0) {
        console.error(`[MCP Bridge] Wystąpił błąd podczas pracy sub-agenta (Kod: ${code})`);
        console.error(`Logi błędu:\n${stderrData}`);
        process.exit(code);
    }
    
    console.log(`[MCP Bridge] Zakończono pracę. Zbieranie wyników...\n`);
    
    try {
        // Próba parsowania jako JSON, openclaw agent --json zwraca sformatowaną odpowiedź
        // W zależności od wersji CLI struktura może się różnić
        const jsonParts = stdoutData.split('\n').filter(line => line.trim().startsWith('{'));
        if (jsonParts.length > 0) {
            const result = JSON.parse(jsonParts[jsonParts.length - 1]);
            console.log(`=== WYNIK OPENCLAW ===\n${result.response || result.message || JSON.stringify(result, null, 2)}`);
        } else {
            console.log(`=== WYNIK OPENCLAW ===\n${stdoutData.trim()}`);
        }
    } catch (e) {
        // Fallback w razie zwykłego tekstu
        console.log(`=== WYNIK OPENCLAW ===\n${stdoutData.trim()}`);
    }
});
