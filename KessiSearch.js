// ═══════════════════════════════════════════════════════════════════════════
//  KESSI SEARCH ENGINE v14 "Odrodzenie Demon" — Web Search & URL Scraper
//  Silniki: SearXNG (meta-search) · DuckDuckGo Instant · URL Scraper
//  Pipeline: Query/URL → Engine Router → Fetch → Parse → Return-to-Chat
//  Build: 2026-08-03 | Generation: 14
// ═══════════════════════════════════════════════════════════════════════════

import nodeFetch from 'node-fetch';

// ═══════════════════════════════════════════════════════════════════════════
//  KONFIGURACJA SILNIKÓW WYSZUKIWANIA
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Lista publicznych instancji SearXNG do round-robin.
 * Instancje open-source, privacy-first, bez śledzenia.
 * Jeśli jedna padnie → failover na kolejną.
 */
const SEARXNG_INSTANCES = [
    'https://search.inetol.net',
    'https://searx.be',
    'https://search.hbubli.cc',
    'https://searx.work',
    'https://etsi.me',
    'https://search.sapti.me',
    'https://searx.tiekoetter.com',
    'https://search.bus-hit.me',
    'https://paulgo.io',
    'https://search.ononoki.org',
    'https://searxng.site',
];

let currentSearxIndex = 0;

function getNextSearxInstance() {
    const instance = SEARXNG_INSTANCES[currentSearxIndex];
    currentSearxIndex = (currentSearxIndex + 1) % SEARXNG_INSTANCES.length;
    return instance;
}

// ═══════════════════════════════════════════════════════════════════════════
//  SEARXNG SEARCH — Meta-Search Engine (Open Source)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Wyszukuje przez SearXNG API (JSON format).
 * @param {string} query - Zapytanie
 * @param {Object} options - Opcje wyszukiwania
 * @returns {Object} { success, results[], engine, query, error }
 */
async function searchSearXNG(query, options = {}) {
    const {
        categories = 'general',       // general, images, news, science, files, it
        language = 'pl-PL',
        maxResults = 10,
        timeRange = '',               // '', 'day', 'week', 'month', 'year'
        safesearch = 0                // 0=off, 1=moderate, 2=strict
    } = options;

    // Próbuj kolejne instancje SearXNG
    const maxRetries = SEARXNG_INSTANCES.length;
    let lastError = null;

    for (let attempt = 0; attempt < maxRetries; attempt++) {
        const instance = getNextSearxInstance();
        const url = new URL('/search', instance);
        url.searchParams.set('q', query);
        url.searchParams.set('format', 'json');
        url.searchParams.set('categories', categories);
        url.searchParams.set('language', language);
        url.searchParams.set('safesearch', safesearch.toString());
        if (timeRange) url.searchParams.set('time_range', timeRange);

        try {
            console.log(`[SEARCH] 🔍 SearXNG query: "${query}" → ${instance}`);

            const response = await nodeFetch(url.toString(), {
                headers: {
                    'User-Agent': 'Kessi/14.0 (Autonomous Agent)',
                    'Accept': 'application/json'
                },
                signal: AbortSignal.timeout(12000) // 12s timeout
            });

            if (!response.ok) {
                lastError = `HTTP ${response.status} from ${instance}`;
                console.log(`[SEARCH] ⚠️ ${lastError}, trying next instance...`);
                continue;
            }

            const data = await response.json();

            if (!data.results || data.results.length === 0) {
                lastError = 'Brak wyników z SearXNG';
                continue;
            }

            const results = data.results.slice(0, maxResults).map((r, i) => ({
                index: i + 1,
                title: r.title || 'Bez tytułu',
                url: r.url || '',
                snippet: r.content || r.description || '',
                engine: (r.engines || []).join(', ') || 'unknown',
                publishedDate: r.publishedDate || null,
                category: r.category || categories
            }));

            console.log(`[SEARCH] ✓ SearXNG: ${results.length} results from ${instance}`);

            return {
                success: true,
                results,
                engine: `SearXNG (${instance})`,
                query,
                totalResults: data.number_of_results || results.length
            };
        } catch (err) {
            lastError = `${instance}: ${err.message}`;
            console.log(`[SEARCH] ⚠️ SearXNG error: ${lastError}`);
            continue;
        }
    }

    return {
        success: false,
        error: `Wszystkie instancje SearXNG niedostępne. Ostatni błąd: ${lastError}`,
        engine: 'SearXNG',
        query
    };
}

// ═══════════════════════════════════════════════════════════════════════════
//  DUCKDUCKGO INSTANT ANSWER API — Fallback
// ═══════════════════════════════════════════════════════════════════════════

/**
 * DuckDuckGo Instant Answer API (darmowe, bezlimitowe).
 * Zwraca definicje, abstrakcje i linki — nie pełne wyniki wyszukiwania.
 */
async function searchDuckDuckGo(query) {
    const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;

    try {
        console.log(`[SEARCH] 🦆 DuckDuckGo query: "${query}"`);

        const response = await nodeFetch(url, {
            headers: { 'User-Agent': 'Kessi/1.0 (Autonomous Agent)' },
            signal: AbortSignal.timeout(10000)
        });

        const data = await response.json();
        const results = [];

        // Abstract
        if (data.Abstract) {
            results.push({
                index: 1,
                title: data.Heading || query,
                url: data.AbstractURL || '',
                snippet: data.Abstract,
                engine: data.AbstractSource || 'DuckDuckGo',
                category: 'abstract'
            });
        }

        // Related topics
        if (data.RelatedTopics) {
            for (const topic of data.RelatedTopics.slice(0, 8)) {
                if (topic.Text) {
                    results.push({
                        index: results.length + 1,
                        title: topic.Text.split(' - ')[0] || '',
                        url: topic.FirstURL || '',
                        snippet: topic.Text,
                        engine: 'DuckDuckGo',
                        category: 'related'
                    });
                }
            }
        }

        // Instant answer
        if (data.Answer) {
            results.unshift({
                index: 0,
                title: 'Instant Answer',
                url: '',
                snippet: data.Answer,
                engine: 'DuckDuckGo Instant',
                category: 'instant'
            });
        }

        console.log(`[SEARCH] ✓ DuckDuckGo: ${results.length} results`);

        return {
            success: results.length > 0,
            results,
            engine: 'DuckDuckGo Instant',
            query,
            totalResults: results.length
        };
    } catch (err) {
        console.error(`[SEARCH] ✗ DuckDuckGo error: ${err.message}`);
        return { success: false, error: err.message, engine: 'DuckDuckGo', query };
    }
}

// ═══════════════════════════════════════════════════════════════════════════
//  URL SCRAPER — Pobieranie i parsowanie zawartości URL
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Pobiera zawartość URL i konwertuje HTML → czysty tekst/markdown.
 * Obsługuje: HTML, JSON, plain text.
 * @param {string} targetUrl - URL do pobrania
 * @param {Object} options - { maxLength, extractLinks }
 * @returns {Object} { success, content, title, url, mimeType, error }
 */
async function fetchUrlContent(targetUrl, options = {}) {
    const {
        maxLength = 100000,      // max znaków treści (podniesione z 15k dla pełnego kontekstu)
        extractLinks = true,
        timeout = 15000
    } = options;

    try {
        // Walidacja URL
        const parsed = new URL(targetUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            return { success: false, error: 'Tylko protokoły HTTP/HTTPS są obsługiwane' };
        }

        console.log(`[SEARCH] 🌐 Fetching URL: ${targetUrl}`);

        const response = await nodeFetch(targetUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'pl,en;q=0.9',
            },
            signal: AbortSignal.timeout(timeout),
            redirect: 'follow',
            follow: 5
        });

        if (!response.ok) {
            return { success: false, error: `HTTP ${response.status}: ${response.statusText}`, url: targetUrl };
        }

        const contentType = response.headers.get('content-type') || '';
        const rawBody = await response.text();

        let content = '';
        let title = '';
        let description = '';
        let keywords = '';
        let links = [];

        if (contentType.includes('application/json')) {
            // JSON → sformatowany
            try {
                const json = JSON.parse(rawBody);
                content = JSON.stringify(json, null, 2);
                title = `JSON: ${parsed.hostname}${parsed.pathname}`;
            } catch {
                content = rawBody;
                title = `Raw: ${parsed.hostname}`;
            }
        } else if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
            // HTML → czysty tekst (lightweight parser bez zewnętrznych deps)
            const parseResult = parseHtmlToText(rawBody, extractLinks);
            content = parseResult.text;
            title = parseResult.title;
            links = parseResult.links;
            description = parseResult.description;
            keywords = parseResult.keywords;
        } else {
            // Plain text / inne
            content = rawBody;
            title = `${parsed.hostname}${parsed.pathname}`;
        }

        // Obetnij do max
        if (content.length > maxLength) {
            content = content.substring(0, maxLength) + `\n\n[... obcięto do ${maxLength} znaków — pełna strona ma ${rawBody.length} znaków]`;
        }

        console.log(`[SEARCH] ✓ URL fetched: ${title} (${content.length} chars)`);

        return {
            success: true,
            content,
            title,
            description: description || '',
            keywords: keywords || '',
            url: targetUrl,
            mimeType: contentType.split(';')[0],
            contentLength: rawBody.length,
            links: links.slice(0, 20) // max 20 linków
        };
    } catch (err) {
        console.error(`[SEARCH] ✗ URL fetch error: ${err.message}`);
        return { success: false, error: err.message, url: targetUrl };
    }
}

/**
 * Lekki parser HTML → tekst (bez zewnętrznych bibliotek).
 * Wyciąga: tytuł, treść, linki.
 */
function parseHtmlToText(html, extractLinks = true) {
    let title = '';
    let description = '';
    let keywords = '';
    let links = [];

    // Extract <title>
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (titleMatch) title = titleMatch[1].replace(/\s+/g, ' ').trim();

    // Extract meta tags more reliably
    const metaTags = {};
    const metaRegex = /<meta\s+([^>]*?)>/gi;
    let metaMatch;
    while ((metaMatch = metaRegex.exec(html)) !== null) {
        const attrs = metaMatch[1];
        const nameMatch = attrs.match(/(?:name|property|http-equiv)=["']([^"']+)["']/i);
        const contentMatch = attrs.match(/content=["']([^"']+)["']/i);

        if (nameMatch && contentMatch) {
            const key = nameMatch[1].toLowerCase();
            const val = contentMatch[1].trim();
            metaTags[key] = val;

            if (key === 'description' || key === 'og:description') description = val;
            if (key === 'keywords') keywords = val;
        }
    }

    // Usuń script, style, nav, footer, header, aside
    let clean = html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<nav[\s\S]*?<\/nav>/gi, '')
        .replace(/<footer[\s\S]*?<\/footer>/gi, '')
        .replace(/<header[\s\S]*?<\/header>/gi, '')
        .replace(/<aside[\s\S]*?<\/aside>/gi, '')
        .replace(/<!--[\s\S]*?-->/g, '');

    // Extract links before stripping tags
    if (extractLinks) {
        const linkRegex = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
        let linkMatch;
        while ((linkMatch = linkRegex.exec(clean)) !== null) {
            const href = linkMatch[1];
            const text = linkMatch[2].replace(/<[^>]+>/g, '').trim();
            if (href.startsWith('http') && text.length > 2) {
                links.push({ url: href, text: text.substring(0, 100) });
            }
        }
    }

    // Konwertuj blokowe elementy na newline
    clean = clean
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?(p|div|section|article|li|h[1-6]|tr|blockquote)[^>]*>/gi, '\n')
        .replace(/<\/(td|th)[^>]*>/gi, ' | ')
        .replace(/<hr[^>]*>/gi, '\n---\n');

    // Konwertuj nagłówki
    clean = clean.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, text) => {
        return '\n' + '#'.repeat(parseInt(level)) + ' ' + text.replace(/<[^>]+>/g, '').trim() + '\n';
    });

    // Pogrubienia i kursywy
    clean = clean
        .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
        .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
        .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');

    // Strip remaining tags
    clean = clean.replace(/<[^>]+>/g, '');

    // Decode HTML entities
    clean = clean
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/&mdash;/g, '—')
        .replace(/&ndash;/g, '–')
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n)));

    // Clean up whitespace
    clean = clean
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s*\n\s*\n/g, '\n\n')
        .trim();

    return { text: clean, title, description, keywords, links, meta: metaTags };
}

// ═══════════════════════════════════════════════════════════════════════════
//  PARSOWANIE SEARCH_CALL Z ODPOWIEDZI AI
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Wykrywa bloki search_call w tekście odpowiedzi AI.
 * Format:
 * ```search_call
 * {
 *   "action": "search|fetch_url",
 *   "query": "zapytanie",
 *   "url": "https://...",
 *   "engine": "searxng|duckduckgo|auto",
 *   "max_results": 10,
 *   "language": "pl-PL"
 * }
 * ```
 */
function extractSearchCalls(text) {
    const regex = /```search_call\s*\n([\s\S]*?)```/g;
    const calls = [];
    let match;
    while ((match = regex.exec(text)) !== null) {
        try {
            const parsed = JSON.parse(match[1].trim());
            if (parsed.action) {
                calls.push({ ...parsed, raw: match[0] });
            }
        } catch (e) { /* not valid JSON */ }
    }
    return calls;
}

// ═══════════════════════════════════════════════════════════════════════════
//  GŁÓWNY ROUTER WYSZUKIWANIA
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Główna funkcja routingu wyszukiwania.
 * @param {Object} searchCall - Sparsowany search_call z AI lub UI
 * @returns {Object} Wyniki wyszukiwania
 */
async function routeSearchRequest(searchCall) {
    const {
        action = 'search',         // 'search' | 'fetch_url'
        query = '',
        url = '',
        engine = 'auto',           // 'searxng' | 'duckduckgo' | 'auto'
        max_results = 10,
        language = 'pl-PL',
        categories = 'general',
        time_range = ''
    } = searchCall;

    // URL Fetch
    if (action === 'fetch_url' || (url && !query)) {
        if (!url) return { success: false, error: 'Brak URL do pobrania' };
        return await fetchUrlContent(url);
    }

    // Search
    if (!query) return { success: false, error: 'Brak zapytania do wyszukania' };

    // Auto routing: SearXNG first, DuckDuckGo fallback
    if (engine === 'auto' || engine === 'searxng') {
        const result = await searchSearXNG(query, {
            maxResults: max_results,
            language,
            categories,
            timeRange: time_range
        });
        if (result.success) return result;

        // Fallback to DuckDuckGo
        if (engine === 'auto') {
            console.log('[SEARCH] ⚠️ SearXNG failed, falling back to DuckDuckGo...');
            return await searchDuckDuckGo(query);
        }
        return result;
    }

    if (engine === 'duckduckgo') {
        return await searchDuckDuckGo(query);
    }

    return { success: false, error: `Nieznany silnik wyszukiwania: ${engine}` };
}

// ═══════════════════════════════════════════════════════════════════════════
//  FORMAT WYNIKÓW DLA CZATU
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Formatuje wyniki wyszukiwania do Markdown dla czatu Kessi.
 */
function formatSearchResultsForChat(result) {
    if (!result.success) {
        return `⚠️ **Błąd wyszukiwania**: ${result.error}`;
    }

    // URL fetch result
    if (result.content) {
        let md = `🌐 **Pobrano**: [${result.title || result.url}](${result.url})\n`;
        md += `📄 Typ: \`${result.mimeType || 'text/html'}\` | Rozmiar: ${result.contentLength || '?'} znaków\n\n`;
        md += `---\n\n${result.content}\n`;
        if (result.links && result.links.length > 0) {
            md += `\n---\n📎 **Linki na stronie** (${result.links.length}):\n`;
            for (const link of result.links.slice(0, 10)) {
                md += `- [${link.text}](${link.url})\n`;
            }
        }
        return md;
    }

    // Search results
    let md = `🔍 **Wyniki wyszukiwania**: "${result.query}"\n`;
    md += `🏷️ Silnik: *${result.engine}* | Znaleziono: ${result.totalResults || result.results?.length || 0}\n\n`;

    if (result.results) {
        for (const r of result.results) {
            md += `**${r.index}. [${r.title}](${r.url})**\n`;
            if (r.snippet) md += `${r.snippet}\n`;
            if (r.engine) md += `*via ${r.engine}*`;
            if (r.publishedDate) md += ` · ${r.publishedDate}`;
            md += '\n\n';
        }
    }

    return md;
}

// ═══════════════════════════════════════════════════════════════════════════
//  EXPRESS ROUTES — rejestrowane w KessiBridge
// ═══════════════════════════════════════════════════════════════════════════

function registerSearchRoutes(app) {

    // POST /api/search/query — Wyszukiwanie
    app.post('/api/search/query', async (req, res) => {
        const { query, engine, max_results, language, categories, time_range } = req.body;

        if (!query) {
            return res.status(400).json({ error: 'Brak zapytania (query)' });
        }

        try {
            const result = await routeSearchRequest({
                action: 'search',
                query,
                engine: engine || 'auto',
                max_results: max_results || 10,
                language: language || 'pl-PL',
                categories: categories || 'general',
                time_range: time_range || ''
            });

            res.json(result);
        } catch (err) {
            res.status(500).json({ success: false, error: err.message });
        }
    });

    // POST /api/search/url — Pobranie zawartości URL
    app.post('/api/search/url', async (req, res) => {
        const { url, maxLength } = req.body;

        if (!url) {
            return res.status(400).json({ error: 'Brak URL do pobrania' });
        }

        try {
            const result = await fetchUrlContent(url, { maxLength: maxLength || 100000 });
            res.json(result);
        } catch (err) {
            res.status(500).json({ success: false, error: err.message });
        }
    });

    // GET /api/search/engines — Lista dostępnych silników
    app.get('/api/search/engines', (req, res) => {
        res.json({
            engines: [
                { id: 'auto', name: 'Auto (SearXNG → DuckDuckGo fallback)', description: 'Automatyczny wybór najlepszego silnika' },
                { id: 'searxng', name: 'SearXNG', description: 'Meta-search, privacy-first, open source' },
                { id: 'duckduckgo', name: 'DuckDuckGo', description: 'Instant Answers + Related Topics' }
            ],
            instances: SEARXNG_INSTANCES,
            categories: ['general', 'images', 'news', 'science', 'files', 'it', 'videos']
        });
    });

    console.log('[SEARCH] ✓ Routes registered: /api/search/query, /api/search/url, /api/search/engines');
}

// ═══════════════════════════════════════════════════════════════════════════
//  EXPORTS
// ═══════════════════════════════════════════════════════════════════════════

export {
    searchSearXNG,
    searchDuckDuckGo,
    fetchUrlContent,
    extractSearchCalls,
    routeSearchRequest,
    formatSearchResultsForChat,
    registerSearchRoutes,
    SEARXNG_INSTANCES
};
