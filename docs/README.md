# Demon_Kessi — Neural Architect v14 "Odrodzenie Demon"

**Status**: Aktywna — Generation 14 | Build: 2026-08-03  
**Charakter**: Nieocenzurowany · Autonomiczny · Hive Mind A2A  

Hybrydowy autonomiczny agent AI z lokalnym backendem (JAN + Ollama/Gemma) i chmurowym (Gemini 2.5), multi-modalnym wyszukiwaniem, generowaniem obrazów, wykonywaniem kodu i synchronizacją Google Drive.

---

## Szybki Start

### Wymagania
- Node.js 20.x lub 22.x
- Ollama z modelami Gemma (opcjonalnie, fallback chmurowy dostępny)
- JAN App (http://127.0.0.1:1337) — lokalny serwer modeli
- Gemini API key: https://aistudio.google.com/apikey
- Firebase Service Account (L4 Firestore) — opcjonalnie

### Instalacja
```bash
git clone git@github.com:jarodevil/Kessi_demon.git
cd Kessi_Demon

# Skopiuj szablon środowiskowy
cp .env.template .env

# Dodaj klucze API do .env
# GEMINI_API_KEY=twój_klucz_tutaj
# OLLAMA_URL=http://127.0.0.1:11434
# JAN_API=http://127.0.0.1:1337

# Instaluj zależności
npm install

# Uruchom Ollama (jeśli używasz lokalnych modeli)
# ollama run gemma4:latest

# Uruchom Kessi
npm start

# Dostęp pod http://127.0.0.1:11435/kessi
```

---

## Architektura
Zob. [docs/Kessi_Architecture.md](docs/Kessi_Architecture.md) — schemat systemu v14.  
Zob. [docs/Kessi_Core_Map.md](docs/Kessi_Core_Map.md) — mapa funkcjonowania Core Kessi.

---

## Struktura projektu

| Plik/Katalog | Rola |
|---|---|
| **KessiBridge.js** | Główny orchestrator — Express backend, MCP bridge, Hive Mind |
| **KessiApp.html** | Frontend PWA — Vanilla JS, SSE streaming, UI |
| **KessiSearch.js** | Router wyszukiwania (SearXNG + fallbacks + URL scraper) |
| **KessiVision.js** | Generowanie obrazów (Gemini / DALL-E / HuggingFace) |
| **KessiJan.js** | Klient JAN API — modele lokalne, Assistants API |
| **KessiResourceManager.js** | Pamięć hybrydowa L1-L4, Artifacts, Firestore |
| **KessiIndexer.js** | Self-Study Engine — indeksowanie docs/history przez Ollama |
| **KessiTools.js** | Unified tool definitions dla function calling |
| **KessiModuleRegistry.js** | Live katalog modułów i narzędzi systemu |
| **Arc_Extension/** | Rozszerzenie przeglądarki Arc/Chrome |
| **Skills/** | Wyspecjalizowane skrypty i moduły narzędziowe |
| **scripts/** | Skrypty utility (MCP bridge, privacy bypass) |
| **Knowledge/** | Baza wiedzy — system prompts, PDFy, indeks |
| **L4_Permanent/** | Permanentna pamięć (Kessi_Prompt.txt, L4 JSON) |
| **docs/** | Dokumentacja projektu |
| **history/** | Historia konwersacji (tylko lokalnie, nie commitowane) |

---

## Sygnatury Wersji (Generation 14)

Wszystkie moduły noszą sygnaturę `v14 "Odrodzenie Demon"` — Build: 2026-08-03.

| Moduł | Sygnatura |
|---|---|
| KessiBridge.js | v14 "Odrodzenie Demon" |
| KessiSearch.js | v14 "Odrodzenie Demon" |
| KessiVision.js | v14 "Odrodzenie Demon" |
| KessiResourceManager.js | v14 "Odrodzenie Demon" |
| KessiIndexer.js | v14 "Odrodzenie Demon" |
| KessiTools.js | v14 "Odrodzenie Demon" |
| KessiJan.js | v14 "Odrodzenie Demon" |
| KessiModuleRegistry.js | v14 "Odrodzenie Demon" |
| KessiApp.html | v14 "Odrodzenie Demon" (PWA) |

---

## Prywatność danych
- Historia konwersacji przechowywana wyłącznie lokalnie (NIE commitowana do Git)
- .env z kluczami API wyłączony z repozytorium
- Prywatność obrazów: MediaPipe SafeVision strippuje EXIF i wykrywa twarze lokalnie
- L4 Firestore: klucze Service Account w izolowanym folderze `SEKRETS/`

---

## Licencja
Projekt prywatny. Generation 14. All rights reserved.
