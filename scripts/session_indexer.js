import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.join(__dirname, '..');
const HISTORY_DIR = path.join(ROOT_DIR, 'history');
const INDEX_FILE = path.join(HISTORY_DIR, 'session_index.json');

async function indexSessions() {
    console.log('[INDEXER] Rozpoczynam indeksowanie sesji...');
    
    if (!fs.existsSync(HISTORY_DIR)) {
        console.error('[INDEXER] Katalog history/ nie istnieje.');
        return;
    }

    const files = fs.readdirSync(HISTORY_DIR).filter(f => f.endsWith('.json') && f !== 'session_index.json');
    const index = [];

    for (const file of files) {
        try {
            const filePath = path.join(HISTORY_DIR, file);
            const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
            
            const userMessages = data.messages?.filter(m => m.role === 'user') || [];
            const lastUserMsg = userMessages.length > 0 ? userMessages[userMessages.length - 1].content : '';
            
            index.push({
                id: file.replace('.json', ''),
                title: data.title || 'Bez tytułu',
                updated: data.updated || data.created || fs.statSync(filePath).mtime.toISOString(),
                msgCount: data.messages?.length || 0,
                snippet: lastUserMsg.substring(0, 150) + (lastUserMsg.length > 150 ? '...' : '')
            });
        } catch (e) {
            console.warn(`[INDEXER] Błąd przy pliku ${file}: ${e.message}`);
        }
    }

    // Sortuj od najnowszych
    index.sort((a, b) => new Date(b.updated) - new Date(a.updated));

    fs.writeFileSync(INDEX_FILE, JSON.stringify({
        generated: new Date().toISOString(),
        sessions: index
    }, null, 2), 'utf-8');

    console.log(`[INDEXER] ✓ Zindeksowano ${index.length} sesji.`);
}

indexSessions().catch(console.error);
