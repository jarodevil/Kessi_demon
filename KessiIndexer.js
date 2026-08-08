// ═══════════════════════════════════════════════════════════════════════════
//  KESSI INDEXER v14 "Odrodzenie Demon" — Smart Resource Cataloging
//  Multi-threaded / Async indexing of local documentation and history.
//  Self-Study Engine: Ollama (cost-free) + Gemini Flash (complex analysis)
//  Build: 2026-08-03 | Generation: 14
// ═══════════════════════════════════════════════════════════════════════════

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import nodeFetch from 'node-fetch';
import * as ResMgr from './KessiResourceManager.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OLLAMA_URL = 'http://localhost:11434/api/generate';
const LOCAL_SUMMARY_MODEL = 'gemma:latest';

/**
 * Main Indexing Class
 */
class KessiIndexer {
    constructor() {
        this.indexingQueue = [];
        this.isProcessing = false;
        this.stats = {
            totalFiles: 0,
            indexedFiles: 0,
            failedFiles: 0
        };
    }

    /**
     * Start indexing a set of directories
     * @param {string[]} directories 
     */
    async startDiscovery(directories = ['Knowledge', 'history', 'docs']) {
        console.log(`[INDEXER] 🔍 Starting discovery in: ${directories.join(', ')}`);

        for (const relDir of directories) {
            const fullPath = path.resolve(__dirname, relDir);
            if (fs.existsSync(fullPath)) {
                await this.walkDir(fullPath);
            } else {
                console.warn(`[INDEXER] ⚠️ Directory not found: ${relDir}`);
            }
        }

        console.log(`[INDEXER] 📋 Discovery complete. Found ${this.indexingQueue.length} potential files.`);
        this.processQueue();
        return { status: 'started', found: this.indexingQueue.length };
    }

    async walkDir(dir) {
        const files = fs.readdirSync(dir);
        for (const file of files) {
            const fullPath = path.join(dir, file);
            const stat = fs.statSync(fullPath);

            if (stat.isDirectory()) {
                if (file === 'node_modules' || file === '.git' || file === 'venv') continue;
                await this.walkDir(fullPath);
            } else {
                const ext = path.extname(file).toLowerCase();
                if (['.md', '.txt', '.js', '.json', '.html', '.css', '.py'].includes(ext)) {
                    this.indexingQueue.push({
                        path: fullPath,
                        name: file,
                        size: stat.size,
                        mtime: stat.mtime
                    });
                    this.stats.totalFiles++;
                }
            }
        }
    }

    async processQueue() {
        if (this.isProcessing) return;
        this.isProcessing = true;

        while (this.indexingQueue.length > 0) {
            const fileInfo = this.indexingQueue.shift();
            try {
                await this.indexFile(fileInfo);
                this.stats.indexedFiles++;
            } catch (e) {
                console.error(`[INDEXER] ❌ Error indexing ${fileInfo.name}:`, e.message);
                this.stats.failedFiles++;
            }

            // Subtle delay to avoid CPU choking
            await new Promise(resolve => setTimeout(resolve, 500));
        }

        this.isProcessing = false;
        console.log(`[INDEXER] ✅ Finished. Indexed: ${this.stats.indexedFiles}, Failed: ${this.stats.failedFiles}`);
    }

    async indexFile(fileInfo) {
        const content = fs.readFileSync(fileInfo.path, 'utf-8');
        if (content.length < 10) return;

        // 1. Generate local summary using Ollama (Zero Token Cost)
        let summary = 'No summary available.';
        try {
            const prompt = `Summarize the content of this file (Name: ${fileInfo.name}) in 2-3 sentences. Focus on its purpose and key data. Content:\n\n${content.substring(0, 3000)}`;

            const response = await nodeFetch(OLLAMA_URL, {
                method: 'POST',
                body: JSON.stringify({
                    model: LOCAL_SUMMARY_MODEL,
                    prompt: prompt,
                    stream: false
                })
            });
            const data = await response.json();
            summary = data.response;
        } catch (e) {
            summary = `[Local LLM Offline] Snippet: ${content.substring(0, 200)}...`;
        }

        // 2. Store as Artifact
        const artifactName = `Resource_${fileInfo.name.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}`;
        await ResMgr.storeArtifact(artifactName, 'resource_index', summary, {
            originalPath: fileInfo.path,
            fileSize: fileInfo.size,
            lastModified: fileInfo.mtime,
            type: path.extname(fileInfo.name)
        });
    }

    getStatus() {
        return {
            ...this.stats,
            queueLength: this.indexingQueue.length,
            isProcessing: this.isProcessing
        };
    }
}

export const indexer = new KessiIndexer();
export default indexer;
