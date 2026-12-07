const imgEl = document.getElementById('shot');
const wrapEl = document.getElementById('wrap');
const boxEl = document.getElementById('box');

let startX = 0;
let startY = 0;
let dragging = false;
let completed = false;

function cancelAndClose() {
  if (completed) return;
  completed = true;
  chrome.runtime.sendMessage({ type: 'REGION_CANCELLED' }, () => window.close());
}

chrome.runtime.sendMessage({ type: 'CROPPER_GET_IMAGE' }, (res) => {
  if (res && res.dataUrl) {
    imgEl.src = res.dataUrl;
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    cancelAndClose();
  }
});

window.addEventListener('beforeunload', () => {
  if (!completed) {
    completed = true;
    chrome.runtime.sendMessage({ type: 'REGION_CANCELLED' }).catch(() => {});
  }
});

document.getElementById('btn-cancel').addEventListener('click', cancelAndClose);

wrapEl.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  const r = imgEl.getBoundingClientRect();
  dragging = true;
  startX = e.clientX - r.left;
  startY = e.clientY - r.top;
  boxEl.style.display = 'block';
  boxEl.style.left = startX + 'px';
  boxEl.style.top = startY + 'px';
  boxEl.style.width = '0px';
  boxEl.style.height = '0px';
});

window.addEventListener('mousemove', (e) => {
  if (!dragging) return;
  const r = imgEl.getBoundingClientRect();
  const cx = Math.max(0, Math.min(r.width, e.clientX - r.left));
  const cy = Math.max(0, Math.min(r.height, e.clientY - r.top));
  const x = Math.min(startX, cx);
  const y = Math.min(startY, cy);
  boxEl.style.left = x + 'px';
  boxEl.style.top = y + 'px';
  boxEl.style.width = Math.abs(cx - startX) + 'px';
  boxEl.style.height = Math.abs(cy - startY) + 'px';
});

window.addEventListener('mouseup', (e) => {
  if (!dragging) return;
  dragging = false;
  const r = imgEl.getBoundingClientRect();
  const cx = Math.max(0, Math.min(r.width, e.clientX - r.left));
  const cy = Math.max(0, Math.min(r.height, e.clientY - r.top));
  const x = Math.min(startX, cx);
  const y = Math.min(startY, cy);
  const w = Math.abs(cx - startX);
  const h = Math.abs(cy - startY);
  if (w < 32 || h < 32) {
    boxEl.style.display = 'none';
    return;
  }

  completed = true;
  const scaleX = imgEl.naturalWidth / r.width;
  const scaleY = imgEl.naturalHeight / r.height;
  chrome.runtime.sendMessage(
    {
      type: 'REGION_SELECTED',
      rect: {
        x: x * scaleX,
        y: y * scaleY,
        width: w * scaleX,
        height: h * scaleY,
        dpr: 1,
        vw: imgEl.naturalWidth,
        vh: imgEl.naturalHeight,
      },
    },
    () => window.close()
  );
});
