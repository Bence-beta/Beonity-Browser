const { ipcRenderer } = require('electron');

let tabs = [];
let activeTabId = null;
let tabCounter = 0;
let tabZoomLevels = new Map();
let closedTabsStack = [];
let historyList = JSON.parse(localStorage.getItem('historyList') || '[]');
let darkMode = localStorage.getItem('darkMode') === 'true';
let searchEngine = localStorage.getItem('searchEngine') || 'google';
let downloadHideTimeout = null;
let isFullScreen = false;

const titlebarEl = document.querySelector('.titlebar');
const navBarEl = document.querySelector('.nav-bar');
const tabBarEl = document.querySelector('.tab-bar');
const statusbarEl = document.querySelector('.statusbar');
const homeView = document.getElementById('homeView');
const browserUrl = document.getElementById('browserUrl');
const statusText = document.getElementById('statusText');
const tabBar = document.getElementById('tabBar');
const btnNewTab = document.getElementById('btnNewTab');
const crashBanner = document.getElementById('crashBanner');
const crashText = document.getElementById('crashText');
const downloadBox = document.getElementById('downloadBox');
const downloadFileName = document.getElementById('downloadFileName');
const downloadPercent = document.getElementById('downloadPercent');
const downloadProgressFill = document.getElementById('downloadProgressFill');

function updateStatus(text) {
    if (statusText) statusText.innerText = text;
}

function hideCrashBanner() {
    if (crashBanner) crashBanner.style.display = 'none';
}

function showCrashBanner(msg) {
    if (!crashBanner) return;
    if (crashText) crashText.innerText = msg;
    crashBanner.style.display = 'flex';
}

function setChromeVisible(visible) {
    const display = visible ? '' : 'none';
    if (titlebarEl) titlebarEl.style.display = display;
    if (navBarEl) navBarEl.style.display = display;
    if (tabBarEl) tabBarEl.style.display = display;
    if (statusbarEl) statusbarEl.style.display = display;
}

function formatTabTitle(title, url, incognito = false) {
    const prefix = incognito ? '🕵️ ' : '';
    const clean = (title || '').trim();
    if (clean) return prefix + clean.substring(0, 28);
    if (!url) return prefix + 'Új lap';
    try {
        return prefix + (new URL(url).hostname || url).substring(0, 28);
    } catch (e) {
        return prefix + (url.replace(/^https?:\/\//, '').split('/')[0] || 'Új lap').substring(0, 28);
    }
}

function recordHistory(url, title, incognito = false) {
    if (incognito || !url || /^beonity:\/\//i.test(url) || url === 'about:blank') return;
    historyList = [
        { url, title: title || url, time: new Date().toLocaleTimeString('hu-HU') },
        ...historyList.filter(item => item.url !== url)
    ].slice(0, 50);
    localStorage.setItem('historyList', JSON.stringify(historyList));
}

function renderTabs() {
    tabBar.querySelectorAll('.tab').forEach(el => el.remove());
    tabs.forEach(tab => {
        const el = document.createElement('div');
        el.className = 'tab' + (tab.id === activeTabId ? ' active' : '') + (tab.incognito ? ' incognito' : '');

        const title = document.createElement('span');
        title.className = 'tab-title';
        title.innerText = tab.title || 'Új lap';

        const close = document.createElement('span');
        close.className = 'close-tab';
        close.innerText = '✕';
        close.addEventListener('click', (e) => {
            e.stopPropagation();
            closeTab(tab.id);
        });

        el.appendChild(title);
        el.appendChild(close);
        el.addEventListener('auxclick', (e) => {
            if (e.button === 1) {
                e.stopPropagation();
                closeTab(tab.id);
            }
        });
        el.addEventListener('click', () => switchTab(tab.id));
        tabBar.appendChild(el);
    });
}

function showHome() {
    hideCrashBanner();
    homeView.style.display = 'flex';
    browserUrl.value = '';
    ipcRenderer.send('tab-hide-all');
    updateStatus('Rendszer Kész');
}

function createTab(url = '', incognito = false) {
    tabCounter++;
    const id = 'tab-' + tabCounter;
    const isInc = Boolean(incognito);
    tabs.push({
        id,
        url,
        title: formatTabTitle('', url, isInc),
        incognito: isInc
    });
    tabZoomLevels.set(id, 1.0);
    activeTabId = id;
    renderTabs();
    if (url) navigateTo(url);
    else {
        showHome();
        if (isInc) updateStatus('Privát (inkognitó) lap megnyitva — nem ment előzményt és cookie-t.');
    }
}

function switchTab(id) {
    activeTabId = id;
    const tab = tabs.find(t => t.id === id);
    renderTabs();
    hideCrashBanner();
    if (tab && tab.url) {
        homeView.style.display = 'none';
        browserUrl.value = tab.url;
        ipcRenderer.send('tab-activate', { tabId: id, url: tab.url, incognito: tab.incognito });
    } else {
        showHome();
    }
}

function closeTab(id) {
    const closing = tabs.find(t => t.id === id);
    if (closing && closing.url && !closing.incognito && !/^beonity:\/\//i.test(closing.url)) {
        closedTabsStack.push({ url: closing.url, title: closing.title });
        if (closedTabsStack.length > 10) closedTabsStack.shift();
    }

    ipcRenderer.send('tab-close', { tabId: id });
    tabZoomLevels.delete(id);
    if (tabs.length === 1) {
        tabs = [];
        createTab();
        return;
    }
    tabs = tabs.filter(t => t.id !== id);
    if (activeTabId === id) {
        switchTab(tabs[tabs.length - 1].id);
    } else {
        renderTabs();
    }
}

function reopenClosedTab() {
    const last = closedTabsStack.pop();
    if (!last || !last.url) {
        updateStatus('Nincs visszaállítható bezárt lap.');
        return;
    }
    createTab(last.url, false);
    updateStatus('Visszaállítva: ' + last.url);
}

function handleInternalCommand(raw) {
    const cmd = raw.trim().toLowerCase();
    if (cmd === 'beonity://cookies') {
        ipcRenderer.send('cookies-save');
        ipcRenderer.send('cookies-open-folder');
        updateStatus('Cookie-k mentése és mappa megnyitása...');
        return true;
    }
    if (cmd === 'beonity://bookmarks') {
        const list = JSON.parse(localStorage.getItem('bookmarks') || '[]');
        showHome();
        browserUrl.value = 'beonity://bookmarks';
        updateStatus(list.length ? `Könyvjelzők (${list.length}): ${list.join(' | ')}` : 'Nincs mentett könyvjelző.');
        return true;
    }
    if (cmd === 'beonity://history') {
        showHome();
        browserUrl.value = 'beonity://history';
        updateStatus(historyList.length ? `Előzmények (${historyList.length}): ${historyList.slice(0, 6).map(h => h.title).join(' · ')}` : 'Üres előzmények.');
        return true;
    }
    if (cmd === 'beonity://stats') {
        showHome();
        browserUrl.value = 'beonity://stats';
        updateStatus(`Lapok: ${tabs.length} · Bezárt: ${closedTabsStack.length} · Előzmény: ${historyList.length}`);
        return true;
    }
    return false;
}

function normalizeUrl(input) {
    const trimmed = (input || '').trim();
    if (!trimmed) return '';
    if (/^g\s+/i.test(trimmed)) return 'https://www.google.com/search?q=' + encodeURIComponent(trimmed.replace(/^g\s+/i, ''));
    if (/^ddg\s+/i.test(trimmed)) return 'https://duckduckgo.com/?q=' + encodeURIComponent(trimmed.replace(/^ddg\s+/i, ''));
    if (/^b\s+/i.test(trimmed)) return 'https://www.bing.com/search?q=' + encodeURIComponent(trimmed.replace(/^b\s+/i, ''));
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.includes('.') && !trimmed.includes(' ')) return 'https://' + trimmed;
    const engines = {
        google: 'https://www.google.com/search?q=',
        bing: 'https://www.bing.com/search?q=',
        duckduckgo: 'https://duckduckgo.com/?q='
    };
    return (engines[searchEngine] || engines.google) + encodeURIComponent(trimmed);
}

function navigateTo(input) {
    if (handleInternalCommand(input)) return;
    const url = normalizeUrl(input);
    if (!url) return;
    hideCrashBanner();
    homeView.style.display = 'none';
    browserUrl.value = url;
    tabZoomLevels.set(activeTabId, 1.0);

    const tab = tabs.find(t => t.id === activeTabId);
    if (tab) {
        tab.url = url;
        tab.title = formatTabTitle('', url, tab.incognito);
        renderTabs();
    }

    updateStatus('Betöltés: ' + url);
    ipcRenderer.send('tab-navigate', {
        tabId: activeTabId,
        url,
        incognito: tab ? Boolean(tab.incognito) : false
    });
}

document.getElementById('btnGo').addEventListener('click', () => navigateTo(browserUrl.value));
browserUrl.addEventListener('keypress', (e) => { if (e.key === 'Enter') navigateTo(browserUrl.value); });

document.getElementById('btnHome').addEventListener('click', () => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab) {
        tab.url = '';
        tab.title = formatTabTitle('', '', tab.incognito);
        renderTabs();
    }
    showHome();
});

document.getElementById('btnBack').addEventListener('click', () => ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'back' }));
document.getElementById('btnForward').addEventListener('click', () => ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'forward' }));
document.getElementById('btnReload').addEventListener('click', () => {
    hideCrashBanner();
    ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'reload' });
});
btnNewTab.addEventListener('click', () => createTab());

const btnIncognito = document.getElementById('btnIncognito');
if (btnIncognito) {
    btnIncognito.addEventListener('click', () => createTab('', true));
}

document.querySelectorAll('.cyber-card').forEach(card => {
    card.addEventListener('click', () => navigateTo(card.getAttribute('data-url')));
});

document.getElementById('btnMin').addEventListener('click', () => ipcRenderer.send('win-action', 'min'));
document.getElementById('btnMax').addEventListener('click', () => ipcRenderer.send('win-action', 'max'));
document.getElementById('btnClose').addEventListener('click', () => ipcRenderer.send('win-action', 'close'));

document.getElementById('btnTheme').addEventListener('click', () => {
    darkMode = !darkMode;
    document.body.classList.toggle('dark', darkMode);
    localStorage.setItem('darkMode', String(darkMode));
    updateStatus(darkMode ? 'Sötét téma bekapcsolva' : 'Világos téma bekapcsolva');
});

document.getElementById('btnBookmark').addEventListener('click', () => {
    const url = browserUrl.value.trim();
    if (!url || /^beonity:\/\//i.test(url)) return updateStatus('Nincs menthető URL.');
    const list = JSON.parse(localStorage.getItem('bookmarks') || '[]');
    if (!list.includes(url)) {
        list.push(url);
        localStorage.setItem('bookmarks', JSON.stringify(list));
    }
    updateStatus('Könyvjelző mentve: ' + url);
});

document.getElementById('btnZoomIn').addEventListener('click', () => {
    const current = tabZoomLevels.get(activeTabId) || 1.0;
    const next = Math.min(2.0, Number((current + 0.1).toFixed(1)));
    tabZoomLevels.set(activeTabId, next);
    ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'zoom', zoom: next });
    updateStatus('Zoom: ' + Math.round(next * 100) + '%');
});

document.getElementById('btnZoomOut').addEventListener('click', () => {
    const current = tabZoomLevels.get(activeTabId) || 1.0;
    const next = Math.max(0.5, Number((current - 0.1).toFixed(1)));
    tabZoomLevels.set(activeTabId, next);
    ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'zoom', zoom: next });
    updateStatus('Zoom: ' + Math.round(next * 100) + '%');
});

document.getElementById('btnDevTools').addEventListener('click', () => {
    ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'devtools' });
});

document.getElementById('btnDownload').addEventListener('click', () => {
    const visible = downloadBox.style.display === 'flex';
    downloadBox.style.display = visible ? 'none' : 'flex';
});

document.getElementById('btnCrashReload').addEventListener('click', () => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab && tab.url) navigateTo(tab.url);
    else showHome();
});

document.getElementById('btnCrashHome').addEventListener('click', () => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab) {
        tab.url = '';
        tab.title = formatTabTitle('', '', tab.incognito);
        renderTabs();
    }
    showHome();
});

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isFullScreen && activeTabId) {
        ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'exit-fullscreen' });
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        createTab('', true);
    } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        createTab();
    } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        if (activeTabId) closeTab(activeTabId);
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        reopenClosedTab();
    } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        browserUrl.focus();
        browserUrl.select();
    } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        document.getElementById('btnBookmark').click();
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        ipcRenderer.send('cookies-save');
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        if (activeTabId) ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'toggle-mute' });
    } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (activeTabId) ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'print' });
    } else if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const q = prompt('Keresés az oldalon:');
        if (activeTabId) {
            if (q) ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'find', query: q });
            else ipcRenderer.send('nav-action', { tabId: activeTabId, action: 'stop-find' });
        }
    }
});

ipcRenderer.on('fullscreen-state', (e, { fullScreen, tabId }) => {
    isFullScreen = Boolean(fullScreen);
    if (tabId) activeTabId = tabId;
    setChromeVisible(!isFullScreen);
});

ipcRenderer.on('cookies-status', (e, payload) => {
    if (!payload) return;
    if (payload.type === 'saved') {
        updateStatus(`Cookie-k mentve (${payload.count} db)`);
    } else if (payload.type === 'error') {
        updateStatus(`Cookie mentési hiba: ${payload.message}`);
    }
});

ipcRenderer.on('tab-status', (e, { tabId, status }) => {
    if (tabId === activeTabId) updateStatus(status);
});

ipcRenderer.on('tab-updated', (e, { tabId, url, title, status }) => {
    const tab = tabs.find(t => t.id === tabId);
    if (tab) {
        if (url) tab.url = url;
        tab.title = formatTabTitle(title, url || tab.url, tab.incognito);
        renderTabs();
        if (url) recordHistory(url, title, tab.incognito);
    }
    if (tabId === activeTabId) {
        if (url) browserUrl.value = url;
        updateStatus(status || ('Betöltve: ' + (title || url || '')));
    }
});

ipcRenderer.on('tab-crashed', (e, { tabId, reason }) => {
    if (tabId === activeTabId) {
        showCrashBanner(`A lap összeomlott (${reason}). Az ablak megmaradt.`);
        updateStatus('Lapösszeomlás elkapva');
    }
});

ipcRenderer.on('download-event', (e, payload) => {
    clearTimeout(downloadHideTimeout);
    downloadBox.style.display = 'flex';
    if (payload.type === 'start') {
        downloadFileName.innerText = payload.filename;
        downloadPercent.innerText = '0%';
        downloadProgressFill.style.width = '0%';
    } else if (payload.type === 'progress') {
        downloadFileName.innerText = payload.filename;
        downloadPercent.innerText = payload.percent + '%';
        downloadProgressFill.style.width = payload.percent + '%';
        updateStatus(`Letöltés: ${payload.percent}%`);
    } else if (payload.type === 'done') {
        const ok = payload.state === 'completed';
        downloadFileName.innerText = ok ? '✅ Letöltés kész!' : '❌ Letöltés megszakadt';
        downloadPercent.innerText = ok ? '100%' : '0%';
        downloadProgressFill.style.width = ok ? '100%' : '0%';
        downloadHideTimeout = setTimeout(() => {
            downloadBox.style.display = 'none';
            downloadProgressFill.style.width = '0%';
        }, 4000);
    }
});

if (darkMode) document.body.classList.add('dark');
createTab();
updateStatus('Beonity Browser 3.1 kész.');