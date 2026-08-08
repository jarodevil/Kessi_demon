// ═══════════════════════════════════════════════════════════════════════════
//  KESSI RESOURCE MANAGER v14 "Odrodzenie Demon" — "Pianista i Księgowy"
//  Hybrid Memory: L1 (session) · L2 (disk) · L3 (knowledge) · L4 (Firestore)
//  Artifacts: storeArtifact / recallArtifact — token optimization cache
//  Build: 2026-08-03 | Generation: 14
// ═══════════════════════════════════════════════════════════════════════════

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import admin from 'firebase-admin';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ═══════════════════════════════════════════════════════════════════════════
//  FIRESTORE INITIALIZATION (L4 Memory)
// ═══════════════════════════════════════════════════════════════════════════
const KEY_PATH = path.join(__dirname, 'firebase-key.json');
let db = null;

if (fs.existsSync(KEY_PATH)) {
    try {
        const serviceAccount = JSON.parse(fs.readFileSync(KEY_PATH, 'utf-8'));
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
        db = admin.firestore();
        console.log('[L4 MEMORY] Firestore initialized successfully.');
    } catch (e) {
        console.error('[L4 MEMORY] Firestore init failed:', e.message);
    }
} else {
    console.warn('[L4 MEMORY] firebase-key.json missing. Using local L4 only.');
}

const USAGE_LOG = path.join(__dirname, 'history', 'usage_log.json');
const L4_DIR = path.join(__dirname, 'Knowledge', 'L4_Permanent');

if (!fs.existsSync(L4_DIR)) fs.mkdirSync(L4_DIR, { recursive: true });

/**
 * Task Complexity Estimator
 */
function estimateComplexity(prompt, files = []) {
    const lower = prompt.toLowerCase();
    let score = 0;

    // Keywords indicating high complexity
    const highComplexityKeywords = [
        'architect', 'refactor', 'system design', 'complex', 'optimize',
        'deep research', 'analyze deep', 'full implementation', 'compare multiple',
        'security audit', 'reverse engineering', 'advanced'
    ];

    // Keywords indicating medium complexity
    const mediumComplexityKeywords = [
        'explain', 'how to', 'write script', 'debug', 'summarize',
        'integrate', 'develop', 'search web', 'calculate'
    ];

    if (highComplexityKeywords.some(k => lower.includes(k))) score += 5;
    if (mediumComplexityKeywords.some(k => lower.includes(k))) score += 2;

    // File impact
    if (files && files.length > 0) score += files.length * 1.5;

    // Length impact
    score += Math.floor(prompt.length / 500);

    if (score >= 7) return 'HIGH';
    if (score >= 3) return 'MEDIUM';
    return 'LOW';
}

/**
 * Pianista (The Artist) - Chooses the best model for quality
 */
function suggestModel(complexity, engineMode = 'auto') {
    if (engineMode === 'local') return { engine: 'local', model: 'gemma4:latest', reason: 'User forced local mode' };
    if (engineMode === 'cloud') return { engine: 'cloud', model: process.env.GEMINI_MODEL || 'gemini-2.5-pro', reason: 'User forced cloud mode' };

    switch (complexity) {
        case 'HIGH':
            return {
                engine: 'cloud',
                model: process.env.GEMINI_MODEL || 'gemini-2.5-pro',
                reason: 'Wysoka złożoność zadania — model Pro z myśleniem'
            };
        case 'MEDIUM':
            return {
                engine: 'cloud',
                model: process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash',
                reason: 'Srednia złożoność — optymalny balans szybkości i jakości'
            };
        case 'LOW':
        default:
            return {
                engine: 'local',
                model: process.env.LOCAL_MODEL || 'gemma4:latest',
                reason: 'Proste zadanie — oszczędność zasobów chmurowych (local/gemma4:latest)'
            };
    }
}

/**
 * Księgowy (The Accountant) - Tracks costs and usage
 */
function logUsage(data) {
    try {
        let logs = [];
        if (fs.existsSync(USAGE_LOG)) {
            logs = JSON.parse(fs.readFileSync(USAGE_LOG, 'utf-8'));
        }

        logs.push({
            timestamp: new Date().toISOString(),
            ...data
        });

        // Keep last 100 entries
        if (logs.length > 100) logs.shift();

        fs.writeFileSync(USAGE_LOG, JSON.stringify(logs, null, 2));
    } catch (e) {
        console.error('[ACCOUNTANT] Failed to log usage:', e.message);
    }
}

/**
 * L3 (Cold Storage/Knowledge) Retrieval
 * Proactively pulls data from local Knowledge base.
 */
function retrieveL3Context(prompt) {
    const knowledgeDir = path.join(__dirname, 'Knowledge');
    if (!fs.existsSync(knowledgeDir)) return '';

    const query = prompt.toLowerCase();
    const files = fs.readdirSync(knowledgeDir);
    let context = '';
    let matchesFound = 0;

    // Simple keyword matching for now
    for (const file of files) {
        if (matchesFound >= 3) break; // Limit to 3 snippets to save context

        const ext = path.extname(file).toLowerCase();
        if (ext === '.md' || ext === '.txt') {
            const fileNameBase = path.basename(file, ext).toLowerCase();

            // Check if filename base contains words from prompt or vice versa
            const promptWords = query.split(/\W+/).filter(w => w.length > 4);
            const isMatch = promptWords.some(w => fileNameBase.includes(w)) || fileNameBase.includes(query.split(' ')[0]);

            if (isMatch) {
                const filePath = path.join(knowledgeDir, file);
                const content = fs.readFileSync(filePath, 'utf-8');
                context += `\n--- 🧠 KNOWLEDGE (L3): ${file} ---\n${content.substring(0, 2000)}\n`;
                matchesFound++;
            }
        }
    }
    return context;
}

/**
 * L2 (Session History) Retrieval
 * Pulls snippets from recent chat sessions.
 */
function retrieveL2Context(prompt) {
    const historyDir = path.join(__dirname, 'history');
    if (!fs.existsSync(historyDir)) return '';

    const files = fs.readdirSync(historyDir).filter(f => f.endsWith('.json') && f !== 'usage_log.json' && f !== 'config.json');
    let context = '';

    // Get last 2 sessions for context
    const recentSessions = files.sort().reverse().slice(0, 2);
    for (const session of recentSessions) {
        try {
            const filePath = path.join(historyDir, session);
            const sessionData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
            const messages = Array.isArray(sessionData) ? sessionData : (sessionData.messages || []);

            if (messages.length > 0) {
                const summary = messages.slice(-4).map(m => `[${m.role}] ${m.content.substring(0, 300)}...`).join('\n');
                context += `\n--- 🕒 RECENT SESSION (L2): ${session} ---\n${summary}\n`;
            }
        } catch (e) {
            console.error(`[MEMORY] Error reading session ${session}:`, e.message);
        }
    }
    return context;
}

/**
 * Returns usage statistics
 */
function getStats() {
    try {
        if (fs.existsSync(USAGE_LOG)) {
            return JSON.parse(fs.readFileSync(USAGE_LOG, 'utf-8'));
        }
    } catch (e) {
        console.error('[ACCOUNTANT] Error reading stats:', e.message);
    }
    return [];
}

async function storeL4Memory(key, value, importance = 5) {
    try {
        const data = {
            key,
            value,
            importance: Number(importance),
            timestamp: new Date().toISOString()
        };

        // 1. Local Fallback
        const filename = `${key.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}.json`;
        const filePath = path.join(L4_DIR, filename);
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2));

        // 2. Firestore Primary
        if (db) {
            await db.collection('l4_memory').doc(key.replace(/\//g, '_')).set(data);
            return { success: true, target: 'firestore' };
        }

        return { success: true, target: 'local' };
    } catch (e) {
        console.error('[L4 STORE ERROR]', e.message);
        return { success: false, error: e.message };
    }
}

/**
 * L4 (Long-term) Retrieval
 */
async function recallL4Memory(query) {
    try {
        let results = [];
        const lowerQuery = query.toLowerCase();

        if (db) {
            // Firestore search (simple query)
            const snapshot = await db.collection('l4_memory').get();
            snapshot.forEach(doc => {
                const data = doc.data();
                if (data.key.toLowerCase().includes(lowerQuery) || data.value.toLowerCase().includes(lowerQuery)) {
                    results.push(data);
                }
            });
        } else {
            // Local fallback search
            const files = fs.readdirSync(L4_DIR).filter(f => f.endsWith('.json'));
            for (const file of files) {
                const data = JSON.parse(fs.readFileSync(path.join(L4_DIR, file), 'utf-8'));
                if (data.key.toLowerCase().includes(lowerQuery) || data.value.toLowerCase().includes(lowerQuery)) {
                    results.push(data);
                }
            }
        }

        results.sort((a, b) => b.importance - a.importance);

        const content = results.map(r => `[${r.key}] (Imp: ${r.importance}): ${r.value}`).join('\n---\n');
        return { success: true, count: results.length, content };
    } catch (e) {
        console.error('[L4 RECALL ERROR]', e.message);
        return { success: false, error: e.message, count: 0, content: '' };
    }
}

/**
 * Session Summarization Module (L1 Context Compression)
 * Triggered when token usage exceeds threshold.
 * Uses Gemini Flash for cheap, fast summarization.
 */
async function summarizeSession(messages) {
    console.log('[RES_MGR] 🧠 Generating session summary via Gemini Flash...');

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
        // Graceful degradation: structural summary when no API key
        const summary = messages.map(m => `[${m.role}] ${m.content.substring(0, 200)}`).join('\n');
        return `SESJA SKOMPRESOWANA (lokalnie):\n${summary}`;
    }

    try {
        const { GoogleGenAI } = await import('@google/genai');
        const ai = new GoogleGenAI({ apiKey });

        const conversationText = messages
            .filter(m => m.role !== 'system')
            .map(m => `[${m.role.toUpperCase()}]: ${m.content.substring(0, 800)}`)
            .join('\n---\n');

        const result = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: [{
                role: 'user',
                parts: [{
                    text: `Jesteś kompresorym kontekstu sesji AI. Tworzysz ZWIĘZŁE, PRECYZYJNE podsumowanie rozmowy dla przyszłego kontekstu. 
Zachowaj: kluczowe decyzje, wyniki kodu, ważne fakty, aktywne zadania.
Pomiń: powitania, powtórzenia, zbędne uprzejmości.
Format: bullet points po polsku.

ROZMOWA DO SKOMPRESOWANIA:
${conversationText}

ZWIĘZŁE PODSUMOWANIE (max 500 słów):`}]
            }],
            config: { maxOutputTokens: 1024, temperature: 0.1 }
        });

        const summary = result.text || 'Błąd kompresji kontekstu.';
        console.log(`[RES_MGR] ✓ Kompresja zakończona (${summary.length} chars)`);
        return summary;
    } catch (e) {
        console.error('[RES_MGR] Summarization error:', e.message);
        // Fallback: structural summary
        return messages.map(m => `[${m.role}] ${m.content.substring(0, 300)}`).join('\n');
    }
}

/**
 * ARTIFACT STORAGE (Schema-aware optimization)
 * Stores structured results to avoid re-calculating or re-generating.
 */
async function storeArtifact(name, type, content, metadata = {}) {
    try {
        const artifact = {
            name,
            type, // e.g. 'code_block', 'analysis_report', 'logic_schema'
            content,
            metadata,
            timestamp: new Date().toISOString()
        };

        // 1. Local storage
        const ARTIFACT_DIR = path.join(__dirname, 'Knowledge', 'Artifacts');
        if (!fs.existsSync(ARTIFACT_DIR)) fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

        const filename = `${name.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase()}.artifact.json`;
        fs.writeFileSync(path.join(ARTIFACT_DIR, filename), JSON.stringify(artifact, null, 2));

        // 2. Firestore storage
        if (db) {
            await db.collection('artifacts').doc(name.replace(/\//g, '_')).set(artifact);
        }

        return { success: true, name };
    } catch (e) {
        console.error('[ARTIFACT STORE ERROR]', e.message);
        return { success: false, error: e.message };
    }
}

/**
 * ARTIFACT RECALL
 */
async function recallArtifact(query) {
    try {
        let results = [];
        const lowerQuery = query.toLowerCase();

        if (db) {
            const snapshot = await db.collection('artifacts').get();
            snapshot.forEach(doc => {
                const data = doc.data();
                if (data.name.toLowerCase().includes(lowerQuery) || data.type.toLowerCase().includes(lowerQuery)) {
                    results.push(data);
                }
            });
        } else {
            const ARTIFACT_DIR = path.join(__dirname, 'Knowledge', 'Artifacts');
            if (fs.existsSync(ARTIFACT_DIR)) {
                const files = fs.readdirSync(ARTIFACT_DIR).filter(f => f.endsWith('.artifact.json'));
                for (const file of files) {
                    const data = JSON.parse(fs.readFileSync(path.join(ARTIFACT_DIR, file), 'utf-8'));
                    if (data.name.toLowerCase().includes(lowerQuery) || data.type.toLowerCase().includes(lowerQuery)) {
                        results.push(data);
                    }
                }
            }
        }

        const content = results.map(r => `--- ARTIFACT: ${r.name} (${r.type}) ---\n${r.content}`).join('\n\n');
        return { success: true, count: results.length, content };
    } catch (e) {
        console.error('[ARTIFACT RECALL ERROR]', e.message);
        return { success: false, error: e.message, count: 0, content: '' };
    }
}

export {
    estimateComplexity,
    suggestModel,
    logUsage,
    getStats,
    retrieveL2Context,
    retrieveL3Context,
    storeL4Memory,
    recallL4Memory,
    storeArtifact,
    recallArtifact,
    summarizeSession
};
