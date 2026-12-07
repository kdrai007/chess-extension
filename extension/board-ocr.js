// GambitLens — Local Canvas Chessboard & Book/PDF Diagram Recognizer + Optional Gemini Vision
// Exposed on window.GambitBoardOCR (and module.exports for Node testing).

((root) => {
  const PIECE_TYPES = ['P', 'N', 'B', 'R', 'Q', 'K'];
  const TEMPLATE_HEX = {
    P: '000000000000001000007c00007c00007c00007c0000fe0001ff0001ff0001ff0001ff0000fe0001fe0003ff8003ff8007ffc007ffc00fffe00fffe00fffe00fffe0000000000000',
    R: '000000000000073ce0073ce007ffe007ffe007ffe003ffc003ffc003ffc003ffc003ffc003ffc003ffc003ffc003ffc007ffe007ffe007ffe01ffff81ffff80ffff0000000000000',
    N: '00000000000000100001b00001fc0001ff8003ffc007ffe007ffe00ffff00ffff01ffff81ffff83fcff83f9ff81f1ffc0e3ffc007ffc00fffc00fffc01fffc00fffc000000000000',
    B: '000000000000001800003c00003c00003c00007e0000ff0001ff8001ff8001ff8001ff8001ff8000ff0000ff0001ff8001ff8001ff8000ff001ffff03ffffc180018000000000000',
    Q: '00000000000000000000180001bd801bffd83f99fc3d99bc1d99b80ddbb00ffff00ffff007ffe007ffe007ffe003ffc003ffc003ffc007ffc007ffc000ff00000000000000000000',
    K: '000000000000001800001800001800001800003c00073ce01ffff83ffff83ffffc3ffffc3ffff81ffff80ffff007ffc007ffc007ffc007ffc003ffc001ff00000000000000000000',
  };

  let cachedTemplates = null;

  function median(arr) {
    if (!arr.length) return 0;
    const sorted = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function buildTemplates() {
    if (cachedTemplates) return cachedTemplates;
    const size = 24;
    const out = {};
    for (const type of PIECE_TYPES) {
      const hex = TEMPLATE_HEX[type];
      const vec = new Float32Array(size * size);
      let sum = 0;
      for (let i = 0; i < size * size; i++) {
        const byteVal = parseInt(hex.substr(Math.floor(i / 8) * 2, 2), 16);
        const bit = (byteVal >> (7 - (i % 8))) & 1;
        vec[i] = bit;
        sum += bit;
      }
      const mean = sum / vec.length;
      let norm = 0;
      for (let i = 0; i < vec.length; i++) {
        vec[i] -= mean;
        norm += vec[i] * vec[i];
      }
      out[type] = { vec, norm: Math.sqrt(norm) || 1 };
    }
    cachedTemplates = out;
    return out;
  }

  function scoreGrids1D(jump, len) {
    const sm = new Float32Array(len);
    for (let i = 1; i < len - 1; i++) {
      sm[i] = jump[i - 1] + jump[i] + jump[i + 1];
    }
    const minSq = Math.max(8, Math.floor(len * 0.055));
    const maxSq = Math.floor(len / 8);
    const sqStep = maxSq - minSq > 48 ? 1 : 0.5;
    const bestBySq = [];

    for (let sq = minSq; sq <= maxSq; sq += sqStep) {
      const bw = sq * 8;
      const rowScores = [];
      for (let x0 = 0; x0 <= len - bw; x0 += 1) {
        let score = 0;
        for (let k = 1; k <= 7; k++) {
          score += sm[Math.round(x0 + k * sq)];
        }
        score += 0.5 * (sm[Math.round(x0)] + sm[Math.min(len - 1, Math.round(x0 + bw))]);
        rowScores.push({ start: x0, sq, score });
      }
      rowScores.sort((a, b) => b.score - a.score);
      const picked = [];
      for (const item of rowScores) {
        if (picked.every((p) => Math.abs(p.start - item.start) >= Math.max(4, sq * 0.25))) {
          picked.push(item);
          if (picked.length >= 3) break;
        }
      }
      for (const item of picked) bestBySq.push(item);
    }
    bestBySq.sort((a, b) => b.score - a.score);
    return bestBySq.slice(0, 40);
  }

  function findBoardBounds(rgba, gray, w, h) {
    // 1) Check for framed printed book borders first (thin dark frame on light page)
    const rowDark = new Float32Array(h);
    const colDark = new Float32Array(w);
    for (let y = 0; y < h; y++) {
      let cnt = 0;
      const off = y * w;
      for (let x = 0; x < w; x++) if (gray[off + x] < 130) cnt++;
      rowDark[y] = cnt / w;
    }
    for (let x = 0; x < w; x++) {
      let cnt = 0;
      for (let y = 0; y < h; y++) if (gray[y * w + x] < 130) cnt++;
      colDark[x] = cnt / h;
    }

    const candRows = [];
    const candCols = [];
    for (let y = 0; y < h; y++) if (rowDark[y] > 0.5 && rowDark[y] < 0.96) candRows.push(y);
    for (let x = 0; x < w; x++) if (colDark[x] > 0.5 && colDark[x] < 0.96) candCols.push(x);

    if (candRows.length >= 2 && candCols.length >= 2) {
      const y0 = candRows[0];
      const y1 = candRows[candRows.length - 1];
      const x0 = candCols[0];
      const x1 = candCols[candCols.length - 1];
      const bw = x1 - x0;
      const bh = y1 - y0;
      const minDim = Math.min(w, h);
      // Verify outer margin is light (printed page) rather than dark-mode UI background
      let outerSum = 0;
      let outerCnt = 0;
      for (let y = 0; y < h; y += 4) {
        for (let x = 0; x < w; x += 4) {
          if (x < x0 - 2 || x > x1 + 2 || y < y0 - 2 || y > y1 + 2) {
            outerSum += gray[y * w + x];
            outerCnt++;
          }
        }
      }
      const outerMean = outerCnt > 0 ? outerSum / outerCnt : 200;
      if (
        outerMean > 155 &&
        bw > minDim * 0.42 &&
        bh > minDim * 0.42 &&
        bw / bh >= 0.88 &&
        bw / bh <= 1.14
      ) {
        return { x0: x0 + 1, y0: y0 + 1, x1: x1 - 1, y1: y1 - 1, hasBorder: true };
      }
    }

    // 2) Checkerboard edge periodicity for borderless digital boards (Lichess, Chess.com, Reddit)
    const vJump = new Float32Array(w);
    const hJump = new Float32Array(h);
    for (let x = 2; x < w - 2; x++) {
      let s = 0;
      let cnt = 0;
      for (let y = 0; y < h; y += 2) {
        const o1 = (y * w + x - 1) * 4;
        const o2 = (y * w + x + 1) * 4;
        s +=
          Math.abs(rgba[o1] - rgba[o2]) +
          Math.abs(rgba[o1 + 1] - rgba[o2 + 1]) +
          Math.abs(rgba[o1 + 2] - rgba[o2 + 2]);
        cnt++;
      }
      vJump[x] = cnt ? s / cnt : 0;
    }
    for (let y = 2; y < h - 2; y++) {
      let s = 0;
      let cnt = 0;
      for (let x = 0; x < w; x += 2) {
        const o1 = ((y - 1) * w + x) * 4;
        const o2 = ((y + 1) * w + x) * 4;
        s +=
          Math.abs(rgba[o1] - rgba[o2]) +
          Math.abs(rgba[o1 + 1] - rgba[o2 + 1]) +
          Math.abs(rgba[o1 + 2] - rgba[o2 + 2]);
        cnt++;
      }
      hJump[y] = cnt ? s / cnt : 0;
    }

    const xGrids = scoreGrids1D(vJump, w);
    const yGrids = scoreGrids1D(hJump, h);
    const candidates = [];

    for (const xg of xGrids) {
      for (const yg of yGrids) {
        if (Math.abs(xg.sq - yg.sq) > Math.max(1.5, xg.sq * 0.06)) continue;
        candidates.push({ xg, yg, edgeScore: xg.score + yg.score });
      }
    }
    candidates.sort((a, b) => b.edgeScore - a.edgeScore);

    // Validate top candidates using 2D checkerboard corner parity alternation
    let bestPair = null;
    let bestTotalScore = -Infinity;
    const topK = candidates.slice(0, 80);

    for (const cand of topK) {
      const { xg, yg } = cand;
      const lightLums = [];
      const darkLums = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const sx = Math.min(w - 2, Math.max(1, Math.round(xg.start + (c + 0.12) * xg.sq)));
          const sy = Math.min(h - 2, Math.max(1, Math.round(yg.start + (r + 0.12) * yg.sq)));
          const sx2 = Math.min(w - 2, Math.max(1, Math.round(xg.start + (c + 0.88) * xg.sq)));
          const sy2 = Math.min(h - 2, Math.max(1, Math.round(yg.start + (r + 0.88) * yg.sq)));
          const lum =
            0.25 *
            (gray[sy * w + sx] + gray[sy * w + sx2] + gray[sy2 * w + sx] + gray[sy2 * w + sx2]);
          if ((r + c) % 2 === 0) lightLums.push(lum);
          else darkLums.push(lum);
        }
      }
      const lMed = median(lightLums);
      const dMed = median(darkLums);
      const parityContrast = Math.abs(lMed - dMed);
      // Penalize inconsistent squares within the same parity (e.g., eval bar or text headers)
      let parityInconsistency = 0;
      for (const v of lightLums) parityInconsistency += Math.min(40, Math.abs(v - lMed));
      for (const v of darkLums) parityInconsistency += Math.min(40, Math.abs(v - dMed));
      parityInconsistency /= 64;

      const total = cand.edgeScore + parityContrast * 35 - parityInconsistency * 45;
      if (total > bestTotalScore) {
        bestTotalScore = total;
        bestPair = cand;
      }
    }

    if (bestPair && bestPair.edgeScore > 500) {
      const { xg, yg } = bestPair;
      return {
        x0: xg.start,
        y0: yg.start,
        x1: xg.start + xg.sq * 8,
        y1: yg.start + yg.sq * 8,
        hasBorder: false,
      };
    }

    return { x0: 0, y0: 0, x1: w, y1: h, hasBorder: false };
  }

  function sampleSquareStats(rgba, gray, imgW, sx0, sy0, sx1, sy1) {
    const pw = Math.max(4, sx1 - sx0);
    const ph = Math.max(4, sy1 - sy0);
    const n = pw * ph;

    // Sample corner background color using median across all 4 corners (robust against coord labels/highlights)
    const corners = [
      [sx0, sy0],
      [sx1 - 1, sy0],
      [sx0, sy1 - 1],
      [sx1 - 1, sy1 - 1],
    ];
    const cR = [], cG = [], cB = [];
    for (const [cx, cy] of corners) {
      const o = (cy * imgW + cx) * 4;
      cR.push(rgba[o]);
      cG.push(rgba[o + 1]);
      cB.push(rgba[o + 2]);
    }
    const bgR = median(cR);
    const bgG = median(cG);
    const bgB = median(cB);
    const bgLum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;

    let sum = 0;
    let sumSq = 0;
    let darkPx = 0;
    let hatchEdges = 0;
    let fgCount = 0;
    let fgBright = 0;
    let fgDark = 0;
    let fgLumSum = 0;
    const fgLums = [];

    for (let y = sy0; y < sy1; y++) {
      const off = y * imgW;
      for (let x = sx0; x < sx1; x++) {
        const g = gray[off + x];
        const o = (off + x) * 4;
        const r = rgba[o];
        const gr = rgba[o + 1];
        const b = rgba[o + 2];
        sum += g;
        sumSq += g * g;
        if (g < 115) darkPx++;
        if (x + 1 < sx1 && Math.abs(g - gray[off + x + 1]) > 40) {
          hatchEdges++;
        }

        const colorDist = Math.abs(r - bgR) + Math.abs(gr - bgG) + Math.abs(b - bgB);
        if (colorDist > 42) {
          fgCount++;
          fgLumSum += g;
          fgLums.push(g);
          if (g > 152 || (g > bgLum + 22 && g > 125)) fgBright++;
          if (g < 110 && (g < bgLum - 12 || g < 92)) fgDark++;
        }
      }
    }
    const mean = sum / n;
    const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));

    let d2Count = 0;
    let d2Total = 0;
    for (let y = sy0; y < sy1 - 1; y++) {
      const o0 = y * imgW;
      const o1 = (y + 1) * imgW;
      for (let x = sx0; x < sx1 - 1; x++) {
        d2Total++;
        if (
          gray[o0 + x] < 105 &&
          gray[o0 + x + 1] < 105 &&
          gray[o1 + x] < 105 &&
          gray[o1 + x + 1] < 105
        ) {
          d2Count++;
        }
      }
    }

    fgLums.sort((a, b) => a - b);
    const fgP75Lum = fgLums.length > 0 ? fgLums[Math.floor(fgLums.length * 0.75)] : bgLum;
    const fgMedianLum = fgLums.length > 0 ? fgLums[Math.floor(fgLums.length * 0.5)] : bgLum;

    return {
      mean,
      std,
      darkPx: darkPx / n,
      hatchRate: hatchEdges / n,
      fgFrac: fgCount / n,
      fgBrightFrac: fgBright / n,
      fgDarkFrac: fgDark / n,
      fgMeanLum: fgCount > 0 ? fgLumSum / fgCount : bgLum,
      fgMedianLum,
      fgP75Lum,
      d2: d2Total > 0 ? d2Count / d2Total : 0,
      bgR,
      bgG,
      bgB,
      bgLum,
    };
  }

  function filterComponents(buf, pw, ph, keepSecondary) {
    const visited = new Uint8Array(pw * ph);
    const comps = [];
    const queue = new Int32Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) {
      if (!buf[i] || visited[i]) continue;
      let head = 0, tail = 0;
      queue[tail++] = i;
      visited[i] = 1;
      const pixels = [];
      let sumX = 0;
      while (head < tail) {
        const cur = queue[head++];
        pixels.push(cur);
        const cy = Math.floor(cur / pw);
        const cx = cur - cy * pw;
        sumX += cx;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const ny = cy + dy, nx = cx + dx;
            if (ny >= 0 && ny < ph && nx >= 0 && nx < pw) {
              const ni = ny * pw + nx;
              if (buf[ni] && !visited[ni]) {
                visited[ni] = 1;
                queue[tail++] = ni;
              }
            }
          }
        }
      }
      comps.push({ pixels, cx: sumX / pixels.length });
    }
    if (comps.length <= 1) return;
    comps.sort((a, b) => b.pixels.length - a.pixels.length);
    const main = comps[0];
    buf.fill(0);
    for (const p of main.pixels) buf[p] = 1;
    if (!keepSecondary) return;
    for (let k = 1; k < comps.length; k++) {
      const comp = comps[k];
      if (
        comp.pixels.length >= Math.max(3, main.pixels.length * 0.06) &&
        Math.abs(comp.cx - pw / 2) < pw * 0.38
      ) {
        for (const p of comp.pixels) buf[p] = 1;
      }
    }
  }

  function extractNormalizedMask(rgba, gray, imgW, st, isWhitePiece, isHatched) {
    const { sx0, sy0, sx1, sy1, bgR, bgG, bgB, bgLum } = st;
    const pw = Math.max(4, sx1 - sx0);
    const ph = Math.max(4, sy1 - sy0);
    const size = 24;
    const fg = new Uint8Array(pw * ph);

    if (isHatched) {
      if (!isWhitePiece) {
        // Black piece on book diagram: keep dark pixels with >=2 dark 4-neighbors (kills 1px hatch!)
        for (let py = 0; py < ph; py++) {
          const y = sy0 + py;
          for (let px = 0; px < pw; px++) {
            const x = sx0 + px;
            const v = gray[y * imgW + x];
            if (v >= 120) continue;
            const dn =
              (px > 0 && gray[y * imgW + x - 1] < 120 ? 1 : 0) +
              (px + 1 < pw && gray[y * imgW + x + 1] < 120 ? 1 : 0) +
              (py > 0 && gray[(y - 1) * imgW + x] < 120 ? 1 : 0) +
              (py + 1 < ph && gray[(y + 1) * imgW + x] < 120 ? 1 : 0);
            if (dn >= 2) fg[py * pw + px] = 1;
          }
        }
        // Fill small <=3px horizontal white detail stripes inside black Q/K/R
        for (let py = 0; py < ph; py++) {
          let last = -1;
          for (let px = 0; px < pw; px++) {
            if (fg[py * pw + px]) {
              if (last !== -1 && px - last > 1 && px - last <= 4) {
                for (let k = last + 1; k < px; k++) fg[py * pw + k] = 1;
              }
              last = px;
            }
          }
        }
      } else {
        // White piece on book diagram: detect bright interior (never exterior hatch!), dilate 1px for outline
        const isDarkSq = (st.r + st.c) % 2 === 1;
        if (isDarkSq) {
          const core = new Uint8Array(pw * ph);
          for (let py = 1; py < ph - 1; py++) {
            const y = sy0 + py;
            for (let px = 1; px < pw - 1; px++) {
              const x = sx0 + px;
              const v = gray[y * imgW + x];
              if (v <= 185) continue;
              let bn = 0;
              for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  if ((dy || dx) && gray[(y + dy) * imgW + x + dx] > 170) bn++;
                }
              }
              if (bn >= 3) core[py * pw + px] = 1;
            }
          }
          // Keep central white components before dilating so edge hatch gaps never join
          filterComponents(core, pw, ph, true);
          // 4-neighbor dilation includes 1px black outline without inflating corners into hatch lines
          for (let py = 0; py < ph; py++) {
            for (let px = 0; px < pw; px++) {
              if (
                core[py * pw + px] ||
                (py > 0 && core[(py - 1) * pw + px]) ||
                (py + 1 < ph && core[(py + 1) * pw + px]) ||
                (px > 0 && core[py * pw + px - 1]) ||
                (px + 1 < pw && core[py * pw + px + 1])
              ) {
                fg[py * pw + px] = 1;
              }
            }
          }
        } else {
          // White piece on plain light square: dark outline + horizontal span fill
          for (let py = 0; py < ph; py++) {
            let left = -1, right = -1;
            for (let px = 0; px < pw; px++) {
              if (gray[(sy0 + py) * imgW + sx0 + px] < 145) {
                if (left === -1) left = px;
                right = px;
              }
            }
            if (left !== -1 && right - left >= 1 && right - left <= pw * 0.88) {
              for (let px = left; px <= right; px++) fg[py * pw + px] = 1;
            }
          }
        }
      }
    } else {
      // Digital board (Lichess, Chess.com, etc.): background-relative distance + luminance
      const thresh = isWhitePiece ? 34 : 38;
      for (let py = 0; py < ph; py++) {
        const y = sy0 + py;
        for (let px = 0; px < pw; px++) {
          const x = sx0 + px;
          const o = (y * imgW + x) * 4;
          const r = rgba[o], gr = rgba[o + 1], b = rgba[o + 2];
          const lum = gray[y * imgW + x];
          const colorDist = Math.abs(r - bgR) + Math.abs(gr - bgG) + Math.abs(b - bgB);
          if (!isWhitePiece) {
            if (colorDist > thresh && (lum < 125 || lum < bgLum - 15)) {
              fg[py * pw + px] = 1;
            }
          } else {
            const isBrightInterior = colorDist > thresh && (lum > 145 || lum > bgLum + 18);
            const isOutline = colorDist > 52 && lum < 130 && lum < bgLum - 18;
            if (isBrightInterior || isOutline) fg[py * pw + px] = 1;
          }
        }
      }
      if (isWhitePiece) {
        for (let py = 0; py < ph; py++) {
          let left = -1, right = -1;
          for (let px = 0; px < pw; px++) {
            if (fg[py * pw + px]) {
              if (left === -1) left = px;
              right = px;
            }
          }
          if (left !== -1 && right - left >= 2 && right - left <= pw * 0.9) {
            for (let px = left; px <= right; px++) fg[py * pw + px] = 1;
          }
        }
      }
    }

    // Remove isolated small speckles via 8-connected component filtering
    filterComponents(fg, pw, ph, true);

    // Bounding box of cleaned foreground
    let minX = pw, maxX = -1, minY = ph, maxY = -1;
    for (let py = 0; py < ph; py++) {
      for (let px = 0; px < pw; px++) {
        if (fg[py * pw + px]) {
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
        }
      }
    }
    if (maxX <= minX || maxY <= minY) {
      minX = 0; maxX = pw - 1; minY = 0; maxY = ph - 1;
    }

    const mask = new Float32Array(size * size);
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const scale = 20 / Math.max(bw, bh);
    const drawW = bw * scale;
    const drawH = bh * scale;
    const offX = (size - drawW) / 2;
    const offY = (size - drawH) / 2;

    for (let ty = 0; ty < size; ty++) {
      const sy = (ty - offY) / scale + minY;
      if (sy < minY || sy >= minY + bh) continue;
      const iy = Math.min(ph - 1, Math.max(0, Math.floor(sy)));
      for (let tx = 0; tx < size; tx++) {
        const sx = (tx - offX) / scale + minX;
        if (sx < minX || sx >= minX + bw) continue;
        const ix = Math.min(pw - 1, Math.max(0, Math.floor(sx)));
        mask[ty * size + tx] = fg[iy * pw + ix];
      }
    }
    return { mask, aspect: bw / bh, relH: bh / ph, relW: bw / pw };
  }

  function classifyPieceType(rgba, gray, imgW, st, isWhitePiece, isHatched) {
    const templates = buildTemplates();
    const { mask, relH, relW } = extractNormalizedMask(
      rgba,
      gray,
      imgW,
      st,
      isWhitePiece,
      isHatched
    );

    const size = 24;
    let sum = 0;
    for (let i = 0; i < mask.length; i++) sum += mask[i];
    const mean = sum / mask.length;
    let norm = 0;
    const centered = new Float32Array(mask.length);
    for (let i = 0; i < mask.length; i++) {
      centered[i] = mask[i] - mean;
      norm += centered[i] * centered[i];
    }
    norm = Math.sqrt(norm) || 1;

    // Horizontal asymmetry distinguishes Knights from symmetric pieces
    let asymDiff = 0;
    let totalFg = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size / 2; x++) {
        const l = mask[y * size + x];
        const r = mask[y * size + (size - 1 - x)];
        asymDiff += Math.abs(l - r);
        totalFg += l + r;
      }
    }
    const asymmetry = totalFg > 0 ? asymDiff / totalFg : 0;

    let topMass = 0;
    let midMass = 0;
    for (let y = 2; y < 8; y++) {
      for (let x = 2; x < size - 2; x++) topMass += mask[y * size + x];
    }
    for (let y = 10; y < 16; y++) {
      for (let x = 2; x < size - 2; x++) midMass += mask[y * size + x];
    }

    const scores = {};
    for (const type of PIECE_TYPES) {
      let score = 0;
      if (templates && templates[type]) {
        const tmpl = templates[type];
        let dot = 0;
        for (let i = 0; i < centered.length; i++) dot += centered[i] * tmpl.vec[i];
        score = dot / (norm * tmpl.norm);
      }

      const asymThresh = isHatched ? 0.26 : 0.21;
      if (type === 'N') {
        score += asymmetry >= asymThresh ? 0.14 : -0.14;
      } else if (type === 'P') {
        if (relH <= 0.88 && relW <= 0.75 && midMass <= 54) score += 0.08;
        if (!isHatched && (relH >= 0.94 || relW >= 0.8)) score -= 0.1;
      } else if (type === 'R') {
        if (topMass >= midMass && asymmetry < 0.22) score += 0.12;
        if (topMass < midMass * 0.78) score -= 0.12;
      } else if (type === 'B') {
        if (!isHatched && relH >= 0.9 && topMass <= 38 && midMass >= 44 && midMass <= 64 && asymmetry < 0.22) {
          score += 0.07;
        }
      } else if (type === 'Q') {
        if (!isHatched && relH >= 0.93 && relW >= 0.86 && midMass >= 60) score += 0.14;
      } else if (type === 'K') {
        if (!isHatched && relH >= 0.93 && relW >= 0.78 && relW <= 0.85 && midMass >= 66 && topMass <= 42 && asymmetry < 0.22) {
          score += 0.12;
        }
      }

      scores[type] = score;
    }

    const ranked = PIECE_TYPES.slice().sort((a, b) => scores[b] - scores[a]);
    return { best: ranked[0], ranked, scores };
  }

  function gridToFenPlacement(grid) {
    return grid
      .map((row) => {
        let out = '';
        let empty = 0;
        for (const cell of row) {
          if (!cell) empty++;
          else {
            if (empty) {
              out += String(empty);
              empty = 0;
            }
            out += cell;
          }
        }
        if (empty) out += String(empty);
        return out;
      })
      .join('/');
  }

  function inferCastling(grid) {
    let c = '';
    if (grid[7][4] === 'K' && grid[7][7] === 'R') c += 'K';
    if (grid[7][4] === 'K' && grid[7][0] === 'R') c += 'Q';
    if (grid[0][4] === 'k' && grid[0][7] === 'r') c += 'k';
    if (grid[0][4] === 'k' && grid[0][0] === 'r') c += 'q';
    return c || '-';
  }

  function detectFlippedOrientation(grid) {
    let wKingRow = -1;
    let bKingRow = -1;
    let wPawnSum = 0;
    let wPawnCnt = 0;
    let bPawnSum = 0;
    let bPawnCnt = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = grid[r][c];
        if (!p) continue;
        if (p === 'K') wKingRow = r;
        else if (p === 'k') bKingRow = r;
        else if (p === 'P') {
          wPawnSum += r;
          wPawnCnt++;
        } else if (p === 'p') {
          bPawnSum += r;
          bPawnCnt++;
        }
      }
    }
    if (wKingRow >= 0 && wKingRow <= 1 && bKingRow >= 6) {
      const wAvg = wPawnCnt > 0 ? wPawnSum / wPawnCnt : wKingRow;
      const bAvg = bPawnCnt > 0 ? bPawnSum / bPawnCnt : bKingRow;
      if (wAvg < 3.5 && bAvg > 3.5) {
        return true;
      }
    }
    return false;
  }

  function flipGrid180(grid) {
    const out = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        out[7 - r][7 - c] = grid[r][c];
      }
    }
    return out;
  }

  function recognizeFromImageData(imageData) {
    const { width: w, height: h, data: rgba } = imageData;
    const gray = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      gray[i] = Math.round(0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]);
    }

    const bounds = findBoardBounds(rgba, gray, w, h);
    const sqW = (bounds.x1 - bounds.x0) / 8;
    const sqH = (bounds.y1 - bounds.y0) / 8;

    const stats = Array.from({ length: 8 }, () => Array(8).fill(null));
    const darkStds = [];
    const darkHatchRates = [];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const padX = Math.max(1, Math.round(sqW * 0.12));
        const padY = Math.max(1, Math.round(sqH * 0.12));
        const sx0 = Math.max(0, Math.round(bounds.x0 + c * sqW) + padX);
        const sy0 = Math.max(0, Math.round(bounds.y0 + r * sqH) + padY);
        const sx1 = Math.min(w, Math.round(bounds.x0 + (c + 1) * sqW) - padX);
        const sy1 = Math.min(h, Math.round(bounds.y0 + (r + 1) * sqH) - padY);
        const st = sampleSquareStats(rgba, gray, w, sx0, sy0, sx1, sy1);
        st.r = r;
        st.c = c;
        st.sx0 = sx0;
        st.sy0 = sy0;
        st.sx1 = sx1;
        st.sy1 = sy1;
        stats[r][c] = st;
        if ((r + c) % 2 === 1) {
          darkStds.push(st.std);
          darkHatchRates.push(st.hatchRate);
        }
      }
    }

    const darkStdBase = median(darkStds);
    const darkHatchBase = median(darkHatchRates);
    const isHatched = bounds.hasBorder && darkStdBase > 32 && darkHatchBase > 0.1;

    let grid = Array.from({ length: 8 }, () => Array(8).fill(null));
    const candidates = Array.from({ length: 8 }, () => Array(8).fill(null));

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const st = stats[r][c];
        const isDark = (r + c) % 2 === 1;
        let color = null;

        if (isHatched) {
          if (isDark) {
            if (st.d2 > 0.12) color = 'b';
            else if (st.std > darkStdBase + 4.5) color = 'w';
          } else {
            if (st.d2 > 0.12) color = 'b';
            else if (st.darkPx > 0.06) color = 'w';
          }
        } else {
          // Digital boards: background-relative detection immune to theme colors, dark modes, flat sets & translucent arrows
          if (st.fgFrac > 0.1 && st.std > 10) {
            if (st.fgP75Lum > 148 || st.fgBrightFrac > Math.max(0.06, st.fgDarkFrac * 1.15)) {
              color = 'w';
            } else if (st.fgDarkFrac > 0.08 || st.fgMedianLum < 120) {
              color = 'b';
            }
          }
        }

        if (!color) continue;

        const cls = classifyPieceType(rgba, gray, w, st, color === 'w', isHatched);
        let type = cls.best;
        if ((r === 0 || r === 7) && type === 'P') {
          type = cls.ranked.find((t) => t !== 'P') || 'R';
        }
        grid[r][c] = color === 'w' ? type : type.toLowerCase();
        candidates[r][c] = { color, cls };
      }
    }

    // Ensure each side has exactly one King (promote best if 0, demote extras if >1)
    for (const color of ['w', 'b']) {
      const kChar = color === 'w' ? 'K' : 'k';
      const kingSquares = [];
      let bestK = null;
      let bestKScore = -Infinity;
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          if (grid[r][c] === kChar) kingSquares.push([r, c]);
          const cand = candidates[r][c];
          if (cand && cand.color === color && cand.cls.scores.K > bestKScore) {
            bestKScore = cand.cls.scores.K;
            bestK = [r, c];
          }
        }
      }
      if (kingSquares.length === 0 && bestK) {
        grid[bestK[0]][bestK[1]] = kChar;
      } else if (kingSquares.length > 1) {
        kingSquares.sort(
          (a, b) => candidates[b[0]][b[1]].cls.scores.K - candidates[a[0]][a[1]].cls.scores.K
        );
        for (let i = 1; i < kingSquares.length; i++) {
          const [kr, kc] = kingSquares[i];
          const alt = candidates[kr][kc].cls.ranked.find((t) => t !== 'K') || 'Q';
          grid[kr][kc] = color === 'w' ? alt : alt.toLowerCase();
        }
      }
    }

    const isFlipped = detectFlippedOrientation(grid);
    if (isFlipped) {
      grid = flipGrid180(grid);
    }

    const placement = gridToFenPlacement(grid);
    const castling = inferCastling(grid);
    return {
      fen: placement + ' w ' + castling + ' - 0 1',
      orientation: isFlipped ? 'b' : 'w',
      mode: isHatched ? 'Printed / Hatched Diagram OCR' : 'Digital Board OCR',
      bounds,
    };
  }

  async function recognizeDataUrlLocal(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        resolve(recognizeFromImageData(imageData));
      };
      img.onerror = () => reject(new Error('Failed to decode cropped diagram image.'));
      img.src = dataUrl;
    });
  }

  function isValidFenPlacement(fenStr) {
    const parts = String(fenStr || '').trim().split(/\s+/);
    if (parts.length < 2) return false;
    const rows = parts[0].split('/');
    if (rows.length !== 8) return false;
    for (const row of rows) {
      let count = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) count += Number(ch);
        else if (/^[pnbrqkPNBRQK]$/.test(ch)) count += 1;
        else return false;
      }
      if (count !== 8) return false;
    }
    return parts[1] === 'w' || parts[1] === 'b';
  }

  async function recognizeDataUrlWithGemini(dataUrl, apiKey) {
    const base64 = dataUrl.split(',')[1] || '';
    const mimeMatch = dataUrl.match(/^data:([^;]+);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';

    const url =
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

    const body = {
      contents: [
        {
          parts: [
            {
              text:
                'Transcribe the chessboard diagram in this image into an exact standard White-perspective FEN string. ' +
                'First check board coordinates (a-h files along bottom/top, 1-8 ranks along left/right) and starting piece positions to determine perspective: ' +
                'if rank 1 / White pieces are at the bottom ("w" perspective), top-to-bottom is rank 8 to rank 1 and left-to-right is a to h; ' +
                'if rank 8 / Black pieces are at the bottom ("b" perspective, i.e., a1 is top-right and h8 is bottom-left), mentally rotate 180 degrees so the output FEN is ALWAYS standard rank 8 (top) to rank 1 (bottom), a-file to h-file. ' +
                'Use uppercase PNBRQK for white pieces and lowercase pnbrqk for black pieces. ' +
                'If there is an upward arrow or white turn indicator, side to move is "w"; if downward arrow or black dot/indicator, "b" (default "w"). ' +
                'Reply ONLY with JSON: {"fen":"<piece_placement> <w|b> <castling> - 0 1","orientation":"w"|"b"}',
            },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    };

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey.trim(),
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error('Gemini API error (' + res.status + '): ' + errText.slice(0, 140));
    }
    const json = await res.json();
    const rawText =
      (json.candidates &&
        json.candidates[0] &&
        json.candidates[0].content &&
        json.candidates[0].content.parts &&
        json.candidates[0].content.parts[0] &&
        json.candidates[0].content.parts[0].text) ||
      '';
    const cleaned = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!cleaned) {
      throw new Error('Vision model returned an empty response.');
    }
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (_) {
      throw new Error('Vision model returned malformed JSON.');
    }
    if (!parsed || typeof parsed.fen !== 'string' || !isValidFenPlacement(parsed.fen)) {
      throw new Error('Vision model did not return a valid FEN.');
    }
    return {
      fen: parsed.fen.trim(),
      orientation: parsed.orientation === 'b' ? 'b' : 'w',
      mode: 'Gemini Vision Diagram Scanner',
    };
  }

  root.GambitBoardOCR = {
    recognizeFromImageData,
    recognizeDataUrlLocal,
    recognizeDataUrlWithGemini,
    findBoardBounds,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = root.GambitBoardOCR;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
