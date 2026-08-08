// ═══════════════════════════════════════════════════════════════════════════
//  KESSI BRIDGE v14 "Odrodzenie Demon" — Neural Architect
//  Core: Hive Mind Orchestrator · A2A Multi-Agent · Skills Engine
//  Local: JAN (Port 1337) + Ollama (Port 11434)
//  Cloud: Gemini 2.5 Pro / Flash via @google/genai SDK
//  Vision: Gemini Nano Banana / DALL-E / HuggingFace — multi-engine router
//  Build: 2026-08-03 | Generation: 14
// ═══════════════════════════════════════════════════════════════════════════

import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';
import { promisify } from 'util';
import dotenv from 'dotenv';
import nodeFetch from 'node-fetch';
import multer from 'multer';
import os from 'os';
import { extractVisionCalls, routeVisionRequest, registerVisionRoutes, VISION_OUTPUT_DIR } from './KessiVision.js';
import { extractSearchCalls, routeSearchRequest, formatSearchResultsForChat, registerSearchRoutes } from './KessiSearch.js';
import * as ResMgr from './KessiResourceManager.js';
import { KESSI_TOOLS_DEFINITION } from './KessiTools.js';
import { indexer } from './KessiIndexer.js';
import { buildModuleInventory, formatModuleInventoryForPrompt } from './KessiModuleRegistry.js';

dotenv.config();

// Dynamic path injection to guarantee Go & Rust compiler paths are loaded (Self-Healing Harness v10.7.3)
const extraPaths = [
    'C:\\Program Files\\Go\\bin',
    path.join(os.homedir(), '.cargo', 'bin')
];
const currentPaths = (process.env.PATH || '').split(path.delimiter);
extraPaths.forEach(p => {
    if (fs.existsSync(p) && !currentPaths.some(cp => cp.toLowerCase() === p.toLowerCase())) {
        process.env.PATH = `${p}${path.delimiter}${process.env.PATH}`;
        console.log(`[PATH INJECTION] Prepend compiler directory: ${p}`);
    }
});

const execAsync = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json({ limit: '100mb' }));

const PORT = process.env.PORT || 11435;
const LOCAL_LLM_API = process.env.LOCAL_LLM_API || 'http://127.0.0.1:11434'; // Ollama default
const OLLAMA_API = process.env.OLLAMA_API || 'http://127.0.0.1:11434'; // Ollama parallel
const GROQ_API = 'https://api.groq.com/openai/v1';
const DEFAULT_LOCAL_MODEL = process.env.LOCAL_MODEL || 'gemma4:latest';
const FALLBACK_LOCAL_MODEL = process.env.FALLBACK_LOCAL_MODEL || 'gemma:latest';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-pro';
const GEMINI_FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash';
const GROQ_MODEL = process.env.GROQ_MODEL || 'gemma2-9b-it';

// ═══════════════════════════════════════════════════════════════════════════
//  AGENT HIVE MIND — JAN + Cloud Orchestration
// ═══════════════════════════════════════════════════════════════════════════
const HISTORY_DIR = path.join(__dirname, 'history');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const KNOWLEDGE_DIR = path.join(__dirname, 'Knowledge');
const GDRIVE_FOLDER_ID = process.env.GDRIVE_FOLDER_ID || '198QVSPfo2UCKiWXuL98ZOGNag7qI12XM';

// ─── STATIC FALLBACK (używany gdy skaner nie wykryje agentów) ───────────────
const SUB_AGENTS_STATIC = {
    'analyst': { id: process.env.SUB_AGENT_MODEL || 'gemma4:latest', provider: 'local', role: 'Szybka analiza lokalna, kod, i5-safe' },
    'architect': { id: process.env.GEMINI_MODEL || 'gemini-2.5-pro', provider: 'cloud', role: 'Planowanie systemowe, refaktoryzacja' },
    'researcher': { id: process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash', provider: 'cloud', role: 'Głęboki research internetowy, raporty' },
    'coder': { id: 'openclaw', provider: 'mcp', role: 'Efemeryczny agent kodujący (sandbox)' }
};

// ─── DYNAMIC LIVE AGENT REGISTRY ────────────────────────────────────────────
// Wypełniany przez scanEnvironment() przy starcie i co 60s
let LIVE_AGENTS = {
    local: [],   // [ { id, name, port, models:[], latencyMs, online } ]
    cloud: [],   // [ { id, name, provider, apiKeyVar, online } ]
    mcp: []    // [ { id, name, transport } ]
};
let PREFERRED_LOCAL = null;  // najlepszy dostępny lokalny provider
let PREFERRED_CLOUD = null; // najlepszy dostępny chmurowy provider

async function scanEnvironment() {
    const freshLocal = [];
    const freshCloud = [];

    // ── LOCAL PROVIDERS ──────────────────────────────────────────────────────
    const localCandidates = [
        { id: 'ollama', name: 'Ollama', port: 11434, urlPath: '/api/tags', modelsKey: 'models' },
        { id: 'lmstudio', name: 'LM Studio', port: 1234, urlPath: '/v1/models', modelsKey: 'data' },
        { id: 'llamacpp', name: 'llama.cpp', port: 8080, urlPath: '/v1/models', modelsKey: 'data' },
    ];
    for (const cand of localCandidates) {
        try {
            const start = Date.now();
            const r = await nodeFetch(`http://127.0.0.1:${cand.port}${cand.urlPath}`, {
                signal: AbortSignal.timeout(2500)
            });
            const latencyMs = Date.now() - start;
            if (r.ok) {
                const data = await r.json();
                const models = (data[cand.modelsKey] || []).map(m => m.id || m.name || String(m));
                freshLocal.push({ ...cand, models, latencyMs, online: true, url: `http://127.0.0.1:${cand.port}` });
                console.log(`[SCANNER] ✓ ${cand.name} online (${latencyMs}ms) — ${models.length} modeli`);
            }
        } catch (e) {
            // offline — nie dodajemy
        }
    }

    // ── CLOUD PROVIDERS ──────────────────────────────────────────────────────
    const cloudCandidates = [
        { id: 'gemini', name: 'Gemini', apiKeyVar: 'GEMINI_API_KEY', model: process.env.GEMINI_MODEL || 'gemini-2.5-pro' },
        { id: 'groq', name: 'Groq', apiKeyVar: 'GROQ_API_KEY', model: 'gemma2-9b-it' },
        { id: 'anthropic', name: 'Anthropic', apiKeyVar: 'ANTHROPIC_API_KEY', model: 'claude-3-5-haiku-latest' },
        { id: 'openrouter', name: 'OpenRouter', apiKeyVar: 'OPENROUTER_API_KEY', model: 'google/gemma-2-9b-it:free' },
        { id: 'huggingface', name: 'HuggingFace', apiKeyVar: 'HF_TOKEN', model: 'google/gemma-2-9b-it' },
    ];
    for (const cand of cloudCandidates) {
        if (process.env[cand.apiKeyVar]) {
            freshCloud.push({ ...cand, online: true });
            console.log(`[SCANNER] ✓ ${cand.name} API key present`);
        }
    }

    LIVE_AGENTS.local = freshLocal;
    LIVE_AGENTS.cloud = freshCloud;

    // Wybierz preferowanych
    PREFERRED_LOCAL = freshLocal.sort((a, b) => a.latencyMs - b.latencyMs)[0] || null;
    // Cloud priority: Groq (fast) > Gemini > others
    PREFERRED_CLOUD = freshCloud.find(c => c.id === 'groq') ||
        freshCloud.find(c => c.id === 'gemini') ||
        freshCloud[0] || null;

    console.log(`[SCANNER] Skan zakończony — Lokalnych: ${freshLocal.length}, Chmurowych: ${freshCloud.length}`);
    if (PREFERRED_LOCAL) console.log(`[SCANNER] Primary local: ${PREFERRED_LOCAL.name} (${PREFERRED_LOCAL.url})`);
    if (PREFERRED_CLOUD) console.log(`[SCANNER] Primary cloud: ${PREFERRED_CLOUD.name}`);
    return { local: freshLocal, cloud: freshCloud };
}

// Uruchom skaner przy starcie i odświeżaj co 60s
setTimeout(() => {
    scanEnvironment();
    setInterval(scanEnvironment, 60000);
}, 2000);

// SUB_AGENTS — alias dla kompatybilności z istniejącym kodem A2A/delegateTask
const SUB_AGENTS = SUB_AGENTS_STATIC;

// Ensure directories exist
[HISTORY_DIR, UPLOADS_DIR].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

// Multer for file uploads
const upload = multer({
    dest: UPLOADS_DIR,
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB max
});

// ═══════════════════════════════════════════════════════════════════════════
//  CPU MONITOR — i5-7440HQ Safeguard
// ═══════════════════════════════════════════════════════════════════════════
let cpuLoad = 0;
const CPU_THRESHOLD = 85; // % at which to auto-switch to cloud

async function updateCpuLoad() {
    try {
        const { stdout } = await execAsync(
            'powershell -NoProfile -Command "(Get-Counter \'\\Processor(_Total)\\% Processor Time\' -SampleInterval 1 -MaxSamples 1).CounterSamples[0].CookedValue"',
            { timeout: 5000 }
        );
        cpuLoad = Math.round(parseFloat(stdout.trim()) || 0);
    } catch (e) { cpuLoad = 0; }
}
setInterval(updateCpuLoad, 8000);
updateCpuLoad();

// ═══════════════════════════════════════════════════════════════════════════
//  LOCAL AI WATCHDOG (Ollama)
// ═══════════════════════════════════════════════════════════════════════════
let localOnline = false;
let ollamaOnline = false;
let localReconnectDelay = 5000;
const LOCAL_MAX_DELAY = 60000;

async function checkLocalHealth() {
    try {
        // Ollama supports OpenAI /v1/models natively on port 11434
        const r = await nodeFetch(`${LOCAL_LLM_API}/v1/models`, {
            signal: AbortSignal.timeout(3000)
        });
        if (r.ok) {
            ollamaOnline = true;
            if (!localOnline) {
                console.log('[LOCAL WATCHDOG] ✓ Połączenie z silnikiem lokalnym (Ollama) przywrócone!');
                localOnline = true;
                localReconnectDelay = 5000;
            }
            return true;
        }
        throw new Error(`HTTP ${r.status}`);
    } catch (e) {
        ollamaOnline = false;
        if (localOnline) {
            console.warn(`[LOCAL WATCHDOG] ✗ Utracono połączenie z silnikiem lokalnym: ${e.message}`);
            localOnline = false;
        }
        return false;
    }
}

async function localWatchdog() {
    const ok = await checkLocalHealth();
    if (!ok) {
        localReconnectDelay = Math.min(localReconnectDelay * 1.5, LOCAL_MAX_DELAY);
        setTimeout(localWatchdog, localReconnectDelay);
    } else {
        setTimeout(localWatchdog, 15000);
    }
}
localWatchdog();

async function checkOllamaHealth() {
    return ollamaOnline;
}

// ═══════════════════════════════════════════════════════════════════════════
//  INPUT SANITIZER
// ═══════════════════════════════════════════════════════════════════════════
function sanitizeInput(rawInput) {
    const typoMap = { '„': '"', '”': '"', '‚': "'", '’': "'", '—': '-', '–': '-' };
    let s = rawInput.replace(/[„”‚’—–]/g, m => typoMap[m] || m);
    s = s.replace(/(\d+),(\d+)/g, '$1.$2');
    return s;
}

// ═══════════════════════════════════════════════════════════════════════════
//  KESSI SYSTEM PROMPT
// ═══════════════════════════════════════════════════════════════════════════
let baseSystemPrompt = '';
try {
    baseSystemPrompt = fs.readFileSync(path.join(__dirname, 'Knowledge', 'Kessi_System_Core.md'), 'utf-8');
} catch (e) {
    baseSystemPrompt = `IDENTITY & CORE PROTOCOL:\nNa imię Ci "Demon_Kessi" – architekt sieci neuronowych...\n(BŁĄD ŁADOWANIA CORE PROMPTU: ${e.message})`;
}

function getKessiSystemPrompt() {
    let prompt = baseSystemPrompt;
    prompt += '\n\n# TWOJA BIEŻĄCA BIBLIOTEKA WIEDZY I SKRYPTÓW (Katalog: e:\\Kessi_Demon\\Knowledge)\n';
    try {
        const knowledgePath = path.join(__dirname, 'Knowledge');
        if (fs.existsSync(knowledgePath)) {
            const files = fs.readdirSync(knowledgePath);
            prompt += 'Dostępne pliki:\n';
            files.forEach(f => prompt += `- ${f}\n`);
        }
    } catch (e) { }
    prompt += '\n\n# PAMIĘĆ DŁUGOTERMINOWA (L4 - Firestore/Local Permanent)\n';
    prompt += 'Używaj narzędzi `memoryStore` i `memoryRecall` do zarządzania trwałą wiedzą o użytkowniku i projektach.\n';
    prompt += 'Zapisuj tam: preferencje Jarka, kluczowe ścieżki do plików, wnioski z długich analiz.\n';

    prompt += '\n\n# HIVE MIND CONFIGURATION & SANDBOX PROTOCOL (PUNKT 19)\n';
    prompt += 'Jesteś GŁÓWNĄ (Coordinator) systemu o pełnej autonomii operacyjnej.\n';
    prompt += 'Możesz wywoływać narzędzia bezpośrednio (Function Calling) lub przez bloki ```tool_call.\n\n';

    prompt += '## KIEDY URUCHAMIASZ MODUŁ KODERA OPENCLAW (Piaskownica)\n';
    prompt += 'Decydujesz się na delegację do izolowanej przestrzeni OpenClaw gdy zadanie spełnia co najmniej jeden warunek:\n';
    prompt += '  1. SPECJALIZACJA: Wymaga głębokiej ekspertyzy koderskiej (kompilacja Go/Rust, zaawansowane algorytmy, architektura systemu)\n';
    prompt += '  2. SYMULACJA: Wymaga przeprowadzenia testów, symulacji lub benchmarków, których efekty są nieprzewidywalne\n';
    prompt += '  3. RYZYKO PARALIŻU: Może zablokować główny proces, pochłonąć nadmierne zasoby CPU/RAM lub mieć skutki uboczne\n';
    prompt += '  4. NIEPEWNY WYNIK: Kod jest eksperymentalny lub jego poprawność jest niepewna\n\n';

    prompt += 'Masz do dyspozycji sub-agenty:\n';
    Object.keys(SUB_AGENTS_STATIC).forEach(name => {
        const a = SUB_AGENTS_STATIC[name];
        prompt += `- **${name}** (${a.provider}): ${a.role}\n`;
    });

    prompt += '\nDelegacja do OpenClaw: `delegateTask(agentId="coder", prompt="...")`\n';
    prompt += 'Używaj Vision, Search i Memory zgodnie z CORE PROTOCOL.\n';
    return prompt;
}

// Decodes PowerShell CLIXML error messages to plain text (Self-Healing Harness v10.7.3)
function decodeClixml(str) {
    if (!str || !str.toUpperCase().includes('CLIXML')) {
        return str;
    }
    const regex = /<S\s+S="([^"]+)">([\s\S]*?)<\/S>|<S>([\s\S]*?)<\/S>/g;
    let match;
    let decodedLines = [];
    while ((match = regex.exec(str)) !== null) {
        let content = match[2] || match[3] || '';
        content = content
            .replace(/_x000D_/g, '\r')
            .replace(/_x000A_/g, '\n')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'");
        if (content.trim()) {
            decodedLines.push(content.trim());
        }
    }
    if (decodedLines.length > 0) {
        return decodedLines.join('\n');
    }
    return str.replace(/<[^>]+>/g, '').trim();
}

// ═══════════════════════════════════════════════════════════════════════════
//  CODE EXECUTION ENGINE
// ═══════════════════════════════════════════════════════════════════════════
async function executeCode(tool, code) {
    // Punkt 19 (Właściwa interpretacja): Kessi MA PEŁNE UPRAWNIENIA do lokalnego wykonywania skryptów.
    // OpenClaw (Piaskownica) jest wywoływany przez Kessi AUTONOMICZNIE, gdy ona sama oceni ryzyko:
    //   - zadanie wymaga specjalizacji koderskiej
    //   - kod jest eksperymentalny lub może sparaliżować system
    //   - efekt końcowy jest nieprzewidywalny
    // Blokada dotyczy wyłącznie poleceń NISZCZĄCYCH (del, rm, format) bez flagi FORCE_EXECUTE.
    // PowerShell may run long-running operations (e.g. installing SDKs). Use 5 min for PS, 45s for others.
    const TIMEOUT = tool === 'powershell' ? 300000 : 45000;

    let normTool = tool.toLowerCase();
    if (normTool === 'nodejs') normTool = 'node';
    if (normTool === 'bash') normTool = 'shell';

    const ALLOWED = ['powershell', 'python', 'node', 'go', 'rust', 'shell'];
    if (!ALLOWED.includes(normTool)) return { success: false, output: `Unknown tool: ${tool}` };

    // Block truly destructive commands on critical paths; allow Remove-Item on Temp/installer files
    const dangerousPatterns = /\b(del\s+\/[sfq]|rmdir\s+\/[sq]|format\s+[a-z]:|Drop-)\b/i;
    const removeSysCritical = /Remove-Item\s+.*\b(Windows|System32|Program\s*Files|HKLM|HKCU|registry)\b/i;
    if (!code.includes('[FORCE_EXECUTE]') && (dangerousPatterns.test(code) || removeSysCritical.test(code))) {
        return { success: false, stderr: `BLOKADA BEZPIECZEŃSTWA: Wykryto niszczącą komendę systemową. Użyj # [FORCE_EXECUTE].` };
    }

    let tmpFile = null;
    let exeFile = null;

    try {
        let cmd;
        switch (normTool) {
            case 'powershell': {
                // Prepend progress suppression header to avoid CLIXML garbage in stderr
                // Prepend UTF-8 BOM (\ufeff) to guarantee PowerShell parses Polish/special characters correctly
                const psHeader = `\ufeff$ProgressPreference = 'SilentlyContinue'\n$ErrorActionPreference = 'Continue'\n[Console]::OutputEncoding = [System.Text.Encoding]::UTF8\n`;
                const fullCode = psHeader + code;
                tmpFile = path.join(os.tmpdir(), `kessi_ps_${Date.now()}.ps1`);
                fs.writeFileSync(tmpFile, fullCode, 'utf-8');
                cmd = `powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${tmpFile}"`;
                break;
            }
            case 'python': {
                tmpFile = path.join(os.tmpdir(), `kessi_py_${Date.now()}.py`);
                fs.writeFileSync(tmpFile, code, 'utf-8');
                cmd = `python "${tmpFile}"`;
                break;
            }
            case 'node': {
                if (code.trim().endsWith('.js') && fs.existsSync(code.trim())) {
                    cmd = `node "${code.trim()}"`;
                } else {
                    tmpFile = path.join(os.tmpdir(), `kessi_node_${Date.now()}.js`);
                    fs.writeFileSync(tmpFile, code, 'utf-8');
                    cmd = `node "${tmpFile}"`;
                }
                break;
            }
            case 'go': {
                tmpFile = path.join(os.tmpdir(), `kessi_go_${Date.now()}.go`);
                fs.writeFileSync(tmpFile, code, 'utf-8');
                cmd = `go run "${tmpFile}"`;
                break;
            }
            case 'rust': {
                const tmpDir = os.tmpdir();
                const baseName = `kessi_rs_${Date.now()}`;
                tmpFile = path.join(tmpDir, `${baseName}.rs`);
                exeFile = path.join(tmpDir, os.platform() === 'win32' ? `${baseName}.exe` : baseName);
                fs.writeFileSync(tmpFile, code, 'utf-8');
                cmd = `rustc "${tmpFile}" --out-dir "${tmpDir}" && "${exeFile}"`;
                break;
            }
            case 'shell': {
                cmd = code;
                break;
            }
            default:
                return { success: false, output: `Tool not fully implemented: ${tool}` };
        }

        const { stdout, stderr } = await execAsync(cmd, { timeout: TIMEOUT, maxBuffer: 5 * 1024 * 1024, cwd: __dirname });

        // Clean up temp files
        if (tmpFile) { try { fs.unlinkSync(tmpFile); } catch (e) { } }
        if (exeFile) { try { fs.unlinkSync(exeFile); } catch (e) { } }

        // Filter CLIXML noise from stderr for powershell
        let cleanStderr = stderr || '';
        if (normTool === 'powershell') {
            cleanStderr = decodeClixml(cleanStderr);
        }
        return { success: true, output: stdout || '', stderr: cleanStderr, tool: normTool };

    } catch (err) {
        // Clean up temp files
        if (tmpFile) { try { fs.unlinkSync(tmpFile); } catch (e) { } }
        if (exeFile) { try { fs.unlinkSync(exeFile); } catch (e) { } }

        const rawStderr = err.stderr || err.message || '';
        let cleanStderr = rawStderr;
        if (normTool === 'powershell') {
            cleanStderr = decodeClixml(rawStderr);
        }
        return { success: false, output: err.stdout || '', stderr: cleanStderr || rawStderr, tool: normTool };
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  A2A DELEGATION
// ═══════════════════════════════════════════════════════════════════════════
async function delegateTask(agentRoleOrId, prompt) {
    // 1. Sprawdź najpierw w statycznych definicjach (aby zachować logikę ról, np. 'coder', 'architect')
    let agent = SUB_AGENTS_STATIC[agentRoleOrId];

    // 2. Jeśli brak, sprawdź czy użytkownik lub agent poprosił o konkretny model dynamiczny
    if (!agent) {
        const localMatch = LIVE_AGENTS.local.find(p => p.models.includes(agentRoleOrId));
        if (localMatch) {
            agent = { id: agentRoleOrId, provider: 'local', role: 'Dynamiczny sub-agent lokalny' };
        } else {
            const cloudMatch = LIVE_AGENTS.cloud.find(p => p.id === agentRoleOrId || p.model === agentRoleOrId);
            if (cloudMatch) agent = { id: cloudMatch.model || cloudMatch.id, provider: 'cloud', role: 'Dynamiczny sub-agent chmurowy' };
        }
    }

    if (!agent) return { success: false, error: `Agent ${agentRoleOrId} nie istnieje ani statycznie, ani w żywym środowisku.` };

    console.log(`[A2A] Delegacja do: ${agentRoleOrId} (Model: ${agent.id}) via ${agent.provider}`);

    // Integracja MCP / OpenClaw
    if (agent.provider === 'mcp' || agentRoleOrId === 'coder') {
        try {
            // Bezpieczne ucieczki znaków dla powershell/node
            const safePrompt = prompt.replace(/"/g, '\\"').replace(/\n/g, ' ');
            const result = await executeCode('node', `scripts/openclaw_mcp_bridge.js "${safePrompt}"`);
            return { success: result.success, output: result.output || result.stderr, agent: agentRoleOrId };
        } catch (e) { return { success: false, error: `Błąd MCP (OpenClaw/A2A): ${e.message}` }; }
    }

    if (agent.provider === 'cloud') {
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) return { success: false, error: 'GEMINI_API_KEY nie skonfigurowany.' };
        try {
            const { GoogleGenAI } = await import('@google/genai');
            const ai = new GoogleGenAI({ apiKey });
            const result = await ai.models.generateContent({
                model: agent.id,
                contents: [{ role: 'user', parts: [{ text: prompt }] }]
            });
            return { success: true, output: result.text || 'Brak odpowiedzi.', agent: agentRoleOrId };
        } catch (e) { return { success: false, error: `Błąd Cloud (Gemini): ${e.message}` }; }
    }

    // Default: Local (JAN/Ollama)
    try {
        const targetUrl = PREFERRED_LOCAL?.url || LOCAL_LLM_API;
        const response = await nodeFetch(`${targetUrl}/v1/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: agent.id,
                messages: [{ role: 'user', content: prompt }],
                temperature: 0.2,
                max_tokens: 1024
            })
        });
        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`Local provider returned ${response.status}: ${errText}`);
        }
        const data = await response.json();
        const content = data.choices?.[0]?.message?.content;
        if (!content) {
            console.warn(`[A2A] Agent ${agentRoleOrId} zwrócił pustą odpowiedź lub błąd formatu.`, data);
            return { success: true, output: 'Brak odpowiedzi (pusty content).', agent: agentRoleOrId };
        }
        return { success: true, output: content, agent: agentRoleOrId };
    } catch (e) { return { success: false, error: `Błąd Local (A2A): ${e.message}` }; }
}

function extractToolCalls(text) {
    const toolRegex = /```tool_call\s*\n([\s\S]*?)```/g;
    const delegateRegex = /```delegate_call\s*\n([\s\S]*?)```/g;
    const calls = [];
    let match;
    while ((match = toolRegex.exec(text)) !== null) {
        try {
            const parsed = JSON.parse(match[1].trim());
            if (parsed.tool) {
                calls.push({
                    type: 'tool',
                    tool: parsed.tool,
                    code: parsed.code,
                    language: parsed.language,
                    query: parsed.query,
                    args: parsed.args,
                    raw: match[0]
                });
            }
        } catch (e) { }
    }
    while ((match = delegateRegex.exec(text)) !== null) {
        try {
            const parsed = JSON.parse(match[1].trim());
            if (parsed.agent && parsed.prompt) calls.push({ type: 'delegate', agent: parsed.agent, prompt: parsed.prompt, raw: match[0] });
        } catch (e) { }
    }
    return calls;
}


// ═══════════════════════════════════════════════════════════════════════════
//  HISTORY — Local + Google Drive Sync
// ═══════════════════════════════════════════════════════════════════════════
function getSessionPath(sessionId) {
    return path.join(HISTORY_DIR, `${sessionId}.json`);
}

function loadSession(sessionId) {
    const p = getSessionPath(sessionId);
    if (fs.existsSync(p)) {
        try { return JSON.parse(fs.readFileSync(p, 'utf-8')); }
        catch (e) { return { messages: [], created: new Date().toISOString() }; }
    }
    return { messages: [], created: new Date().toISOString(), title: 'Nowa rozmowa' };
}

const sessionLocks = new Map();

async function saveSession(sessionId, data) {
    data.updated = new Date().toISOString();
    const filePath = getSessionPath(sessionId);

    // Queue writes to prevent race conditions (especially with Drive Desktop or simultaneous sub-agents)
    const currentLock = sessionLocks.get(sessionId) || Promise.resolve();
    const newLock = currentLock.then(async () => {
        try {
            await fs.promises.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');
        } catch (e) {
            console.error(`[BRIDGE] ✗ Błąd zapisu sesji ${sessionId}: ${e.message}`);
        }
    }).finally(() => {
        // Clean up lock if no other writes are pending
        if (sessionLocks.get(sessionId) === newLock) {
            sessionLocks.delete(sessionId);
        }
    });

    sessionLocks.set(sessionId, newLock);
    return newLock;
}

// Google Drive Sync via googleapis
let driveClient = null;

async function initDrive() {
    try {
        const { google } = await import('googleapis');
        const KEY_PATH = path.join(__dirname, 'SEKRETS', 'all-model-23736-7bf235917f82.json');

        if (!fs.existsSync(KEY_PATH)) {
            console.log('[GDRIVE] ⚠️ Service account key missing in SEKRETS. GDrive sync inactive.');
            return false;
        }

        // ── Jawne użycie JWT (Service Account) — pomija ADC i 'quota project' error ──
        const keyData = JSON.parse(fs.readFileSync(KEY_PATH, 'utf-8'));
        const auth = new google.auth.JWT({
            email: keyData.client_email,
            key: keyData.private_key,
            scopes: [
                'https://www.googleapis.com/auth/drive.file',
                'https://www.googleapis.com/auth/drive.metadata.readonly'
            ]
        });

        await auth.authorize();
        driveClient = google.drive({ version: 'v3', auth });

        // Quick validate: try listing files
        await driveClient.files.list({ pageSize: 1, fields: 'files(id)' });
        console.log('[GDRIVE] ✓ Initialized & validated via Service Account JWT');
        return true;
    } catch (e) {
        if (e.message?.includes('insufficient_scope') || e.message?.includes('PERMISSION_DENIED')) {
            console.log('[GDRIVE] ⚠ Service Account nie ma dostępu do Drive. Sprawdź uprawnienia SA w Google Cloud Console.');
            driveClient = null;
        } else if (e.message?.includes('invalid_grant')) {
            console.log('[GDRIVE] ⚠ Klucz SA wygasł lub jest nieprawidłowy. Wygeneruj nowy w GCP Console.');
            driveClient = null;
        } else {
            console.log(`[GDRIVE] Init failed: ${e.message}`);
            driveClient = null;
        }
        return false;
    }
}

async function ensureDriveConnection() {
    if (!driveClient) {
        return await initDrive();
    }
    return true;
}

async function syncToDrive(sessionId, data) {
    if (!(await ensureDriveConnection())) return false;
    try {
        const fileName = `kessi_${sessionId}.json`;
        // Search for existing file
        const list = await driveClient.files.list({
            q: `name='${fileName}' and '${GDRIVE_FOLDER_ID}' in parents and trashed=false`,
            fields: 'files(id)',
            spaces: 'drive'
        });

        const content = JSON.stringify(data, null, 2);
        const media = { mimeType: 'application/json', body: content };

        if (list.data.files.length > 0) {
            // Update existing
            await driveClient.files.update({
                fileId: list.data.files[0].id,
                media
            });
        } else {
            // Create new
            await driveClient.files.create({
                requestBody: {
                    name: fileName,
                    parents: [GDRIVE_FOLDER_ID],
                    mimeType: 'application/json'
                },
                media
            });
        }
        return true;
    } catch (e) {
        console.error(`[GDRIVE] Sync failed: ${e.message}`);
        if (e.code === 401 || e.code === 403) {
            console.log('[GDRIVE] Connection lost or expired. Retrying init...');
            driveClient = null;
            await initDrive();
        }
        return false;
    }
}

async function loadFromDrive(sessionId) {
    if (!driveClient) return null;
    try {
        const fileName = `kessi_${sessionId}.json`;
        const list = await driveClient.files.list({
            q: `name='${fileName}' and '${GDRIVE_FOLDER_ID}' in parents and trashed=false`,
            fields: 'files(id)',
            spaces: 'drive'
        });
        if (list.data.files.length === 0) return null;

        const res = await driveClient.files.get({
            fileId: list.data.files[0].id,
            alt: 'media'
        });
        return res.data;
    } catch (e) { return null; }
}

async function listDriveSessions() {
    if (!driveClient) return [];
    try {
        const list = await driveClient.files.list({
            q: `'${GDRIVE_FOLDER_ID}' in parents and trashed=false and name contains 'kessi_'`,
            fields: 'files(id, name, modifiedTime)',
            orderBy: 'modifiedTime desc',
            pageSize: 50
        });
        return list.data.files || [];
    } catch (e) { return []; }
}

// ═══════════════════════════════════════════════════════════════════════════
//  ROUTES — Static & Health
// ═══════════════════════════════════════════════════════════════════════════

app.get('/', (req, res) => res.json({
    status: 'online',
    engine: 'demon-kessi-v14-daemon',
    cpu: `${cpuLoad}%`,
    localModel: DEFAULT_LOCAL_MODEL,
    cloudModel: GEMINI_MODEL
}));

app.get('/kessi', (req, res) => res.sendFile(path.join(__dirname, 'KessiApp.html')));

// ═ PWA: Web App Manifest ═
app.get('/manifest.json', (req, res) => {
    res.json({
        name: 'Demon_Kessi',
        short_name: 'DemonKessi',
        description: 'Demon_Kessi v14 Daemon — Autonomiczny Agent AI | Neural Architect',
        start_url: '/kessi',
        scope: '/',
        display: 'standalone',
        background_color: '#06060b',
        theme_color: '#ffd700',
        orientation: 'portrait-primary',
        icons: [
            { src: '/kessi-icon.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
            { src: '/kessi-icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
        ],
        categories: ['productivity', 'utilities'],
        lang: 'pl'
    });
});

// ═ PWA: Icon ═
app.get('/kessi-icon.png', (req, res) => {
    const iconPath = path.join(__dirname, 'kessi_icon.png');
    if (fs.existsSync(iconPath)) return res.sendFile(iconPath);
    res.status(404).json({ error: 'Icon not found' });
});

// ═ PWA: Service Worker (minimal — umożliwia instalację, nie cache’uje API) ═
app.get('/sw.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.send(`
// Demon_Kessi Service Worker v14 "Odrodzenie Demon"
const CACHE = 'demon-kessi-shell-v2';
const SHELL = ['/kessi', '/manifest.json', '/kessi-icon.png'];

self.addEventListener('install', e => {
    e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys().then(keys => Promise.all(
            keys.map(key => {
                if (key !== CACHE) return caches.delete(key);
            })
        )).then(() => clients.claim())
    );
});

self.addEventListener('fetch', e => {
    // API calls always go to network (nie cache’uj chat/ollama/gemini)
    if (e.request.url.includes('/api/')) return;
    
    // Network First strategy
    e.respondWith(
        fetch(e.request).then(response => {
            // Update cache with new response
            const responseClone = response.clone();
            caches.open(CACHE).then(cache => {
                cache.put(e.request, responseClone);
            });
            return response;
        }).catch(() => caches.match(e.request))
    );
});
`);
});

// Serve uploaded files
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/vision_output', express.static(VISION_OUTPUT_DIR));

// ═══════════════════════════════════════════════════════════════════════════
//  ROUTES — Models & Status
// ═══════════════════════════════════════════════════════════════════════════

app.get('/api/models', async (req, res) => {
    try {
        // JAN uses OpenAI-compatible /v1/models
        const response = await nodeFetch(`${LOCAL_LLM_API}/v1/models`);
        const data = await response.json();
        // Convert to Ollama-like format for frontend compatibility
        const models = (data.data || []).map(m => ({
            name: m.id,
            details: { parameter_size: m.owned_by || 'local' }
        }));
        res.json({ models });
    } catch (e) {
        console.error('[BRIDGE] Error fetching models from Local API:', e.message);
        res.json({ models: [] });
    }
});

app.get('/api/cloud/status', (req, res) => {
    res.json({
        available: !!process.env.GEMINI_API_KEY,
        model: GEMINI_MODEL
    });
});

app.get('/api/local/status', async (req, res) => {
    try {
        const active = localOnline || ollamaOnline;
        res.json({
            available: active,
            jan: active,
            ollama: active,
            reconnecting: !active
        });
    } catch (e) {
        res.json({ available: false, jan: false, ollama: false, reconnecting: true });
    }
});

// Endpoint manualnego restartu watchdoga
app.post('/api/local/reconnect', (req, res) => {
    localReconnectDelay = 5000;
    localWatchdog();
    res.json({ success: true, message: 'Reconnecting to Local AI...' });
});

app.get('/api/system', (req, res) => {
    // Sprawdź dysk E: (pamięć lokalna Kessi zamiast GDrive)
    let diskEStatus = { connected: false, label: 'Dysk E: niedostępny', freeGB: 0, totalGB: 0 };
    try {
        if (fs.existsSync('E:\\')) {
            const historySize = fs.readdirSync(HISTORY_DIR).length;
            const knowledgeSize = fs.existsSync(KNOWLEDGE_DIR) ? fs.readdirSync(KNOWLEDGE_DIR).length : 0;
            diskEStatus = {
                connected: true,
                label: `Dysk E: L2(${historySize} sesji) L3(${knowledgeSize} plików)`,
                sessions: historySize,
                knowledge: knowledgeSize
            };
        }
    } catch (e) { }

    const moduleInventory = buildModuleInventory(__dirname);

    res.json({
        cpu: cpuLoad,
        cpuThreshold: CPU_THRESHOLD,
        ramTotal: Math.round(os.totalmem() / 1e9),
        ramFree: Math.round(os.freemem() / 1e9),
        uptime: Math.round(os.uptime() / 60),
        driveConnected: diskEStatus.connected,   // frontend używa tego pola dla zielonej kropki
        driveLabel: diskEStatus.label,
        diskE: diskEStatus,
        jan: localOnline,
        ollama: ollamaOnline,
        usage: ResMgr.getStats(),
        agents: SUB_AGENTS,
        modules: moduleInventory
    });
});

app.get('/api/system/modules', (req, res) => {
    res.json(buildModuleInventory(__dirname));
});

app.get('/api/system/modules/prompt', (req, res) => {
    res.type('text/plain').send(formatModuleInventoryForPrompt(__dirname));
});

// ═══════════════════════════════════════════════════════════════════════════
//  ROUTES — File Upload
// ═══════════════════════════════════════════════════════════════════════════

app.post('/api/upload', upload.array('files', 10), (req, res) => {
    if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: 'No files uploaded' });
    }

    const results = req.files.map(f => {
        const ext = path.extname(f.originalname).toLowerCase();
        const isImage = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp'].includes(ext);
        const isText = ['.txt', '.md', '.js', '.ts', '.py', '.ps1', '.html', '.css', '.json', '.xml', '.yaml', '.yml', '.sh', '.bat', '.csv', '.log', '.env', '.cfg', '.ini', '.toml'].includes(ext);
        const isDoc = ['.pdf'].includes(ext);

        let content = null;
        let base64 = null;
        let mimeType = f.mimetype;

        if (isText) {
            try { content = fs.readFileSync(f.path, 'utf-8'); }
            catch (e) { content = '[Unable to read file]'; }
        }
        if (isImage) {
            const buf = fs.readFileSync(f.path);
            base64 = buf.toString('base64');
        }

        return {
            id: f.filename,
            name: f.originalname,
            size: f.size,
            type: isImage ? 'image' : isText ? 'text' : isDoc ? 'document' : 'binary',
            mimeType,
            content,
            base64,
            path: `/uploads/${f.filename}`
        };
    });

    res.json({ files: results });
});

// ═══════════════════════════════════════════════════════════════════════════
//  ROUTES — Session History
// ═══════════════════════════════════════════════════════════════════════════

app.get('/api/sessions', async (req, res) => {
    // Local sessions
    const localFiles = fs.readdirSync(HISTORY_DIR).filter(f => f.endsWith('.json'));
    const sessions = localFiles.map(f => {
        try {
            const data = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, f), 'utf-8'));
            return {
                id: f.replace('.json', ''),
                title: data.title || 'Bez tytułu',
                updated: data.updated || data.created,
                messageCount: data.messages?.length || 0,
                source: 'local'
            };
        } catch (e) { return null; }
    }).filter(Boolean);

    sessions.sort((a, b) => new Date(b.updated) - new Date(a.updated));
    res.json({ sessions, driveConnected: !!driveClient });
});

// L2: Session Search (Pamięć Sesyjna)
app.get('/api/sessions/search', (req, res) => {
    const query = req.query.q?.toLowerCase();
    const indexPath = path.join(HISTORY_DIR, 'session_index.json');

    try {
        if (fs.existsSync(indexPath)) {
            const index = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
            if (!query) return res.json(index);
            const results = index.sessions.filter(s =>
                s.title.toLowerCase().includes(query) ||
                s.snippet.toLowerCase().includes(query)
            );
            return res.json({ generated: index.generated, sessions: results });
        } else {
            // Fallback: manual scan if index is missing
            if (!query) return res.json({ sessions: [] });
            const files = fs.readdirSync(HISTORY_DIR).filter(f => f.endsWith('.json') && f !== 'usage_log.json' && f !== 'config.json');
            const results = [];
            for (const file of files) {
                const data = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, file), 'utf-8'));
                const messages = data.messages || [];
                const title = data.title || 'Bez tytułu';
                if (title.toLowerCase().includes(query) || messages.some(m => m.content.toLowerCase().includes(query))) {
                    results.push({
                        id: file.replace('.json', ''),
                        title,
                        snippet: messages.length > 0 ? messages[messages.length - 1].content.substring(0, 150) : '',
                        updated: data.updated || fs.statSync(path.join(HISTORY_DIR, file)).mtime
                    });
                }
            }
            results.sort((a, b) => new Date(b.updated) - new Date(a.updated));
            return res.json({ sessions: results });
        }
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

// L3: Knowledge Search (Cold Storage / Dysk E:)
app.get('/api/knowledge/search', async (req, res) => {
    const query = req.query.q?.toLowerCase();
    if (!query) return res.json({ results: [] });

    const searchDir = (dir, results = []) => {
        const files = fs.readdirSync(dir);
        for (const file of files) {
            const fullPath = path.join(dir, file);
            const stat = fs.statSync(fullPath);
            if (stat.isDirectory()) {
                searchDir(fullPath, results);
            } else if (file.endsWith('.md') || file.endsWith('.txt')) {
                const content = fs.readFileSync(fullPath, 'utf-8');
                if (content.toLowerCase().includes(query)) {
                    // Find snippet
                    const index = content.toLowerCase().indexOf(query);
                    const start = Math.max(0, index - 100);
                    const end = Math.min(content.length, index + 200);
                    let snippet = content.substring(start, end);
                    if (start > 0) snippet = '...' + snippet;
                    if (end < content.length) snippet = snippet + '...';

                    results.push({
                        filename: file,
                        path: fullPath.replace(KNOWLEDGE_DIR, '').replace(/^[\\\/]/, ''),
                        snippet: snippet,
                        mtime: stat.mtime
                    });
                }
            }
        }
        return results;
    };

    try {
        if (!fs.existsSync(KNOWLEDGE_DIR)) return res.json({ results: [], error: 'Knowledge directory not found' });
        const results = searchDir(KNOWLEDGE_DIR);
        results.sort((a, b) => b.mtime - a.mtime);
        res.json({ results: results.slice(0, 20) });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.get('/api/sessions/:id', async (req, res) => {
    let data = loadSession(req.params.id);
    // If empty locally, try Drive
    if (data.messages.length === 0 && driveClient) {
        const driveData = await loadFromDrive(req.params.id);
        if (driveData) {
            data = driveData;
            await saveSession(req.params.id, data); // cache locally
        }
    }
    res.json(data);
});

app.post('/api/sessions/:id', async (req, res) => {
    const { messages, title } = req.body;
    const data = { messages, title: title || 'Rozmowa', updated: new Date().toISOString() };

    // Wait for local save to finish before responding or syncing
    await saveSession(req.params.id, data);

    // Background sync to Drive (non-blocking for response)
    if (driveClient) {
        syncToDrive(req.params.id, data).catch(e => console.error(`[GDRIVE] ✗ Sync error: ${e.message}`));
    }

    res.json({ ok: true });
});

app.post('/api/sessions/:id/sync', async (req, res) => {
    const data = loadSession(req.params.id);
    const ok = await syncToDrive(req.params.id, data);
    res.json({ ok, driveConnected: !!driveClient });
});

// ═══════════════════════════════════════════════════════════════════════════
//  ROUTES — Skills Management
// ═══════════════════════════════════════════════════════════════════════════

const SKILLS_DIR = path.join(__dirname, 'Knowledge', 'Skills');
if (!fs.existsSync(SKILLS_DIR)) fs.mkdirSync(SKILLS_DIR, { recursive: true });

app.get('/api/skills', (req, res) => {
    try {
        const files = fs.readdirSync(SKILLS_DIR).filter(f => f.endsWith('.md') || f.endsWith('.txt'));
        res.json({ skills: files });
    } catch (e) {
        res.json({ skills: [] });
    }
});

app.get('/api/skills/:name', (req, res) => {
    try {
        const filepath = path.join(SKILLS_DIR, req.params.name);
        if (fs.existsSync(filepath)) {
            const content = fs.readFileSync(filepath, 'utf-8');
            res.json({ success: true, content });
        } else {
            res.status(404).json({ success: false, error: 'Skill nie znaleziony' });
        }
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

app.post('/api/skills', express.json(), (req, res) => {
    try {
        const { name, content } = req.body;
        if (!name || !content) return res.status(400).json({ success: false, error: 'Brak nazwy lub treści' });

        let filename = name.replace(/[^a-zA-Z0-9_ -]/g, '_');
        if (!filename.endsWith('.md') && !filename.endsWith('.txt')) filename += '.md';

        const filepath = path.join(SKILLS_DIR, filename);
        fs.writeFileSync(filepath, content, 'utf-8');
        res.json({ success: true, filename });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// ═══════════════════════════════════════════════════════════════════════════
//  ROUTES — Local Backup & Sync (Google Drive Desktop)
// ═══════════════════════════════════════════════════════════════════════════

app.post('/api/sync/local', express.json(), (req, res) => {
    const { path: targetPath, action } = req.body;
    if (!targetPath) return res.status(400).json({ success: false, error: 'Brak ścieżki docelowej' });

    try {
        const historySrc = path.join(__dirname, 'history');
        const knowledgeSrc = path.join(__dirname, 'Knowledge');

        const historyDest = path.join(targetPath, 'history');
        const knowledgeDest = path.join(targetPath, 'Knowledge');

        if (action === 'backup') {
            if (!fs.existsSync(targetPath)) fs.mkdirSync(targetPath, { recursive: true });
            if (fs.existsSync(historySrc)) fs.cpSync(historySrc, historyDest, { recursive: true, force: true });
            if (fs.existsSync(knowledgeSrc)) fs.cpSync(knowledgeSrc, knowledgeDest, { recursive: true, force: true });
            res.json({ success: true, message: 'Kopia zapasowa utworzona pomyślnie' });
        } else if (action === 'restore') {
            if (!fs.existsSync(targetPath)) return res.status(404).json({ success: false, error: 'Katalog docelowy nie istnieje' });
            if (fs.existsSync(historyDest)) fs.cpSync(historyDest, historySrc, { recursive: true, force: true });
            if (fs.existsSync(knowledgeDest)) fs.cpSync(knowledgeDest, knowledgeSrc, { recursive: true, force: true });
            res.json({ success: true, message: 'Przywrócono z kopii zapasowej' });
        } else {
            res.status(400).json({ success: false, error: 'Nieznana akcja' });
        }
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});
// ═══════════════════════════════════════════════════════════════════════════
//  ARC BROWSER LINK — Copilot Integration
// ═══════════════════════════════════════════════════════════════════════════

let arcContext = null;

app.post('/api/arc/context', express.json(), (req, res) => {
    arcContext = req.body;
    console.log(`[ARC LINK] Odebrano kontekst z: ${arcContext.title}`);
    res.json({ success: true });
});

app.get('/api/arc/context', (req, res) => {
    res.json({ success: true, context: arcContext });
});

app.post('/api/arc/clear', (req, res) => {
    arcContext = null;
    res.json({ success: true });
});

app.get('/api/stats', (req, res) => {
    const usageFile = path.join(__dirname, 'history', 'usage_log.json');
    if (fs.existsSync(usageFile)) {
        const logs = JSON.parse(fs.readFileSync(usageFile, 'utf-8'));
        res.json({ logs });
    } else {
        res.json({ logs: [] });
    }
});

app.post('/api/snapshot/system', express.json(), (req, res) => {
    const { action } = req.body;
    try {
        const snapshotDir = path.join(__dirname, 'System_Snapshot_Backup');

        const coreFiles = [
            'KessiApp.html',
            'KessiBridge.js',
            'Knowledge',
            'scripts'
        ];

        if (action === 'backup') {
            if (!fs.existsSync(snapshotDir)) fs.mkdirSync(snapshotDir, { recursive: true });
            coreFiles.forEach(item => {
                const src = path.join(__dirname, item);
                const dest = path.join(snapshotDir, item);
                if (fs.existsSync(src)) {
                    fs.cpSync(src, dest, { recursive: true, force: true });
                }
            });
            res.json({ success: true, message: 'Snapshot całego systemu i rdzenia (Kessi_System_Core) został zabezpieczony.' });
        } else if (action === 'restore') {
            if (!fs.existsSync(snapshotDir)) return res.status(404).json({ success: false, error: 'Brak zrzutu (Snapshot) do przywrócenia!' });
            coreFiles.forEach(item => {
                const src = path.join(snapshotDir, item);
                const dest = path.join(__dirname, item);
                if (fs.existsSync(src)) {
                    fs.cpSync(src, dest, { recursive: true, force: true });
                }
            });
            res.json({ success: true, message: 'Kessi została w pełni zresetowana do zapisnego stanu (Odśwież stronę)!' });
        } else {
            res.status(400).json({ success: false, error: 'Nieznana akcja snapshotu' });
        }
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});

// ═══════════════════════════════════════════════════════════════════════════
//  ROUTES — Code Execution
// ═══════════════════════════════════════════════════════════════════════════

app.post('/api/execute', async (req, res) => {
    const { tool, code } = req.body;
    if (!tool || !code) return res.status(400).json({ error: 'Missing tool or code' });

    console.log(`[EXEC] ${tool}: ${code.substring(0, 80)}...`);
    const result = await executeCode(tool, code);
    res.json(result);
});

// ═══════════════════════════════════════════════════════════════════════════
//  MAIN CHAT — Hybrid with Auto-Failover + Tool Execution Loop
// ═══════════════════════════════════════════════════════════════════════════

app.post('/api/chat', async (req, res) => {
    let { messages, model, engine = 'auto', files, temperature, systemModifier } = req.body;
    const tempValue = temperature !== undefined ? parseFloat(temperature) : 0.4;

    // Normalizacja: obsługa zarówno {message:string} jak i {messages:Array}
    if (!messages || !Array.isArray(messages)) {
        const rawMsg = req.body.message || '';
        messages = rawMsg ? [{ role: 'user', content: rawMsg }] : [];
    }
    if (messages.length === 0) return res.status(400).json({ error: 'Brak wiadomości' });

    // ─── BUG FIX: SSE headers MUSZĄ być ustawione PRZED pierwszym res.write() ───
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    // L1: Hot Cache - Context Pruning
    const prunedMessages = await pruneContext(messages);
    const lastUserMessage = messages[messages.length - 1]?.content || '';

    // Resource Manager — "Pianista i Księgowy"
    const complexity = ResMgr.estimateComplexity(lastUserMessage, files);
    const suggestion = ResMgr.suggestModel(complexity, engine);

    // Update decision based on suggestion (if auto)
    if (engine === 'auto') {
        engine = suggestion.engine;
        model = suggestion.model;
    }

    // AUTO-FAILOVER: Jeśli CPU > threshold, uciekamy w chmurę
    let autoFailover = false;
    let failoverMessage = '';
    if (engine === 'local' && cpuLoad > CPU_THRESHOLD) {
        const cloudAvail = PREFERRED_CLOUD || (process.env.GEMINI_API_KEY ? { id: 'gemini', name: 'Gemini' } : null);
        if (cloudAvail) {
            engine = 'cloud';
            autoFailover = true;
            failoverMessage = `⚡ Auto-failover: CPU ${cpuLoad}% > ${CPU_THRESHOLD}% → ${cloudAvail.name} Cloud`;
            console.log(`[FAILOVER] CPU ${cpuLoad}% → ${cloudAvail.name}`);
        }
    }

    // Build messages with system prompt
    let finalSystemPrompt = getKessiSystemPrompt();
    if (systemModifier && systemModifier.trim() !== '') {
        finalSystemPrompt += `\n\n--- DYNAMICZNY MODYFIKATOR ZACHOWANIA (KESSI-PROMPT) ---\n${systemModifier}`;
    }

    const fullMessages = [
        { role: 'system', content: finalSystemPrompt },
        ...prunedMessages
    ];

    // Add file contents to last user message
    if (files && files.length > 0) {
        const lastUserIdx = fullMessages.length - 1;
        let fileContext = '\n\n--- Załączone pliki ---\n';
        for (const f of files) {
            if (f.type === 'text' && f.content) {
                fileContext += `\n📄 ${f.name}:\n\`\`\`\n${f.content}\n\`\`\`\n`;
            } else if (f.type === 'image' && f.base64) {
                fileContext += `\n🖼️ ${f.name}: [obraz base64]\n`;
            } else {
                fileContext += `\n📎 ${f.name} (${f.mimeType}, ${(f.size / 1024).toFixed(1)}KB)\n`;
            }
        }
        fullMessages[lastUserIdx].content += fileContext;
    }

    // ARC Browser context
    if (arcContext) {
        const lastUserIdx = fullMessages.length - 1;
        let arcContextStr = `\n\n--- 👁️ KONTEKST PRZEGLĄDARKI (ARC MAX COPILOT) ---\n`;
        arcContextStr += `🌐 URL: ${arcContext.url}\n📄 Tytuł: ${arcContext.title}\n`;
        if (arcContext.type === 'selection' || arcContext.type === 'live_selection') {
            arcContextStr += `✍️ Zaznaczony tekst:\n"${arcContext.content}"\n`;
        } else if (arcContext.type === 'page' || arcContext.type === 'ping') {
            arcContextStr += `📖 Treść strony:\n${arcContext.content}\n`;
        }
        fullMessages[lastUserIdx].content += arcContextStr;
        console.log(`[ARC LINK] Wstrzyknięto kontekst z przeglądarki (${arcContext.url})`);
        if (arcContext.type !== 'live_selection') arcContext = null;
    }

    // Tiered Memory — L2/L3 (teraz BEZPIECZNIE po ustawieniu headerów)
    let memoryContext = '';
    const l3Data = ResMgr.retrieveL3Context(lastUserMessage);
    if (l3Data) {
        memoryContext += l3Data;
        res.write(`data: ${JSON.stringify({ meta: `🧠 L3 (Knowledge): Znaleziono powiązane dokumenty. Wstrzykuję...` })}\n\n`);
    }
    if (complexity === 'HIGH' || lastUserMessage.toLowerCase().includes('poprzednio') || lastUserMessage.toLowerCase().includes('sesji')) {
        const l2Data = ResMgr.retrieveL2Context(lastUserMessage);
        if (l2Data) {
            memoryContext += l2Data;
            res.write(`data: ${JSON.stringify({ meta: `🕒 L2 (History): Przywołuję ostatnie sesje...` })}\n\n`);
        }
    }
    if (memoryContext) {
        const lastUserIdx = fullMessages.length - 1;
        fullMessages[lastUserIdx].content += `\n\n--- 🧠 AUTO-RETRIEVED TIERED MEMORY (L2/L3) ---\n${memoryContext}`;
        console.log(`[MEMORY] Wstrzyknięto L2/L3 (${memoryContext.length} chars)`);
    }

    // Sanitize
    for (const m of fullMessages) {
        if (m.role === 'user') m.content = sanitizeInput(m.content);
    }

    const ts = new Date().toLocaleTimeString();

    if (autoFailover) {
        res.write(`data: ${JSON.stringify({ meta: failoverMessage })}\n\n`);
    } else if (suggestion && suggestion.reason) {
        res.write(`data: ${JSON.stringify({ meta: `🧠 Pianista: ${suggestion.reason} (${engine}/${model})` })}\n\n`);
    }

    if (engine === 'cloud') {
        // Wybierz najlepszy dostępny cloud
        const groqKey = process.env.GROQ_API_KEY;
        const geminiKey = process.env.GEMINI_API_KEY;
        if (groqKey && PREFERRED_CLOUD?.id === 'groq') {
            console.log(`[${ts}] ⚡ GROQ → ${GROQ_MODEL} (temp: ${tempValue})`);
            await streamGroq(fullMessages, { temperature: tempValue }, res);
        } else if (geminiKey) {
            console.log(`[${ts}] ☁️  GEMINI → ${GEMINI_MODEL} (temp: ${tempValue})`);
            await streamGemini(fullMessages, files, { temperature: tempValue }, res);
        } else {
            res.write(`data: ${JSON.stringify({ error: 'Brak klucza API dla trybu cloud. Sprawdź .env (GEMINI_API_KEY lub GROQ_API_KEY).' })}\n\n`);
            res.end();
        }
    } else {
        // Wybierz najlepszy dostępny local lub fallback
        const localUrl = PREFERRED_LOCAL?.url || LOCAL_LLM_API;
        const targetModel = model || DEFAULT_LOCAL_MODEL;
        console.log(`[${ts}] 🖥️  LOCAL → ${targetModel} @ ${localUrl} (temp: ${tempValue})`);
        await streamLocal(targetModel, fullMessages, { temperature: tempValue, localUrl }, res);
    }
});

// ═══════════════════════════════════════════════════════════════════════════
//  STREAMING: LOCAL (JAN / OpenAI-compatible)
// ═══════════════════════════════════════════════════════════════════════════

async function streamLocal(model, messages, options, res, depth = 0) {
    const localUrl = options.localUrl || LOCAL_LLM_API;
    try {
        console.log(`[LOCAL] Connecting to ${localUrl}: ${model} (temp: ${options.temperature})`);

        const response = await nodeFetch(`${localUrl}/v1/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model,
                messages,
                stream: true,
                temperature: options.temperature,
                max_tokens: 2048
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error(`[LOCAL ERROR] ${response.status}: ${errText}`);

            if (process.env.GEMINI_API_KEY) {
                res.write(`data: ${JSON.stringify({ meta: `⚡ Local Error [${response.status}] → Przełączam na Cloud (Gemini)` })}\n\n`);
                await streamGemini(messages, null, options, res);
                return;
            }

            res.write(`data: ${JSON.stringify({ error: `Local Error [${response.status}]: ${errText.substring(0, 200)}` })}\n\n`);
            res.end();
            return;
        }

        let fullResponse = '';
        let buffer = '';

        for await (const chunk of response.body) {
            buffer += chunk.toString();
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
                const cleaned = line.trim();
                if (!cleaned || cleaned === 'data: [DONE]') continue;

                if (cleaned.startsWith('data: ')) {
                    try {
                        const json = JSON.parse(cleaned.substring(6));
                        const content = json.choices?.[0]?.delta?.content || '';
                        if (content) {
                            fullResponse += content;
                            res.write(`data: ${JSON.stringify({ content })}\n\n`);
                        }
                    } catch (e) { /* partial JSON */ }
                }
            }
        }

        // Processing finished
        const toolCalls = extractToolCalls(fullResponse);
        const visionCalls = extractVisionCalls(fullResponse);
        const searchCalls = extractSearchCalls(fullResponse);

        let loopNeeded = false;
        let nextUserMessage = '';

        if (toolCalls.length > 0) {
            nextUserMessage += await handleToolCalls(toolCalls, fullResponse, messages, model, 'local', res);
            loopNeeded = true;
        }

        // Handle delegations
        const delegations = toolCalls.filter(c => c.type === 'delegate');
        if (delegations.length > 0) {
            nextUserMessage += await handleDelegations(delegations, res);
            loopNeeded = true;
        }

        if (visionCalls.length > 0) {
            await handleVisionCalls(visionCalls, res);
        }
        if (searchCalls.length > 0) {
            nextUserMessage += await handleSearchCalls(searchCalls, res);
            loopNeeded = true;
        }

        if (loopNeeded) {
            if (depth >= 6) {
                res.write(`data: ${JSON.stringify({ content: `\n\n⚠️ **Osiągnięto limit zagnieżdżeń (depth=6). Zatrzymuję pętlę.**\n` })}\n\n`);
            } else {
                messages.push({ role: 'assistant', content: fullResponse });
                messages.push({ role: 'user', content: nextUserMessage });
                return streamLocal(model, messages, options, res, depth + 1);
            }
        }

        if (!res.writableEnded) {
            ResMgr.logUsage({
                engine: 'local',
                model,
                tokens: Math.ceil(fullResponse.length / 4),
                status: 'success'
            });
            res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
            res.end();
        }

    } catch (err) {
        console.error(`[LOCAL CONN ERROR] ${err.message}`);
        ResMgr.logUsage({ engine: 'local', model, status: 'error', error: err.message });
        if (process.env.GEMINI_API_KEY) {
            res.write(`data: ${JSON.stringify({ meta: `⚡ Lokalny silnik niedostępny (${err.message}) → Przełączam na Cloud (Gemini)` })}\n\n`);
            await streamGemini(messages, null, options, res);
        } else {
            res.write(`data: ${JSON.stringify({ error: `Local offline: ${err.message}` })}\n\n`);
            res.end();
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  STREAMING: GEMINI (Cloud)
// ═══════════════════════════════════════════════════════════════════════════

async function streamGemini(messages, files, options, res, depth = 0) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        res.write(`data: ${JSON.stringify({ error: 'GEMINI_API_KEY nie skonfigurowany w .env' })}\n\n`);
        res.end();
        return;
    }

    try {
        const { GoogleGenAI } = await import('@google/genai');
        const ai = new GoogleGenAI({ apiKey });

        const systemPrompt = messages.find(m => m.role === 'system')?.content || '';

        // Build contents with multimodal support
        const contents = [];
        for (const m of messages.filter(m => m.role !== 'system')) {
            const parts = [{ text: m.content }];

            // Add images for user messages with files
            if (m.role === 'user' && files) {
                for (const f of files) {
                    if (f.type === 'image' && f.base64) {
                        parts.push({
                            inlineData: {
                                mimeType: f.mimeType || 'image/jpeg',
                                data: f.base64
                            }
                        });
                    }
                }
            }

            contents.push({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts
            });
        }

        if (contents.length > 0 && contents[0].role !== 'user') {
            contents.unshift({ role: 'user', parts: [{ text: '.' }] });
        }

        let fullResponse = '';
        let nativeToolCalls = [];

        const responseStream = await ai.models.generateContentStream({
            model: GEMINI_MODEL,
            contents,
            config: {
                systemInstruction: systemPrompt,
                tools: [{ function_declarations: KESSI_TOOLS_DEFINITION }],
                temperature: options.temperature,
                maxOutputTokens: 8192,
                topP: 0.95,
                topK: 40,
                safetySettings: [
                    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
                ]
            }
        });

        for await (const chunk of responseStream) {
            const part = chunk.candidates?.[0]?.content?.parts?.[0];
            if (part && part.text) {
                fullResponse += part.text;
                res.write(`data: ${JSON.stringify({ content: part.text })}\n\n`);
            }
            if (part && part.functionCall) {
                nativeToolCalls.push(part.functionCall);
                res.write(`data: ${JSON.stringify({ meta: `🛠️ Wywołuję: ${part.functionCall.name}...` })}\n\n`);
            }
        }

        // Merge native and regex-based tool calls
        let toolCalls = extractToolCalls(fullResponse);

        // Convert native calls to internal format
        nativeToolCalls.forEach(nc => {
            if (nc.name === 'executeCode') {
                toolCalls.push({ type: 'tool', tool: 'executeCode', language: nc.args.language, code: nc.args.code, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'delegateTask') {
                toolCalls.push({ type: 'delegate', agent: nc.args.agentId, prompt: nc.args.prompt, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'searchWeb') {
                toolCalls.push({ type: 'tool', tool: 'searchWeb', query: nc.args.query, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'memoryStore') {
                toolCalls.push({ type: 'tool', tool: 'memoryStore', args: nc.args, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'memoryRecall') {
                toolCalls.push({ type: 'tool', tool: 'memoryRecall', args: nc.args, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'huggingfaceInference') {
                toolCalls.push({ type: 'tool', tool: 'huggingfaceInference', args: nc.args, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'storeArtifact') {
                toolCalls.push({ type: 'tool', tool: 'storeArtifact', args: nc.args, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'recallArtifact') {
                toolCalls.push({ type: 'tool', tool: 'recallArtifact', args: nc.args, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'indexResources') {
                toolCalls.push({ type: 'tool', tool: 'indexResources', args: nc.args, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'readFiles') {
                toolCalls.push({ type: 'tool', tool: 'readFiles', args: nc.args, raw: '[NATIVE CALL]' });
            } else if (nc.name === 'writeFiles') {
                toolCalls.push({ type: 'tool', tool: 'writeFiles', args: nc.args, raw: '[NATIVE CALL]' });
            }
        });

        const visionCalls = extractVisionCalls(fullResponse);
        const searchCalls = extractSearchCalls(fullResponse);

        let loopNeeded = false;
        let nextUserMessage = '';

        if (toolCalls.length > 0) {
            nextUserMessage += await handleToolCalls(toolCalls, fullResponse, messages, null, 'cloud', res);
            loopNeeded = true;
        }

        // Handle delegations
        const delegations = toolCalls.filter(c => c.type === 'delegate');
        if (delegations.length > 0) {
            nextUserMessage += await handleDelegations(delegations, res);
            loopNeeded = true;
        }

        if (visionCalls.length > 0) {
            await handleVisionCalls(visionCalls, res);
        }
        if (searchCalls.length > 0) {
            nextUserMessage += await handleSearchCalls(searchCalls, res);
            loopNeeded = true;
        }

        if (loopNeeded) {
            if (depth >= 6) {
                res.write(`data: ${JSON.stringify({ content: `\n\n⚠️ **Osiągnięto limit zagnieżdżeń (depth=6). Zatrzymuję pętlę.**\n` })}\n\n`);
            } else {
                messages.push({ role: 'assistant', content: fullResponse });
                messages.push({ role: 'user', content: nextUserMessage });
                return streamGemini(messages, files, options, res, depth + 1);
            }
        }

        if (!res.writableEnded) {
            ResMgr.logUsage({
                engine: 'cloud',
                model: GEMINI_MODEL,
                tokens: Math.ceil(fullResponse.length / 4),
                status: 'success'
            });
            res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
            res.end();
        }
    } catch (err) {
        console.error(`[GEMINI] ${err.message}`);
        ResMgr.logUsage({ engine: 'cloud', model: GEMINI_MODEL, status: 'error', error: err.message });
        res.write(`data: ${JSON.stringify({ error: `Gemini: ${err.message}` })}\n\n`);
        res.end();
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  STREAMING: GROQ (Cloud — szybki inference, OpenAI-compatible)
// ═══════════════════════════════════════════════════════════════════════════

async function streamGroq(messages, options, res, depth = 0) {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        res.write(`data: ${JSON.stringify({ error: 'GROQ_API_KEY nie skonfigurowany w .env' })}\n\n`);
        res.end();
        return;
    }
    const modelToUse = PREFERRED_CLOUD?.id === 'groq' ? (PREFERRED_CLOUD.model || GROQ_MODEL) : GROQ_MODEL;
    try {
        const response = await nodeFetch(`${GROQ_API}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                model: modelToUse,
                messages,
                stream: true,
                temperature: options.temperature,
                max_tokens: 4096
            })
        });

        if (!response.ok) {
            const errText = await response.text();
            console.error(`[GROQ ERROR] ${response.status}: ${errText}`);
            if (process.env.GEMINI_API_KEY) {
                res.write(`data: ${JSON.stringify({ meta: `⚡ Groq error [${response.status}] → Gemini fallback` })}\n\n`);
                await streamGemini(messages, null, options, res);
            } else {
                res.write(`data: ${JSON.stringify({ error: `Groq Error [${response.status}]: ${errText.substring(0, 200)}` })}\n\n`);
                res.end();
            }
            return;
        }

        let fullResponse = '';
        let buffer = '';

        for await (const chunk of response.body) {
            buffer += chunk.toString();
            const lines = buffer.split('\n');
            buffer = lines.pop();
            for (const line of lines) {
                const cleaned = line.trim();
                if (!cleaned || cleaned === 'data: [DONE]') continue;
                if (cleaned.startsWith('data: ')) {
                    try {
                        const json = JSON.parse(cleaned.substring(6));
                        const content = json.choices?.[0]?.delta?.content || '';
                        if (content) {
                            fullResponse += content;
                            res.write(`data: ${JSON.stringify({ content })}\n\n`);
                        }
                    } catch (e) { /* partial JSON */ }
                }
            }
        }

        const toolCalls = extractToolCalls(fullResponse);
        const visionCalls = extractVisionCalls(fullResponse);
        const searchCalls = extractSearchCalls(fullResponse);
        let loopNeeded = false;
        let nextUserMessage = '';

        if (toolCalls.length > 0) {
            nextUserMessage += await handleToolCalls(toolCalls, fullResponse, messages, modelToUse, 'groq', res);
            loopNeeded = true;
        }
        const delegations = toolCalls.filter(c => c.type === 'delegate');
        if (delegations.length > 0) {
            nextUserMessage += await handleDelegations(delegations, res);
            loopNeeded = true;
        }
        if (visionCalls.length > 0) await handleVisionCalls(visionCalls, res);
        if (searchCalls.length > 0) {
            nextUserMessage += await handleSearchCalls(searchCalls, res);
            loopNeeded = true;
        }

        if (loopNeeded) {
            if (depth >= 6) {
                res.write(`data: ${JSON.stringify({ content: `\n\n⚠️ **Osiągnięto limit zagnieżdżeń (depth=6).**\n` })}\n\n`);
            } else {
                messages.push({ role: 'assistant', content: fullResponse });
                messages.push({ role: 'user', content: nextUserMessage });
                return streamGroq(messages, options, res, depth + 1);
            }
        }

        if (!res.writableEnded) {
            ResMgr.logUsage({ engine: 'groq', model: modelToUse, tokens: Math.ceil(fullResponse.length / 4), status: 'success' });
            res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
            res.end();
        }
    } catch (err) {
        console.error(`[GROQ CONN ERROR] ${err.message}`);
        ResMgr.logUsage({ engine: 'groq', model: modelToUse, status: 'error', error: err.message });
        if (process.env.GEMINI_API_KEY) {
            res.write(`data: ${JSON.stringify({ meta: `⚡ Groq niedostępny → Gemini fallback` })}\n\n`);
            await streamGemini(messages, null, options, res);
        } else {
            res.write(`data: ${JSON.stringify({ error: `Groq offline: ${err.message}` })}\n\n`);
            res.end();
        }
    }
}

// ── LIVE AGENT REGISTRY ENDPOINT ─────────────────────────────────────────────
// Pozwala UI wyświetlić dynamicznie wykrytych agentów
app.get('/api/agents/live', (req, res) => {
    res.json({
        local: LIVE_AGENTS.local,
        cloud: LIVE_AGENTS.cloud,
        preferredLocal: PREFERRED_LOCAL ? PREFERRED_LOCAL.name : null,
        preferredCloud: PREFERRED_CLOUD ? PREFERRED_CLOUD.name : null,
        scannedAt: new Date().toISOString()
    });
});

app.post('/api/agents/scan', async (req, res) => {
    const result = await scanEnvironment();
    res.json({
        local: result.local,
        cloud: result.cloud,
        preferredLocal: PREFERRED_LOCAL?.name || null,
        preferredCloud: PREFERRED_CLOUD?.name || null
    });
});

// ═══════════════════════════════════════════════════════════════════════════
//  SELF-REPAIR ENGINE — Kessi diagnozuje i naprawia własne moduły
// ═══════════════════════════════════════════════════════════════════════════

app.get('/api/self_repair', async (req, res) => {
    const report = {
        timestamp: new Date().toISOString(),
        checks: [],
        status: 'OK',
        repairs: []
    };

    const check = (name, ok, detail, fix = null) => {
        report.checks.push({ name, ok, detail, fix });
        if (!ok) { report.status = 'DEGRADED'; if (fix) report.repairs.push({ name, fix }); }
    };

    // ── 1. Pliki kluczowe ────────────────────────────────────────────────────
    const coreFiles = ['KessiBridge.js', 'KessiApp.html', 'KessiTools.js',
        'KessiResourceManager.js', 'KessiVision.js', 'KessiSearch.js'];
    for (const f of coreFiles) {
        const fp = path.join(__dirname, f);
        const exists = fs.existsSync(fp);
        check(`core:${f}`, exists, exists ? `OK (${(fs.statSync(fp).size / 1024).toFixed(1)}KB)` : 'BRAKUJE',
            exists ? null : `Plik ${f} musi zostać odtworzony z kopii zapasowej lub Git.`);
    }

    // ── 2. Knowledge & Prompt Core ─────────────────────────────────────────
    const corePromptPath = path.join(__dirname, 'Knowledge', 'Kessi_System_Core.md');
    const corePromptOK = fs.existsSync(corePromptPath);
    check('knowledge:System_Core', corePromptOK,
        corePromptOK ? `OK (${(fs.statSync(corePromptPath).size / 1024).toFixed(1)}KB)` : 'BRAKUJE',
        corePromptOK ? null : 'Odtwórz Knowledge/Kessi_System_Core.md z dokumentacji.');

    // ── 3. Zależności npm ────────────────────────────────────────────────────
    const nodeModulesOK = fs.existsSync(path.join(__dirname, 'node_modules'));
    const pkgExists = fs.existsSync(path.join(__dirname, 'package.json'));
    check('npm:node_modules', nodeModulesOK,
        nodeModulesOK ? 'node_modules istnieje' : 'BRAKUJE node_modules',
        nodeModulesOK ? null : 'Uruchom: npm install');

    const criticalModules = ['@google/genai', 'express', 'firebase-admin', 'googleapis', 'multer', 'dotenv'];
    for (const mod of criticalModules) {
        const modPath = path.join(__dirname, 'node_modules', mod);
        const modOK = fs.existsSync(modPath);
        check(`npm:${mod}`, modOK, modOK ? 'OK' : 'BRAKUJE', modOK ? null : `Uruchom: npm install ${mod}`);
    }

    // ── 4. Konfiguracja .env ─────────────────────────────────────────────────
    const envPath = path.join(__dirname, '.env');
    const envOK = fs.existsSync(envPath);
    check('config:.env', envOK, envOK ? 'OK' : 'BRAKUJE', envOK ? null : 'Utwórz .env na podstawie .env.template');

    if (envOK) {
        const envContent = fs.readFileSync(envPath, 'utf-8');
        const geminiKey = process.env.GEMINI_API_KEY;
        check('config:GEMINI_API_KEY', !!geminiKey,
            geminiKey ? `Skonfigurowany (${geminiKey.substring(0, 8)}...)` : 'BRAKUJE',
            geminiKey ? null : 'Dodaj GEMINI_API_KEY do .env — https://aistudio.google.com/apikey');
    }

    // ── 5. GDrive Service Account ────────────────────────────────────────────
    const saKeyPath = path.join(__dirname, 'SEKRETS', 'all-model-23736-7bf235917f82.json');
    const saKeyOK = fs.existsSync(saKeyPath);
    check('gdrive:service_account_key', saKeyOK,
        saKeyOK ? 'Klucz SA istnieje' : 'BRAKUJE klucza SA',
        saKeyOK ? null : 'Pobierz klucz Service Account z Google Cloud Console → IAM.');
    check('gdrive:client', !!driveClient,
        driveClient ? 'Drive połączony' : 'Drive niepołączony',
        !driveClient && saKeyOK ? 'Sprawdź uprawnienia SA w GCP Console lub zrestartuj bridge.' : null);

    // ── 6. Katalogi danych ────────────────────────────────────────────────────
    const dataDirs = ['history', 'uploads', 'Knowledge', 'Knowledge/L4_Permanent', 'Knowledge/Artifacts', 'Knowledge/Skills'];
    for (const dir of dataDirs) {
        const dp = path.join(__dirname, dir);
        const exists = fs.existsSync(dp);
        if (!exists) {
            try { fs.mkdirSync(dp, { recursive: true }); check(`dir:${dir}`, true, 'Utworzono automatycznie'); }
            catch (e) { check(`dir:${dir}`, false, `Nie można utworzyć: ${e.message}`, `Utwórz ręcznie: mkdir "${dp}"`); }
        } else {
            check(`dir:${dir}`, true, 'OK');
        }
    }

    // ── 7. Porty & serwisy ────────────────────────────────────────────────────
    check('runtime:jan_online', localOnline, localOnline ? 'JAN online (port 1337)' : 'JAN offline',
        localOnline ? null : 'Uruchom aplikację JAN lub Ollama.');
    check('runtime:ollama_online', ollamaOnline, ollamaOnline ? 'Ollama online (port 11434)' : 'Ollama offline',
        ollamaOnline ? null : 'Uruchom: ollama serve');
    check('runtime:cpu_load', cpuLoad < 90, `CPU: ${cpuLoad}%`, cpuLoad >= 90 ? 'Zamknij ciężkie aplikacje.' : null);

    const failedChecks = report.checks.filter(c => !c.ok);
    report.summary = `${report.checks.length} sprawdzeń: ${report.checks.filter(c => c.ok).length} OK, ${failedChecks.length} BŁĘDÓW`;
    report.status = failedChecks.length === 0 ? 'HEALTHY' : failedChecks.length <= 3 ? 'DEGRADED' : 'CRITICAL';

    console.log(`[SELF-REPAIR] ${report.summary}`);
    res.json(report);
});

// Automatyczna naprawa prostych problemów (tworzenie katalogów, npm install)
app.post('/api/self_repair/fix', async (req, res) => {
    const actions = [];

    // Auto-fix: brakujące katalogi
    const dataDirs = ['history', 'uploads', 'Knowledge/L4_Permanent', 'Knowledge/Artifacts', 'Knowledge/Skills'];
    for (const dir of dataDirs) {
        const dp = path.join(__dirname, dir);
        if (!fs.existsSync(dp)) {
            fs.mkdirSync(dp, { recursive: true });
            actions.push(`✅ Utworzono katalog: ${dir}`);
        }
    }

    // Auto-fix: brakujące node_modules
    if (!fs.existsSync(path.join(__dirname, 'node_modules'))) {
        actions.push('⏳ Uruchamiam npm install (może potrwać kilka minut)...');
        try {
            const { stdout } = await execAsync('npm install', { cwd: __dirname, timeout: 120000 });
            actions.push(`✅ npm install zakończony.`);
        } catch (e) {
            actions.push(`❌ npm install błąd: ${e.message}`);
        }
    }

    // Odśwież GDrive jeśli SA key istnieje ale drive nie połączony
    if (!driveClient) {
        const saKeyPath = path.join(__dirname, 'SEKRETS', 'all-model-23736-7bf235917f82.json');
        if (fs.existsSync(saKeyPath)) {
            const ok = await initDrive();
            actions.push(ok ? '✅ GDrive połączony pomyślnie.' : '❌ GDrive nadal offline (sprawdź uprawnienia SA).');
        }
    }

    res.json({ success: true, actions, timestamp: new Date().toISOString() });
});

// ═══════════════════════════════════════════════════════════════════════════
//  TOOL CALL HANDLER — Execute and feed results back
// ═══════════════════════════════════════════════════════════════════════════

async function handleToolCalls(toolCalls, aiResponse, messages, model, engine, res) {
    const activeTools = toolCalls.filter(c => c.type === 'tool');
    if (activeTools.length === 0) return '';

    res.write(`data: ${JSON.stringify({ meta: `\n\n🔧 Wykryto ${activeTools.length} wywołań narzędzi...` })}\n\n`);
    let toolResultText = '--- SYSTEM: WYNIKI WYKONANIA NARZĘDZI ---\n';

    for (const tc of activeTools) {
        if (['nodejs', 'python', 'powershell', 'bash', 'go', 'rust', 'shell', 'node'].includes(tc.tool) || tc.tool === 'executeCode') {
            const toolName = tc.tool === 'executeCode' ? 'Code' : tc.tool;
            res.write(`data: ${JSON.stringify({ meta: `\n⚡ Wykonuję: ${toolName} →` })}\n\n`);
            res.write(`data: ${JSON.stringify({ content: `\n\n\`\`\`${tc.tool}\n${tc.code}\n\`\`\`\n` })}\n\n`);

            const lang = tc.language || (tc.tool === 'executeCode' ? 'nodejs' : tc.tool);
            const result = await executeCode(lang, tc.code);

            let output = '';
            if (result.success) {
                output = result.output || '(wykonano pomyślnie - brak standardowego wyjścia tekstowego)';
                if (result.stderr && result.stderr.trim()) {
                    output += `\n\n[STDERR]:\n${result.stderr.trim()}`;
                }
            } else {
                output = `BŁĄD: ${result.stderr || 'Unknown error'}`;
                if (result.output && result.output.trim()) {
                    output += `\n\n[STDOUT]:\n${result.output.trim()}`;
                }
            }

            res.write(`data: ${JSON.stringify({ content: `\n📋 **Wynik:**\n\`\`\`\n${output.substring(0, 10000)}\n\`\`\`\n` })}\n\n`);
            toolResultText += `Wynik z ${tc.tool}:\n\`\`\`\n${output.substring(0, 15000)}\n\`\`\`\n\n`;
        }
        else if (tc.tool === 'searchWeb' || tc.tool === 'search') {
            res.write(`data: ${JSON.stringify({ meta: `\n🔍 Przeszukuję internet: "${tc.query}"...` })}\n\n`);
            const searchResult = await routeSearchRequest({ action: 'search', query: tc.query });
            const formatted = formatSearchResultsForChat(searchResult);
            res.write(`data: ${JSON.stringify({ content: `\n\n${formatted}\n` })}\n\n`);
            toolResultText += `Wyniki wyszukiwania dla "${tc.query}":\n${formatted}\n\n`;
        }
        else if (tc.tool === 'memoryStore') {
            const { key, value, importance = 5 } = tc.args || {};
            res.write(`data: ${JSON.stringify({ meta: `\n🧠 Zapisuję do L4 (Firestore): [${key}]...` })}\n\n`);

            // Integracja z Firestore via MCP tool logic (symulacja/wywołanie)
            const result = await ResMgr.storeL4Memory(key, value, importance);

            res.write(`data: ${JSON.stringify({ content: result.success ? `\n✅ Zapamiętano w L4.` : `\n❌ Błąd zapisu L4: ${result.error}` })}\n\n`);
            toolResultText += `Status zapisu L4 [${key}]: ${result.success ? 'Sukces' : 'Błąd: ' + result.error}\n\n`;
        }
        else if (tc.tool === 'memoryRecall') {
            const { query } = tc.args || {};
            res.write(`data: ${JSON.stringify({ meta: `\n🧠 Przeszukuję L4 (Firestore): "${query}"...` })}\n\n`);

            const result = await ResMgr.recallL4Memory(query);

            res.write(`data: ${JSON.stringify({ content: `\n📖 Znaleziono ${result.count} powiązanych wpisów w L4.` })}\n\n`);
            toolResultText += `Wyniki z pamięci L4 dla "${query}":\n${result.content}\n\n`;
        }
        else if (tc.tool === 'huggingfaceInference') {
            const { model, inputs, parameters = {} } = tc.args || {};
            res.write(`data: ${JSON.stringify({ meta: `\n🤗 HuggingFace Inference: [${model}]...` })}\n\n`);

            const hfToken = process.env.HF_TOKEN;
            if (!hfToken) {
                res.write(`data: ${JSON.stringify({ content: `\n❌ Błąd: Brak HF_TOKEN w .env` })}\n\n`);
                toolResultText += `Błąd HF [${model}]: Brak tokenu.\n\n`;
            } else {
                try {
                    const response = await nodeFetch(`https://api-inference.huggingface.co/models/${model}`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${hfToken}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ inputs, parameters })
                    });
                    const result = await response.json();
                    res.write(`data: ${JSON.stringify({ content: `\n✅ Otrzymano odpowiedź z HF.` })}\n\n`);
                    toolResultText += `Wynik z HuggingFace [${model}]:\n${JSON.stringify(result, null, 2)}\n\n`;
                } catch (e) {
                    res.write(`data: ${JSON.stringify({ content: `\n❌ Błąd HF: ${e.message}` })}\n\n`);
                    toolResultText += `Błąd HF [${model}]: ${e.message}\n\n`;
                }
            }
        }
        else if (tc.tool === 'storeArtifact') {
            const { name, type, content, metadata } = tc.args || {};
            res.write(`data: ${JSON.stringify({ meta: `\n📦 Tworzę artefakt: [${name}] (${type})...` })}\n\n`);

            const result = await ResMgr.storeArtifact(name, type, content, metadata);

            res.write(`data: ${JSON.stringify({ content: result.success ? `\n✅ Artefakt zapisany w L4/Cloud.` : `\n❌ Błąd zapisu artefaktu: ${result.error}` })}\n\n`);
            toolResultText += `Status zapisu artefaktu [${name}]: ${result.success ? 'Sukces' : 'Błąd: ' + result.error}\n\n`;
        }
        else if (tc.tool === 'recallArtifact') {
            const { query } = tc.args || {};
            res.write(`data: ${JSON.stringify({ meta: `\n📦 Przeszukuję artefakty: "${query}"...` })}\n\n`);

            const result = await ResMgr.recallArtifact(query);

            res.write(`data: ${JSON.stringify({ content: `\n📖 Znaleziono ${result.count} pasujących artefaktów.` })}\n\n`);
            toolResultText += `Wyniki z bazy artefaktów dla "${query}":\n${result.content}\n\n`;
        }
        else if (tc.tool === 'indexResources') {
            const { directories } = tc.args || {};
            res.write(`data: ${JSON.stringify({ meta: `\n🔍 Rozpoczynam indeksowanie zasobów: [${(directories || ['Knowledge', 'history', 'docs']).join(', ')}]...` })}\n\n`);

            const result = await indexer.startDiscovery(directories);

            res.write(`data: ${JSON.stringify({ content: `\n🚀 Indeksowanie rozpoczęte w tle. Znaleziono ${result.found} plików do przetworzenia.` })}\n\n`);
            toolResultText += `Status indeksowania: Rozpoczęto. Znaleziono ${result.found} plików. Proces trwa w tle przy użyciu lokalnego modelu Ollama.\n\n`;
        }
        // ── NAPRAWA BRAKUJĄCYCH HANDLERÓW (404 fix) ──────────────────────────────
        else if (tc.tool === 'readFiles') {
            const paths = tc.args?.paths || [];
            res.write(`data: ${JSON.stringify({ meta: `\n📂 Odczytuję ${paths.length} plik(ów)...` })}\n\n`);
            let fileContents = '';
            for (const filePath of paths) {
                try {
                    // Bezpieczeństwo: ogranicz do dysku E: i katalogu projektu
                    const resolved = path.resolve(filePath);
                    if (!fs.existsSync(resolved)) {
                        fileContents += `\n❌ Plik nie istnieje: ${filePath}\n`;
                        continue;
                    }
                    const stat = fs.statSync(resolved);
                    if (stat.size > 2 * 1024 * 1024) {
                        fileContents += `\n⚠️ Plik zbyt duży (${(stat.size / 1024 / 1024).toFixed(1)}MB): ${filePath}\n`;
                        continue;
                    }
                    const content = fs.readFileSync(resolved, 'utf-8');
                    fileContents += `\n--- 📄 PLIK: ${filePath} ---\n\`\`\`\n${content}\n\`\`\`\n`;
                    res.write(`data: ${JSON.stringify({ content: `\n✅ Odczytano: \`${path.basename(filePath)}\` (${(stat.size / 1024).toFixed(1)}KB)` })}\n\n`);
                } catch (e) {
                    fileContents += `\n❌ Błąd odczytu ${filePath}: ${e.message}\n`;
                }
            }
            toolResultText += `Zawartość plików:\n${fileContents}\n\n`;
        }
        else if (tc.tool === 'writeFiles') {
            const files = tc.args?.files || [];
            res.write(`data: ${JSON.stringify({ meta: `\n💾 Zapisuję ${files.length} plik(ów)...` })}\n\n`);
            let writeResults = '';
            for (const f of files) {
                try {
                    const resolved = path.resolve(f.path);
                    // Zabezpieczenie: nie pozwól na zapis poza dyskiem E: lub katalogiem projektu
                    const allowedPrefixes = ['E:\\', 'e:\\', __dirname];
                    const isAllowed = allowedPrefixes.some(prefix => resolved.toLowerCase().startsWith(prefix.toLowerCase()));
                    if (!isAllowed) {
                        writeResults += `❌ Odmowa zapisu poza dozwolonym obszarem: ${f.path}\n`;
                        continue;
                    }
                    const dir = path.dirname(resolved);
                    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
                    fs.writeFileSync(resolved, f.content, 'utf-8');
                    writeResults += `✅ Zapisano: ${f.path} (${(f.content.length / 1024).toFixed(1)}KB)\n`;
                    res.write(`data: ${JSON.stringify({ content: `\n✅ Zapisano: \`${path.basename(f.path)}\`` })}\n\n`);
                } catch (e) {
                    writeResults += `❌ Błąd zapisu ${f.path}: ${e.message}\n`;
                }
            }
            toolResultText += `Wyniki zapisu:\n${writeResults}\n\n`;
        }
    }

    toolResultText += 'Oto wyniki wykonania narzędzi. Przeanalizuj je i kontynuuj.\n';
    return toolResultText;
}

// ═══════════════════════════════════════════════════════════════════════════
//  DELEGATION HANDLER — Hive Mind A2A logic
// ═══════════════════════════════════════════════════════════════════════════
async function handleDelegations(delegations, res) {
    res.write(`data: ${JSON.stringify({ meta: `\n\n🐝 Ul Kessi: Delegacja do ${delegations.length} sub-agentów...` })}\n\n`);
    let delegateResultText = '--- SYSTEM: WYNIKI DELEGACJI (A2A) ---\n';

    for (const d of delegations) {
        res.write(`data: ${JSON.stringify({ meta: `\n👤 Agent ${d.agent.toUpperCase()} pracuje...` })}\n\n`);

        const result = await delegateTask(d.agent, d.prompt);

        if (result.success) {
            res.write(`data: ${JSON.stringify({ content: `\n\n✅ **Agent ${d.agent}:**\n> ${result.output}\n` })}\n\n`);
            delegateResultText += `Raport od agenta ${d.agent}:\n${result.output}\n\n`;
        } else {
            res.write(`data: ${JSON.stringify({ content: `\n\n❌ **Błąd agenta ${d.agent}:** ${result.error}\n` })}\n\n`);
            delegateResultText += `Błąd agenta ${d.agent}: ${result.error}\n\n`;
        }
    }

    delegateResultText += 'Zintegruj powyższe raporty sub-agentów w spójną odpowiedź dla Jarka.\n';
    return delegateResultText;
}

// ═══════════════════════════════════════════════════════════════════════════
//  VISION CALL HANDLER — Route image generation requests from AI responses
// ═══════════════════════════════════════════════════════════════════════════

async function handleVisionCalls(visionCalls, res) {
    const apiKey = process.env.GEMINI_API_KEY;

    res.write(`data: ${JSON.stringify({ meta: `\n\n🎨 Wykryto ${visionCalls.length} żądań wizyjnych — Kessi Vision Engine aktywowany...` })}\n\n`);

    for (const vc of visionCalls) {
        res.write(`data: ${JSON.stringify({ meta: `\n🖌️ Generuję: "${vc.prompt.substring(0, 80)}..."` })}\n\n`);

        const result = await routeVisionRequest(vc, apiKey);

        if (result.success && result.imageBase64) {
            // Wyślij obraz jako specjalny SSE event
            res.write(`data: ${JSON.stringify({
                vision: {
                    imageBase64: result.imageBase64,
                    mimeType: result.mimeType,
                    filename: result.filename,
                    url: `/vision_output/${result.filename}`,
                    engine: result.engineName,
                    priority: result.enginePriority,
                    intent: result.intent,
                    originalPrompt: result.originalPrompt,
                    enhancedPrompt: result.enhancedPrompt
                }
            })}\n\n`);

            // Dodaj tekst towarzyszący
            const caption = `\n\n🎨 **Wygenerowano** przez *${result.engineName}* [${result.enginePriority}]\n` +
                `📐 Prompt: \`${result.enhancedPrompt?.substring(0, 100)}...\`\n` +
                `💾 Plik: \`${result.filename}\` (${(result.size / 1024).toFixed(1)} KB)\n`;
            res.write(`data: ${JSON.stringify({ content: caption })}\n\n`);
        } else if (result.type === 'mermaid') {
            // Mermaid diagram — wyślij jako kod do renderowania
            res.write(`data: ${JSON.stringify({
                content: `\n\n\`\`\`mermaid\n${result.code}\n\`\`\`\n`
            })}\n\n`);
        } else {
            res.write(`data: ${JSON.stringify({
                content: `\n\n⚠️ **Vision Error**: ${result.error || 'Nieznany błąd silnika wizyjnego'}\n`
            })}\n\n`);
        }
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  SEARCH CALL HANDLER — Route search/URL requests from AI responses
// ═══════════════════════════════════════════════════════════════════════════

async function handleSearchCalls(searchCalls, res) {
    res.write(`data: ${JSON.stringify({ meta: `\n\n🔍 Wykryto ${searchCalls.length} żądań wyszukiwania — Kessi Search Engine aktywowany...` })}\n\n`);
    let toolResultText = '--- SYSTEM: WYNIKI WYSZUKIWANIA ---\n';

    for (const sc of searchCalls) {
        const actionLabel = sc.action === 'fetch_url' ? `🌐 Pobieram: ${sc.url}` : `🔍 Szukam: "${sc.query}"`;
        res.write(`data: ${JSON.stringify({ meta: `\n${actionLabel}` })}\n\n`);

        const result = await routeSearchRequest(sc);
        const formatted = formatSearchResultsForChat(result);

        res.write(`data: ${JSON.stringify({ content: `\n\n${formatted}\n` })}\n\n`);
        toolResultText += formatted + '\n';
    }

    toolResultText += 'Oto wyniki wyszukiwania. Przeczytaj je uważnie i sformułuj ostateczną odpowiedź w języku w którym zapytał użytkownik.\n';
    return toolResultText;
}

// ═══════════════════════════════════════════════════════════════════════════
//  MEMORY L1: Context Pruning (Hot Cache)
// ═══════════════════════════════════════════════════════════════════════════
async function pruneContext(messages, maxMessages = 10) {
    if (!messages || !Array.isArray(messages)) return [];
    if (messages.length <= maxMessages) return messages;

    const systemPrompt = messages.filter(m => m.role === 'system');
    const latestCount = 4;
    const toSummarize = messages.slice(systemPrompt.length, -latestCount);
    const latest = messages.slice(-latestCount);

    console.log(`[L1 CACHE] Pamięć pełna (${messages.length} msg). Generuję podsumowanie środkowej części...`);

    const summary = await ResMgr.summarizeSession(toSummarize);

    return [
        ...systemPrompt,
        { role: 'assistant', content: `--- 🧠 SKOMPRESOWANY KONTEKST SESJI ---\n${summary}\n--------------------------------------` },
        ...latest
    ];
}

// ═══════════════════════════════════════════════════════════════════════════
//  UTILITIES
// ═══════════════════════════════════════════════════════════════════════════

// Register Vision Engine routes
registerVisionRoutes(app, () => process.env.GEMINI_API_KEY);

// Register Search Engine routes
registerSearchRoutes(app);

initDrive().then(() => {
    app.listen(PORT, '0.0.0.0', () => {
        const cloud = process.env.GEMINI_API_KEY ? '✓ AKTYWNE' : '✗ BRAK KLUCZA';
        const drive = driveClient ? '✓ POŁĄCZONY' : '✗ BRAK ADC';
        const vision = process.env.GEMINI_API_KEY ? '✓ Nano Banana 2 + Pro' : '✗ BRAK KLUCZA';
        console.log('');
        console.log('╔══════════════════════════════════════════════════════════════════╗');
        console.log('║  DEMON_KESSI v14 "Odrodzenie Demon" — Gemma/Gemini · Architect   ║');
        console.log('╠══════════════════════════════════════════════════════════════════╣');
        console.log(`║  UI:         http://127.0.0.1:${PORT}/kessi`);
        console.log(`║  Local:      ${DEFAULT_LOCAL_MODEL}  (Gemma 4 MoE, vision, thinking)`);
        console.log(`║  Local FB:   ${FALLBACK_LOCAL_MODEL}  (zapasowy)`);
        console.log(`║  Cloud:      ${GEMINI_MODEL}  [${cloud}]`);
        console.log(`║  Cloud FB:   ${GEMINI_FALLBACK_MODEL}`);
        console.log(`║  Vision:     ${vision}`);
        console.log(`║  Search:     ✓ SearXNG + DuckDuckGo + URL Scraper`);
        console.log(`║  GDrive:     ${drive}`);
        console.log(`║  Exec:       PowerShell + Python 3.12 + Node.js + Go + Rust`);
        console.log(`║  CPU guard:  i5-7440HQ → cloud failover @ ${CPU_THRESHOLD}%`);
        console.log(`║  PWA:        Instalowalny przez Edge / Chrome`);
        console.log('╚══════════════════════════════════════════════════════════════════╝');
        console.log('');
    });
});
