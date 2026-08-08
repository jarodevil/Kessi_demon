// content.js
// Ten skrypt działa na każdej otwartej karcie. Jego celem jest nasłuchiwanie na zaznaczanie tekstu
// i wysyłanie danych do background.js.

document.addEventListener('selectionchange', () => {
    const selectedText = window.getSelection().toString();
    if (selectedText.length > 0) {
        chrome.runtime.sendMessage({
            action: 'updateContext',
            data: {
                url: window.location.href,
                title: document.title,
                selection: selectedText,
                timestamp: Date.now()
            }
        });
    }
});

// Nasłuchiwanie na polecenia z background.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getPageContent') {
        const selectedText = window.getSelection().toString();
        sendResponse({
            url: window.location.href,
            title: document.title,
            selection: selectedText,
            fullText: document.body.innerText.substring(0, 15000) // Ograniczenie do 15k znaków
        });
    }
});
