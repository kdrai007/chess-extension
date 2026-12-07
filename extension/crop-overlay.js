// GambitLens — Webpage Drag-to-Select Chess Diagram Overlay (Frozen Frame + Fullscreen Support)
(() => {
  if (window.__GAMBITLENS_CROP_ACTIVE__) return;
  window.__GAMBITLENS_CROP_ACTIVE__ = true;

  const overlay = document.createElement('div');
  overlay.id = '__gambitlens_crop_overlay__';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483647',
    background: 'rgba(15, 23, 42, 0.92)',
    cursor: 'crosshair',
    userSelect: 'none',
    touchAction: 'none',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  });

  const frozenImg = document.createElement('img');
  Object.assign(frozenImg.style, {
    display: 'none',
    maxWidth: '100vw',
    maxHeight: '100vh',
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    pointerEvents: 'none',
    userSelect: 'none',
  });

  const tint = document.createElement('div');
  Object.assign(tint.style, {
    position: 'fixed',
    inset: '0',
    background: 'rgba(15, 23, 42, 0.22)',
    pointerEvents: 'none',
  });

  const banner = document.createElement('div');
  banner.textContent = 'GambitLens: Drag a box around the chessboard diagram (Esc to cancel)';
  Object.assign(banner.style, {
    position: 'fixed',
    top: '14px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: '#0F172A',
    color: '#FFFFFF',
    padding: '8px 14px',
    borderRadius: '8px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSize: '12px',
    fontWeight: '600',
    boxShadow: '0 4px 16px rgba(0,0,0,0.28)',
    pointerEvents: 'none',
    zIndex: '2',
  });

  const box = document.createElement('div');
  Object.assign(box.style, {
    position: 'fixed',
    border: '2px solid #2563EB',
    background: 'rgba(37, 99, 235, 0.14)',
    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.34)',
    display: 'none',
    pointerEvents: 'none',
    zIndex: '1',
  });

  overlay.appendChild(frozenImg);
  overlay.appendChild(tint);
  overlay.appendChild(box);
  overlay.appendChild(banner);
  (document.fullscreenElement || document.documentElement).appendChild(overlay);

  let hasFrozenFrame = false;
  chrome.runtime.sendMessage({ type: 'CROPPER_GET_IMAGE' }, (res) => {
    if (chrome.runtime.lastError || !res || !res.dataUrl) {
      overlay.style.background = 'rgba(15, 23, 42, 0.32)';
      return;
    }
    frozenImg.onload = () => {
      hasFrozenFrame = true;
      frozenImg.style.display = 'block';
    };
    frozenImg.src = res.dataUrl;
  });

  let startX = 0;
  let startY = 0;
  let dragging = false;

  function cleanup() {
    window.__GAMBITLENS_CROP_ACTIVE__ = false;
    window.removeEventListener('keydown', onKeyDown, true);
    overlay.remove();
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cleanup();
      chrome.runtime.sendMessage({ type: 'REGION_CANCELLED' }).catch(() => {});
    }
  }

  window.addEventListener('keydown', onKeyDown, true);

  function getActiveBounds() {
    if (hasFrozenFrame) {
      const r = frozenImg.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) return r;
    }
    return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  }

  overlay.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    const r = getActiveBounds();
    startX = Math.max(r.left, Math.min(r.left + r.width, e.clientX));
    startY = Math.max(r.top, Math.min(r.top + r.height, e.clientY));
    box.style.display = 'block';
    box.style.left = startX + 'px';
    box.style.top = startY + 'px';
    box.style.width = '0px';
    box.style.height = '0px';
  });

  overlay.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const r = getActiveBounds();
    const cx = Math.max(r.left, Math.min(r.left + r.width, e.clientX));
    const cy = Math.max(r.top, Math.min(r.top + r.height, e.clientY));
    const x = Math.min(startX, cx);
    const y = Math.min(startY, cy);
    const w = Math.abs(cx - startX);
    const h = Math.abs(cy - startY);
    box.style.left = x + 'px';
    box.style.top = y + 'px';
    box.style.width = w + 'px';
    box.style.height = h + 'px';
  });

  overlay.addEventListener('mouseup', (e) => {
    if (!dragging) return;
    dragging = false;
    const r = getActiveBounds();
    const cx = Math.max(r.left, Math.min(r.left + r.width, e.clientX));
    const cy = Math.max(r.top, Math.min(r.top + r.height, e.clientY));
    const x = Math.min(startX, cx);
    const y = Math.min(startY, cy);
    const width = Math.abs(cx - startX);
    const height = Math.abs(cy - startY);
    cleanup();

    if (width < 32 || height < 32) {
      chrome.runtime.sendMessage({ type: 'REGION_CANCELLED' }).catch(() => {});
      return;
    }

    chrome.runtime.sendMessage({
      type: 'REGION_SELECTED',
      rect: {
        x: x - r.left,
        y: y - r.top,
        width,
        height,
        dpr: hasFrozenFrame ? 1 : (window.devicePixelRatio || 1),
        vw: r.width,
        vh: r.height,
      },
    });
  });
})();
