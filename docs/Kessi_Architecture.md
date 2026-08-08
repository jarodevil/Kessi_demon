# 🧠 Architektura i Przepływ Danych — Demon Kessi v14 "Odrodzenie Demon"

> **Generation 14** | Build: 2026-08-03  
> Dokument przedstawia kompletną mapę integracji i przepływu danych systemu Kessi po ujednoliceniu do generacji 14.

---

## 🗺️ Mapa Przepływu Danych (Data Flow)

```mermaid
flowchart TD
    A[KessiApp.html - PWA UI] -->|Prompt + Załączniki + SSE| B(KessiBridge.js v14)

    subgraph MózgKessi["🧠 Mózg Kessi (Auto)"]
        B --> C{KessiResourceManager.js v14\n'Pianista i Księgowy'}
        C -->|estimateComplexity| D[Wybór Strategii & Modelu]
        C <-->|L4 read/write| L4[(Firestore L4\nPermanentna Pamięć)]
        C <-->|Artifacts| ART[(Artifact Store\nToken Cache)]
    end

    D -->|Zadanie Proste / Szybkie| E[Tryb Lokalny\nJAN Port 1337 / Ollama Port 11434]
    D -->|Zadanie Złożone / Awaria| F[Tryb Chmurowy\nGemini 2.5 Pro / Flash]
    D -->|Szybki Research| GROQ[Groq API\ngemma2-9b]

    subgraph Koordynator["🐝 Koordynator Autonomiczny — Hive Mind A2A"]
        E & F & GROQ --> G[Engine: Function Calling / ReAct Loop]
        G --> H{Zapotrzebowanie na narzędzie?}

        H -->|Vision / Image Gen| I[KessiVision.js v14\nGemini / DALL-E / HuggingFace]
        H -->|Web Search / URL| J[KessiSearch.js v14\nSearXNG → DuckDuckGo → Scraper]
        H -->|Code Execution| K[Execution Engine v14\nPowerShell / Python / Node / Go / Rust]
        H -->|Memory / Artifacts| L[KessiResourceManager.js v14\nFirestore / Artifacts / Drive]
        H -->|Self-Study / Index| O[KessiIndexer.js v14\nOllama Local Summarization]
        H -->|Sub-Agent Task| M[Efemeryczni Agenci A2A\ndelegateTask → analyst/architect/researcher/coder]
        H -->|JAN Models| JAN[KessiJan.js v14\nJAN API / Assistants / MCP Proxy]
        H -->|No tool needed| N[Generowanie Odpowiedzi]
    end

    I & J & K & L & M & O & JAN --> G
    N -->|Server-Sent Events SSE| A
    A -->|Dane historii| HIST[(history/\nL2 Lokalna)]
    A -->|Knowledge base| KB[(Knowledge/\nL3 Wiedzy)]
    KB & HIST -->|indexing| O
```

---

## 🛠️ Architektura Komponentów i Modułów

### 1. KessiApp.html (Frontend PWA) `v14`

- **Rola:** Interfejs użytkownika w przeglądarce — aplikacja PWA (Progressive Web App).
- **Funkcje:** 
  - Logowanie czatu z SSE streaming
  - Dynamiczne przełączanie trybów modeli i silników
  - Panel wyszukiwania `[KESSI:SEARCH]`
  - Panel Vision `[KESSI:VISION]`
  - Prompt Tuner `[KESSI-PROMPT]`
  - System Monitor i self-repair `[KESSI:SELF_REPAIR]`
  - Sidebar z Hive Mind Agents status
  - Service Worker dla trybu offline (PWA)

### 2. KessiBridge.js (Centralny Router / Orchestrator) `v14`

- **Rola:** Główny serwer (Node.js/Express) i szyna komunikacyjna.
- **Funkcje:**
  - Odbiera żądania HTTP z UI
  - Agreguje kontekst (L1 sesja → L2 disk → L3 Knowledge → L4 Firestore)
  - Łączy się z zewnętrznymi API (Gemini, Groq, JAN, Ollama)
  - Dyspaczowanie narzędzi (Tools Dispatcher) przez `handleToolCalls()`
  - Scan środowiska przy starcie (Live Agent Registry)
  - Self-Healing PATH Harness dla kompilatorów Go/Rust
  - Endpoint `/api/self_repair` dla autonomicznej samonaprawy

### 3. KessiResourceManager.js (Mózg / Pamięć Hybrydowa) `v14`

- **Rola:** Centralny komponent oceny kosztów i zarządzania pamięcią wielopoziomową.
- **Funkcje:**
  - `estimateComplexity()` — wybór modelu na podstawie złożoności
  - `pruneContext()` — kompresja kontekstu L1 (zachowuje System Prompt + 3 ostatnie)
  - `summarizeSession()` — prawdziwe podsumowanie przez Gemini Flash
  - `storeArtifact()` / `recallArtifact()` — cache wyników (Schema-Aware Artifact Memory)
  - Pamięć L4 Firestore z lokalnym JSON fallbackiem
  - Google Drive sync przez Service Account

### 4. KessiJan.js (JAN Integration Layer) `v14`

- **Rola:** Dedykowany klient JAN API Server (http://127.0.0.1:1337).
- **Funkcje:**
  - OpenAI-compatible `/v1/*` API z native Function Calling
  - JAN Extensions / MCP proxy
  - Assistants API (wątki, asystenci)
  - Multi-agent orchestration via JAN models
  - Remote Models routing

### 5. KessiSearch.js (Silnik Wyszukiwania) `v14`

- **Rola:** Router wyszukiwania webowego z wieloma silnikami.
- **Pipeline:** `Query/URL → Engine Router → Fetch → Parse → Return-to-Chat`
- **Silniki:**
  - SearXNG (round-robin po publicznych instancjach, privacy-first)
  - DuckDuckGo Instant API (fallback)
  - URL Scraper (pobieranie i parsowanie treści stron)

### 6. KessiVision.js (Silnik Obrazów) `v14`

- **Rola:** Multi-engine router generowania i analizy obrazów.
- **Silniki:**
  - Gemini Nano Banana (gemini-2.5-flash-preview-image) — główny
  - DALL-E — alternatywny
  - Stable Diffusion / HuggingFace — fallback
  - Mermaid.js — diagramy
- **Dodatkowe:** MediaPipe SafeVision (local face detection + EXIF stripping)

### 7. KessiIndexer.js (Self-Study Engine) `v14`

- **Rola:** Wielowątkowy skaner zasobów lokalnych.
- **Funkcje:**
  - Skanuje `Knowledge/`, `history/`, `docs/`, `L4_Permanent/`
  - Bezkosztowe streszczanie przez lokalną Ollama
  - Buduje inteligentną mapę zasobów (Kessi studiuje samą siebie)
  - Incremental updates — tylko nowe/zmienione pliki

### 8. KessiTools.js (Unified Tool Definitions) `v14`

- **Rola:** Centralna definicja wszystkich narzędzi dla function calling.
- **Narzędzia:** `executeCode`, `searchWeb`, `generateImage`, `readFiles`, `writeFiles`, `storeArtifact`, `recallArtifact`, `delegateTask`, `memoryL4`, `huggingfaceInference`

### 9. KessiModuleRegistry.js (Module Inventory) `v14`

- **Rola:** Live katalog aktywnych modułów i narzędzi systemu.
- **Funkcje:** `buildModuleInventory()`, `formatModuleInventoryForPrompt()` — injekcja kontekstu modułów do System Prompt

---

## 🔒 Bezpieczeństwo i Optymalizacja Kosztów

| Policy | Opis |
|--------|------|
| **Token Optimization** | `recallArtifact` przed uruchomieniem `architect` (Gemini Pro) |
| **Local First** | Proste zadania → `analyst` (Local LLM) lub `indexer` (Ollama) — zero kosztów |
| **Self-Healing PATH** | Dynamiczne wstrzykiwanie ścieżek Go/Rust przy starcie |
| **UTF-8 BOM** | Automatyczne dodawanie nagłówka BOM dla PowerShell (polskie znaki) |
| **Secrets Management** | Klucze API i SA cert w izolowanym `SEKRETS/` |
| **Privacy by Design** | Mediapipe lokalna detekcja, EXIF stripping, historia nie commitowana |

---

## 🌐 Porty i Endpointy

| Service | Port | Opis |
|---------|------|------|
| KessiBridge.js | 11435 | Główny serwer HTTP/SSE |
| JAN App | 1337 | Lokalny LLM server |
| Ollama | 11434 | Alternatywny LLM server |
| Gemini API | cloud | Google AI Studio |
| Groq API | cloud | Fast inference |
| Firestore | cloud | L4 permanentna pamięć |

---

*Dokument wygenerowany: 2026-08-03 | Kessi v14 "Odrodzenie Demon"*
