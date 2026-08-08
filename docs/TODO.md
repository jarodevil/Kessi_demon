# 📋 Projekt Demon Kessi v14 "Odrodzenie Demon" — Lista Zadań (To-Do)

> **Generation 14** | Ostatnia aktualizacja: 2026-08-03

---

## ✅ Historia Zrealizowanych Implementacji

| # | Implementacja | Wersja |
|---|---|---|
| 1 | **Podstawowy interfejs i komunikacja SSE** — Frontend bez frameworków z SSE streaming | v9.0 |
| 2 | **Hybrydowy Silnik AI (Failover)** — Ollama/JAN ↔ Gemini dynamiczny switch | v9.0 |
| 3 | **Moduł Computer Use / Execution** — PowerShell/Python/Node przez ReAct | v9.3 |
| 4 | **Wizja i prywatność (MediaPipe SafeVision)** — Lokalna detekcja twarzy + EXIF stripping | v9.3 |
| 5 | **Mózg Kessi (Auto) — KessiResourceManager** — `estimateComplexity`, wybór modelu | v10.0 |
| 6 | **Poprawki stabilności startowej** — `GEMINI_MODEL`, weryfikacja portów 11435 | v10.0 |
| 7 | **Natywny Function Calling** — Pełne przejście na Gemini Structured Outputs | v10.0 |
| 8 | **Pamięć Tiered Memory (L4)** — Warstwa permanentna oparta na Firestore | v10.0 |
| 9 | **Automatyczna Kompresja Kontekstu** — Prawdziwy `summarizeSession()` przez Gemini Flash | v10.0 |
| 10 | **Przywrócenie po reinstalacji Windows (Maj 2026)** — Node.js v24, Ollama, Gemini, dysk E | v10.3 |
| 11 | **Naprawa SDK Gemini i A2A** — `@google/genai` v1.49+, delegacja Agent-to-Agent | v10.3 |
| 12 | **Migracja Firestore L4** — Przeniesienie L4 z lokalnych JSON do Google Cloud Firestore | v10.5 |
| 13 | **Integracja HuggingFace Inference** — Narzędzie `huggingfaceInference` dla NLP/Vision | v10.5 |
| 14 | **Integracja Google Drive (Service Account)** — Pełna sync dokumentacji | v10.5 |
| 15 | **Schema-Aware Artifact Memory** — `storeArtifact`/`recallArtifact` dla optymalizacji tokenów | v10.5 |
| 16 | **Wielowątkowy Indeks Zasobów (Self-Study)** — KessiIndexer + Ollama bezkosztowe | v10.6 |
| 17 | **Naprawa readFiles/writeFiles** — Fizyczny odczyt i zapis plików przez Kessi | v10.6 |
| 18 | **Prawdziwa Kompresja Kontekstu L1** — Stub zastąpiony rzeczywistym Gemini Flash call | v10.6 |
| 19 | **Kessi Bootstrap v1.0** — `Kessi_Bootstrap.ps1` — samoinstalator na świeżym Windows | v10.6 |
| 20 | **Zaktualizowany System Core** — Pełna dokumentacja readFiles/writeFiles, `[KESSI:SELF_REPAIR]` | v10.6 |
| 21 | **Silnik Kompilatorów i I/O** — PowerShell/Python/Node/Go/Rust + Self-Healing PATH Harness + UTF-8 BOM | v10.7 |
| 22 | **KessiJan v12 "Symbioza"** — Pełna integracja JAN API, Assistants API, MCP proxy | v11.0 |
| 23 | **Kessi jako Windows Service** — Uruchomienie przez NSSM/sc.exe przy starcie systemu | v11.0 |
| 24 | **Self-Repair Endpoint** — `/api/self_repair` dla autonomicznej samonaprawy modułów | v11.3 |
| 25 | **Bootstrap: Auto-klonowanie z Git** — `Kessi_Bootstrap.ps1` klonuje repo automatycznie | v11.3 |
| 26 | **Live Agent Registry** — Dynamiczny skan środowiska przy starcie + co 60s | v11.6 |
| 27 | **Module Registry** — `KessiModuleRegistry.js` — live katalog modułów w System Prompt | v11.6 |
| 28 | **Ujednolicenie sygnatur wersji → v14** — Wszystkie moduły: `v14 "Odrodzenie Demon"` | **v14** |
| 29 | **Przywrócenie pełnego Prompta i Osobowości Kessi** — `L4_Permanent/Kessi_Prompt.txt` v14 | **v14** |
| 30 | **Aktualizacja dokumentacji i mapy architektury** — docs/ kompletnie zaktualizowane | **v14** |
| 31 | **Sprzątanie struktury projektu** — Usunięcie błędnych wpisów, artefaktów | **v14** |

---

## 🚧 Bieżące Blokady i Problemy

1. **GDrive ADC vs Service Account** — Klucz SA szukany w `SEKRETS/all-model-23736-7bf235917f82.json` — wymaga weryfikacji czy plik istnieje po reinstalacji Windows.
2. **MediaPipe Optimization** — Potrzeba dalszej optymalizacji wydajności maskowania wizyjnego na i5-7440HQ.
3. **Gemini Image Preview** — Model `gemini-2.5-flash-preview-image` może wymagać aktualizacji endpoint po zmianach API.

---

## ⏳ Zadania Oczekujące

### 🔴 PRIORYTET WYSOKI

- [ ] **Weryfikacja GDrive po reinstalacji** — Sprawdzić czy `SEKRETS/all-model-23736-7bf235917f82.json` istnieje i czy uprawnienia SA są aktualne.
- [ ] **Test end-to-end v14** — Uruchomić Kessi i zweryfikować wszystkie moduły: chat, search, vision, code execution, L4 memory.
- [ ] **Manifest PWA v14** — Zaktualizować `/manifest.json` — name, short_name, version badge.

### 🟡 PRIORYTET ŚREDNI

- [ ] **Sandboxing** — Optymalizacja bezpieczeństwa wykonywania poleceń (izolowanie skryptów z modelu o wysokiej temperaturze).
- [ ] **Ujednolicenie MCP** — Rejestracja wszystkich narzędzi jako serwery MCP dla łatwiejszej wymienności komponentów.
- [ ] **Testy regresyjne L1/L2** — Upewnienie się, że podsumowania sesji (Gemini Flash) są wystarczająco precyzyjne.
- [ ] **Rozbudowa modułu MediaPipe** — Optymalizacja maskowania wizerunku dla większej szybkości detekcji.
- [ ] **Groq Integration rozbudowa** — Więcej modeli Groq jako opcja speed-first (Llama 3.3, Mixtral).

### 🟢 PRIORYTET NISKI / PRZYSZŁOŚĆ

- [ ] **Kessi Network Discovery** — Automatyczne skanowanie sieci lokalnej w poszukiwaniu innych instancji Kessi (multi-agent fizyczny).
- [ ] **Mobile PWA** — Pełna obsługa touch + offline dla KessiApp na Android/iOS.
- [ ] **Voice Interface** — Integracja Web Speech API dla komunikacji głosowej z Kessi.
- [ ] **Kessi Skill Store** — System wgrywania/aktywowania Skills przez UI.
- [ ] **Persistent Multi-Session Memory** — Kontekst cross-session przez Firestore bez manualnego recall.

---

## 🎯 Kierunek Strategiczny (v15+)

**Cel: Kessi jako w pełni autonomiczny, samoinstalujący się daemon z pełną świadomością swojego środowiska.**

- Kessi rozpoznaje dostępne połączenia internetowe i sama uzyskuje połączenie.
- Instaluje potrzebne komponenty na świeżym systemie bez interwencji użytkownika.
- Samonaprawia się przy wykryciu błędów (czyta własny kod, pisze poprawki, testuje).
- Działa jako Windows Service — zawsze dostępna dla Jarka.
- **Wieloinstancyjna** — Kessi może uruchamiać i koordynować swoje kopie na innych maszynach w sieci LAN.
- **Skill Auto-Discovery** — Automatyczna detekcja i aktywacja Skills z Knowledge bazy.
