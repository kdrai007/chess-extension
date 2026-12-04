import JSZip from 'jszip';
import type { ExtensionSettings } from '../types/chess';
import { generateExtensionBundle } from './extensionGenerator';

function renderExtensionIconPng(size: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context unavailable'));
      return;
    }

    const r = Math.round(size * 0.18);
    // Rounded royal cobalt studio square
    ctx.fillStyle = '#1E40AF';
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle 2x2 chessboard motif in crisp white
    const pad = Math.round(size * 0.22);
    const inner = size - pad * 2;
    const half = inner / 2;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(pad, pad, half, half);
    ctx.fillRect(pad + half, pad + half, half, half);

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(pad + half, pad, half, half);
    ctx.fillRect(pad, pad + half, half, half);

    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate PNG icon'));
    }, 'image/png');
  });
}

export async function downloadExtensionZip(settings: ExtensionSettings): Promise<string> {
  const zip = new JSZip();
  const files = generateExtensionBundle(settings);

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  // Generate crisp 16px, 48px, and 128px PNG icons required by manifest.json
  const sizes = [16, 48, 128];
  for (const sz of sizes) {
    const pngBlob = await renderExtensionIconPng(sz);
    zip.file(`extension/icons/icon${sz}.png`, pngBlob);
  }

  const archiveBlob = await zip.generateAsync({ type: 'blob' });
  const slug =
    settings.extensionName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'gambitlens';
  const filename = `${slug}-chrome-extension.zip`;

  const url = URL.createObjectURL(archiveBlob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return filename;
}
