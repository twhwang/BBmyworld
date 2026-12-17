/**
 * Prototype 0.8 — 「작은 분신과 내 자리」 픽셀 렌더러
 * - 방식 B(조종·표정 과장 없이 바깥을 바라보며 쉬는 담백한 작은 분신, 3가지 자세 + 느린 호흡)를 중심에 두고,
 * - 방식 C(선택적 짧은 종이쪽지 1장)를 얇게 결합해 흔적 없음/있음 상태를 자연스럽게 비교할 수 있게 한다.
 */

import {
  getNookLayout,
  getNookDepthScale,
} from './nook-space.js';

const PIXEL_SIZE = 4;

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const CLOUDS = [
  { u: 0.34, v: 0.16, rw: 24, rh: 5, speed: 0.0018 },
  { u: 0.66, v: 0.24, rw: 30, rh: 6, speed: 0.0012 },
  { u: 0.90, v: 0.15, rw: 18, rh: 4, speed: 0.0022 },
];

const DISTANT_LIGHTS = [
  { u: 0.42, v: 0.525, phase: 0.4 },
  { u: 0.44, v: 0.532, phase: 2.1 },
  { u: 0.70, v: 0.515, phase: 1.3 },
  { u: 0.78, v: 0.528, phase: 3.7 },
];

const DUST_MOTES = (() => {
  const rng = createRng(20261216);
  const arr = [];
  for (let i = 0; i < 10; i++) {
    arr.push({
      u: rng(),
      v: rng(),
      phase: rng() * Math.PI * 2,
      speed: 0.24 + rng() * 0.28,
      bright: rng() > 0.4,
    });
  }
  return arr;
})();

const SKY_STARS = (() => {
  const rng = createRng(99104);
  const arr = [];
  for (let i = 0; i < 28; i++) {
    arr.push({
      u: 0.22 + rng() * 0.74,
      v: 0.03 + rng() * 0.34,
      phase: rng() * Math.PI * 2,
      duskVisible: i < 10 && rng() > 0.25,
    });
  }
  return arr;
})();

const TIME_THEMES = {
  day: {
    skyPalette: [
      [112, 156, 194],
      [146, 184, 210],
      [182, 208, 218],
      [218, 226, 216],
      [242, 232, 206],
    ],
    cloudColor: 'rgba(255, 253, 246, 0.58)',
    hillFar: '#8ca3b0',
    hillNear: '#6d8592',
    distantLightAlpha: 0,
    wallWoodA: [110, 88, 72],
    wallWoodB: [98, 78, 64],
    wallSeam: '#524136',
    postBase: '#644e3f',
    postHighlight: '#866b56',
    eaveBase: '#584538',
    eaveUnderside: '#45362c',
    ledgeBase: [142, 126, 110],
    ledgeShadeDelta: [24, 20, 16],
    ledgeFrontLip: '#8f7965',
    ledgeFrontLipTop: '#b8a088',
    sunAdd: [74, 66, 44],
    sunStrength: 1.05,
    pondTop: [96, 144, 168],
    pondDrop: [20, 26, 22],
    pondRimBase: 100,
    leafDark: '#30473d',
    leafMid: '#486653',
    lanternGlowScale: 0.55,
    starAlpha: 0,
    moonAlpha: 0,
    dustAlpha: 0.38,
    cloakLight: '#efe3cf',
    cloakMid: '#d7c3a8',
    cloakShade: '#a68c72',
    cloakOutline: '#493c34',
    hairDark: '#7a5d47',
    earInner: '#d49a8e',
    eyeColor: '#2e2520',
  },
  dusk: {
    skyPalette: [
      [34, 30, 48],
      [54, 44, 68],
      [88, 64, 82],
      [138, 90, 94],
      [194, 136, 110],
    ],
    cloudColor: 'rgba(232, 174, 152, 0.32)',
    hillFar: '#3e364e',
    hillNear: '#2b2638',
    distantLightAlpha: 0.55,
    wallWoodA: [64, 49, 46],
    wallWoodB: [56, 43, 41],
    wallSeam: '#2b2020',
    postBase: '#3d2e2d',
    postHighlight: '#584440',
    eaveBase: '#332728',
    eaveUnderside: '#241b1e',
    ledgeBase: [90, 77, 74],
    ledgeShadeDelta: [22, 19, 15],
    ledgeFrontLip: '#5a4b4a',
    ledgeFrontLipTop: '#7a6662',
    sunAdd: [78, 60, 36],
    sunStrength: 0.85,
    pondTop: [46, 70, 90],
    pondDrop: [14, 18, 18],
    pondRimBase: 60,
    leafDark: '#1e2528',
    leafMid: '#2e3c38',
    lanternGlowScale: 1.0,
    starAlpha: 0.65,
    moonAlpha: 0,
    dustAlpha: 0.3,
    cloakLight: '#e4d4be',
    cloakMid: '#c2ab92',
    cloakShade: '#8c7464',
    cloakOutline: '#382d2d',
    hairDark: '#695044',
    earInner: '#c4867e',
    eyeColor: '#261e20',
  },
  night: {
    skyPalette: [
      [13, 16, 28],
      [18, 22, 38],
      [25, 30, 52],
      [32, 40, 66],
      [42, 52, 78],
    ],
    cloudColor: 'rgba(84, 98, 132, 0.24)',
    hillFar: '#1e243a',
    hillNear: '#151a2c',
    distantLightAlpha: 0.85,
    wallWoodA: [38, 34, 42],
    wallWoodB: [33, 29, 37],
    wallSeam: '#1a1720',
    postBase: '#25212b',
    postHighlight: '#383240',
    eaveBase: '#1d1a24',
    eaveUnderside: '#14121b',
    ledgeBase: [56, 54, 64],
    ledgeShadeDelta: [14, 14, 12],
    ledgeFrontLip: '#343542',
    ledgeFrontLipTop: '#474859',
    sunAdd: [14, 18, 28],
    sunStrength: 0.0,
    pondTop: [24, 38, 56],
    pondDrop: [8, 12, 14],
    pondRimBase: 38,
    leafDark: '#11161e',
    leafMid: '#1a252c',
    lanternGlowScale: 1.38,
    starAlpha: 0.92,
    moonAlpha: 1,
    dustAlpha: 0.12,
    cloakLight: '#cbbda8',
    cloakMid: '#9a8b7d',
    cloakShade: '#695e5c',
    cloakOutline: '#221d26',
    hairDark: '#4f4240',
    earInner: '#9e6d6c',
    eyeColor: '#1a1620',
  },
};

function lerpColor(a, b, t) {
  const c = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * c)},${Math.round(a[1] + (b[1] - a[1]) * c)},${Math.round(a[2] + (b[2] - a[2]) * c)})`;
}

export function createNookRenderer(mainCtx) {
  const buffer = document.createElement('canvas');
  const pctx = buffer.getContext('2d');
  pctx.imageSmoothingEnabled = false;

  const skyCache = document.createElement('canvas');
  const skyCtx = skyCache.getContext('2d');
  skyCtx.imageSmoothingEnabled = false;

  const nookCache = document.createElement('canvas');
  const nookCtx = nookCache.getContext('2d');
  nookCtx.imageSmoothingEnabled = false;

  let cachedPw = 0;
  let cachedPh = 0;
  let cachedPeriod = '';

  function ensureSize(w, h, period) {
    const pw = Math.max(160, Math.ceil(w / PIXEL_SIZE));
    const ph = Math.max(100, Math.ceil(h / PIXEL_SIZE));
    if (buffer.width !== pw || buffer.height !== ph) {
      buffer.width = pw;
      buffer.height = ph;
      pctx.imageSmoothingEnabled = false;
    }
    if (cachedPw !== pw || cachedPh !== ph || cachedPeriod !== period) {
      cachedPw = pw;
      cachedPh = ph;
      cachedPeriod = period;
      skyCache.width = pw;
      skyCache.height = ph;
      skyCtx.imageSmoothingEnabled = false;
      nookCache.width = pw;
      nookCache.height = ph;
      nookCtx.imageSmoothingEnabled = false;
      buildStaticLayers(pw, ph, w, h, period);
    }
    return { pw, ph };
  }

  function buildStaticLayers(pw, ph, cssW, cssH, period) {
    const theme = TIME_THEMES[period] || TIME_THEMES.dusk;
    const layout = getNookLayout(cssW, cssH);
    const wallPx = Math.round(layout.wallRightX / PIXEL_SIZE);
    const eavePy = Math.round(layout.eaveHeight / PIXEL_SIZE);
    const ledgeTopPy = Math.round(layout.ledgeTopY / PIXEL_SIZE);
    const sunCx = layout.sunSpot.cx / PIXEL_SIZE;
    const sunCy = layout.sunSpot.cy / PIXEL_SIZE;
    const sunRx = layout.sunSpot.rx / PIXEL_SIZE;
    const sunRy = layout.sunSpot.ry / PIXEL_SIZE;
    const pondCx = layout.pond.cx / PIXEL_SIZE;
    const pondCy = layout.pond.cy / PIXEL_SIZE;
    const pondRx = layout.pond.rx / PIXEL_SIZE;
    const pondRy = layout.pond.ry / PIXEL_SIZE;

    // 1. 하늘 + 원경 능선
    const skyPalette = theme.skyPalette;
    for (let y = 0; y < ledgeTopPy + 6; y++) {
      for (let x = 0; x < pw; x++) {
        const rawT = (y / Math.max(1, ledgeTopPy)) * 0.8 + (x / pw) * 0.16;
        const t = Math.round(Math.max(0, Math.min(1, rawT)) * 18) / 18;
        const scaled = t * (skyPalette.length - 1);
        const idx = Math.min(skyPalette.length - 2, Math.floor(scaled));
        const frac = scaled - idx;
        skyCtx.fillStyle = lerpColor(skyPalette[idx], skyPalette[idx + 1], frac);
        skyCtx.fillRect(x, y, 1, 1);
      }
    }

    if (theme.moonAlpha > 0) {
      const mx = Math.round(pw * 0.72);
      const my = Math.round(ph * 0.17);
      for (let dy = -6; dy <= 6; dy++) {
        for (let dx = -6; dx <= 6; dx++) {
          const inMoon = dx * dx + dy * dy <= 30;
          const inCut = (dx - 2.6) * (dx - 2.6) + (dy + 1.4) * (dy + 1.4) <= 24;
          if (inMoon && !inCut) {
            skyCtx.fillStyle = '#f2ecd4';
            skyCtx.fillRect(mx + dx, my + dy, 1, 1);
          }
        }
      }
    }

    const horizonBase = Math.round(ledgeTopPy - 12);
    for (let x = 0; x < pw; x++) {
      const hillFar =
        horizonBase -
        Math.round(Math.sin((x / pw) * Math.PI * 1.9 + 0.6) * 9 + Math.cos((x / pw) * 4.5) * 3 + 4);
      skyCtx.fillStyle = theme.hillFar;
      skyCtx.fillRect(x, hillFar, 1, ledgeTopPy + 6 - hillFar);

      const hillNear =
        horizonBase +
        6 -
        Math.round(Math.sin((x / pw) * Math.PI * 2.7 + 2.1) * 6 + Math.sin(x * 0.08) * 1.4);
      skyCtx.fillStyle = theme.hillNear;
      skyCtx.fillRect(x, hillNear, 1, ledgeTopPy + 6 - hillNear);
    }

    // 2. 좌측 나무 벽면·처마 + 하단 앞쪽 턱 + 우측 물자리
    nookCtx.clearRect(0, 0, pw, ph);

    nookCtx.fillStyle = theme.ledgeFrontLipTop;
    nookCtx.fillRect(wallPx - 4, ledgeTopPy - 2, pw - (wallPx - 4), 2);
    nookCtx.fillStyle = theme.ledgeFrontLip;
    nookCtx.fillRect(wallPx - 4, ledgeTopPy, pw - (wallPx - 4), 3);

    for (let y = ledgeTopPy + 2; y < ph; y++) {
      const depthT = (y - ledgeTopPy) / Math.max(1, ph - ledgeTopPy);
      const plankRow = Math.floor((y - ledgeTopPy) / 11);
      const subtleSeamY = Math.floor(y - ledgeTopPy) % 11 === 0;
      const wallEdgeAtY = Math.round(wallPx - depthT * (pw * 0.045));

      for (let x = Math.max(0, wallEdgeAtY - 12); x < pw; x++) {
        const subtleSeamX = Math.floor(x + plankRow * 23) % 36 === 0;

        const cornerShade = Math.max(0, 1 - (x - wallEdgeAtY) / (pw * 0.24)) * 0.65 + depthT * 0.2;
        const baseRgb = [
          Math.round(theme.ledgeBase[0] - cornerShade * theme.ledgeShadeDelta[0]),
          Math.round(theme.ledgeBase[1] - cornerShade * theme.ledgeShadeDelta[1]),
          Math.round(theme.ledgeBase[2] - cornerShade * theme.ledgeShadeDelta[2]),
        ];

        const sunD = Math.hypot((x - sunCx) / sunRx, (y - sunCy) / sunRy);
        const sunT = sunD >= 1.15 ? 0 : sunD <= 0.18 ? 1 : 1 - (sunD - 0.18) / 0.97;
        const sunQ = sunT * sunT * (3 - 2 * sunT);

        let r = Math.round(baseRgb[0] + sunQ * theme.sunAdd[0]);
        let g = Math.round(baseRgb[1] + sunQ * theme.sunAdd[1]);
        let b = Math.round(baseRgb[2] + sunQ * theme.sunAdd[2]);

        if (subtleSeamY || subtleSeamX) {
          r -= 6;
          g -= 5;
          b -= 5;
        }

        const pondD = Math.hypot((x - pondCx) / pondRx, (y - pondCy) / pondRy);
        if (pondD <= 1.07) {
          if (pondD > 0.93) {
            const rimLight = y > pondCy ? 12 : -14;
            r = Math.max(16, Math.min(240, theme.pondRimBase + rimLight));
            g = Math.max(16, Math.min(240, theme.pondRimBase - 2 + rimLight));
            b = Math.max(16, Math.min(240, theme.pondRimBase + 4 + rimLight));
          } else {
            const wt = (y - (pondCy - pondRy)) / Math.max(1, pondRy * 2);
            r = Math.round(theme.pondTop[0] - wt * theme.pondDrop[0]);
            g = Math.round(theme.pondTop[1] - wt * theme.pondDrop[1]);
            b = Math.round(theme.pondTop[2] - wt * theme.pondDrop[2]);
          }
        }

        nookCtx.fillStyle = `rgb(${Math.max(0, Math.min(255, r))},${Math.max(0, Math.min(255, g))},${Math.max(0, Math.min(255, b))})`;
        nookCtx.fillRect(x, y, 1, 1);
      }
    }

    // 좌측 나무 벽면 & 기둥
    for (let y = 0; y < ph; y++) {
      const depthT = y > ledgeTopPy ? (y - ledgeTopPy) / Math.max(1, ph - ledgeTopPy) : 0;
      const rightEdge = Math.round(wallPx - depthT * (pw * 0.045));
      for (let x = 0; x < rightEdge; x++) {
        const plankIdx = Math.floor(x / 8);
        const isSeam = x % 8 === 0;
        const isGrain = ((x * 3 + y * 5) % 29 === 0) && !isSeam;

        if (x >= rightEdge - 5) {
          nookCtx.fillStyle = x === rightEdge - 1 ? theme.postHighlight : theme.postBase;
        } else if (isSeam) {
          nookCtx.fillStyle = theme.wallSeam;
        } else {
          const base = (plankIdx & 1) === 0 ? theme.wallWoodA : theme.wallWoodB;
          const delta = isGrain ? -6 : 0;
          nookCtx.fillStyle = `rgb(${base[0] + delta},${base[1] + delta},${base[2] + delta})`;
        }
        nookCtx.fillRect(x, y, 1, 1);
      }
    }

    // 좌측 상단 처마
    const eaveSpan = Math.round(pw * 0.44);
    for (let x = 0; x < eaveSpan; x++) {
      const t = x / eaveSpan;
      const hHere = Math.max(2, Math.round(eavePy * (1 - t * 0.78)));
      nookCtx.fillStyle = theme.eaveBase;
      nookCtx.fillRect(x, 0, 1, hHere);
      nookCtx.fillStyle = theme.eaveUnderside;
      nookCtx.fillRect(x, hHere, 1, 2);
    }
  }

  function fillPixelEllipse(cx, cy, rx, ry, color) {
    const minX = Math.floor(cx - rx);
    const maxX = Math.ceil(cx + rx);
    const minY = Math.floor(cy - ry);
    const maxY = Math.ceil(cy + ry);
    pctx.fillStyle = color;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const nx = (x - cx) / Math.max(0.5, rx);
        const ny = (y - cy) / Math.max(0.5, ry);
        if (nx * nx + ny * ny <= 1) pctx.fillRect(x, y, 1, 1);
      }
    }
  }

  function strokePixelEllipse(cx, cy, rx, ry, color) {
    const steps = Math.max(24, Math.round((rx + ry) * 4));
    pctx.fillStyle = color;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      pctx.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(cy + Math.sin(a) * ry), 1, 1);
    }
  }

  // --- 꼬마 등불 (3단계 밝기) ---
  function drawLantern(px, py, scale, lanternLevel, timeSec, alive, liftPx) {
    const drawY = py - liftPx;
    fillPixelEllipse(px + 1, py + 2, Math.round(6.5 * scale), Math.round(3 * scale), 'rgba(14, 10, 20, 0.48)');

    const pulse = alive ? Math.sin(timeSec * 3.0) * 0.5 + 0.5 : 0.5;
    const w = Math.round(9 * scale);
    const h = Math.round(12 * scale);
    const left = px - Math.floor(w / 2);
    const top = drawY - h;

    pctx.fillStyle = '#3c3136';
    pctx.fillRect(px - 2, top - 2, 5, 1);
    pctx.fillRect(px - 2, top - 1, 1, 1);
    pctx.fillRect(px + 2, top - 1, 1, 1);

    pctx.fillStyle = '#624a3e';
    pctx.fillRect(left + 1, top, w - 2, 2);
    pctx.fillStyle = '#b68c62';
    pctx.fillRect(left + 2, top, w - 4, 1);

    pctx.fillStyle = '#332a30';
    pctx.fillRect(left, top + 2, w, h - 4);

    if (lanternLevel === 2) {
      pctx.fillStyle = '#f0a248';
      pctx.fillRect(left + 1, top + 3, w - 2, h - 6);
      pctx.fillStyle = '#ffe28a';
      pctx.fillRect(left + 2, top + 4, w - 4, h - 8);
      pctx.fillStyle = '#ffffff';
      const flameY = top + Math.floor(h * 0.42) - (pulse > 0.65 ? 1 : 0);
      pctx.fillRect(px - 1, flameY, 2, 3);
    } else if (lanternLevel === 1) {
      pctx.fillStyle = '#80523c';
      pctx.fillRect(left + 1, top + 3, w - 2, h - 6);
      pctx.fillStyle = '#d48746';
      pctx.fillRect(left + 2, top + 5, w - 4, h - 9);
      pctx.fillStyle = '#ffdf96';
      const emberY = top + Math.floor(h * 0.52) - (pulse > 0.72 ? 1 : 0);
      pctx.fillRect(px - 1, emberY, 2, 2);
    } else {
      pctx.fillStyle = '#4e5866';
      pctx.fillRect(left + 1, top + 3, w - 2, h - 6);
      pctx.fillStyle = '#8fa4b8';
      pctx.fillRect(left + 2, top + 4, 1, h - 8);
    }

    pctx.fillStyle = '#483732';
    pctx.fillRect(left, drawY - 2, w, 2);
    pctx.fillStyle = '#a47e58';
    pctx.fillRect(left + 1, drawY - 2, w - 2, 1);
  }

  /**
   * ★ 자기 리듬으로 살아가는 작은 고양이 (퍼펫 조작 없음) ★
   * - 상태: 'sit'(앉기) | 'walk'(느긋하게 걷기) | 'loaf'(식빵 굽기) | 'nap'(동그랗게 낮잠)
   * - 좌/우 방향(facing: 1 오른쪽 / -1 왼쪽), 걷기 다리 프레임, 꼬리 살랑임, 귀 쫑긋, 눈 깜빡임.
   */
  function drawSmallFigure(px, py, scale, posture, theme, timeSec, alive, lanternWarmth, catState, liftPx) {
    const breath = alive ? (Math.sin(timeSec * 1.4) > 0.35 ? 1 : 0) : 0;
    const earTwitch = alive && catState.earTwitch > 0 ? 1 : 0;
    const isBlinking = alive && catState.blink > 0;
    const facing = catState.facing || 1; // 1 = 오른쪽, -1 = 왼쪽
    const lookDir = catState.lookDir || 'out';
    const drawY = py - liftPx;
    const warmRim = lanternWarmth > 0.2 ? `rgba(255, 224, 154, ${Math.min(0.86, lanternWarmth * 0.86)})` : null;

    // 1) 'walk': 느긋하게 걸어가는 고양이 (좌/우 방향 반영)
    if (posture === 'walk') {
      fillPixelEllipse(px, py + 2, Math.round(10 * scale), Math.round(3.5 * scale), 'rgba(14, 10, 20, 0.44)');
      const walkCycle = alive ? Math.sin(timeSec * 8.5) : 0;
      const stepA = Math.round(walkCycle * 2);
      const stepB = -stepA;
      const bob = Math.abs(stepA) > 1 ? -1 : 0;

      // 뒤로 살짝 치켜든 살랑이는 꼬리
      const tailX = px - facing * 8;
      const tailWag = Math.round(Math.sin(timeSec * 4.5) * 1.2);
      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(tailX - 1, drawY - 10 + bob, 3, 5);
      pctx.fillRect(tailX - facing * 2 + tailWag, drawY - 13 + bob, 3, 4);
      pctx.fillStyle = theme.cloakMid;
      pctx.fillRect(tailX, drawY - 9 + bob, 1, 4);
      pctx.fillRect(tailX - facing * 1 + tailWag, drawY - 12 + bob, 1, 3);

      // 걷는 네 다리
      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(px - 5 + stepA, drawY - 4, 2, 5);
      pctx.fillRect(px - 2 + stepB, drawY - 4, 2, 5);
      pctx.fillRect(px + 2 + stepB, drawY - 4, 2, 5);
      pctx.fillRect(px + 5 + stepA, drawY - 4, 2, 5);
      pctx.fillStyle = theme.cloakLight;
      pctx.fillRect(px - 5 + stepA, drawY - 3, 1, 3);
      pctx.fillRect(px + 5 + stepA, drawY - 3, 1, 3);

      // 날씬하고 유연한 몸통
      fillPixelEllipse(px, drawY - 7 + bob, 8.2, 4.2, theme.cloakOutline);
      fillPixelEllipse(px, drawY - 7 + bob, 7.0, 3.2, theme.cloakMid);
      fillPixelEllipse(px + facing * 1, drawY - 8 + bob, 4.8, 2.0, theme.cloakLight);
      pctx.fillStyle = theme.hairDark;
      pctx.fillRect(px - 2, drawY - 10 + bob, 2, 2);
      pctx.fillRect(px + 1, drawY - 10 + bob, 2, 2);

      // 진행 방향을 바라보는 머리 + 귀
      const hx = px + facing * 7;
      const hy = drawY - 11 + bob;
      fillPixelEllipse(hx, hy, 4.8, 4.0, theme.cloakOutline);
      fillPixelEllipse(hx, hy, 3.8, 3.0, theme.cloakLight);
      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(hx - 3, hy - 6, 2, 3);
      pctx.fillRect(hx + 1, hy - 6, 2, 3);
      pctx.fillStyle = theme.earInner;
      pctx.fillRect(hx + facing * 1, hy - 5, 1, 1);
      // 눈
      pctx.fillStyle = theme.eyeColor;
      pctx.fillRect(hx + facing * 2, hy - 1, 1, 2);

      if (warmRim) {
        pctx.fillStyle = warmRim;
        pctx.fillRect(px - 5, drawY - 11 + bob, 9, 1);
      }
      return;
    }

    // 2) 'nap': 동그랗게 말려 낮잠 자는 고양이
    if (posture === 'nap') {
      fillPixelEllipse(px, py + 2, Math.round(11.5 * scale), Math.round(4 * scale), 'rgba(14, 10, 20, 0.45)');

      fillPixelEllipse(px, drawY - 4 - breath * 0.4, 10.2, 5.2, theme.cloakOutline);
      fillPixelEllipse(px, drawY - 4 - breath * 0.4, 9.0, 4.2, theme.cloakMid);
      fillPixelEllipse(px - 2, drawY - 5 - breath * 0.4, 5.8, 2.8, theme.cloakLight);
      pctx.fillStyle = theme.hairDark;
      pctx.fillRect(px - 2, drawY - 7 - breath, 2, 2);
      pctx.fillRect(px + 2, drawY - 6 - breath, 2, 2);

      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(px + 2, drawY - 1, 6, 3);
      pctx.fillStyle = theme.cloakShade;
      pctx.fillRect(px + 3, drawY - 1, 4, 2);
      const tipWag = alive ? Math.round(Math.sin(timeSec * 1.1) * 0.6) : 0;
      pctx.fillStyle = theme.cloakLight;
      pctx.fillRect(px + 7 + tipWag, drawY - 1, 2, 1);

      const hx = px - 5;
      const hy = drawY - 3;
      fillPixelEllipse(hx, hy, 4.6, 3.8, theme.cloakOutline);
      fillPixelEllipse(hx, hy, 3.6, 2.8, theme.cloakLight);
      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(hx - 3, hy - 5 + earTwitch, 2, 3);
      pctx.fillRect(hx + 1, hy - 5, 2, 3);
      pctx.fillStyle = theme.earInner;
      pctx.fillRect(hx - 2, hy - 3 + earTwitch, 1, 1);
      pctx.fillStyle = theme.eyeColor;
      pctx.fillRect(hx - 2, hy, 2, 1);
      pctx.fillRect(hx + 1, hy, 2, 1);

      if (warmRim) {
        pctx.fillStyle = warmRim;
        pctx.fillRect(px - 5, drawY - 8 - breath, 8, 1);
      }
      return;
    }

    // 3) 'loaf': 웅크려 쉬는 고양이 (좀 더 날렵한 비율)
    if (posture === 'loaf') {
      fillPixelEllipse(px, py + 2, Math.round(11 * scale), Math.round(4 * scale), 'rgba(14, 10, 20, 0.46)');

      const tailWag = alive ? Math.round(Math.sin(timeSec * 1.7) * 1.0) : 0;
      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(px + 7, drawY - 3, 5, 3);
      pctx.fillStyle = theme.cloakShade;
      pctx.fillRect(px + 8, drawY - 2, 3, 2);
      pctx.fillStyle = theme.cloakLight;
      pctx.fillRect(px + 10, drawY - 3 + tailWag, 2, 2);

      fillPixelEllipse(px + 1, drawY - 5 - breath * 0.4, 9.2, 5.2, theme.cloakOutline);
      fillPixelEllipse(px + 1, drawY - 5 - breath * 0.4, 8.0, 4.2, theme.cloakMid);
      fillPixelEllipse(px - 1, drawY - 6 - breath * 0.4, 5.5, 3.0, theme.cloakLight);
      pctx.fillStyle = theme.hairDark;
      pctx.fillRect(px + 1, drawY - 9 - breath, 2, 2);
      pctx.fillRect(px + 4, drawY - 8 - breath, 2, 2);

      const lookShift = lookDir === 'left' ? -1 : lookDir === 'right' ? 1 : 0;
      const lookY = lookDir === 'down' ? 1 : 0;
      const hx = px - 5 + lookShift;
      const hy = drawY - 9 - breath + lookY;
      fillPixelEllipse(hx, hy, 4.8, 4.2, theme.cloakOutline);
      fillPixelEllipse(hx, hy, 3.8, 3.2, theme.cloakLight);
      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(hx - 3, hy - 6 + earTwitch, 2, 4);
      pctx.fillRect(hx + 1, hy - 6, 2, 4);
      pctx.fillStyle = theme.earInner;
      pctx.fillRect(hx - 2, hy - 4 + earTwitch, 1, 1);
      pctx.fillRect(hx + 1, hy - 4, 1, 1);

      pctx.fillStyle = theme.eyeColor;
      pctx.fillRect(hx - 2 + lookShift, hy - 1 + lookY, 2, 1);
      pctx.fillRect(hx + 1 + lookShift, hy - 1 + lookY, 2, 1);

      if (warmRim) {
        pctx.fillStyle = warmRim;
        pctx.fillRect(hx - 4, hy - 2, 1, 4);
        pctx.fillRect(px - 3, drawY - 10 - breath, 7, 1);
      }
      return;
    }

    // 4) 'sit': 단정하고 날씬하게 앉아 꼬리를 살랑이는 고양이 (물가 앞발 톡 포함)
    fillPixelEllipse(px, py + 2, Math.round(9 * scale), Math.round(3.6 * scale), 'rgba(14, 10, 20, 0.46)');

    const sway = alive ? Math.sin(timeSec * 2.0) : 0;
    const pawOut = alive && catState.pawTap > 0;
    const tailDir = -facing; // 바라보는 반대편에 꼬리
    const tailPts = [
      [px + tailDir * 5, drawY - 2],
      [px + tailDir * 8, drawY - 3],
      [px + tailDir * 11 + Math.round(sway * 1.1), drawY - 6],
      [px + tailDir * 12 + Math.round(sway * 2.0), drawY - 9],
      [px + tailDir * 11 + Math.round(sway * 2.5), drawY - 12],
    ];
    for (let i = 0; i < tailPts.length; i++) {
      const [tx, ty] = tailPts[i];
      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(tx - 1, ty - 1, 3, 3);
    }
    for (let i = 0; i < tailPts.length; i++) {
      const [tx, ty] = tailPts[i];
      pctx.fillStyle = i === tailPts.length - 1 ? theme.cloakLight : theme.cloakMid;
      pctx.fillRect(tx, ty, 2, 2);
    }

    // 날씬하게 앉은 몸통
    fillPixelEllipse(px, drawY - 7 - breath * 0.4, 6.6, 7.6, theme.cloakOutline);
    fillPixelEllipse(px, drawY - 7 - breath * 0.4, 5.5, 6.5, theme.cloakMid);
    fillPixelEllipse(px + facing * 1, drawY - 6 - breath * 0.4, 3.2, 4.8, theme.cloakLight);
    pctx.fillStyle = theme.hairDark;
    pctx.fillRect(px - facing * 2, drawY - 10 - breath, 2, 1);
    pctx.fillRect(px - facing * 2, drawY - 7 - breath, 2, 1);

    // 앞발 (물가에서 앞발을 슬쩍 뻗어 수면을 톡 건드리는 반응!)
    pctx.fillStyle = theme.cloakOutline;
    pctx.fillRect(px - 4, drawY - 1, 3, 2);
    pctx.fillRect(px, drawY - 1, 3, 2);
    pctx.fillStyle = theme.cloakLight;
    pctx.fillRect(px - 3, drawY - 1, 2, 1);
    pctx.fillRect(px + 1, drawY - 1, 2, 1);

    if (pawOut) {
      const extX = px + facing * 6;
      pctx.fillStyle = theme.cloakOutline;
      pctx.fillRect(extX - 1, drawY - 2, 5, 3);
      pctx.fillStyle = theme.cloakLight;
      pctx.fillRect(extX, drawY - 1, 3, 1);
    }

    const lookShift = lookDir === 'left' ? -1 : lookDir === 'right' ? 1 : facing * 0.5;
    const lookY = lookDir === 'down' ? 1 : lookDir === 'up' ? -1 : 0;
    const hx = Math.round(px + lookShift);
    const hy = drawY - 15 - breath + lookY;

    fillPixelEllipse(hx, hy, 5.0, 4.4, theme.cloakOutline);
    fillPixelEllipse(hx, hy, 4.0, 3.4, theme.cloakLight);
    pctx.fillStyle = theme.hairDark;
    pctx.fillRect(hx - 1, hy - 3, 2, 1);

    pctx.fillStyle = theme.cloakOutline;
    pctx.fillRect(hx - 4, hy - 7 + earTwitch, 2, 4);
    pctx.fillRect(hx + 2, hy - 7, 2, 4);
    pctx.fillStyle = theme.cloakMid;
    pctx.fillRect(hx - 3, hy - 6 + earTwitch, 1, 3);
    pctx.fillRect(hx + 2, hy - 6, 1, 3);
    pctx.fillStyle = theme.earInner;
    pctx.fillRect(hx - 3, hy - 5 + earTwitch, 1, 1);
    pctx.fillRect(hx + 2, hy - 5, 1, 1);

    pctx.fillStyle = theme.eyeColor;
    if (isBlinking) {
      pctx.fillRect(hx - 3, hy, 2, 1);
      pctx.fillRect(hx + 1, hy, 2, 1);
    } else {
      const eyeOffset = lookDir === 'left' ? -1 : lookDir === 'right' ? 1 : 0;
      pctx.fillRect(hx - 2 + eyeOffset, hy - 1 + lookY, 1, 2);
      pctx.fillRect(hx + 1 + eyeOffset, hy - 1 + lookY, 1, 2);
      pctx.fillStyle = theme.earInner;
      pctx.fillRect(hx + eyeOffset, hy + 1 + lookY, 1, 1);
    }

    if (warmRim) {
      pctx.fillStyle = warmRim;
      pctx.fillRect(px - 6, drawY - 11 - breath, 1, 6);
      pctx.fillRect(hx - 4, hy - 2, 1, 3);
    }
  }

  /**
   * ★ 작은 일지 수첩 (원하는 위치로 옮기고, 누르면 날짜별 일지가 열리는 수첩) ★
   */
  function drawPaperNote(px, py, hovered, lanternWarmth, hasEntries, liftPx) {
    const drawY = py - liftPx;
    // 접지 그림자
    pctx.fillStyle = 'rgba(14, 10, 20, 0.45)';
    pctx.fillRect(px - 6, py + 2, 14, 2);

    // 따뜻한 가죽/천 표지 (기록이 있으면 살짝 더 도톰하고 따뜻한 책갈피 리본 표시)
    const coverMain = hovered ? '#a66248' : lanternWarmth > 0.25 ? '#965842' : '#7b4a3c';
    const coverSpine = '#4e2e28';
    const pageEdge = '#ebe0cc';

    // 표지 외곽
    pctx.fillStyle = '#2d1e1e';
    pctx.fillRect(px - 7, drawY - 6, 14, 9);

    // 표지 본체
    pctx.fillStyle = coverMain;
    pctx.fillRect(px - 6, drawY - 5, 12, 7);

    // 책등(좌측)
    pctx.fillStyle = coverSpine;
    pctx.fillRect(px - 6, drawY - 5, 2, 7);

    // 하단 종이 면(페이지 두께)
    pctx.fillStyle = pageEdge;
    pctx.fillRect(px - 4, drawY + 1, 10, 1);

    // 표지 위 작은 라벨/띠
    pctx.fillStyle = '#e6d6bc';
    pctx.fillRect(px - 2, drawY - 3, 6, 2);

    // 기록이 1개 이상 쌓이면 작은 리본 책갈피가 살짝 삐져나옴
    if (hasEntries) {
      pctx.fillStyle = '#d9a45b';
      pctx.fillRect(px + 2, drawY + 2, 2, 2);
    }
  }

  /**
   * ★ 따뜻한 차 한 잔 (작은 나무 받침 + 도자기 찻잔 + 우러나는 차색 + 김) ★
   */
  function drawTeaCup(px, py, scale, teaState, period, timeSec, alive, lanternWarmth, hovered, liftPx) {
    const sipLift = teaState.sipAnim > 0 ? Math.round(Math.sin(teaState.sipAnim * Math.PI) * 3) : 0;
    const drawY = py - liftPx - sipLift;
    const shadowScale = Math.max(0.65, 1 - (liftPx + sipLift) * 0.04);

    // 접지 그림자
    fillPixelEllipse(px + 1, py + 2, Math.round(6.2 * scale * shadowScale), Math.round(2.5 * scale * shadowScale), 'rgba(14, 10, 20, 0.44)');

    // 작은 나무 찻잔 받침 (코스터)
    fillPixelEllipse(px, drawY + 1, Math.round(5.8 * scale), Math.round(2.2 * scale), '#33231d');
    fillPixelEllipse(px, drawY, Math.round(5.0 * scale), Math.round(1.6 * scale), hovered ? '#8f694a' : '#74533b');
    pctx.fillStyle = '#9c7554';
    pctx.fillRect(px - 3, drawY - 1, 5, 1);

    // 찻잔 본체 (도자기)
    const cupW = 8;
    const cupH = 6;
    const left = px - 4;
    const top = drawY - cupH;

    // 우측 작은 손잡이
    pctx.fillStyle = '#382f2b';
    pctx.fillRect(left + cupW, top + 1, 2, 4);
    pctx.fillStyle = hovered ? '#efe6d8' : '#d6cab8';
    pctx.fillRect(left + cupW, top + 2, 1, 2);

    // 잔 외곽선 + 몸통
    pctx.fillStyle = '#382f2b';
    pctx.fillRect(left - 1, top, cupW + 2, cupH);
    pctx.fillRect(left, drawY, cupW, 1);

    pctx.fillStyle = hovered ? '#ece3d5' : '#dad0c0';
    pctx.fillRect(left, top + 1, cupW, cupH - 2);
    // 입체감 음영 (우측/하단)
    pctx.fillStyle = '#b4a593';
    pctx.fillRect(left + cupW - 2, top + 1, 2, cupH - 2);
    pctx.fillRect(left + 1, drawY - 1, cupW - 2, 1);
    // 좌측 하이라이트 (등불 근처면 따뜻한 빛 번짐)
    pctx.fillStyle = lanternWarmth > 0.25 ? '#ffe7bc' : '#f4eee2';
    pctx.fillRect(left + 1, top + 2, 1, cupH - 3);

    // 찻잔 윗면 (내부 / 차 액면)
    pctx.fillStyle = '#382f2b';
    pctx.fillRect(left, top - 1, cupW, 2);

    const sips = teaState.sips || 0;
    const steep = Math.max(0, Math.min(1, teaState.steep || 0));
    const warmth = Math.max(0, Math.min(1, teaState.warmth || 0));

    if (sips > 0) {
      // 우러남 정도(steep)에 따라 연한 꿀색 -> 깊은 호박색 차로 변화
      const teaColor = lerpColor([208, 168, 92], [142, 76, 36], steep);
      const teaDeep = lerpColor([176, 134, 68], [104, 52, 24], steep);
      const fillTop = sips >= 3 ? top : top + 1;
      pctx.fillStyle = teaDeep;
      pctx.fillRect(left + 1, top, cupW - 2, 2);
      pctx.fillStyle = teaColor;
      pctx.fillRect(left + 1, fillTop, cupW - 2, 1);
      // 잔물결/광택 1픽셀
      pctx.fillStyle = lanternWarmth > 0.2 ? '#ffe4a8' : '#f2dfc0';
      pctx.fillRect(left + 2, fillTop, 2, 1);
    } else {
      // 빈 찻잔 내부 (실패가 아닌 차분한 도자기 안쪽)
      pctx.fillStyle = '#9c8f80';
      pctx.fillRect(left + 1, top, cupW - 2, 1);
      pctx.fillStyle = '#85776a';
      pctx.fillRect(left + 2, top + 1, cupW - 4, 1);
    }

    // 차 따르는 중 연출 (부드러운 호박빛 물줄기)
    if (teaState.pourAnim > 0) {
      const p = teaState.pourAnim; // 1 -> 0
      const streamAlpha = Math.min(1, p * 3, (1 - p) * 5 + 0.35);
      pctx.fillStyle = `rgba(218, 162, 78, ${streamAlpha * 0.92})`;
      const dropTop = top - 11;
      for (let i = 0; i < 11; i++) {
        const arcX = Math.round(px + 2 - (i / 11) * 2 + Math.sin(timeSec * 18 + i) * 0.35);
        pctx.fillRect(arcX, dropTop + i, 1, 1);
      }
      // 찻잔 표면에 작은 물방울 튐
      if (alive && Math.sin(timeSec * 24) > 0) {
        pctx.fillStyle = `rgba(252, 224, 158, ${streamAlpha * 0.85})`;
        pctx.fillRect(px - 1, top - 2, 1, 1);
        pctx.fillRect(px + 2, top - 2, 1, 1);
      }
    }

    // 온도에 따라 천천히 피어오르는 김 (따뜻할수록 높고 또렷, 식으면 고요해짐)
    if (sips > 0 && warmth > 0.08 && liftPx < 2) {
      const maxH = Math.round(4 + warmth * 8);
      const baseAlpha = (0.14 + warmth * 0.42) * (period === 'night' ? 1.1 : 1.0);
      const steamRgb = lanternWarmth > 0.2 ? '255, 226, 174' : '242, 238, 232';

      for (let wIdx = 0; wIdx < 3; wIdx++) {
        const phase = (alive ? timeSec * (0.55 + warmth * 0.45) : 0.3) + wIdx * 2.15;
        const cycle = (phase * 0.45) % 1;
        const sy = Math.round(top - 2 - cycle * maxH);
        const sx = Math.round(px - 2 + wIdx * 2 + Math.sin(phase * 1.9 + wIdx) * 1.3);
        const fade = Math.sin(cycle * Math.PI);
        if (fade > 0.1) {
          pctx.fillStyle = `rgba(${steamRgb}, ${Math.min(0.68, baseAlpha * fade)})`;
          pctx.fillRect(sx, sy, 1, 2);
          if (warmth > 0.45 && fade > 0.45) {
            pctx.fillStyle = `rgba(${steamRgb}, ${Math.min(0.42, baseAlpha * fade * 0.65)})`;
            pctx.fillRect(sx + (wIdx % 2 === 0 ? 1 : -1), sy - 1, 1, 1);
          }
        }
      }
    }
  }

  /**
   * ★ 물가의 작은 돌멩이 (쌓기 높이 z, 미세 기울기/흔들림, 물속 반잠김 포함) ★
   */
  function drawPebble(px, py, scale, pebble, period, lanternWarmth, hovered, liftPx, inWater) {
    const zPx = Math.round((pebble.z || 0) / PIXEL_SIZE);
    const wobbleOffset = pebble.wobble ? Math.round(Math.sin(pebble.wobblePhase || 0) * 1.2) : 0;
    const drawX = px + wobbleOffset;
    const drawY = py - zPx - liftPx;
    const rx = pebble.pxRx * scale;
    const ry = pebble.pxRy * scale;

    // 그림자 (쌓여 있으면 아래 돌 위에도 얇은 그림자, 들려 있으면 바닥 그림자 옅어짐)
    if (liftPx > 1) {
      fillPixelEllipse(px + 1, py - zPx + 1, Math.max(2, rx * 0.85), Math.max(1, ry * 0.65), 'rgba(14, 10, 20, 0.28)');
    } else if (!inWater || zPx > 0) {
      fillPixelEllipse(drawX + 1, py - zPx + 1, rx * 0.98, Math.max(1.2, ry * 0.7), 'rgba(14, 10, 20, 0.42)');
    }

    const c = pebble.colors;
    const tiltShift = Math.max(-1, Math.min(1, Math.round((pebble.tilt || 0) * 2)));

    // 돌멩이 외곽 및 몸체
    fillPixelEllipse(drawX, drawY - ry * 0.55, rx + 0.7, ry + 0.6, c.outline);
    fillPixelEllipse(drawX, drawY - ry * 0.55, rx, ry, c.dark);
    fillPixelEllipse(drawX - 0.3 + tiltShift * 0.3, drawY - ry * 0.75, rx * 0.88, ry * 0.75, hovered ? c.light : c.mid);
    // 상단 하이라이트
    pctx.fillStyle = lanternWarmth > 0.28 ? '#ffe2b0' : c.light;
    pctx.fillRect(Math.round(drawX - rx * 0.45 + tiltShift * 0.5), Math.round(drawY - ry * 1.15), Math.max(2, Math.round(rx * 0.7)), 1);

    // 물웅덩이 바닥에 반쯤 잠겨 있을 때 수면 테두리 연출
    if (inWater && zPx === 0 && liftPx < 2) {
      const tint = period === 'day' ? 'rgba(84, 134, 158, 0.45)' : period === 'night' ? 'rgba(22, 36, 54, 0.52)' : 'rgba(42, 66, 86, 0.48)';
      pctx.fillStyle = tint;
      pctx.fillRect(Math.round(drawX - rx), Math.round(drawY - 1), Math.round(rx * 2 + 1), Math.max(2, Math.round(ry * 0.7)));
      pctx.fillStyle = period === 'day' ? 'rgba(226, 248, 255, 0.65)' : 'rgba(196, 228, 242, 0.42)';
      pctx.fillRect(Math.round(drawX - rx * 0.8), Math.round(drawY - 1), Math.max(2, Math.round(rx * 1.6)), 1);
    }
  }

  function renderFrame(w, h, state, nowMs) {
    const period = state.period || 'dusk';
    const theme = TIME_THEMES[period] || TIME_THEMES.dusk;
    const { pw, ph } = ensureSize(w, h, period);
    const layout = getNookLayout(w, h);
    const timeSec = nowMs * 0.001;
    const alive = state.alive;
    const lanternFactor = state.lanternLevel === 2 ? 1.0 : state.lanternLevel === 1 ? 0.5 : 0;

    const wallPx = Math.round(layout.wallRightX / PIXEL_SIZE);
    const ledgeTopPy = Math.round(layout.ledgeTopY / PIXEL_SIZE);
    const pondCx = layout.pond.cx / PIXEL_SIZE;
    const pondCy = layout.pond.cy / PIXEL_SIZE;
    const pondRx = layout.pond.rx / PIXEL_SIZE;
    const pondRy = layout.pond.ry / PIXEL_SIZE;
    const sunCx = layout.sunSpot.cx / PIXEL_SIZE;
    const sunCy = layout.sunSpot.cy / PIXEL_SIZE;
    const sunRx = layout.sunSpot.rx / PIXEL_SIZE;

    // 1. 바깥 하늘 + 원경
    pctx.clearRect(0, 0, pw, ph);
    pctx.drawImage(skyCache, 0, 0);

    // 2. 별
    if (theme.starAlpha > 0) {
      for (const st of SKY_STARS) {
        if (period === 'dusk' && !st.duskVisible) continue;
        const sx = Math.round(st.u * pw);
        const sy = Math.round(st.v * ph);
        const tw = alive ? 0.45 + 0.55 * Math.sin(timeSec * 1.4 + st.phase) : 0.75;
        pctx.fillStyle = `rgba(255, 248, 226, ${tw * theme.starAlpha})`;
        pctx.fillRect(sx, sy, 1, 1);
      }
    }

    // 3. 느리게 흐르는 먼 구름
    for (const c of CLOUDS) {
      const drift = alive ? (timeSec * c.speed) % 1.3 : 0;
      const cxCloud = (((c.u + drift) % 1.3) - 0.15) * pw;
      const cyCloud = c.v * ph;
      fillPixelEllipse(cxCloud, cyCloud, c.rw, c.rh, theme.cloudColor);
      fillPixelEllipse(cxCloud + c.rw * 0.4, cyCloud + 1, c.rw * 0.6, c.rh * 0.75, theme.cloudColor);
    }

    // 4. 먼 산자락 불빛
    if (theme.distantLightAlpha > 0) {
      for (const dl of DISTANT_LIGHTS) {
        const lx = Math.round(dl.u * pw);
        const ly = Math.round(dl.v * ph);
        const tw = alive ? 0.65 + 0.35 * Math.sin(timeSec * 1.2 + dl.phase) : 0.8;
        pctx.fillStyle = `rgba(255, 218, 146, ${tw * theme.distantLightAlpha})`;
        pctx.fillRect(lx, ly, 1, 1);
      }
    }

    // 5. 좌측 나무 벽면·처마 + 앞쪽 턱 + 물자리
    pctx.drawImage(nookCache, 0, 0);

    const lantern = state.lantern;
    const figure = state.figure;

    // 5-A. 등불 빛이 좌측 나무 벽면에 번지는 온기 (사선 벽 경계에 정확히 클리핑)
    if (lanternFactor > 0) {
      const lx = Math.round(lantern.x / PIXEL_SIZE);
      const ly = Math.round(lantern.y / PIXEL_SIZE);
      const distToWall = Math.max(0, lx - wallPx);
      if (distToWall < 92) {
        const wallStrength = (1 - distToWall / 92) * theme.lanternGlowScale * lanternFactor;
        const flicker = alive ? Math.sin(timeSec * 3.8) * 0.04 : 0;
        pctx.save();
        pctx.beginPath();
        pctx.moveTo(0, 0);
        pctx.lineTo(wallPx, 0);
        pctx.lineTo(wallPx, ledgeTopPy);
        pctx.lineTo(Math.round(wallPx - pw * 0.045), ph);
        pctx.lineTo(0, ph);
        pctx.closePath();
        pctx.clip();
        fillPixelEllipse(wallPx - 4, ly - 10, 44, 50, `rgba(255, 190, 96, ${Math.min(0.28, (0.16 + flicker) * wallStrength)})`);
        fillPixelEllipse(wallPx - 2, ly - 8, 25, 32, `rgba(255, 218, 134, ${Math.min(0.36, (0.22 + flicker) * wallStrength)})`);
        fillPixelEllipse(wallPx - 1, ly - 6, 12, 16, `rgba(255, 240, 186, ${Math.min(0.38, 0.24 * wallStrength)})`);
        pctx.restore();
      }
    }

    // 6. 물자리 수면 + 물결 + 등불/분신 수면 반사
    pctx.save();
    pctx.beginPath();
    pctx.ellipse(pondCx, pondCy, pondRx * 0.93, pondRy * 0.93, 0, 0, Math.PI * 2);
    pctx.clip();

    const shimmerShift = alive ? Math.round(Math.sin(timeSec * 1.3) * 2) : 0;
    pctx.fillStyle = period === 'day' ? 'rgba(240, 250, 255, 0.38)' : 'rgba(205, 232, 244, 0.22)';
    pctx.fillRect(Math.round(pondCx - 10 + shimmerShift), Math.round(pondCy - 4), 8, 1);
    pctx.fillRect(Math.round(pondCx + 3 - shimmerShift), Math.round(pondCy + 3), 6, 1);

    if (period === 'night') {
      pctx.fillStyle = 'rgba(232, 236, 214, 0.24)';
      pctx.fillRect(Math.round(pondCx + 6 - shimmerShift * 0.5), Math.round(pondCy - 6), 4, 1);
      pctx.fillRect(Math.round(pondCx + 7 + shimmerShift * 0.5), Math.round(pondCy - 4), 3, 1);
    }

    for (const rip of state.ripples) {
      const age = (nowMs - rip.start) / rip.duration;
      if (age <= 0 || age >= 1) continue;
      const ease = 1 - Math.pow(1 - age, 2.4);
      const fade = 1 - age;
      const rpx = Math.round(rip.x / PIXEL_SIZE);
      const rpy = Math.round(rip.y / PIXEL_SIZE);
      const rr = Math.round(3 + ease * 18);
      pctx.save();
      pctx.globalAlpha = fade * 0.82;
      strokePixelEllipse(rpx, rpy, rr, Math.round(rr * 0.54), '#e2f7fa');
      pctx.restore();
    }

    // 분신이 물가 가까이에 있으면 수면에 아주 흐린 실루엣 반사
    const figDistToPond = Math.hypot(
      (figure.x - layout.pond.cx) / (layout.pond.rx * 1.55),
      (figure.y - layout.pond.cy) / (layout.pond.ry * 1.55)
    );
    if (figDistToPond < 1.15) {
      const fx = Math.round(figure.x / PIXEL_SIZE);
      const fy = Math.round(figure.y / PIXEL_SIZE);
      const fAlpha = (1 - figDistToPond / 1.15) * 0.24;
      fillPixelEllipse(fx, fy + 6, 8, 5, `rgba(210, 206, 198, ${fAlpha})`);
    }

    if (lanternFactor > 0) {
      const lx = Math.round(lantern.x / PIXEL_SIZE);
      const ly = Math.round(lantern.y / PIXEL_SIZE);
      const distToPond = Math.hypot(
        (lantern.x - layout.pond.cx) / (layout.pond.rx * 1.9),
        (lantern.y - layout.pond.cy) / (layout.pond.ry * 1.9)
      );
      if (distToPond < 1.2) {
        const reflStrength = Math.max(0, 1 - distToPond / 1.2) * theme.lanternGlowScale * lanternFactor;
        const rxSpot = Math.max(pondCx - pondRx * 0.75, Math.min(pondCx + pondRx * 0.75, lx));
        const rySpot = Math.max(pondCy - pondRy * 0.65, Math.min(pondCy + pondRy * 0.5, ly + 3));
        fillPixelEllipse(rxSpot, rySpot + 4, 12, 7, `rgba(255, 206, 114, ${Math.min(0.45, 0.28 * reflStrength)})`);
        for (let row = 0; row < 9; row++) {
          const sway = alive ? Math.round(Math.sin(timeSec * 3.0 + row * 0.85) * 1.5) : 0;
          const rw = Math.max(2, 9 - Math.floor(row * 0.8));
          pctx.fillStyle = `rgba(255, 226, 146, ${Math.min(0.92, (0.72 - row * 0.06) * reflStrength)})`;
          pctx.fillRect(Math.round(rxSpot - rw / 2 + sway), Math.round(rySpot + row * 1.5), rw, 1);
        }
      }
    }
    pctx.restore();

    // 7. 앞쪽 자리 등불 바닥 온기
    pctx.save();
    pctx.beginPath();
    pctx.rect(wallPx - 14, ledgeTopPy + 2, pw - (wallPx - 14), ph - ledgeTopPy);
    pctx.clip();

    if (lanternFactor > 0) {
      const lx = Math.round(lantern.x / PIXEL_SIZE);
      const ly = Math.round(lantern.y / PIXEL_SIZE);
      const flicker = alive ? Math.sin(timeSec * 4.0) * (lanternFactor > 0.7 ? 1.1 : 0.6) : 0;
      const gScale = theme.lanternGlowScale * lanternFactor;
      const radMult = 0.75 + lanternFactor * 0.35;

      fillPixelEllipse(lx, ly, Math.round((42 + flicker) * radMult), Math.round((22 + flicker * 0.5) * radMult), `rgba(255, 186, 94, ${Math.min(0.24, 0.12 * gScale)})`);
      fillPixelEllipse(lx, ly, Math.round((28 + flicker * 0.7) * radMult), Math.round((15 + flicker * 0.4) * radMult), `rgba(255, 204, 118, ${Math.min(0.32, 0.18 * gScale)})`);
      fillPixelEllipse(lx, ly, Math.round((16 + flicker * 0.4) * radMult), Math.round((9 + flicker * 0.25) * radMult), `rgba(255, 226, 152, ${Math.min(0.42, 0.26 * gScale)})`);
      fillPixelEllipse(lx, ly, Math.round(8 * radMult), Math.round(5 * radMult), `rgba(255, 244, 198, ${Math.min(0.46, 0.30 * gScale)})`);
    }
    pctx.restore();

    // 8. 이동 가능한 작은 일지 수첩 (항상 바닥에 놓여 있으며 드래그·클릭 가능)
    if (state.notePos) {
      const nx = Math.round(state.notePos.x / PIXEL_SIZE);
      const ny = Math.round(state.notePos.y / PIXEL_SIZE);
      const noteWarmth =
        lanternFactor > 0
          ? Math.max(0, 1 - Math.hypot(state.notePos.x - lantern.x, state.notePos.y - lantern.y) / 220) * lanternFactor
          : 0;
      drawPaperNote(
        nx,
        ny,
        state.hoveredId === 'note',
        noteWarmth,
        Boolean(state.hasEntries),
        Math.round((state.lift.note || 0) / PIXEL_SIZE)
      );
    }

    // 8-A. 나뭇가지에서 떨어진 작은 잎사귀 (환경 기척)
    if (state.leaves && state.leaves.length > 0) {
      for (const lf of state.leaves) {
        const lx = Math.round(lf.x / PIXEL_SIZE);
        const ly = Math.round(lf.y / PIXEL_SIZE);
        pctx.save();
        pctx.globalAlpha = lf.alpha;
        pctx.fillStyle = period === 'night' ? '#5e6b4f' : '#b87d48';
        pctx.fillRect(lx - 1, ly, 3, 2);
        pctx.fillStyle = period === 'night' ? '#3a4534' : '#784c2a';
        pctx.fillRect(lx, ly + 1, 2, 1);
        pctx.restore();
      }
    }

    // 9. y 깊이(및 돌멩이 쌓기 높이 z) 순서대로 사물과 고양이 그리기
    const figDistToLantern = Math.hypot(figure.x - lantern.x, figure.y - lantern.y);
    const figureWarmth =
      lanternFactor > 0 ? Math.max(0, 1 - figDistToLantern / 240) * lanternFactor * theme.lanternGlowScale : 0;

    const drawables = [
      { kind: 'lantern', id: 'lantern', y: lantern.y, z: 0 },
      { kind: 'figure', id: 'figure', y: figure.y, z: 0 },
    ];
    if (state.tea) {
      drawables.push({ kind: 'tea', id: 'tea', y: state.tea.y, z: 0 });
    }
    if (state.pebbles && state.pebbles.length > 0) {
      for (const pb of state.pebbles) {
        drawables.push({ kind: 'pebble', id: pb.id, y: pb.y, z: pb.z || 0, pebble: pb });
      }
    }

    drawables.sort((a, b) => {
      const aDrag = state.draggingId === a.id ? 1 : 0;
      const bDrag = state.draggingId === b.id ? 1 : 0;
      if (aDrag !== bDrag) return aDrag - bDrag;
      if (Math.abs(a.y - b.y) > 4) return a.y - b.y;
      return a.z - b.z;
    });

    for (const d of drawables) {
      if (d.kind === 'lantern') {
        const px = Math.round(lantern.x / PIXEL_SIZE);
        const py = Math.round(lantern.y / PIXEL_SIZE);
        const scale = getNookDepthScale(lantern.y, w, h);
        drawLantern(px, py, scale, state.lanternLevel, timeSec, alive, Math.round((state.lift.lantern || 0) / PIXEL_SIZE));
      } else if (d.kind === 'tea') {
        const tea = state.tea;
        const px = Math.round(tea.x / PIXEL_SIZE);
        const py = Math.round(tea.y / PIXEL_SIZE);
        const scale = getNookDepthScale(tea.y, w, h);
        const teaWarmth =
          lanternFactor > 0
            ? Math.max(0, 1 - Math.hypot(tea.x - lantern.x, tea.y - lantern.y) / 220) * lanternFactor * theme.lanternGlowScale
            : 0;
        drawTeaCup(
          px,
          py,
          scale,
          tea,
          period,
          timeSec,
          alive,
          teaWarmth,
          state.hoveredId === 'tea',
          Math.round((state.lift.tea || 0) / PIXEL_SIZE)
        );
      } else if (d.kind === 'pebble') {
        const pb = d.pebble;
        const px = Math.round(pb.x / PIXEL_SIZE);
        const py = Math.round(pb.y / PIXEL_SIZE);
        const scale = getNookDepthScale(pb.y, w, h);
        const pbWarmth =
          lanternFactor > 0
            ? Math.max(0, 1 - Math.hypot(pb.x - lantern.x, pb.y - lantern.y) / 200) * lanternFactor * theme.lanternGlowScale
            : 0;
        const pbInWater = Math.hypot((pb.x - layout.pond.cx) / (layout.pond.rx * 0.92), (pb.y - layout.pond.cy) / (layout.pond.ry * 0.92)) < 0.96;
        drawPebble(
          px,
          py,
          scale,
          pb,
          period,
          pbWarmth,
          state.hoveredId === pb.id,
          Math.round((state.lift[pb.id] || 0) / PIXEL_SIZE),
          pbInWater
        );
      } else {
        const px = Math.round(figure.x / PIXEL_SIZE);
        const py = Math.round(figure.y / PIXEL_SIZE);
        const scale = getNookDepthScale(figure.y, w, h);
        drawSmallFigure(
          px,
          py,
          scale,
          state.posture,
          theme,
          timeSec,
          alive,
          figureWarmth,
          state.catState,
          Math.round((state.lift.figure || 0) / PIXEL_SIZE)
        );
      }
    }

    // 10. 개방된 하늘에서 앞쪽 턱으로 내려오는 부드러운 사선 햇살 + 빛 먼지
    if (theme.sunStrength > 0.05) {
      pctx.save();
      const beamAlpha = period === 'day' ? 0.12 : 0.09;
      const beamGrad = pctx.createLinearGradient(pw * 0.26, 0, sunCx + sunRx * 0.3, sunCy + 14);
      beamGrad.addColorStop(0, `rgba(255, 248, 224, ${beamAlpha * 1.2})`);
      beamGrad.addColorStop(0.55, `rgba(255, 245, 214, ${beamAlpha * 0.65})`);
      beamGrad.addColorStop(1, 'rgba(255, 245, 214, 0)');
      pctx.fillStyle = beamGrad;
      pctx.beginPath();
      pctx.moveTo(pw * 0.22, 0);
      pctx.lineTo(pw * 0.44, 0);
      pctx.lineTo(sunCx + sunRx * 0.72, sunCy + 6);
      pctx.lineTo(sunCx - sunRx * 0.72, sunCy + 14);
      pctx.closePath();
      pctx.fill();
      pctx.restore();
    }

    for (const m of DUST_MOTES) {
      const driftX = alive ? Math.sin(timeSec * m.speed + m.phase) * 3.5 : 0;
      const driftY = alive ? Math.cos(timeSec * m.speed * 0.7 + m.phase) * 2.5 : 0;
      const mx = Math.round(sunCx - sunRx * 0.65 + m.u * sunRx * 1.3 + driftX);
      const my = Math.round(sunCy - 44 + m.v * 50 + driftY);
      const alpha = (alive ? 0.55 + 0.45 * Math.sin(timeSec * 1.2 + m.phase) : 0.65) * theme.dustAlpha;
      pctx.fillStyle = m.bright
        ? `rgba(255, 248, 224, ${alpha})`
        : `rgba(246, 226, 186, ${alpha * 0.75})`;
      pctx.fillRect(mx, my, 1, 1);
    }

    // 11. 우측 상단 나뭇가지 실루엣 (톡 건드리면 흔들리며 잎이 떨어짐)
    const baseSway = alive ? Math.sin(timeSec * 0.85) * 1.4 : 0;
    const branchShake = state.branchShake ? Math.sin(timeSec * 22) * state.branchShake * 3.2 : 0;
    const sway = baseSway + branchShake;
    pctx.fillStyle = theme.eaveUnderside;
    pctx.fillRect(pw - 46, 9, 46, 2);
    const branchClusters = [
      [-6, 3, 18, 9],
      [-26, 7, 16, 7],
      [-14, 15, 14, 7],
      [-40, 1, 12, 6],
      [-6, 24, 11, 6],
    ];
    for (const [dx, dy, rw, rh] of branchClusters) {
      fillPixelEllipse(pw + dx + sway, 4 + dy, rw, rh, theme.leafDark);
      fillPixelEllipse(pw + dx + sway, 3 + dy, rw - 3, rh - 2, theme.leafMid);
    }

    mainCtx.save();
    mainCtx.imageSmoothingEnabled = false;
    mainCtx.drawImage(buffer, 0, 0, pw, ph, 0, 0, w, h);
    mainCtx.restore();
  }

  return { renderFrame };
}
