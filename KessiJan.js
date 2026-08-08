// ═══════════════════════════════════════════════════════════════════════════
//  KESSI JAN MODULE v14 "Odrodzenie Demon"
//  Dedykowany klient JAN API Server (http://127.0.0.1:1337)
//  - OpenAI-compatible /v1/* API z native Function Calling
//  - JAN Extensions / MCP proxy
//  - Assistants API (wątki, asystenci)
//  - Multi-agent orchestration via JAN models
//  - Remote Models routing przez JAN
//  Build: 2026-08-03 | Generation: 14
// ═══════════════════════════════════════════════════════════════════════════

import nodeFetch from 'node-fetch';

// ─── STAŁE ───────────────────────────────────────────────────────────────────
export const JAN_BASE_URL = process.env.JAN_API || 'http://127.0.0.1:1337';
export const JAN_TIMEOUT_MS = 4000;

// Stan globalny JAN (aktualizowany przez janProbe)
export const janState = {
    online: false,
    version: null,
    models: [],       // [ { id, name, owned_by, context_length, ... } ]
    remoteModels: [],       // modele przez JAN router (Anthropic, OpenAI, etc.)
    assistants: [],       // zainstalowane asystenci JAN
    extensions: [],       // zainstalowane extensions (MCP tools)
    mcpTools: [],       // narzędzia z extensions w formacie MCP
    lastProbeMs: 0,
    probeLatencyMs: 0,
};

// ─── PROBE — sprawdź czy JAN żyje ────────────────────────────────────────────
export async function janProbe() {
    const start = Date.now();
    try {
        // JAN health: /v1/models musi zwrócić 200
        const r = await nodeFetch(`${JAN_BASE_URL}/v1/models`, {
            signal: AbortSignal.timeout(JAN_TIMEOUT_MS)
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        const allModels = data.data || [];

        // Rozróżnij lokalne vs zdalne modele
        const localModels = allModels.filter(m => !m.id?.startsWith('remote/') && m.engine !== 'remote');
        const remoteModels = allModels.filter(m => m.id?.startsWith('remote/') || m.engine === 'remote');

        janState.online = true;
        janState.models = localModels;
        janState.remoteModels = remoteModels;
        janState.probeLatencyMs = Date.now() - start;
        janState.lastProbeMs = Date.now();

        // Pobierz asystentów i extensions w tle (nie blokuj probe)
        janFetchAssistants().catch(() => { });
        janFetchExtensions().catch(() => { });

        console.log(`[JAN] ✓ Online (${janState.probeLatencyMs}ms) — ${localModels.length} lokalnych, ${remoteModels.length} zdalnych modeli`);
        return true;
    } catch (e) {
        janState.online = false;
        return false;
    }
}

// ─── MODELE ──────────────────────────────────────────────────────────────────
export async function janGetModels() {
    try {
        const r = await nodeFetch(`${JAN_BASE_URL}/v1/models`, {
            signal: AbortSignal.timeout(JAN_TIMEOUT_MS)
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        return data.data || [];
    } catch (e) {
        console.warn(`[JAN] janGetModels error: ${e.message}`);
        return [];
    }
}

// Zwróć najlepszy dostępny model JAN (preferuj domyślny z .env)
export function janBestModel() {
    const preferred = process.env.JAN_DEFAULT_MODEL;
    if (preferred && janState.models.some(m => m.id === preferred)) return preferred;
    // Fallback: pierwszy dostępny
    return janState.models[0]?.id || preferred || 'Jan-v3.5-4B-Q4_K_XL';
}

// ─── ASYSTENCI ───────────────────────────────────────────────────────────────
export async function janFetchAssistants() {
    try {
        const r = await nodeFetch(`${JAN_BASE_URL}/v1/assistants`, {
            signal: AbortSignal.timeout(JAN_TIMEOUT_MS)
        });
        if (!r.ok) return [];
        const data = await r.json();
        janState.assistants = data.data || data || [];
        return janState.assistants;
    } catch (e) {
        janState.assistants = [];
        return [];
    }
}

export async function janCreateAssistant({ name, instructions, model, tools = [] }) {
    try {
        const r = await nodeFetch(`${JAN_BASE_URL}/v1/assistants`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, instructions, model: model || janBestModel(), tools }),
            signal: AbortSignal.timeout(JAN_TIMEOUT_MS)
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}: ${await r.text()}`);
        return await r.json();
    } catch (e) {
        console.error(`[JAN] janCreateAssistant error: ${e.message}`);
        return { error: e.message };
    }
}

// ─── WĄTKI (Assistants API) ───────────────────────────────────────────────────
export async function janCreateThread() {
    try {
        const r = await nodeFetch(`${JAN_BASE_URL}/v1/threads`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
            signal: AbortSignal.timeout(JAN_TIMEOUT_MS)
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
    } catch (e) {
        console.error(`[JAN] janCreateThread error: ${e.message}`);
        return null;
    }
}

export async function janAddMessage(threadId, role, content) {
    try {
        const r = await nodeFetch(`${JAN_BASE_URL}/v1/threads/${threadId}/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role, content }),
            signal: AbortSignal.timeout(JAN_TIMEOUT_MS)
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
    } catch (e) {
        return { error: e.message };
    }
}

export async function janGetMessages(threadId) {
    try {
        const r = await nodeFetch(`${JAN_BASE_URL}/v1/threads/${threadId}/messages`, {
            signal: AbortSignal.timeout(JAN_TIMEOUT_MS)
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        return data.data || [];
    } catch (e) {
        return [];
    }
}

// ─── EXTENSIONS / MCP ────────────────────────────────────────────────────────
export async function janFetchExtensions() {
    try {
        // JAN Extensions endpoint (może się różnić wersją — sprawdzamy kilka)
        const endpoints = ['/extensions', '/v1/extensions', '/api/extensions'];
        for (const ep of endpoints) {
            try {
                const r = await nodeFetch(`${JAN_BASE_URL}${ep}`, {
                    signal: AbortSignal.timeout(2000)
                });
                if (r.ok) {
                    const data = await r.json();
                    const exts = data.data || data.extensions || data || [];
                    janState.extensions = Array.isArray(exts) ? exts : [];
                    // Wyciągnij narzędzia MCP z extensions
                    janState.mcpTools = janExtractMcpTools(janState.extensions);
                    console.log(`[JAN] Extensions: ${janState.extensions.length} zainstalowanych, ${janState.mcpTools.length} narzędzi MCP`);
                    return janState.extensions;
                }
            } catch (_) { }
        }
        janState.extensions = [];
        janState.mcpTools = [];
        return [];
    } catch (e) {
        janState.extensions = [];
        return [];
    }
}

function janExtractMcpTools(extensions) {
    const tools = [];
    for (const ext of extensions) {
        if (ext.tools && Array.isArray(ext.tools)) {
            for (const t of ext.tools) {
                tools.push({
                    name: t.name || `${ext.name}/${t.id}`,
                    description: t.description || `Narzędzie z extension ${ext.name}`,
                    extension: ext.name || ext.id,
                    schema: t.schema || t.parameters || {}
                });
            }
        }
        // Jeśli extension sama jest narzędziem MCP
        if (ext.type === 'mcp' || ext.protocol === 'mcp') {
            tools.push({
                name: ext.name || ext.id,
                description: ext.description || 'Extension JAN (MCP)',
                extension: ext.name || ext.id,
                schema: {}
            });
        }
    }
    return tools;
}

// ─── KONWERSJA KESSI TOOLS → OpenAI format ────────────────────────────────────
// JAN używa standardu OpenAI: { type: 'function', function: { name, description, parameters } }
export function kessiToolsToOpenAI(kessiToolsDef) {
    return kessiToolsDef.map(tool => ({
        type: 'function',
        function: {
            name: tool.name,
            description: tool.description,
            parameters: tool.parameters || { type: 'object', properties: {} }
        }
    }));
}

// ─── STREAMING CHAT Z NATIVE FUNCTION CALLING ────────────────────────────────
/**
 * streamJan(model, messages, options, res, depth)
 *
 * Strumieniuje odpowiedź z JAN z pełnym wsparciem native tool_calls (OpenAI format).
 * Pętla ReAct: odpowiedź → tool_calls → dispatch → wynik → kolejna iteracja
 *
 * @param {string}   model    - ID modelu JAN
 * @param {Array}    messages - historia czatu (role: system/user/assistant/tool)
 * @param {object}   options  - { temperature, tools, localUrl, toolHandler }
 * @param {object}   res      - Express response (SSE)
 * @param {number}   depth    - głębokość pętli ReAct (max 6)
 */
export async function streamJan(model, messages, options, res, depth = 0) {
    const baseUrl = options.localUrl || JAN_BASE_URL;
    const temperature = options.temperature ?? 0.4;
    const tools = options.tools || null;
    const toolHandler = options.toolHandler || null;
    const MAX_TOKENS = options.maxTokens || 4096;

    try {
        const body = {
            model,
            messages,
            stream: true,
            temperature,
            max_tokens: MAX_TOKENS,
        };

        // Wstrzyknij narzędzia Kessi jeśli przekazano (native FC)
        if (tools && tools.length > 0) {
            body.tools = tools;
            body.tool_choice = 'auto';
        }

        console.log(`[JAN] streamJan → ${model} @ ${baseUrl} (temp: ${temperature}, depth: ${depth})`);

        const response = await nodeFetch(`${baseUrl}/v1/chat/completions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`JAN HTTP ${response.status}: ${errText.substring(0, 200)}`);
        }

        let fullResponse = '';
        let buffer = '';
        let nativeToolCalls = [];    // akumulowane tool_calls ze streamingu
        let toolCallAccum = {};    // akumulacja fragmentów tool_calls (index → partial)

        for await (const chunk of response.body) {
            buffer += chunk.toString();
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
                const cleaned = line.trim();
                if (!cleaned || cleaned === 'data: [DONE]') continue;
                if (!cleaned.startsWith('data: ')) continue;

                try {
                    const json = JSON.parse(cleaned.substring(6));
                    const delta = json.choices?.[0]?.delta;
                    const finish = json.choices?.[0]?.finish_reason;

                    if (!delta) continue;

                    // Tekst
                    if (delta.content) {
                        fullResponse += delta.content;
                        res.write(`data: ${JSON.stringify({ content: delta.content })}\n\n`);
                    }

                    // Native tool_calls (OpenAI streaming format)
                    if (delta.tool_calls) {
                        for (const tc of delta.tool_calls) {
                            const idx = tc.index ?? 0;
                            if (!toolCallAccum[idx]) {
                                toolCallAccum[idx] = {
                                    id: tc.id || `call_${idx}`,
                                    type: 'function',
                                    function: { name: '', arguments: '' }
                                };
                            }
                            if (tc.function?.name) toolCallAccum[idx].function.name += tc.function.name;
                            if (tc.function?.arguments) toolCallAccum[idx].function.arguments += tc.function.arguments;
                        }
                    }
                } catch (_) { /* partial JSON */ }
            }
        }

        // Sfinalizuj tool_calls ze streamingu
        nativeToolCalls = Object.values(toolCallAccum).filter(tc => tc.function?.name);

        // ─── ReAct loop: obsłuż native tool_calls ─────────────────────────────
        if (nativeToolCalls.length > 0 && toolHandler && depth < 6) {
            res.write(`data: ${JSON.stringify({ meta: `\n🛠️ JAN wywołuje ${nativeToolCalls.length} narzędzie(a)...` })}\n\n`);

            // Zbierz wyniki narzędzi
            const toolResults = [];
            for (const tc of nativeToolCalls) {
                let args = {};
                try { args = JSON.parse(tc.function.arguments || '{}'); } catch (_) { }

                res.write(`data: ${JSON.stringify({ meta: `\n⚡ Narzędzie: ${tc.function.name}` })}\n\n`);
                const result = await toolHandler(tc.function.name, args, res);
                toolResults.push({
                    tool_call_id: tc.id,
                    role: 'tool',
                    name: tc.function.name,
                    content: typeof result === 'string' ? result : JSON.stringify(result)
                });
            }

            // Dodaj wiadomość asystenta z tool_calls + wyniki do historii
            messages.push({
                role: 'assistant',
                content: fullResponse || null,
                tool_calls: nativeToolCalls
            });
            messages.push(...toolResults);

            // Rekurencja ReAct
            return streamJan(model, messages, options, res, depth + 1);
        }

        return fullResponse;

    } catch (err) {
        console.error(`[JAN] streamJan error (depth ${depth}): ${err.message}`);
        throw err;
    }
}

// ─── JEDNORAZOWE WYWOŁANIE (bez streamingu) ────────────────────────────────
export async function janCall(model, messages, options = {}) {
    const baseUrl = options.localUrl || JAN_BASE_URL;
    const temperature = options.temperature ?? 0.2;
    const MAX_TOKENS = options.maxTokens || 2048;

    const body = {
        model,
        messages,
        stream: false,
        temperature,
        max_tokens: MAX_TOKENS,
    };

    if (options.tools && options.tools.length > 0) {
        body.tools = options.tools;
        body.tool_choice = 'auto';
    }

    const r = await nodeFetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(options.timeoutMs || 60000)
    });

    if (!r.ok) {
        const errText = await r.text();
        throw new Error(`JAN HTTP ${r.status}: ${errText.substring(0, 200)}`);
    }

    const data = await r.json();
    return {
        content: data.choices?.[0]?.message?.content || '',
        toolCalls: data.choices?.[0]?.message?.tool_calls || [],
        usage: data.usage || {},
        model: data.model || model
    };
}

// ─── MULTI-AGENT JAN HIVE MIND ────────────────────────────────────────────────
/**
 * janMultiAgent(tasks)
 *
 * Uruchamia wiele zapytań do różnych modeli JAN równolegle (Promise.all).
 * Zwraca tablicę wyników w tej samej kolejności co tasks.
 *
 * @param {Array} tasks - [{ model, prompt, systemPrompt, role }]
 * @returns {Array} results - [{ role, output, success, model, durationMs }]
 */
export async function janMultiAgent(tasks) {
    const promises = tasks.map(async (task) => {
        const startMs = Date.now();
        const model = task.model || janBestModel();
        const msgs = [];

        if (task.systemPrompt) {
            msgs.push({ role: 'system', content: task.systemPrompt });
        }
        msgs.push({ role: 'user', content: task.prompt });

        try {
            const result = await janCall(model, msgs, {
                temperature: task.temperature || 0.3,
                maxTokens: task.maxTokens || 1024,
                timeoutMs: task.timeoutMs || 30000
            });
            return {
                role: task.role || model,
                output: result.content,
                success: true,
                model,
                durationMs: Date.now() - startMs
            };
        } catch (e) {
            return {
                role: task.role || model,
                output: null,
                success: false,
                error: e.message,
                model,
                durationMs: Date.now() - startMs
            };
        }
    });

    return Promise.all(promises);
}

// ─── DELEGATE TASK PRZEZ JAN ─────────────────────────────────────────────────
/**
 * janDelegate(modelId, prompt, systemPrompt)
 *
 * Deleguje zadanie do konkretnego modelu JAN (jednokierunkowe wywołanie).
 * Używane w A2A jako alternatywa dla Ollamy.
 */
export async function janDelegate(modelId, prompt, systemPrompt = null) {
    const model = modelId || janBestModel();
    const msgs = [];

    if (systemPrompt) msgs.push({ role: 'system', content: systemPrompt });
    msgs.push({ role: 'user', content: prompt });

    try {
        const result = await janCall(model, msgs, { timeoutMs: 45000 });
        return { success: true, output: result.content, model, agent: 'jan' };
    } catch (e) {
        return { success: false, error: e.message, model, agent: 'jan' };
    }
}

// ─── STATUS REPORT ──────────────────────────────────────────────────────────
export function janGetStatus() {
    return {
        online: janState.online,
        url: JAN_BASE_URL,
        probeLatencyMs: janState.probeLatencyMs,
        lastProbeMs: janState.lastProbeMs,
        models: janState.models,
        remoteModels: janState.remoteModels,
        assistants: janState.assistants,
        extensions: janState.extensions,
        mcpTools: janState.mcpTools,
        defaultModel: janBestModel(),
        mcpEnabled: process.env.JAN_MCP_ENABLED === 'true',
        assistantsEnabled: process.env.JAN_ASSISTANTS_ENABLED === 'true'
    };
}
