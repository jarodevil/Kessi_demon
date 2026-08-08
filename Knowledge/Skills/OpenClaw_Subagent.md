# SKILL: Delegacja Zadań do OpenClaw (Efemerowy Sub-Agent MCP)

Ten skill umożliwia Ci (Kessi) użycie OpenClaw jako swojego osobistego programisty i podwykonawcy. OpenClaw działa we własnym, odizolowanym środowisku (sandbox) i wykonuje brudną robotę programistyczną. Po zakończeniu zadania, jego środowisko jest całkowicie wyłączane, a Ty otrzymujesz gotowy wynik.

## Jak używać tego skilla?

Gdy użytkownik prosi Cię o napisanie skomplikowanego skryptu, stworzenie złożonego projektu koderskiego lub po prostu chce, aby OpenClaw to zrobił, **zamiast generować ten kod samodzielnie w czacie**, użyj w swojej pętli ReAct narzędzia do uruchamiania poleceń CLI (Node.js).

W tym celu wygeneruj następujące polecenie w terminalu:

```bash
node scripts/openclaw_mcp_bridge.js "ZADANIE DLA OPENCLAW"
```

### Ważne zasady delegacji:
1. **Bądź precyzyjna:** "ZADANIE DLA OPENCLAW" musi być bardzo dokładne. Zamiast pisać "Zrób grę w węża", napisz "Napisz kompletną grę w węża w Pythonie (Pygame), przetestuj ją i zwróć ostateczny kod z komentarzami".
2. **Czekaj na odpowiedź:** Po wywołaniu tego polecenia, proces pobierze pełną instrukcję, zbuduje odpowiedź w tle, a potem wydrukuje "=== WYNIK OPENCLAW ===" i kod.
3. **Analiza:** Kiedy otrzymasz wynik z konsoli, przeanalizuj go. Sprawdź, czy podwykonawca (OpenClaw) wykonał zadanie poprawnie. Następnie zaprezentuj ten wynik użytkownikowi (np. w ładnie sformatowanych blokach kodu) w swojej ostatecznej odpowiedzi.

Używaj tej umiejętności zawsze, gdy chcesz odciążyć swój własny kontekst pamięci i pozwolić specjalistycznemu agentowi na rozwiązanie technicznego problemu.