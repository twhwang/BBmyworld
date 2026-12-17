/**
 * Prototype 0.10 — 「작은 고양이와 내 자리 · 일상」 공간 기하
 * - 좌측 따뜻한 나무 벽면·기둥·처마(Spot) + 하단 넓은 앞쪽 턱 + 우측 열린 전망과 물자리
 * - 사물: 작은 고양이(figure), 꼬마 등불(lantern), 작은 일지 수첩(note),
 *         따뜻한 차 한 잔(tea), 물가의 작은 돌멩이 4개(pebble-0..3)
 */

export const ITEM_META = {
  figure: {
    id: 'figure',
    label: '작은 고양이',
    hitRx: 36,
    hitRy: 38,
    hitOffsetY: -20,
  },
  lantern: {
    id: 'lantern',
    label: '꼬마 등불',
    hitRx: 26,
    hitRy: 34,
    hitOffsetY: -16,
  },
  note: {
    id: 'note',
    label: '작은 일지 수첩',
    hitRx: 28,
    hitRy: 22,
    hitOffsetY: -6,
  },
  tea: {
    id: 'tea',
    label: '따뜻한 차 한 잔',
    hitRx: 24,
    hitRy: 22,
    hitOffsetY: -10,
  },
};

export const PEBBLE_DEFS = [
  {
    id: 'pebble-0',
    label: '납작한 큰 돌멩이',
    rx: 15,
    ry: 8.5,
    stackH: 13,
    pxRx: 4.5,
    pxRy: 2.4,
    colors: { light: '#b5ada3', mid: '#8c847c', dark: '#5e5852', outline: '#342f2d' },
  },
  {
    id: 'pebble-1',
    label: '둥근 갈색 돌멩이',
    rx: 13,
    ry: 7.5,
    stackH: 11.5,
    pxRx: 3.9,
    pxRy: 2.2,
    colors: { light: '#c4b19b', mid: '#9c8976', dark: '#6c5d50', outline: '#382f2a' },
  },
  {
    id: 'pebble-2',
    label: '푸른빛 조약돌',
    rx: 11.5,
    ry: 7,
    stackH: 10,
    pxRx: 3.4,
    pxRy: 2.0,
    colors: { light: '#a5b5b2', mid: '#7d8e8c', dark: '#526060', outline: '#2a3336' },
  },
  {
    id: 'pebble-3',
    label: '작은 크림 돌멩이',
    rx: 9.5,
    ry: 6,
    stackH: 8.5,
    pxRx: 2.7,
    pxRy: 1.8,
    colors: { light: '#dbcaa8', mid: '#b8a382', dark: '#806f58', outline: '#3b332a' },
  },
];

export function getNookLayout(w, h) {
  const wallRightX = Math.min(w * 0.18, 230);
  const ledgeTopY = h * 0.58;
  const ledgeBottomY = h * 0.98;
  const ledgeLeftX = wallRightX * 0.72;
  const ledgeRightX = w * 0.99;

  return {
    wallRightX,
    eaveHeight: h * 0.11,
    ledgeTopY,
    ledgeBottomY,
    ledgeLeftX,
    ledgeRightX,
    cx: (ledgeLeftX + ledgeRightX) * 0.5,
    cy: (ledgeTopY + ledgeBottomY) * 0.5,
    rx: (ledgeRightX - ledgeLeftX) * 0.5,
    ry: (ledgeBottomY - ledgeTopY) * 0.5,

    sunSpot: {
      cx: w * 0.45,
      cy: h * 0.74,
      rx: Math.min(w * 0.23, 290),
      ry: Math.min(h * 0.14, 114),
    },

    pond: {
      cx: w * 0.78,
      cy: h * 0.76,
      rx: Math.min(w * 0.15, 195),
      ry: Math.min(h * 0.105, 84),
    },
  };
}

export function clampToNook(x, y, w, h) {
  const { ledgeTopY, ledgeBottomY, ledgeLeftX, ledgeRightX } = getNookLayout(w, h);
  const clampedY = Math.max(ledgeTopY + 18, Math.min(ledgeBottomY - 30, y));
  const depthT = (clampedY - ledgeTopY) / Math.max(1, ledgeBottomY - ledgeTopY);
  const leftEdge = ledgeLeftX + (1 - depthT) * (w * 0.045) + 22;
  const rightEdge = ledgeRightX - 28;
  return {
    x: Math.max(leftEdge, Math.min(rightEdge, x)),
    y: clampedY,
  };
}

export function getWaterPresence(x, y, w, h) {
  const { pond } = getNookLayout(w, h);
  const d = Math.hypot((x - pond.cx) / pond.rx, (y - pond.cy) / pond.ry);
  if (d >= 1.0) return 0;
  if (d <= 0.55) return 1;
  return 1 - (d - 0.55) / 0.45;
}

export function getNookDepthScale(y, w, h) {
  const { ledgeTopY, ledgeBottomY } = getNookLayout(w, h);
  const t = Math.max(0, Math.min(1, (y - ledgeTopY) / Math.max(1, ledgeBottomY - ledgeTopY)));
  return 0.94 + t * 0.22;
}
