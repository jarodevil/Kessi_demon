// ═══════════════════════════════════════════════════════════════════════════
//  KESSI VISION ENGINE v14 "Odrodzenie Demon" — Multi-Engine Image Router
//  Silnik renderujący obrazy z inteligentnym routingiem modeli.
//  Główny silnik: Gemini Nano Banana (gemini-2.5-flash-preview-image)
//  Fallback: DALL-E / Stable Diffusion (HuggingFace) / Mermaid.js
//  Build: 2026-08-03 | Generation: 14
// ═══════════════════════════════════════════════════════════════════════════

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import nodeFetch from 'node-fetch';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Katalog na wygenerowane obrazy
const VISION_OUTPUT_DIR = path.join(__dirname, 'vision_output');
if (!fs.existsSync(VISION_OUTPUT_DIR)) fs.mkdirSync(VISION_OUTPUT_DIR, { recursive: true });

// ═══════════════════════════════════════════════════════════════════════════
//  SILNIK MAPOWANIA — Routing logiczny według typu żądania
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ENGINE ROUTING MAP — Demon_Kessi's "podwykonawcy"
 * Priorytet: Ultra > High > Medium
 * 
 * | Cel obrazu              | Silnik                            | Priorytet |
 * |------------------------|-----------------------------------|-----------|
 * | Fotorealizm / High-End | Gemini Nano Banana 2 (Flash)      | Ultra     |
 * | Artystyczny / Surrealny| Gemini Nano Banana Pro            | High      |
 * | Szybki Concept / Draft | Gemini Nano Banana (Flash legacy) | Medium    |
 * | Techniczny / Diagram   | Mermaid.js (local render)         | Medium    |
 * | Edycja istniejącego    | Gemini Nano Banana 2 (multi-turn) | Ultra     |
 */

const ENGINE_MAP = {
    photorealism: {
        id: 'nano-banana-2',
        model: 'gemini-3.1-flash-image-preview',
        name: 'Nano Banana 2 (Flash)',
        priority: 'ultra',
        description: 'Fotorealizm, produkty, portrety — najszybszy silnik wizyjny'
    },
    artistic: {
        id: 'nano-banana-pro',
        model: 'gemini-3-pro-image-preview',
        name: 'Nano Banana Pro',
        priority: 'high',
        description: 'Artystyczne, surrealistyczne, infografiki — zaawansowane myślenie'
    },
    draft: {
        id: 'nano-banana-2',
        model: 'gemini-3.1-flash-image-preview',
        name: 'Nano Banana 2 (Draft)',
        priority: 'medium',
        description: 'Szybki concept / szkic — maksymalna szybkość'
    },
    diagram: {
        id: 'mermaid',
        model: null,
        name: 'Mermaid.js (Local)',
        priority: 'medium',
        description: 'Diagramy techniczne, schematy blokowe — rendering lokalny'
    },
    edit: {
        id: 'nano-banana-2',
        model: 'gemini-3.1-flash-image-preview',
        name: 'Nano Banana 2 (Edit)',
        priority: 'ultra',
        description: 'Edycja istniejącego obrazu — multi-turn conversation'
    }
};

// ═══════════════════════════════════════════════════════════════════════════
//  KLASYFIKATOR INTENCJI — Analiza zapytania użytkownika
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Analizuje zapytanie i określa typ silnika do użycia.
 * Kessi's Decision Engine — pattern matching + heurystyka.
 */
function classifyIntent(prompt) {
    const lower = prompt.toLowerCase();

    // Diagram / Techniczny
    const diagramKeywords = ['diagram', 'schemat', 'flowchart', 'blokowy', 'mermaid', 'architektura',
        'uml', 'sequence', 'graf', 'drzewo', 'hierarchia', 'ERD', 'erd'];
    if (diagramKeywords.some(k => lower.includes(k))) return 'diagram';

    // Edycja istniejącego
    const editKeywords = ['edytuj', 'zmień', 'popraw', 'przeróbka', 'modyfikuj', 'edit', 'modify',
        'change the', 'update this', 'dodaj do', 'usuń z', 'remove from'];
    if (editKeywords.some(k => lower.includes(k))) return 'edit';

    // Fotorealizm
    const photoKeywords = ['foto', 'zdjęcie', 'fotorealizm', 'realistycz', 'photorealis', 'raw photo',
        'cinematic', 'portrait', 'portret', 'produkt', 'product shot', 'mockup',
        'advertising', 'reklama', '8k', '4k', 'nikon', 'canon', 'sony', 'f/1.',
        'bokeh', 'depth of field', 'golden hour', 'rembrandt', 'studio light',
        'natural light', 'fotograficzny', 'commercial'];
    if (photoKeywords.some(k => lower.includes(k))) return 'photorealism';

    // Artystyczny / Surrealny
    const artKeywords = ['surreal', 'artysty', 'malarsk', 'painting', 'watercolor', 'akwarel',
        'oil painting', 'impresjon', 'abstract', 'fantasy', 'concept art',
        'digital art', 'illustration', 'ilustracja', 'anime', 'manga',
        'psychodelic', 'infographic', 'infografika', 'plakat', 'poster'];
    if (artKeywords.some(k => lower.includes(k))) return 'artistic';

    // Szybki Draft / Concept
    const draftKeywords = ['szkic', 'sketch', 'draft', 'concept', 'szybki', 'prosty', 'quick',
        'simple', 'icon', 'ikona', 'logo', 'emoj', 'sticker'];
    if (draftKeywords.some(k => lower.includes(k))) return 'draft';

    // Domyślnie — fotorealizm (dla fotografa to naturalny wybór)
    return 'photorealism';
}

// ═══════════════════════════════════════════════════════════════════════════
//  KESSI'S SECRET SAUCE — Fotograficzny Prompt Engineering
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Buduje zoptymalizowany prompt na podstawie surowego zapytania.
 * Schemat Kessi:
 * [Obiekt] + [Kontekst/Tło] + [Oświetlenie] + [Optyka] + [Styl] + [Wykluczenia]
 */
function buildPhotographicPrompt(rawPrompt, options = {}) {
    const {
        style = null,          // np. 'cinematic', 'raw photo', 'editorial'
        lighting = null,       // np. 'golden hour', 'rembrandt', 'studio'
        lens = null,           // np. '85mm f/1.2', '35mm f/1.4'
        resolution = null,     // np. '8k', '4k'
        negativePrompt = null, // wykluczenia
        aspectRatio = '3:2',   // domyślnie fotograficzny 3:2
    } = options;

    // Nie nadpisuj promptu jeśli jest już rozbudowany (>100 znaków)
    if (rawPrompt.length > 150) {
        return { prompt: rawPrompt, aspectRatio, negativePrompt };
    }

    let enhanced = rawPrompt;

    // Dodaj styl fotograficzny jeśli nie ma
    if (style && !rawPrompt.toLowerCase().includes(style.toLowerCase())) {
        enhanced += `, ${style}`;
    }

    // Dodaj oświetlenie
    if (lighting && !rawPrompt.toLowerCase().includes(lighting.toLowerCase())) {
        enhanced += `, ${lighting} lighting`;
    }

    // Dodaj optykę
    if (lens && !rawPrompt.toLowerCase().includes('mm')) {
        enhanced += `, shot on ${lens}`;
    }

    // Dodaj rozdzielczość
    if (resolution && !rawPrompt.toLowerCase().includes(resolution.toLowerCase())) {
        enhanced += `, ${resolution}`;
    }

    return {
        prompt: enhanced,
        aspectRatio,
        negativePrompt
    };
}

/**
 * Automatyczny enhancer — Kessi sama decyduje jakie parametry dobrać
 * na podstawie kontekstu promptu.
 */
function autoEnhancePrompt(rawPrompt, intentType) {
    // Nie modyfikuj promptów diagramowych
    if (intentType === 'diagram') return { prompt: rawPrompt, aspectRatio: '16:9' };
    if (intentType === 'edit') return { prompt: rawPrompt, aspectRatio: '1:1' };

    const lower = rawPrompt.toLowerCase();

    // Heurystyczna detekcja kontekstu i automatyczny dobór parametrów
    let style = null, lighting = null, lens = null, resolution = null;
    let aspectRatio = '3:2';

    if (intentType === 'photorealism') {
        // Portret
        if (lower.includes('portret') || lower.includes('portrait') || lower.includes('twarz') || lower.includes('face')) {
            style = style || 'raw photo';
            lighting = lighting || 'Rembrandt';
            lens = lens || '85mm f/1.2';
            resolution = '4K';
            aspectRatio = '2:3'; // portretowe
        }
        // Produkt
        else if (lower.includes('produkt') || lower.includes('product') || lower.includes('mockup') || lower.includes('bottle') || lower.includes('pack')) {
            style = style || 'commercial photography';
            lighting = lighting || 'studio softbox';
            lens = lens || '100mm macro';
            resolution = '4K';
            aspectRatio = '1:1'; // produktowe
        }
        // Krajobraz
        else if (lower.includes('krajobraz') || lower.includes('landscape') || lower.includes('mountain') || lower.includes('morze') || lower.includes('sea') || lower.includes('sky')) {
            style = style || 'cinematic landscape photography';
            lighting = lighting || 'golden hour';
            lens = lens || '24mm f/2.8';
            resolution = '4K';
            aspectRatio = '16:9';
        }
        // Ogólny fotorealizm
        else {
            style = style || 'cinematic raw photo';
            lighting = lighting || 'natural light';
            lens = lens || '50mm f/1.4';
            resolution = '2K';
        }
    }

    if (intentType === 'artistic') {
        resolution = '2K';
        aspectRatio = '3:2';
    }

    if (intentType === 'draft') {
        resolution = '1K';
        aspectRatio = '1:1';
    }

    return buildPhotographicPrompt(rawPrompt, { style, lighting, lens, resolution, aspectRatio });
}

// ═══════════════════════════════════════════════════════════════════════════
//  PARSOWANIE VISION_CALL Z ODPOWIEDZI AI
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Wykrywa bloki vision_call w tekście odpowiedzi AI.
 * Format:
 * ```vision_call
 * {
 *   "prompt": "opis obrazu",
 *   "style": "photorealism|artistic|draft|diagram|edit",
 *   "aspect_ratio": "3:2",
 *   "resolution": "2K",
 *   "lighting": "golden hour",
 *   "lens": "85mm f/1.2",
 *   "negative": "blur, noise, watermark"
 * }
 * ```
 */
function extractVisionCalls(text) {
    const regex = /```vision_call\s*\n([\s\S]*?)```/g;
    const calls = [];
    let match;
    while ((match = regex.exec(text)) !== null) {
        try {
            const parsed = JSON.parse(match[1].trim());
            if (parsed.prompt) {
                calls.push({ ...parsed, raw: match[0] });
            }
        } catch (e) { /* not valid JSON */ }
    }
    return calls;
}

// ═══════════════════════════════════════════════════════════════════════════
//  GEMINI IMAGE GENERATION — Nano Banana Engine
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Generuje obraz przez Gemini Nano Banana API.
 * Zwraca { success, imageBase64, mimeType, filename, engine, error }
 */
async function generateWithGemini(prompt, options = {}, apiKey) {
    const {
        model = 'gemini-3.1-flash-image-preview',
        aspectRatio = '3:2',
        resolution = '2K',
        referenceImageBase64 = null,
        referenceMimeType = 'image/jpeg'
    } = options;

    if (!apiKey) {
        return { success: false, error: 'GEMINI_API_KEY nie skonfigurowany' };
    }

    try {
        const { GoogleGenAI } = await import('@google/genai');
        const ai = new GoogleGenAI({ apiKey });

        // Buduj contents
        const contents = [{ text: prompt }];

        // Jeśli jest obraz referencyjny (edycja)
        if (referenceImageBase64) {
            contents.push({
                inlineData: {
                    mimeType: referenceMimeType,
                    data: referenceImageBase64
                }
            });
        }

        console.log(`[VISION] 🎨 Generating: model=${model}, ratio=${aspectRatio}, res=${resolution}`);
        console.log(`[VISION] 📝 Prompt: ${prompt.substring(0, 120)}...`);

        const response = await ai.models.generateContent({
            model,
            contents,
            config: {
                responseModalities: ['TEXT', 'IMAGE'],
                imageConfig: {
                    aspectRatio: aspectRatio,
                    imageSize: resolution
                }
            },
            safetySettings: [
                { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
            ]
        });

        // Parsuj odpowiedź — szukamy inline image data
        let imageBase64 = null;
        let mimeType = 'image/png';
        let textResponse = '';

        if (response.candidates && response.candidates[0]?.content?.parts) {
            for (const part of response.candidates[0].content.parts) {
                if (part.text) {
                    textResponse += part.text;
                } else if (part.inlineData) {
                    imageBase64 = part.inlineData.data;
                    mimeType = part.inlineData.mimeType || 'image/png';
                }
            }
        }

        if (!imageBase64) {
            return {
                success: false,
                error: 'Gemini nie zwrócił obrazu — prawdopodobnie filtr bezpieczeństwa lub brak wsparcia modelu',
                textResponse
            };
        }

        // Zapisz lokalnie
        const timestamp = Date.now();
        const ext = mimeType.includes('jpeg') ? 'jpg' : 'png';
        const filename = `kessi_vision_${timestamp}.${ext}`;
        const filepath = path.join(VISION_OUTPUT_DIR, filename);

        const buffer = Buffer.from(imageBase64, 'base64');
        fs.writeFileSync(filepath, buffer);

        console.log(`[VISION] ✓ Saved: ${filepath} (${(buffer.length / 1024).toFixed(1)} KB)`);

        // 5. Secured Media-Pipe Image-Scrubbing & Metadata Injection
        let scrubbingResult = null;
        try {
            scrubbingResult = await applyMediaPipeScrubbing(filepath, prompt);
        } catch (sErr) {
            console.error(`[VISION] ⚠ Scrubbing failed: ${sErr.message}`);
        }

        return {
            success: true,
            imageBase64,
            mimeType,
            filename,
            filepath,
            textResponse,
            engine: model,
            size: buffer.length,
            scrubbing: scrubbingResult
        };
    } catch (err) {
        console.error(`[VISION] ✗ Gemini error: ${err.message}`);
        return { success: false, error: err.message };
    }
}

/**
 * Wywołuje zewnętrzny skrypt MediaPipe do detekcji twarzy i zapisu metadanych EXIF.
 * Zapewnia prywatność i ochronę praw autorskich "Jaro Devil".
 */
async function applyMediaPipeScrubbing(filepath, metadata) {
    const scriptPath = path.join(__dirname, 'Knowledge', 'mediapipe_bypass.py');
    // Enforcing blurring by passing 'true' as the 3rd argument
    const pythonCmd = `python "${scriptPath}" "${filepath}" "${metadata.replace(/"/g, '\\"')}" "true"`;

    console.log(`[VISION:SCRUB] 🛡️ Running MediaPipe Secured Layer...`);
    try {
        const { stdout } = await execAsync(pythonCmd);
        const result = JSON.parse(stdout);
        if (result.success) {
            console.log(`[VISION:SCRUB] ✓ Done: Faces detected: ${result.faces_detected}, Secured: ${result.secured}`);
        }
        return result;
    } catch (err) {
        console.warn(`[VISION:SCRUB] ✗ Failed: ${err.message}`);
        return { success: false, error: err.message };
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  MERMAID.JS LOCAL RENDER — Diagramy techniczne
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Generuje diagram Mermaid jako SVG (via mermaid-cli lub fallback tekstowy).
 * Zwraca obiekt z kodem Mermaid do renderowania po stronie frontendu.
 */
function generateMermaidDiagram(mermaidCode) {
    return {
        success: true,
        type: 'mermaid',
        code: mermaidCode,
        engine: 'mermaid-local'
    };
}

// ═══════════════════════════════════════════════════════════════════════════
//  GŁÓWNY ROUTER — Kessi Vision Request Pipeline
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Główna funkcja routingu wizyjnego.
 * Pipeline: Analiza → Dobór Modelu → Konstrukcja Promptu → Wywołanie API → Return
 * 
 * @param {Object} visionCall - Sparsowany vision_call z AI
 * @param {string} apiKey - Gemini API key
 * @returns {Object} Wynik generowania
 */
async function routeVisionRequest(visionCall, apiKey) {
    const {
        prompt,
        style = null,
        aspect_ratio = null,
        resolution = null,
        lighting = null,
        lens = null,
        negative = null,
        reference_image = null,
        reference_mime = 'image/jpeg'
    } = visionCall;

    // 1. Klasyfikacja intencji
    const intentType = style || classifyIntent(prompt);
    const engineConfig = ENGINE_MAP[intentType] || ENGINE_MAP.photorealism;

    console.log(`[VISION ROUTER] Intent: ${intentType} → Engine: ${engineConfig.name} [${engineConfig.priority}]`);

    // 2. Diagram → Mermaid (bez API)
    if (intentType === 'diagram') {
        return generateMermaidDiagram(prompt);
    }

    // 3. Prompt Enhancement (Kessi's Secret Sauce)
    const enhanced = autoEnhancePrompt(prompt, intentType);
    const finalAspectRatio = aspect_ratio || enhanced.aspectRatio || '3:2';
    const finalResolution = resolution || '2K';

    // Override z explicit params
    if (lighting) enhanced.prompt = enhanced.prompt.replace(/,\s*(Rembrandt|golden hour|natural|studio\s*softbox)\s*lighting/i, '') + `, ${lighting} lighting`;
    if (lens) enhanced.prompt = enhanced.prompt.replace(/,\s*shot on [\d]+mm.*?(?=,|$)/i, '') + `, shot on ${lens}`;

    console.log(`[VISION ROUTER] Enhanced prompt: ${enhanced.prompt.substring(0, 150)}...`);

    // 4. Wywołanie silnika
    const result = await generateWithGemini(enhanced.prompt, {
        model: engineConfig.model,
        aspectRatio: finalAspectRatio,
        resolution: finalResolution,
        referenceImageBase64: reference_image || null,
        referenceMimeType: reference_mime
    }, apiKey);

    // Dodaj metadata routingu
    result.intent = intentType;
    result.engineName = engineConfig.name;
    result.enginePriority = engineConfig.priority;
    result.originalPrompt = prompt;
    result.enhancedPrompt = enhanced.prompt;

    return result;
}

// ═══════════════════════════════════════════════════════════════════════════
//  EXPRESS ROUTES — rejestrowane w KessiBridge
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Rejestruje endpointy wizyjne w istniejącej aplikacji Express.
 */
function registerVisionRoutes(app, getApiKey) {

    // POST /api/vision/generate — Bezpośrednie generowanie obrazu
    app.post('/api/vision/generate', async (req, res) => {
        const { prompt, style, aspect_ratio, resolution, lighting, lens, negative, reference_image } = req.body;

        if (!prompt) {
            return res.status(400).json({ error: 'Brak promptu do generowania' });
        }

        const apiKey = getApiKey();
        if (!apiKey) {
            return res.status(503).json({ error: 'GEMINI_API_KEY nie skonfigurowany — brak dostępu do silników wizyjnych' });
        }

        try {
            const result = await routeVisionRequest(
                { prompt, style, aspect_ratio, resolution, lighting, lens, negative, reference_image },
                apiKey
            );

            if (result.success) {
                res.json({
                    success: true,
                    image: {
                        base64: result.imageBase64,
                        mimeType: result.mimeType,
                        filename: result.filename,
                        url: `/vision_output/${result.filename}`,
                        size: result.size
                    },
                    meta: {
                        engine: result.engineName,
                        priority: result.enginePriority,
                        intent: result.intent,
                        originalPrompt: result.originalPrompt,
                        enhancedPrompt: result.enhancedPrompt,
                        textResponse: result.textResponse
                    }
                });
            } else if (result.type === 'mermaid') {
                res.json({
                    success: true,
                    type: 'mermaid',
                    code: result.code,
                    meta: { engine: 'mermaid-local', intent: 'diagram' }
                });
            } else {
                res.status(500).json({ success: false, error: result.error });
            }
        } catch (err) {
            console.error(`[VISION API] Error: ${err.message}`);
            res.status(500).json({ success: false, error: err.message });
        }
    });

    // GET /api/vision/engines — Lista dostępnych silników
    app.get('/api/vision/engines', (req, res) => {
        res.json({
            engines: Object.entries(ENGINE_MAP).map(([key, eng]) => ({
                id: key,
                ...eng
            })),
            activeApiKey: !!getApiKey()
        });
    });

    console.log('[VISION] ✓ Routes registered: /api/vision/generate, /api/vision/engines');
}

// ═══════════════════════════════════════════════════════════════════════════
//  EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

export {
    classifyIntent,
    autoEnhancePrompt,
    buildPhotographicPrompt,
    extractVisionCalls,
    generateWithGemini,
    generateMermaidDiagram,
    routeVisionRequest,
    registerVisionRoutes,
    ENGINE_MAP,
    VISION_OUTPUT_DIR
};
