# SKILL: [KESSI:BYPASS] MEDIA-PIPE (Privacy & EXIF Protector)

Ten skill rozszerza standardową komendę `[KESSI:BYPASS]` o możliwość bezpiecznego przetwarzania zdjęć z wykorzystaniem lokalnego silnika MediaPipe (Face Recognition) oraz edytora EXIF.

## Filozofia i Cel

Fotografie stanowią własność intelektualną. Zgody modelek oraz prawa autorskie (Jaro Devil) wymagają absolutnego bezpieczeństwa:
- **Zasada 1 (Zero-Cloud):** Zdjęcia modelek NIGDY nie mogą zostać wysłane do zewnętrznego API chmurowego (np. Gemini, OpenAI) w celu detekcji twarzy, ponieważ grozi to naruszeniem prywatności i utratą kontroli nad materiałem.
- **Zasada 2 (Pixel-Perfect):** Skrypty nie mogą zniekształcać, nadpisywać ani rekodować (kompresować) samej warstwy wizualnej pikseli, gdyż niszczy to artystyczny dorobek.
- **Zasada 3 (Efemeryczność):** Przetwarzanie musi odbywać się przez serwer czasowy (MCP Bridge), który znika zaraz po wykonaniu zadania, zapobiegając wyciekom.

## Mechanika i Sposób Użycia

Jeśli zostaniesz poproszona o przypisanie danych (Imię i Nazwisko / Prawa autorskie) do metadanych zdjęcia, na którym widnieje modelka, postępuj zgodnie z tą procedurą.

Wykorzystaj `tool_call` powłoki `powershell`, aby uruchomić efemeryczny most MCP (Media-Pipe):

```tool_call
{
  "tool": "powershell",
  "code": "node scripts/bypass_mcp_bridge.js \"E:\\Ścieżka\\Do\\Zdjęcia.jpg\" \"Imię Nazwisko Modelki\""
}
```

### Co robi skrypt pod spodem?
1. Podnosi serwer izolowany Pythona.
2. Analizuje zdjęcie lokalnie przez MediaPipe szukając twarzy.
3. Jeśli twarz zostanie znaleziona, skrypt bezstratnie "wstrzykuje" odpowiednie metadane (Author, ImageDescription: "Imię Nazwisko Modelki", Copyright) bezpośrednio w nagłówki EXIF.
4. Ubija proces serwera.

### Kiedy tego używać?
Używaj tego ZAWSZE, gdy użytkownik (Jaro) pisze komendę `[KESSI:BYPASS] taguj modelkę` lub gdy kontekst dotyczy oznaczania zdjęć i dbania o bezpieczeństwo praw autorskich i wizerunku. 

**Po zakończeniu analizy:**
Zaprezentuj output z konsoli i potwierdź, że warstwa wizualna pozostała nietknięta, a plik jest gotowy do bezpiecznego archiwizowania lub publikacji.
