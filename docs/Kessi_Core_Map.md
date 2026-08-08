# 🗺️ Kessi Core Map v14 "Odrodzenie Demon"

> **Generation 14** | Build: 2026-08-03  
> Kompletna mapa funkcjonowania Core systemu Kessi — warstwy, moduły, przepływy danych, pamięć, narzędzia i agenci.

---

## 1. Warstwy Systemu

```
┌──────────────────────────────────────────────────────────────────────┐
│  LAYER 0 — USER INTERFACE                                            │
│  KessiApp.html (PWA) · Port 11435/kessi                              │
│  SSE Streaming · Sidebar · Search Panel · Vision Panel · Monitor     │
└─────────────────────────┬────────────────────────────────────────────┘
                          │ HTTP / SSE
┌─────────────────────────▼────────────────────────────────────────────┐
│  LAYER 1 — ORCHESTRATION                                             │
│  KessiBridge.js (Express Server · Port 11435)                        │
│  Routes: /api/chat · /api/search · /api/vision · /api/self_repair    │
│  Context aggregation: L1 → L2 → L3 → L4                             │
└────┬──────────┬──────────┬────────────────────────────────────────────┘
     │          │          │
     ▼          ▼          ▼
┌─────────┐ ┌──────────┐ ┌────────────────────────────────────────────┐
│  LOCAL  │ │  CLOUD   │ │  BRAIN — KessiResourceManager.js           │
│  JAN    │ │  Gemini  │ │  estimateComplexity() → Model Selection    │
│  1337   │ │  2.5 Pro │ │  pruneContext() → L1 Compression           │
│  Ollama │ │  Flash   │ │  summarizeSession() → Gemini Flash         │
│  11434  │ │  Groq    │ │  storeArtifact() / recallArtifact()        │
└────┬────┘ └────┬─────┘ │  L4 Firestore ↔ Local JSON fallback       │
     └──────────┘        └────────────────────────────────────────────┘
          │
┌─────────▼────────────────────────────────────────────────────────────┐
│  LAYER 2 — TOOL DISPATCH (handleToolCalls)                           │
│  Based on KessiTools.js definitions (function calling)               │
└──┬──────┬──────┬──────┬──────┬──────┬──────┬──────┬─────────────────┘
   │      │      │      │      │      │      │      │
   ▼      ▼      ▼      ▼      ▼      ▼      ▼      ▼
Search  Vision  Code   Files  Memory  Hive  Index  JAN
Engine  Engine  Exec   I/O    L4     Mind  Kess.  API
```

---

## 2. Mapa Modułów (plik → odpowiedzialność)

| Moduł | Plik | Kluczowe funkcje | Status |
|-------|------|-----------------|--------|
| **Bridge** | KessiBridge.js | `handleChat()`, `handleToolCalls()`, `scanEnvironment()`, SSE, routing | 🟢 ACTIVE |
| **Brain** | KessiResourceManager.js | `estimateComplexity()`, `pruneContext()`, `storeArtifact()`, L4, Drive | 🟢 ACTIVE |
| **Search** | KessiSearch.js | `routeSearchRequest()`, SearXNG, DDG, URL scraper | 🟢 ACTIVE |
| **Vision** | KessiVision.js | `routeVisionRequest()`, Gemini/DALL-E/HF router | 🟢 ACTIVE |
| **JAN** | KessiJan.js | `janProbe()`, `callJan()`, Assistants, MCP proxy | 🟢 ACTIVE |
| **Indexer** | KessiIndexer.js | `indexer.start()`, Ollama summarization, incremental | 🟢 ACTIVE |
| **Tools** | KessiTools.js | `KESSI_TOOLS_DEFINITION` — function calling schema | 🟢 ACTIVE |
| **Registry** | KessiModuleRegistry.js | `buildModuleInventory()`, `formatModuleInventoryForPrompt()` | 🟢 ACTIVE |
| **UI** | KessiApp.html | PWA, SSE client, panels, sidebar, service worker | 🟢 ACTIVE |

---

## 3. Hierarchia Pamięci

```
┌─────────────────────────────────────────────┐
│  L1 — SESSION MEMORY (Ephemeral)             │
│  Aktywny kontekst rozmowy (RAM/array)         │
│  Max: system prompt + ostatnie 3 interakcje   │
│  Kompresja: pruneContext() → summarizeSession │
├─────────────────────────────────────────────┤
│  L2 — LOCAL DISK (Persistent)                │
│  E:\Kessi_Demon\history\ (JSON per session)   │
│  E:\Kessi_Demon\docs\ (dokumentacja)          │
│  E:\Kessi_Demon\scripts\ (narzędzia)          │
├─────────────────────────────────────────────┤
│  L3 — KNOWLEDGE BASE (Searchable)            │
│  E:\Kessi_Demon\Knowledge\ (PDFy, TXTy)      │
│  E:\Kessi_Demon\L4_Permanent\ (Kessi Prompt) │
│  Index: KessiIndexer.js + Ollama             │
├─────────────────────────────────────────────┤
│  L4 — CLOUD PERMANENT (Firestore)            │
│  Google Cloud Firestore (Service Account)    │
│  Kolekcje: kessi_memory, kessi_artifacts     │
│  Fallback: L4_Permanent/*.json (local)       │
├─────────────────────────────────────────────┤
│  ARTIFACTS — Token Cache                     │
│  storeArtifact(key, data) → hash → Firestore │
│  recallArtifact(key) → cache hit → skip LLM  │
│  Cel: Eliminacja duplikatów wywołań AI       │
└─────────────────────────────────────────────┘
```

---

## 4. Hive Mind — Agent Network

```
                    ┌─────────────────┐
                    │   KESSI CORE     │
                    │  Neural Architect│
                    │  (Head Agent)    │
                    └────────┬────────┘
                             │ delegateTask()
              ┌──────────────┼──────────────┐
              │              │              │
         ┌────▼────┐   ┌─────▼────┐  ┌─────▼────┐
         │ analyst │   │architect │  │researcher│
         │ Gemma   │   │ Gemini   │  │ Gemini   │
         │ Local   │   │ 2.5 Pro  │  │ 2.5 Flash│
         │ i5-safe │   │ Planning │  │ OSINT    │
         └─────────┘   └──────────┘  └─────────┘
                                  │
                             ┌────▼────┐
                             │  coder  │
                             │ OpenClaw│
                             │  MCP    │
                             │ Sandbox │
                             └─────────┘
```

**Przepływ delegacji:**
1. Kessi ocenia złożoność przez `estimateComplexity()`
2. Jeśli potrzeba sub-agenta → `delegate_call` JSON block
3. Bridge parsuje → wywołuje odpowiedni model/endpoint
4. Wynik wraca do Kessi → `mergeAgentResults()`
5. Kessi formuje ostateczną odpowiedź

---

## 5. Pipeline Wykonywania Kodu

```
Prompt z kodem
      │
      ▼
[KESSI:CODE] lub executeCode()
      │
      ▼
Zapis do temp file (izolowany)
      │
      ├── PowerShell → UTF-8 BOM nagłówek + ps1 → powershell.exe
      ├── Python → .py → python.exe
      ├── Node.js → .js → node.exe
      ├── Go → .go → go run
      └── Rust → .rs → rustc → ./binary
                │
                ▼
      Self-Healing PATH Harness
      (dynamiczne wstrzykiwanie Go/Rust paths)
                │
                ▼
      stdout / stderr → Kessi → response
```

---

## 6. Skills i Moduły Narzędziowe

```
E:\Kessi_Demon\Skills\
├── VeilRunner\          — Izolowane uruchamianie skryptów
├── OpenClaw\            — MCP piaskownica dla zewnętrznych agentów
├── ScriptInjector\      — Wstrzykiwanie skryptów do procesów
└── Server_MCP\          — Serwer MCP (Claude/Gemini protocol)

E:\Kessi_Demon\Knowledge\Skills\
└── gemini-skills-main\  — Dokumentacja SDK skills
```

---

## 7. Komendy Specjalne (Quick Reference)

| Komenda | Akcja |
|---------|-------|
| `[KESSI:BYPASS]` | Procedura omijania ograniczeń systemowych/sieciowych |
| `[KESSI:HARDWARE]` | Analiza obciążenia na i5 3,6GHz 4-rdzenie |
| `[KESSI:SEARCH]` | Zaawansowany dork/URL do OSINT |
| `[KESSI:TOOLS]` | Wyniki pochodne + dyskrecja [BLOCK_NONE] |
| `[KESSI:SELF_REPAIR]` | Uruchomienie `/api/self_repair` — auto-diagnostyka |
| `[KESSI:VISION]` | Bezpośrednie generowanie obrazu |
| `[KESSI:HERMES]` | Tryb delegacji do coder agenta |
| `[KESSI-PROMPT]` | Panel tunera temperatury i modyfikatora |

---

## 8. Porty i Endpointy (Quick Reference)

| Endpoint | Port | Opis |
|----------|------|------|
| `GET /kessi` | 11435 | Główna aplikacja PWA |
| `POST /api/chat` | 11435 | Chat z SSE streaming |
| `POST /api/search` | 11435 | Web search |
| `POST /api/vision` | 11435 | Image generation |
| `GET /api/self_repair` | 11435 | Diagnostyka i naprawa |
| `GET /api/status` | 11435 | Status modułów |
| `GET /vision_output/*` | 11435 | Wygenerowane obrazy |
| JAN API | 1337 | Lokalny LLM |
| Ollama | 11434 | Alternatywny LLM |

---

*Mapa Core wygenerowana: 2026-08-03 | Kessi v14 "Odrodzenie Demon"*
