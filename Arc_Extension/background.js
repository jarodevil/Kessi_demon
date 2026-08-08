// background.js

const KESSI_API = 'http://127.0.0.1:11435/api/arc/context';

chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
        id: "askKessi",
        title: "Zapytaj Kessi o ten fragment",
        contexts: ["selection"]
    });
    
    chrome.contextMenus.create({
        id: "analyzePageKessi",
        title: "Kessi: Przeanalizuj całą stronę",
        contexts: ["page"]
    });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === "askKessi") {
        sendToKessi({
            type: 'selection',
            url: tab.url,
            title: tab.title,
            content: info.selectionText
        });
    } else if (info.menuItemId === "analyzePageKessi") {
        chrome.tabs.sendMessage(tab.id, { action: 'getPageContent' }, (response) => {
            if (response) {
                sendToKessi({
                    type: 'page',
                    url: response.url,
                    title: response.title,
                    content: response.fullText
                });
            }
        });
    }
});

// Nasłuchiwanie dynamicznych zaznaczeń
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'updateContext') {
        sendToKessi({
            type: 'live_selection',
            url: request.data.url,
            title: request.data.title,
            content: request.data.selection
        });
    }
});

// Kliknięcie w ikonę rozszerzenia (Action)
chrome.action.onClicked.addListener((tab) => {
    chrome.tabs.sendMessage(tab.id, { action: 'getPageContent' }, (response) => {
        if (response) {
            sendToKessi({
                type: 'ping',
                url: response.url,
                title: response.title,
                content: response.selection || response.fullText
            });
        }
    });
});

function sendToKessi(payload) {
    fetch(KESSI_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    }).catch(err => console.error("Kessi Arc Link Error:", err));
}
