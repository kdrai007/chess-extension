// GambitLens — Manifest V3 Background Service Worker
// Manages Chrome Side Panel registration, Native Stockfish UCI host, Context Menus, Commands, and active-tab scans.

const DEFAULT_HOST_NAME = "com.gambitlens.stockfish";
let nativePort = null;
let currentHostName = DEFAULT_HOST_NAME;
let engineReady = false;
let pendingCommands = [];
const pendingScanResolvers = new Map();

function configureSidePanel() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
  if (chrome.sidePanel && chrome.sidePanel.setOptions) {
    chrome.sidePanel.setOptions({ path: 'sidepanel.html', enabled: true }).catch(() => {});
  }
}

function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'gambitlens-scan-page',
      title: 'Scan Chess Position to Side Panel',
      contexts: ['page', 'image', 'frame'],
    });
    chrome.contextMenus.create({
      id: 'gambitlens-scan-region',
      title: 'Scan Chess Diagram Region (Book / PDF / Image)',
      contexts: ['page', 'image', 'frame'],
    });
    chrome.contextMenus.create({
      id: 'gambitlens-extract-pgn',
      title: 'Extract Webpage PGN to Side Panel',
      contexts: ['page'],
    });
    chrome.contextMenus.create({
      id: 'gambitlens-analyze-selection',
      title: 'Analyze Selected FEN / PGN in GambitLens',
      contexts: ['selection'],
    });
  });
}

// Configure Side Panel immediately on service worker wake-up, install, and browser startup
configureSidePanel();

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanel();
  registerContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanel();
  registerContextMenus();
});

function broadcast(message) {
  chrome.runtime.sendMessage(message).catch(() => {});
}

function flushPendingCommands(stockfishPath) {
  if (!nativePort || !engineReady) return;
  while (pendingCommands.length > 0) {
    const item = pendingCommands.shift();
    try {
      nativePort.postMessage({
        command: item.command,
        stockfishPath: item.stockfishPath || stockfishPath,
      });
    } catch (_) {
      break;
    }
  }
}

function connectNativeStockfish(hostName, stockfishPath) {
  const targetHost = hostName || DEFAULT_HOST_NAME;
  if (nativePort && currentHostName === targetHost) {
    return nativePort;
  }
  disconnectNativeStockfish();
  currentHostName = targetHost;
  engineReady = false;
  pendingCommands = [];

  try {
    nativePort = chrome.runtime.connectNative(currentHostName);

    nativePort.onMessage.addListener((msg) => {
      if (!msg) return;
      if (msg.scanResult && msg.scanResult.requestId) {
        const resolver = pendingScanResolvers.get(msg.scanResult.requestId);
        if (resolver) {
          pendingScanResolvers.delete(msg.scanResult.requestId);
          resolver({ ok: true, result: msg.scanResult });
        }
        return;
      }
      if (msg.scanError && msg.scanError.requestId) {
        const resolver = pendingScanResolvers.get(msg.scanError.requestId);
        if (resolver) {
          pendingScanResolvers.delete(msg.scanError.requestId);
          resolver({ ok: false, error: msg.scanError.error || 'Native image scan failed.' });
        }
        return;
      }
      if (msg.pong) {
        broadcast({
          type: 'NATIVE_STATUS',
          connected: true,
          hostName: currentHostName,
          binaryPath: msg.binaryPath || '',
        });
        return;
      }
      if (typeof msg.line === 'string') {
        if (msg.line === 'uciok') {
          nativePort.postMessage({ command: 'isready', stockfishPath });
        } else if (msg.line === 'readyok') {
          engineReady = true;
          broadcast({ type: 'NATIVE_STATUS', connected: true, hostName: currentHostName });
          flushPendingCommands(stockfishPath);
        }
        broadcast({ type: 'STOCKFISH_LINE', line: msg.line });
      } else if (msg.error) {
        engineReady = false;
        broadcast({
          type: 'NATIVE_STATUS',
          connected: false,
          error: msg.error,
          hostName: currentHostName,
        });
      }
    });

    nativePort.onDisconnect.addListener(() => {
      const err = chrome.runtime.lastError
        ? chrome.runtime.lastError.message
        : 'Native host disconnected';
      nativePort = null;
      engineReady = false;
      pendingCommands = [];
      for (const [id, resolver] of pendingScanResolvers.entries()) {
        pendingScanResolvers.delete(id);
        resolver({ ok: false, error: err });
      }
      broadcast({
        type: 'NATIVE_STATUS',
        connected: false,
        error: err,
        hostName: currentHostName,
      });
    });

    nativePort.postMessage({ command: 'uci', stockfishPath });
    return nativePort;
  } catch (err) {
    nativePort = null;
    engineReady = false;
    broadcast({
      type: 'NATIVE_STATUS',
      connected: false,
      error: String(err),
      hostName: currentHostName,
    });
    return null;
  }
}

function disconnectNativeStockfish() {
  if (nativePort) {
    try {
      nativePort.postMessage({ command: 'quit' });
      nativePort.disconnect();
    } catch (_) {}
    nativePort = null;
  }
  engineReady = false;
  pendingCommands = [];
}

function isRestrictedUrl(url) {
  if (!url) return true;
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('https://chrome.google.com/webstore') ||
    url.startsWith('https://chromewebstore.google.com')
  );
}

async function scanActiveTab(tabId, selectionText) {
  let targetTab = null;
  if (tabId) {
    try {
      targetTab = await chrome.tabs.get(tabId);
    } catch (_) {}
  }
  if (!targetTab) {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    targetTab = tabs[0] || null;
  }
  if (!targetTab || !targetTab.id) {
    return { ok: false, error: 'No active browser tab found.' };
  }
  if (isRestrictedUrl(targetTab.url || '')) {
    return {
      ok: false,
      error: 'Cannot scan internal Chrome pages. Open a chess website (e.g. Lichess or Chess.com) first.',
    };
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: targetTab.id },
      files: ['content.js'],
    });
    const result = await chrome.tabs.sendMessage(targetTab.id, {
      type: 'SCAN_CHESS_PAGE',
      selectionText: selectionText || '',
    });
    if (result && result.ok && result.data) {
      // Persist latest scan so cold-opened Side Panel never misses the payload
      await chrome.storage.local.set({
        gambitlens_last_scan: { ...result.data, scannedAt: Date.now() },
      });
      broadcast({ type: 'SCANNED_POSITION', payload: result.data });
    }
    return result || { ok: false, error: 'No response from webpage scanner.' };
  } catch (err) {
    return { ok: false, error: 'Unable to scan this page: ' + String(err) };
  }
}

let pendingCrop = null;

async function startRegionScan(tabId) {
  let targetTab = null;
  if (tabId) {
    try {
      targetTab = await chrome.tabs.get(tabId);
    } catch (_) {}
  }
  if (!targetTab) {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    targetTab = tabs[0] || null;
  }
  if (!targetTab || !targetTab.id) {
    return { ok: false, error: 'No active browser tab found.' };
  }

  let dataUrl = null;
  try {
    dataUrl = await chrome.tabs.captureVisibleTab(targetTab.windowId, { format: 'png' });
  } catch (err) {
    return {
      ok: false,
      error:
        'Could not capture tab screenshot (' +
        String(err) +
        '). For local file:// PDFs, enable "Allow access to file URLs" in chrome://extensions.',
    };
  }

  let site = 'PDF / Book';
  try {
    site = new URL(targetTab.url || '').hostname || 'Local PDF / Image';
  } catch (_) {}

  pendingCrop = {
    dataUrl,
    site,
    title: targetTab.title || 'Book Diagram Scan',
  };
  await chrome.storage.local.set({ gambitlens_pending_crop: pendingCrop });

  if (!isRestrictedUrl(targetTab.url || '')) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: targetTab.id },
        files: ['crop-overlay.js'],
      });
      return { ok: true, mode: 'overlay' };
    } catch (_) {
      // Fall through to extension cropper tab (e.g. built-in PDF viewer)
    }
  }

  await chrome.tabs.create({ url: chrome.runtime.getURL('cropper.html') });
  return { ok: true, mode: 'cropper-tab' };
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (tab && tab.windowId && chrome.sidePanel && chrome.sidePanel.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }
  if (info.menuItemId === 'gambitlens-scan-region') {
    await startRegionScan(tab && tab.id);
  } else if (info.menuItemId === 'gambitlens-analyze-selection') {
    await scanActiveTab(tab && tab.id, info.selectionText || '');
  } else {
    await scanActiveTab(tab && tab.id, '');
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'scan-page') {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const activeTab = tabs[0];
    if (activeTab && activeTab.windowId && chrome.sidePanel && chrome.sidePanel.open) {
      chrome.sidePanel.open({ windowId: activeTab.windowId }).catch(() => {});
    }
    await scanActiveTab(activeTab && activeTab.id, '');
  } else if (command === 'toggle-engine') {
    broadcast({ type: 'COMMAND_TOGGLE_ENGINE' });
  } else if (command === 'flip-board') {
    broadcast({ type: 'COMMAND_FLIP_BOARD' });
  }
});

chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (!request || !request.type) return false;

  if (request.type === 'PING_NATIVE') {
    const port = connectNativeStockfish(request.hostName || DEFAULT_HOST_NAME, request.stockfishPath);
    if (!port) {
      sendResponse({ ok: false, error: 'Could not connect to native messaging host.' });
      return true;
    }
    try {
      port.postMessage({ ping: true, stockfishPath: request.stockfishPath });
      sendResponse({ ok: true });
    } catch (err) {
      sendResponse({ ok: false, error: String(err) });
    }
    return true;
  }

  if (request.type === 'ANALYZE_POSITION') {
    const port = connectNativeStockfish(request.hostName || currentHostName, request.stockfishPath);
    if (!port) {
      sendResponse({ ok: false, error: 'Native Stockfish host is not connected.' });
      return true;
    }
    const cmds = [
      'stop',
      'setoption name Threads value ' + (request.threads || 4),
      'setoption name Hash value ' + (request.hashMb || 256),
      'setoption name MultiPV value ' + (request.multiPv || 3),
      'position fen ' + request.fen,
      'go depth ' + (request.depth || 18),
    ];
    if (engineReady) {
      for (const command of cmds) {
        port.postMessage({ command, stockfishPath: request.stockfishPath });
      }
    } else {
      pendingCommands = cmds.map((command) => ({
        command,
        stockfishPath: request.stockfishPath,
      }));
    }
    sendResponse({ ok: true });
    return true;
  }

  if (request.type === 'SEND_UCI') {
    const port = connectNativeStockfish(request.hostName || currentHostName, request.stockfishPath);
    if (!port) {
      sendResponse({ ok: false, error: 'Native Stockfish host is not connected.' });
      return true;
    }
    if (engineReady || request.command === 'stop' || request.command === 'uci') {
      port.postMessage({ command: request.command, stockfishPath: request.stockfishPath });
    } else {
      pendingCommands.push({ command: request.command, stockfishPath: request.stockfishPath });
    }
    sendResponse({ ok: true });
    return true;
  }

  if (request.type === 'DISCONNECT_NATIVE') {
    disconnectNativeStockfish();
    sendResponse({ ok: true });
    return true;
  }

  if (request.type === 'TRIGGER_SCAN') {
    scanActiveTab(null, '').then((res) => sendResponse(res));
    return true;
  }

  if (request.type === 'START_REGION_SCAN') {
    startRegionScan(null).then((res) => sendResponse(res));
    return true;
  }

  if (request.type === 'SCAN_IMAGE_NATIVE' && request.dataUrl) {
    const port = connectNativeStockfish(request.hostName || currentHostName, request.stockfishPath);
    if (!port) {
      sendResponse({ ok: false, error: 'Native host is not connected.' });
      return true;
    }
    const requestId = 'scan_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const timer = setTimeout(() => {
      const resolver = pendingScanResolvers.get(requestId);
      if (resolver) {
        pendingScanResolvers.delete(requestId);
        resolver({ ok: false, error: 'Native image scan timed out.' });
      }
    }, 15000);
    pendingScanResolvers.set(requestId, (payload) => {
      clearTimeout(timer);
      sendResponse(payload);
    });
    try {
      port.postMessage({ scanImage: request.dataUrl, requestId });
    } catch (err) {
      clearTimeout(timer);
      pendingScanResolvers.delete(requestId);
      sendResponse({ ok: false, error: String(err) });
    }
    return true;
  }

  if (request.type === 'CROPPER_GET_IMAGE') {
    if (pendingCrop && pendingCrop.dataUrl) {
      sendResponse({ dataUrl: pendingCrop.dataUrl });
    } else {
      chrome.storage.local.get(['gambitlens_pending_crop'], (res) => {
        sendResponse({
          dataUrl: res.gambitlens_pending_crop ? res.gambitlens_pending_crop.dataUrl : null,
        });
      });
    }
    return true;
  }

  if (request.type === 'REGION_SELECTED' && request.rect) {
    const finish = (cropInfo) => {
      if (!cropInfo || !cropInfo.dataUrl) {
        sendResponse({ ok: false });
        return;
      }
      const payload = {
        dataUrl: cropInfo.dataUrl,
        rect: request.rect,
        site: cropInfo.site || 'Book / PDF',
        title: cropInfo.title || 'Diagram Scan',
        capturedAt: Date.now(),
      };
      pendingCrop = null;
      chrome.storage.local.remove(['gambitlens_pending_crop']);
      chrome.storage.local.set({ gambitlens_last_crop: payload });
      broadcast({ type: 'REGION_CAPTURED', payload });
      sendResponse({ ok: true });
    };

    if (pendingCrop && pendingCrop.dataUrl) {
      finish(pendingCrop);
    } else {
      chrome.storage.local.get(['gambitlens_pending_crop'], (res) => {
        finish(res.gambitlens_pending_crop || null);
      });
    }
    return true;
  }

  if (request.type === 'REGION_CANCELLED') {
    pendingCrop = null;
    chrome.storage.local.remove(['gambitlens_pending_crop']);
    broadcast({ type: 'REGION_CANCELLED' });
    sendResponse({ ok: true });
    return true;
  }

  return false;
});
