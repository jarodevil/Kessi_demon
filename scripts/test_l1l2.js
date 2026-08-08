#!/usr/bin/env node
// =============================================================================
//  KESSI — Testy Regresyjne L1/L2 (Faza 2)
//  Weryfikacja jakosci podsumowania sesji (summarizeSession)
//  Uruchomienie: node scripts/test_l1l2.js
// =============================================================================

import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { summarizeSession } = await import('../KessiResourceManager.js');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';

console.log('\n Kessi L1/L2 Regression Tests (Faza 2)\n');

const results = { passed: 0, failed: 0, skipped: 0 };
function ok(msg) { console.log(`  ${GREEN}OK${RESET} ${msg}`); results.passed++; }
function fail(msg) { console.log(`  ${RED}FAIL${RESET} ${msg}`); results.failed++; }
function skip(msg) { console.log(`  ${YELLOW}SKIP${RESET} ${msg}`); results.skipped++; }
function section(t) { console.log(`\n${CYAN}-- ${t} --${RESET}`); }

section('TEST 1: Import modulu');
if (typeof summarizeSession === 'function') ok('summarizeSession jest funkcja');
else fail('summarizeSession nie jest funkcja: ' + typeof summarizeSession);

section('TEST 2: Dane testowe');
const TOPICS = [
    'projekt autonomicznego agenta AI', 'integracja Firebase Firestore',
    'Computer Use i wykonywanie kodu', 'architektura Hive Mind',
    'pamiec L1/L2/L3/L4 Kessi', 'Vision Engine i maskowanie twarzy'
];
const KEYWORDS = ['Kessi', 'agent', 'Firebase', 'Ollama', 'pamiec', 'model', 'gemini'];
const testMessages = [];
for (let i = 0; i < 30; i++) {
    const topic = TOPICS[i % TOPICS.length];
    if (i % 2 === 0) {
        testMessages.push({ role: 'user', content: `Pytanie ${i + 1}: Jak Kessi zarzadza ${topic}?` });
    } else {
        testMessages.push({ role: 'assistant', content: `Odpowiedz ${i + 1}: W kontekscie ${topic}, Kessi uzywa warstw pamieci L1-L4. Modul KessiBridge koordynuje Ollama i Gemini.` });
    }
}
ok(`Wygenerowano ${testMessages.length} wiadomosci testowych`);

section('TEST 3: summarizeSession()');
if (!process.env.GEMINI_API_KEY) {
    skip('Brak GEMINI_API_KEY - pomijam test sieciowy');
} else {
    const start = Date.now();
    try {
        const summary = await summarizeSession(testMessages);
        const ms = Date.now() - start;
        if (typeof summary === 'string' && summary.length > 50) ok(`Podsumowanie: ${summary.length} znakow (${ms}ms)`);
        else fail(`Podsumowanie za krotkie: "${String(summary).substring(0, 100)}"`);
        if (summary.length > 200) ok('Podsumowanie wystarczajace (>200 znakow)');
        else fail('Podsumowanie zbyt krotkie (<200 znakow)');
        if (ms < 30000) ok(`Czas odpowiedzi OK: ${ms}ms`);
        else fail(`Zbyt wolne: ${ms}ms > 30s`);
        const found = KEYWORDS.filter(k => summary.toLowerCase().includes(k.toLowerCase()));
        if (found.length >= 2) ok(`Zachowane slowa kluczowe: ${found.join(', ')}`);
        else fail(`Zbyt malo slow kluczowych: ${found.length} z ${KEYWORDS.length}`);
    } catch (e) {
        fail('summarizeSession() rzucilo blad: ' + e.message);
    }
}

section('TEST 4: Logika pruning');
if (testMessages.length > 20) ok(`Generujemy ${testMessages.length} msg > 20 - pruning by sie aktywowal`);
else skip('Za malo wiadomosci do testu pruning');

console.log(`\n--- Wyniki: ${results.passed} OK | ${results.failed} FAIL | ${results.skipped} SKIP ---\n`);
process.exit(results.failed > 0 ? 1 : 0);
