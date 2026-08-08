@echo off
title DEMON_KESSI v10.7.3 Daemon [NEURAL ARCHITECT]
color 0B
cd /d "%~dp0"

:: 🛡️ KESSI ULTIMATE LAUNCHER v10.7.3
:: Ten plik jest głównym wyzwalaczem systemu Kessi.
:: Uruchamia logikę sprawdzania środowiska (PowerShell) i Bridge (Node.js).

echo.
echo  ╔══════════════════════════════════════════════════════════╗
echo  ║   DEMON_KESSI v10.7.3 Daemon — Neural Architect          ║
echo  ║   Engine: JAN / Ollama / Gemini / Groq                   ║
echo  ║   L4 Memory: Firestore Enabled                           ║
echo  ║   Status: Inicjalizacja...                               ║
echo  ╚══════════════════════════════════════════════════════════╝
echo.

:: Wymuszenie uruchomienia skryptu PowerShell (Skaner + Start Bridge)
echo [SYSTEM] Uruchamiam zaawansowaną sekwencję startową...
PowerShell -NoProfile -ExecutionPolicy Bypass -File "Start-Kessi.ps1"

if errorlevel 1 (
    echo.
    echo [BŁĄD] Sekwencja startowa przerwana. Sprawdź bridge_error.log
    pause
) else (
    echo.
    echo [SUKCES] Kessi powinna być gotowa w przeglądarce.
    echo [INFO]   To okno możesz zminimalizować. Nie zamykaj go!
    echo.
    pause
)
