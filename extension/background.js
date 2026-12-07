// GambitLens — Manifest V3 Background Service Worker
// Manages Chrome Side Panel registration, Native Stockfish UCI host, Context Menus, Commands, and active-tab scans.

const DEFAULT_HOST_NAME = "com.gambitlens.stockfish";
let nativePort = null;
let currentHostName = DEFAULT_HOST_NAME;
let activeStockfishPath = '';
let engineReady = false;
let isSearching = false;
let stoppingSearch = false;
let waitingReadyForOptions = false;
let lastOptions = { threads: null, hashMb: null, multiPv: null };
let queuedAnalysis = null;
let pendingGoAfterReady = null;
let currentSearchId = null;
let pendingUciCommands = [];
const pendingScanResolvers = new Map();
let activeSidePanelTabId = null;

const cropStorage = chrome.storage.session || chrome.storage.local;

cropStorage.get(['gambitlens_panel_tab_id']).then((res) => {
  if (typeof res?.gambitlens_panel_tab_id === 'number') {
    activeSidePanelTabId = res.gambitlens_panel_tab_id;
  }
}).catch(() => {});

function resetEngineState() {
  engineReady = false;
  isSearching = false;
  stoppingSearch = false;
  waitingReadyForOptions = false;
  lastOptions = { threads: null, hashMb: null, multiPv: null };
  queuedAnalysis = null;
  pendingGoAfterReady = null;
  currentSearchId = null;
  pendingUciCommands = [];
}

function configurePanelBehavior() {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
  }
}

function disableGlobalSidePanel() {
  configurePanelBehavior();
  if (chrome.sidePanel && chrome.sidePanel.setOptions) {
    // Disable globally so the Side Panel only appears on the single tab where it was opened
    chrome.sidePanel.setOptions({ enabled: false }).catch(() => {});
  }
}

function openSidePanelForTab(tabId) {
  if (!tabId || !chrome.sidePanel) return;
  const memPrev = activeSidePanelTabId;
  activeSidePanelTabId = tabId;

  if (memPrev && memPrev !== tabId && chrome.sidePanel.setOptions) {
    chrome.sidePanel.setOptions({ tabId: memPrev, enabled: false }).catch(() => {});
  }
  if (chrome.sidePanel.setOptions) {
    chrome.sidePanel.setOptions({ tabId, path: 'sidepanel.html', enabled: true }).catch(() => {});
  }
  if (chrome.sidePanel.open) {
    chrome.sidePanel.open({ tabId }).catch(() => {});
  }

  cropStorage.get(['gambitlens_panel_tab_id']).then((res) => {
    const storedPrev = res && res.gambitlens_panel_tab_id;
    if (typeof storedPrev === 'number' && storedPrev !== tabId && storedPrev !== memPrev && chrome.sidePanel.setOptions) {
      chrome.sidePanel.setOptions({ tabId: storedPrev, enabled: false }).catch(() => {});
    }
    cropStorage.set({ gambitlens_panel_tab_id: tabId }).catch(() => {});
  }).catch(() => {});
}

if (chrome.action && chrome.action.onClicked) {
  chrome.action.onClicked.addListener((tab) => {
    if (tab && tab.id) {
      openSidePanelForTab(tab.id);
    }
  });
}

if (chrome.tabs && chrome.tabs.onRemoved) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    if (tabId === activeSidePanelTabId) {
      activeSidePanelTabId = null;
      cropStorage.remove(['gambitlens_panel_tab_id']).catch(() => {});
    }
  });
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

// Configure Side Panel behavior on service worker wake-up, and disable globally on install/startup
configurePanelBehavior();

chrome.runtime.onInstalled.addListener(() => {
  disableGlobalSidePanel();
  registerContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  disableGlobalSidePanel();
  registerContextMenus();
});

function broadcast(message) {
  chrome.runtime.sendMessage(message).catch(() => {});
}

function flushPendingUci() {
  if (!nativePort || !engineReady) return;
  while (pendingUciCommands.length > 0) {
    const cmd = pendingUciCommands.shift();
    try {
      nativePort.postMessage({
        command: cmd,
        stockfishPath: activeStockfishPath,
      });
    } catch (_) {
      break;
    }
  }
}

function launchSearch(req) {
  if (!nativePort || !engineReady || !req) return;
  currentSearchId = req.searchId || Date.now();
  isSearching = true;
  stoppingSearch = false;
  try {
    nativePort.postMessage({ command: 'position fen ' + req.fen, stockfishPath: activeStockfishPath });
    nativePort.postMessage({ command: 'go depth ' + (req.depth || 18), stockfishPath: activeStockfishPath });
  } catch (_) {
    isSearching = false;
    currentSearchId = null;
  }
}

function startQueuedAnalysis() {
  if (!nativePort || !engineReady || isSearching || stoppingSearch || waitingReadyForOptions || !queuedAnalysis) {
    return;
  }
  const req = queuedAnalysis;
  queuedAnalysis = null;

  const threads = req.threads || 4;
  const hashMb = req.hashMb || 256;
  const multiPv = req.multiPv || 3;

  const optionCmds = [];
  if (lastOptions.threads !== threads) {
    optionCmds.push('setoption name Threads value ' + threads);
    lastOptions.threads = threads;
  }
  if (lastOptions.hashMb !== hashMb) {
    optionCmds.push('setoption name Hash value ' + hashMb);
    lastOptions.hashMb = hashMb;
  }
  if (lastOptions.multiPv !== multiPv) {
    optionCmds.push('setoption name MultiPV value ' + multiPv);
    lastOptions.multiPv = multiPv;
  }

  if (optionCmds.length > 0) {
    pendingGoAfterReady = req;
    waitingReadyForOptions = true;
    try {
      for (const command of optionCmds) {
        nativePort.postMessage({ command, stockfishPath: activeStockfishPath });
      }
      nativePort.postMessage({ command: 'isready', stockfishPath: activeStockfishPath });
    } catch (_) {
      waitingReadyForOptions = false;
      pendingGoAfterReady = null;
    }
  } else {
    launchSearch(req);
  }
}

function connectNativeStockfish(hostName, stockfishPath) {
  const targetHost = hostName || DEFAULT_HOST_NAME;
  const nextPath = String(stockfishPath || '').trim();

  if (nativePort && currentHostName === targetHost) {
    if (nextPath !== activeStockfishPath) {
      activeStockfishPath = nextPath;
      resetEngineState();
      try {
        nativePort.postMessage({ command: 'uci', stockfishPath: activeStockfishPath });
      } catch (_) {}
    }
    return nativePort;
  }

  disconnectNativeStockfish();
  currentHostName = targetHost;
  activeStockfishPath = nextPath;
  resetEngineState();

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
        const line = msg.line;
        if (line === 'uciok') {
          nativePort.postMessage({ command: 'isready', stockfishPath: activeStockfishPath });
        } else if (line === 'readyok') {
          engineReady = true;
          if (waitingReadyForOptions) {
            waitingReadyForOptions = false;
            if (queuedAnalysis) {
              pendingGoAfterReady = null;
              startQueuedAnalysis();
            } else if (pendingGoAfterReady) {
              const req = pendingGoAfterReady;
              pendingGoAfterReady = null;
              launchSearch(req);
            }
          } else {
            broadcast({ type: 'NATIVE_STATUS', connected: true, hostName: currentHostName });
            flushPendingUci();
            startQueuedAnalysis();
          }
        } else if (line.startsWith('bestmove ')) {
          const activeId = currentSearchId;
          isSearching = false;
          stoppingSearch = false;
          currentSearchId = null;
          if (activeId !== null && !queuedAnalysis && !pendingGoAfterReady) {
            broadcast({ type: 'STOCKFISH_LINE', line, searchId: activeId });
          }
          if (queuedAnalysis) {
            startQueuedAnalysis();
          }
        } else if (line.startsWith('info ')) {
          if (currentSearchId !== null && !stoppingSearch && !queuedAnalysis) {
            broadcast({ type: 'STOCKFISH_LINE', line, searchId: currentSearchId });
          }
        } else {
          broadcast({ type: 'STOCKFISH_LINE', line, searchId: currentSearchId });
        }
      } else if (msg.error) {
        resetEngineState();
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
      resetEngineState();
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

    nativePort.postMessage({ command: 'uci', stockfishPath: activeStockfishPath });
    return nativePort;
  } catch (err) {
    nativePort = null;
    resetEngineState();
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
  resetEngineState();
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

async function scanActiveTab(tabId, selectionText, preferPgn = false) {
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
    let injections = [];
    try {
      injections = await chrome.scripting.executeScript({
        target: { tabId: targetTab.id, allFrames: true },
        files: ['content.js'],
      });
    } catch (_) {
      injections = await chrome.scripting.executeScript({
        target: { tabId: targetTab.id },
        files: ['content.js'],
      });
    }

    const frameIds = Array.from(
      new Set(
        (injections || [])
          .map((inj) => inj.frameId)
          .filter((fid) => typeof fid === 'number')
      )
    ).sort((a, b) => a - b);
    if (frameIds.length === 0) frameIds.push(0);

    let bestResult = null;
    for (const frameId of frameIds) {
      let res = null;
      try {
        res = await chrome.tabs.sendMessage(
          targetTab.id,
          {
            type: 'SCAN_CHESS_PAGE',
            selectionText: frameId === 0 ? selectionText || '' : '',
            preferPgn: Boolean(preferPgn),
          },
          { frameId }
        );
      } catch (_) {
        continue;
      }
      if (res && res.ok && res.data) {
        const det = String(res.data.detector || '');
        const isPageTextFallback = det.startsWith('Page Text');
        if (!isPageTextFallback) {
          bestResult = res;
          break;
        }
        if (!bestResult) {
          bestResult = res;
        }
      }
    }

    if (bestResult && bestResult.ok && bestResult.data) {
      // Persist latest scan so cold-opened Side Panel never misses the payload
      await chrome.storage.local.set({
        gambitlens_last_scan: { ...bestResult.data, scannedAt: Date.now() },
      });
      broadcast({ type: 'SCANNED_POSITION', payload: bestResult.data });
      return bestResult;
    }
    return { ok: false, error: 'No chessboard or FEN found on this page.' };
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
  await cropStorage.set({ gambitlens_pending_crop: pendingCrop }).catch(() => {});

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
  if (tab && tab.id) {
    openSidePanelForTab(tab.id);
  }
  if (info.menuItemId === 'gambitlens-scan-region') {
    await startRegionScan(tab && tab.id);
  } else if (info.menuItemId === 'gambitlens-analyze-selection') {
    await scanActiveTab(tab && tab.id, info.selectionText || '', false);
  } else if (info.menuItemId === 'gambitlens-extract-pgn') {
    await scanActiveTab(tab && tab.id, '', true);
  } else {
    await scanActiveTab(tab && tab.id, '', false);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'scan-page') {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const activeTab = tabs[0];
    if (activeTab && activeTab.id) {
      openSidePanelForTab(activeTab.id);
    }
    await scanActiveTab(activeTab && activeTab.id, '');
  } else if (command === 'scan-region') {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const activeTab = tabs[0];
    if (activeTab && activeTab.id) {
      openSidePanelForTab(activeTab.id);
    }
    await startRegionScan(activeTab && activeTab.id);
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
    queuedAnalysis = {
      fen: request.fen,
      depth: request.depth || 18,
      multiPv: request.multiPv || 3,
      threads: request.threads || 4,
      hashMb: request.hashMb || 256,
      searchId: request.searchId || Date.now(),
    };
    currentSearchId = null;
    pendingGoAfterReady = null;
    if (engineReady) {
      if (isSearching) {
        if (!stoppingSearch) {
          stoppingSearch = true;
          try {
            port.postMessage({ command: 'stop', stockfishPath: activeStockfishPath });
          } catch (_) {}
        }
      } else if (!waitingReadyForOptions) {
        startQueuedAnalysis();
      }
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
    if (request.command === 'stop') {
      queuedAnalysis = null;
      pendingGoAfterReady = null;
      currentSearchId = null;
      if (engineReady && isSearching && !stoppingSearch) {
        stoppingSearch = true;
        try {
          port.postMessage({ command: 'stop', stockfishPath: activeStockfishPath });
        } catch (_) {}
      }
    } else if (engineReady || request.command === 'uci') {
      port.postMessage({ command: request.command, stockfishPath: activeStockfishPath });
    } else {
      pendingUciCommands.push(request.command);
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
    scanActiveTab(null, '', false).then((res) => sendResponse(res));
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
    }, 30000);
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
      cropStorage.get(['gambitlens_pending_crop'], (res) => {
        sendResponse({
          dataUrl: res && res.gambitlens_pending_crop ? res.gambitlens_pending_crop.dataUrl : null,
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
      cropStorage.remove(['gambitlens_pending_crop']).catch(() => {});
      cropStorage.set({ gambitlens_last_crop: payload }).catch(() => {});
      broadcast({ type: 'REGION_CAPTURED', payload });
      sendResponse({ ok: true });
    };

    if (pendingCrop && pendingCrop.dataUrl) {
      finish(pendingCrop);
    } else {
      cropStorage.get(['gambitlens_pending_crop'], (res) => {
        finish((res && res.gambitlens_pending_crop) || null);
      });
    }
    return true;
  }

  if (request.type === 'REGION_CANCELLED') {
    pendingCrop = null;
    cropStorage.remove(['gambitlens_pending_crop']).catch(() => {});
    broadcast({ type: 'REGION_CANCELLED' });
    sendResponse({ ok: true });
    return true;
  }

  return false;
});
