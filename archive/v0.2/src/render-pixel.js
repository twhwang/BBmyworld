/**
 * 픽셀아트(도트) 쿼터뷰 렌더러 (보존 노선)
 * - 저해상도 내부 버퍼(1px = 4 CSS px)에 정수 픽셀 좌표로 그려
 *   imageSmoothingEnabled = false로 선명하게 확대한다.
 * - 수채화 화풍과 동일한 공간 기하(원경·열린 지면·햇빛 자리·원근 스케일)를 공유한다.
 */

import {
  PIECE_META,
  createRng,
  getHorizonY,
  getSunPatch,
} from './space.js';

const PIXEL_SIZE = 4;

// 2x2 Bayer 디더링 헬퍼
function bayer2(x, y) {
  return ((x & 1) * 2 + ((x ^ y) & 1)) / 4;
}

const PIXEL_SPARKS = (() => {
  const rng = createRng(314159);
  const arr = [];
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    arr.push({
      ang,
      dist: 14 + rng() * 16,
      color: i % 3 === 0 ? '#fff9d6' : i % 3 === 1 ? '#aef0f2' : '#ffd8c4',
    });
  }
  return arr;
})();

export function createPixelRenderer(mainCtx) {
  const buffer = document.createElement('canvas');
  const pctx = buffer.getContext('2d');
  pctx.imageSmoothingEnabled = false;

  // 배경 캐시(리사이즈 시에만 다시 그림)
  const bgCache = document.createElement('canvas');
  const bgCtx = bgCache.getContext('2d');
  bgCtx.imageSmoothingEnabled = false;
  let cachedPw = 0;
  let cachedPh = 0;

  function ensureSize(w, h) {
    const pw = Math.max(120, Math.ceil(w / PIXEL_SIZE));
    const ph = Math.max(80, Math.ceil(h / PIXEL_SIZE));
    if (buffer.width !== pw || buffer.height !== ph) {
      buffer.width = pw;
      buffer.height = ph;
      pctx.imageSmoothingEnabled = false;
    }
    if (cachedPw !== pw || cachedPh !== ph) {
      cachedPw = pw;
      cachedPh = ph;
      bgCache.width = pw;
      bgCache.height = ph;
      bgCtx.imageSmoothingEnabled = false;
      buildPixelBackground(pw, ph, w, h);
    }
    return { pw, ph };
  }

  function buildPixelBackground(pw, ph, cssW, cssH) {
    const horizonPy = Math.round(getHorizonY(cssH) / PIXEL_SIZE);
    const sun = getSunPatch(cssW, cssH);
    const sunCx = sun.cx / PIXEL_SIZE;
    const sunCy = sun.cy / PIXEL_SIZE;
    const sunRx = sun.rx / PIXEL_SIZE;
    const sunRy = sun.ry / PIXEL_SIZE;
    const rng = createRng(90210);

    // 1. 디더링 하늘
    const skyColors = ['#f6ebd6', '#ece9dd', '#dce4e2', '#d2dcd9'];
    for (let y = 0; y < horizonPy + 6; y++) {
      const t = y / Math.max(1, horizonPy);
      const scaled = t * (skyColors.length - 1);
      const idx = Math.min(skyColors.length - 2, Math.floor(scaled));
      const frac = scaled - idx;
      for (let x = 0; x < pw; x++) {
        bgCtx.fillStyle = frac > bayer2(x, y) ? skyColors[idx + 1] : skyColors[idx];
        bgCtx.fillRect(x, y, 1, 1);
      }
    }

    // 작은 픽셀 구름 2덩이
    const drawPixelCloud = (cx, cy, rw, rh) => {
      bgCtx.fillStyle = '#fdf9ee';
      for (let dy = -rh; dy <= rh; dy++) {
        for (let dx = -rw; dx <= rw; dx++) {
          const d = (dx * dx) / (rw * rw) + (dy * dy) / (rh * rh);
          if (d <= 0.85 || (d <= 1.05 && bayer2(cx + dx, cy + dy) < 0.5)) {
            bgCtx.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
          }
        }
      }
    };
    drawPixelCloud(pw * 0.24, horizonPy * 0.42, 18, 5);
    drawPixelCloud(pw * 0.72, horizonPy * 0.52, 22, 6);

    // 2. 원경의 부드러운 픽셀 능선 2겹
    for (let x = 0; x < pw; x++) {
      const hill1 =
        horizonPy -
        Math.round(Math.sin((x / pw) * Math.PI * 2.2 + 0.4) * 5 + 3);
      bgCtx.fillStyle = '#aebbb4';
      bgCtx.fillRect(x, hill1, 1, horizonPy + 8 - hill1);

      const hill2 =
        horizonPy +
        1 -
        Math.round(Math.sin((x / pw) * Math.PI * 3.1 + 1.8) * 3.5 + 1);
      bgCtx.fillStyle = '#b9b8a8';
      bgCtx.fillRect(x, hill2, 1, horizonPy + 8 - hill2);
    }

    // 3. 열린 지면 (원근 디더링 + 그늘 + 햇빛 자리)
    const groundColors = ['#dbd5c5', '#e4dccb', '#dfd5c2', '#d4c8b4'];
    const cosA = Math.cos(-sun.angle);
    const sinA = Math.sin(-sun.angle);

    for (let y = horizonPy + 2; y < ph; y++) {
      const curveOffset = Math.round(Math.pow((xNorm(pw * 0.5) - 0.5), 2) * 0);
      const t = (y - horizonPy) / Math.max(1, ph - horizonPy);
      const scaled = t * (groundColors.length - 1);
      const idx = Math.min(groundColors.length - 2, Math.floor(scaled));
      const frac = scaled - idx;

      for (let x = 0; x < pw; x++) {
        const edgeCurve = Math.round(Math.pow((x / pw - 0.5) * 2, 2) * 3);
        if (y < horizonPy + 2 + edgeCurve + curveOffset) continue;

        let col = frac > bayer2(x, y) ? groundColors[idx + 1] : groundColors[idx];

        // 우측 서늘한 그늘
        const shadeDist = Math.hypot((x - pw * 0.85) / (pw * 0.34), (y - ph * 0.66) / (ph * 0.42));
        if (shadeDist < 1.0 && 1 - shadeDist > bayer2(x, y) * 0.9) {
          col = shadeDist < 0.55 ? '#c6c6be' : '#d2cec2';
        }

        // 좌상단→중앙 햇빛 자리
        const dx = x - sunCx;
        const dy = y - sunCy;
        const lx = (dx * cosA - dy * sinA) / sunRx;
        const ly = (dx * sinA + dy * cosA) / sunRy;
        const sunD = Math.hypot(lx, ly);

        if (sunD < 0.72) {
          col = '#f9f1d6';
        } else if (sunD < 1.02) {
          const edgeT = (sunD - 0.72) / 0.3;
          if (edgeT < bayer2(x, y) + 0.15) {
            col = '#f3e9cc';
          }
        }

        bgCtx.fillStyle = col;
        bgCtx.fillRect(x, y, 1, 1);
      }
    }

    // 지면 위 아주 작은 픽셀 풀잎/돌알 점 힌트 (공간감·미니어처 밀도)
    for (let i = 0; i < 42; i++) {
      const gx = Math.floor(8 + rng() * (pw - 16));
      const gy = Math.floor(horizonPy + 8 + rng() * (ph - horizonPy - 16));
      bgCtx.fillStyle = rng() > 0.5 ? 'rgba(134, 124, 106, 0.35)' : 'rgba(255, 251, 238, 0.45)';
      bgCtx.fillRect(gx, gy, 1, 1);
      if (rng() > 0.65) {
        bgCtx.fillRect(gx + 1, gy, 1, 1);
      }
    }
  }

  function xNorm(v) {
    return v;
  }

  function fillPixelEllipse(cx, cy, rx, ry, color, ditherAlpha = 1) {
    const minX = Math.floor(cx - rx);
    const maxX = Math.ceil(cx + rx);
    const minY = Math.floor(cy - ry);
    const maxY = Math.ceil(cy + ry);
    pctx.fillStyle = color;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const nx = (x - cx) / Math.max(0.5, rx);
        const ny = (y - cy) / Math.max(0.5, ry);
        if (nx * nx + ny * ny <= 1) {
          if (ditherAlpha >= 1 || bayer2(x, y) < ditherAlpha) {
            pctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
  }

  function strokePixelEllipse(cx, cy, rx, ry, color) {
    const steps = Math.max(24, Math.round((rx + ry) * 4));
    pctx.fillStyle = color;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(a) * rx);
      const y = Math.round(cy + Math.sin(a) * ry);
      pctx.fillRect(x, y, 1, 1);
    }
  }

  function drawPixelPiece(piece, options) {
    const {
      isSelected,
      liftAmount,
      depthScale,
      sunlit,
      responsePulse,
      settleBounce,
    } = options;

    const meta = PIECE_META[piece.id];
    const px = Math.round(piece.x / PIXEL_SIZE);
    const py = Math.round((piece.y - liftAmount * 0.7) / PIXEL_SIZE);
    const elev = Math.max(1, Math.round((meta.elevationBase + liftAmount) / PIXEL_SIZE));
    const sx = depthScale * (1 + settleBounce * 0.06);
    const sy = depthScale * (1 - settleBounce * 0.05);

    // --- A. 간유리 전용 추가 반응 (선명한 픽셀 빛 파동 + 4방향 별 반짝임) ---
    if (piece.id === 'glass' && responsePulse > 0 && responsePulse < 1) {
      const easeOut = 1 - Math.pow(1 - responsePulse, 3);
      const fade = Math.sin(Math.PI * Math.pow(responsePulse, 0.72));
      const boost = 1 + sunlit * 0.6;

      const r1x = Math.round((15 + easeOut * 18) * sx * boost);
      const r1y = Math.round(r1x * 0.62);
      const r2x = Math.round((11 + easeOut * 25) * sx * boost);
      const r2y = Math.round(r2x * 0.62);

      pctx.save();
      pctx.globalAlpha = Math.min(1, fade * 0.9);
      strokePixelEllipse(px + elev, py + elev, r1x, r1y, '#fffbe0');
      pctx.globalAlpha = Math.min(1, fade * 0.75 * boost);
      strokePixelEllipse(px + elev, py + elev, r2x, r2y, '#88dce0');

      // 4방향 픽셀 별 반짝임(+)
      for (const sp of PIXEL_SPARKS) {
        const d = sp.dist * (0.45 + easeOut * 0.95) * sx * boost;
        const sxp = Math.round(px + Math.cos(sp.ang) * d);
        const syp = Math.round(py + Math.sin(sp.ang) * d * 0.62);
        pctx.globalAlpha = Math.min(1, fade * (0.75 + sunlit * 0.35));
        pctx.fillStyle = sp.color;
        pctx.fillRect(sxp, syp, 1, 1);
        if (fade > 0.45) {
          pctx.fillRect(sxp - 1, syp, 1, 1);
          pctx.fillRect(sxp + 1, syp, 1, 1);
          pctx.fillRect(sxp, syp - 1, 1, 1);
          pctx.fillRect(sxp, syp + 1, 1, 1);
        }
      }
      pctx.restore();
    }

    // --- B. 조각별 픽셀 스프라이트 렌더링 ---
    if (piece.id === 'linen') {
      const rw = Math.round(25 * sx);
      const rh = Math.round(11 * sy);
      // 디더링 그림자
      fillPixelEllipse(px + elev + 1, py + elev + 1, rw, rh, 'rgba(66, 52, 42, 0.36)', 0.65);

      // 테라코타 천 본체 (픽셀 윤곽 + 직조 도트)
      for (let dy = -rh; dy <= rh; dy++) {
        for (let dx = -rw; dx <= rw; dx++) {
          const edge = Math.abs(dx / rw) ** 3 + Math.abs(dy / rh) ** 3;
          if (edge > 1.05) continue;
          const isBorder = edge > 0.84;
          let col = '#d48d6d';
          if (isBorder) {
            col = '#8c533c';
          } else if (dy < -rh * 0.35) {
            col = sunlit > 0.3 ? '#eba988' : '#e09d7d';
          } else if (dy > rh * 0.42) {
            col = '#bd7558';
          } else if ((dx + dy) % 4 === 0) {
            col = '#de9a7b';
          }
          pctx.fillStyle = col;
          pctx.fillRect(px + dx, py + dy, 1, 1);
        }
      }
    } else if (piece.id === 'ceramic') {
      const rx = Math.round(12 * sx);
      const ry = Math.round(9 * sy);
      // 그림자
      fillPixelEllipse(px + elev + 2, py + elev + 2, rx, ry, 'rgba(54, 52, 54, 0.36)', 0.65);
      fillPixelEllipse(px + 1, py + 2, rx - 1, ry - 1, 'rgba(46, 42, 38, 0.25)', 0.8);

      // 무광 도자기 돌 본체
      for (let dy = -ry; dy <= ry; dy++) {
        for (let dx = -rx; dx <= rx; dx++) {
          const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
          if (d > 1) continue;
          let col = '#deddd3';
          if (d > 0.78) {
            col = '#6d6960';
          } else if (dx < -rx * 0.2 && dy < -ry * 0.15) {
            col = sunlit > 0.3 ? '#fffdf5' : '#f3f1e8';
          } else if (dx > rx * 0.25 || dy > ry * 0.35) {
            col = '#b9bbb0';
          }
          // 미세 반점
          if (! (d > 0.78) && ((dx * 7 + dy * 13) & 31) === 0) {
            col = '#8f897d';
          }
          pctx.fillStyle = col;
          pctx.fillRect(px + dx, py + dy, 1, 1);
        }
      }
      // 상단 하이라이트 도트
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(px - Math.round(rx * 0.4), py - Math.round(ry * 0.38), 2, 1);
    } else if (piece.id === 'glass') {
      const rx = Math.round(15 * sx);
      const ry = Math.round(9 * sy);

      // 청록빛 투과 그림자
      fillPixelEllipse(px + elev + 2, py + elev + 2, rx, ry, 'rgba(60, 126, 134, 0.38)', 0.65);
      // 햇빛 영역 안쪽이면 정적 상태에서도 그림자 중앙에 밝은 투과 픽셀 점
      if (sunlit > 0.2) {
        fillPixelEllipse(px + elev + 2, py + elev + 2, Math.max(3, Math.round(rx * 0.45)), Math.max(2, Math.round(ry * 0.42)), `rgba(255, 252, 224, ${0.48 * sunlit})`, 0.75);
      }

      // 반투명 간유리 본체 (아래 픽셀이 자연스럽게 비침!)
      for (let dy = -ry; dy <= ry; dy++) {
        for (let dx = -rx; dx <= rx; dx++) {
          const d = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
          if (d > 1) continue;
          if (d > 0.8) {
            pctx.fillStyle = dy < 0 ? 'rgba(245, 255, 255, 0.92)' : 'rgba(58, 118, 126, 0.82)';
          } else if (dx < -rx * 0.15 && dy < 0) {
            pctx.fillStyle = 'rgba(196, 242, 244, 0.66)';
          } else {
            pctx.fillStyle = 'rgba(112, 184, 192, 0.56)';
          }
          pctx.fillRect(px + dx, py + dy, 1, 1);
        }
      }
      // 반짝이는 유리 모서리 픽셀
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(px - Math.round(rx * 0.45), py - Math.round(ry * 0.42), 3, 1);
      pctx.fillRect(px - Math.round(rx * 0.52), py - Math.round(ry * 0.25), 1, 2);
    }

    // --- C. 선택 상태 점선 테두리 ---
    if (isSelected) {
      const rx = piece.id === 'linen' ? Math.round(28 * sx) : piece.id === 'glass' ? Math.round(18 * sx) : Math.round(15 * sx);
      const ry = piece.id === 'linen' ? Math.round(14 * sy) : Math.round(12 * sy);
      const steps = 28;
      pctx.fillStyle = '#3c6f74';
      for (let i = 0; i < steps; i += 2) {
        const a = (i / steps) * Math.PI * 2;
        pctx.fillRect(Math.round(px + Math.cos(a) * rx), Math.round(py + Math.sin(a) * ry), 1, 1);
      }
    }
  }

  function renderFrame(w, h, pieces, getPieceRenderOptions) {
    const { pw, ph } = ensureSize(w, h);
    pctx.clearRect(0, 0, pw, ph);
    pctx.drawImage(bgCache, 0, 0);

    for (const p of pieces) {
      if (!p.placed) continue;
      drawPixelPiece(p, getPieceRenderOptions(p));
    }

    // 메인 캔버스에 선명한 최근접 이웃(pixelated) 확대 출력
    mainCtx.save();
    mainCtx.imageSmoothingEnabled = false;
    mainCtx.drawImage(buffer, 0, 0, pw, ph, 0, 0, w, h);
    mainCtx.restore();
  }

  return {
    renderFrame,
  };
}
