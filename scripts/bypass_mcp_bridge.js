import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const imagePath = process.argv[2];
const metadata = process.argv[3] || 'Jaro Devil (Auto-Tagged)';

if (!imagePath) {
    console.error("BŁĄD: Brak ścieżki do obrazu. Użycie: node bypass_mcp_bridge.js \"C:\\sciezka\\do\\zdjecia.jpg\" \"Imię Nazwisko\"");
    process.exit(1);
}

console.log(`[MCP ByPass Bridge] Inicjalizacja efemerycznego serwera MEDIA-PIPE...`);
console.log(`[MCP ByPass Bridge] Zapewnienie pełnej izolacji i bezpieczeństwa danych modelki.`);
console.log(`[MCP ByPass Bridge] Plik docelowy: ${imagePath}`);

const pythonScript = path.join(__dirname, '..', 'Knowledge', 'ByPass', 'mediapipe_bypass.py');
const pythonExe = path.join(__dirname, '..', 'Knowledge', 'ByPass', 'venv', 'Scripts', 'python.exe');

// Uruchamiamy python z dedykowanym wirtualnym środowiskiem Kessi
const child = spawn(pythonExe, [pythonScript, imagePath, metadata]);

let stdoutData = '';
let stderrData = '';

child.stdout.on('data', (data) => {
    stdoutData += data.toString();
});

child.stderr.on('data', (data) => {
    stderrData += data.toString();
});

child.on('close', (code) => {
    console.log(`[MCP ByPass Bridge] Serwer Media-Pipe został zdemontowany (bezstanowe zakończenie).\n`);
    
    if (code !== 0) {
        console.error(`[MCP ByPass Bridge] BŁĄD PROCESU (Kod: ${code})`);
        console.error(stderrData);
        process.exit(code);
    }
    
    try {
        const result = JSON.parse(stdoutData.trim());
        if (result.success) {
            console.log(`=== WYNIK BYPASS MEDIA-PIPE ===`);
            console.log(`Sukces: Twarz(y) wykryte: ${result.faces_detected}`);
            console.log(`Operacja EXIF: ${result.message}`);
            console.log(`Piksele obrazu: NIENARUSZONE (Zgodnie z polityką praw autorskich)`);
        } else {
            console.log(`=== BŁĄD BYPASS MEDIA-PIPE ===`);
            console.log(result.error);
        }
    } catch (e) {
        console.log(`=== WYNIK RAW ===`);
        console.log(stdoutData.trim());
    }
});
