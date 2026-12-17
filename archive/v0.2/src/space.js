/**
 * 공통 공간 기하(원근 지면, 햇빛 영역, 조각 형태 메타)
 * - 수채화 화풍과 픽셀아트 화풍이 동일한 공간 좌표·깊이·햇빛 영역을 공유하도록 분리한다.
 */

export const PIECE_META = {
  linen: {
    id: 'linen',
    label: '린넨 색면',
    kind: '색·형태',
    elevationBase: 1.2,
    hitRadius: 112,
  },
  ceramic: {
    id: 'ceramic',
    label: '무광 도자기 조각',
    kind: '사물',
    elevationBase: 5.0,
    hitRadius: 62,
  },
  glass: {
    id: 'glass',
    label: '반투명 간유리 조각',
    kind: '사물',
    elevationBase: 4.2,
    hitRadius: 72,
  },
};

// 3/4 시점의 지면에 놓인 느낌을 살리기 위해 살짝 납작한(원근 단축된) 로컬 형태
export const PIECE_SHAPES = {
  // 색·형태 1: 지면에 깔리는 한지/린넨 색면
  linen: [
    { x: -102, y: -38 },
    { x: -28, y: -45 },
    { x: 52, y: -41 },
    { x: 104, y: -28 },
    { x: 108, y: 12 },
    { x: 92, y: 42 },
    { x: 18, y: 46 },
    { x: -62, y: 43 },
    { x: -106, y: 28 },
    { x: -109, y: -6 },
  ],
  // 사물 1: 묵직하게 앉아 있는 무광 도자기/강돌 조각
  ceramic: [
    { x: -48, y: -8 },
    { x: -32, y: -34 },
    { x: 10, y: -39 },
    { x: 46, y: -22 },
    { x: 52, y: 10 },
    { x: 30, y: 32 },
    { x: -14, y: 35 },
    { x: -46, y: 20 },
  ],
  // 사물 2: 빛을 굴절시키는 반투명 간유리 조각
  glass: [
    { x: -58, y: -16 },
    { x: -18, y: -38 },
    { x: 36, y: -34 },
    { x: 60, y: -4 },
    { x: 48, y: 28 },
    { x: 2, y: 37 },
    { x: -44, y: 29 },
    { x: -63, y: 5 },
  ],
};

export function createRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function buildOrganicPath(points) {
  const path = new Path2D();
  const n = points.length;
  if (n < 3) return path;

  const getPt = (i) => points[(i + n) % n];
  path.moveTo(points[0].x, points[0].y);
  for (let i = 0; i < n; i++) {
    const p0 = getPt(i - 1);
    const p1 = getPt(i);
    const p2 = getPt(i + 1);
    const p3 = getPt(i + 2);

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    path.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
  }
  path.closePath();
  return path;
}

export function getHorizonY(h) {
  return h * 0.28;
}

export function getGroundBounds(w, h) {
  return {
    minX: Math.min(64, w * 0.08),
    maxX: w - Math.min(64, w * 0.08),
    minY: h * 0.34,
    maxY: h * 0.89,
  };
}

/**
 * 지면 상단(멀리) ~ 하단(가까이)에 따른 자연스러운 원근 스케일
 * - 사용자의 배치 좌표를 바꾸지 않고, 놓인 깊이에 따라 시각적 크기만 자연스럽게 투영한다.
 */
export function getDepthScale(y, h) {
  const { minY, maxY } = getGroundBounds(1000, h);
  const t = Math.max(0, Math.min(1, (y - minY) / Math.max(1, maxY - minY)));
  return 0.78 + t * 0.34; // 0.78 (원경) ~ 1.12 (근경)
}

/**
 * 지면 위에 비스듬히 내려앉은 햇빛 영역 정의
 */
export function getSunPatch(w, h) {
  return {
    cx: w * 0.44,
    cy: h * 0.58,
    rx: Math.min(w * 0.23, 300),
    ry: Math.min(h * 0.16, 145),
    angle: -0.22,
  };
}

/**
 * 특정 좌표(x, y)가 햇빛 영역 안에 얼마나 들어와 있는지(0 = 그늘, 1 = 햇빛 중심)
 */
export function getSunlitIntensity(x, y, w, h) {
  const patch = getSunPatch(w, h);
  const dx = x - patch.cx;
  const dy = y - patch.cy;
  const cos = Math.cos(-patch.angle);
  const sin = Math.sin(-patch.angle);
  const lx = (dx * cos - dy * sin) / patch.rx;
  const ly = (dx * sin + dy * cos) / patch.ry;
  const d = Math.hypot(lx, ly);
  if (d >= 1.15) return 0;
  if (d <= 0.45) return 1;
  return 1 - (d - 0.45) / 0.7;
}
