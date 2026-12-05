// GambitLens — Webpage Drag-to-Select Chess Diagram Overlay
(() => {
  if (window.__GAMBITLENS_CROP_ACTIVE__) return;
  window.__GAMBITLENS_CROP_ACTIVE__ = true;

  const overlay = document.createElement('div');
  overlay.id = '__gambitlens_crop_overlay__';
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483647',
    background: 'rgba(15, 23, 42, 0.32)',
    cursor: 'crosshair',
    userSelect: 'none',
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
  });

  const box = document.createElement('div');
  Object.assign(box.style, {
    position: 'fixed',
    border: '2px solid #2563EB',
    background: 'rgba(37, 99, 235, 0.14)',
    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.28)',
    display: 'none',
    pointerEvents: 'none',
  });

  overlay.appendChild(box);
  overlay.appendChild(banner);
  document.documentElement.appendChild(overlay);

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
      cleanup();
      chrome.runtime.sendMessage({ type: 'REGION_CANCELLED' }).catch(() => {});
    }
  }

  window.addEventListener('keydown', onKeyDown, true);

  overlay.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    startX = e.clientX;
    startY = e.clientY;
    box.style.display = 'block';
    box.style.left = startX + 'px';
    box.style.top = startY + 'px';
    box.style.width = '0px';
    box.style.height = '0px';
  });

  overlay.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const x = Math.min(startX, e.clientX);
    const y = Math.min(startY, e.clientY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    box.style.left = x + 'px';
    box.style.top = y + 'px';
    box.style.width = w + 'px';
    box.style.height = h + 'px';
  });

  overlay.addEventListener('mouseup', (e) => {
    if (!dragging) return;
    dragging = false;
    const x = Math.min(startX, e.clientX);
    const y = Math.min(startY, e.clientY);
    const width = Math.abs(e.clientX - startX);
    const height = Math.abs(e.clientY - startY);
    const dpr = window.devicePixelRatio || 1;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    cleanup();

    if (width < 32 || height < 32) {
      chrome.runtime.sendMessage({ type: 'REGION_CANCELLED' }).catch(() => {});
      return;
    }

    chrome.runtime.sendMessage({
      type: 'REGION_SELECTED',
      rect: { x, y, width, height, dpr, vw, vh },
    });
  });
})();
