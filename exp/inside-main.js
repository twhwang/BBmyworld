import { createShelterAudio } from './audio.js';

const STORAGE_KEY = 'bbmyworld.exp.inside.v1';
const PIXEL_SIZE = 4;

const canvas = document.getElementById('scene-canvas');
const ctx = canvas.getContext('2d');
const btnSound = document.getElementById('btn-sound');
const soundLabel = document.getElementById('sound-label');
const sliderVolume = document.getElementById('slider-volume');
const sliderDepth = document.getElementById('slider-depth');
const btnLamp = document.getElementById('btn-lamp');
const entryHint = document.getElementById('entry-hint');
const srStatus = document.getElementById('sr-status');

const audio = createShelterAudio();

// 저해상도 픽셀 버퍼
const buffer = document.createElement('canvas');
const pctx = buffer.getContext('2d');
pctx.imageSmoothingEnabled = false;

let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 2);

// 상태값 (로컬 자동 유지)
const depthParam = new URLSearchParams(window.location.search).get('depth');
let targetDepth = depthParam !== null ? Math.max(0, Math.min(1, Number(depthParam))) : 0.35;
let depth = targetDepth;
let lampLevel = 1; // 0: 꺼짐, 1: 은은하게, 2: 따뜻하게
let savedVolume = 0.55;
let hasInteracted = false;

// 매듭/작은 줄 손장난 (진자 물리)
let knotAngle = 0.04;
let knotVel = 0;

// 바깥 빗줄기 파티클 (서로 독립적인 의사난수로 화면 전체에 자연스럽게 분포)
const raindrops = (() => {
  let s = 42197;
  const next = () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return Array.from({ length: 64 }, () => ({
    u: next(),
    v: next(),
    speed: 0.42 + next() * 0.36,
    len: 4 + Math.floor(next() * 4),
  }));
})();

// 먼 산자락 불빛
const distantLights = [
  { u: 0.24, v: 0.62, phase: 0.5 },
  { u: 0.27, v: 0.635, phase: 2.0 },
  { u: 0.61, v: 0.615, phase: 1.2 },
  { u: 0.68, v: 0.628, phase: 3.1 },
  { u: 0.74, v: 0.64, phase: 4.4 },
];

// --- 로컬 자동 저장/복원 ---
function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (depthParam === null && typeof data.depth === 'number') {
      targetDepth = Math.max(0, Math.min(1, data.depth));
      depth = targetDepth;
    }
    if ([0, 1, 2].includes(data.lampLevel)) {
      lampLevel = data.lampLevel;
    }
    if (typeof data.volume === 'number') {
      savedVolume = Math.max(0, Math.min(1, data.volume));
    }
    if (data.interacted) {
      hasInteracted = true;
      entryHint.classList.add('is-gone');
    }
  } catch {
    // 무시
  }
}

function saveState() {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        depth: Number(targetDepth.toFixed(3)),
        lampLevel,
        volume: Number(savedVolume.toFixed(2)),
        interacted: hasInteracted,
      })
    );
  } catch {
    // 무시
  }
}

loadState();

function announce(msg) {
  srStatus.textContent = '';
  requestAnimationFrame(() => {
    srStatus.textContent = msg;
  });
}

function markInteracted() {
  if (hasInteracted) return;
  hasInteracted = true;
  entryHint.classList.add('is-gone');
  saveState();
}

function syncUI() {
  sliderDepth.value = String(Math.round(targetDepth * 100));
  sliderVolume.value = String(Math.round(savedVolume * 100));

  const soundOn = audio.isEnabled();
  btnSound.classList.toggle('is-on', soundOn);
  btnSound.setAttribute('aria-pressed', String(soundOn));
  soundLabel.textContent = soundOn ? '소리 켜짐' : '소리 꺼짐';

  const lampLabels = ['불빛: 꺼짐', '불빛: 은은하게', '불빛: 따뜻하게'];
  btnLamp.textContent = lampLabels[lampLevel];
}

audio.setVolume(savedVolume);
audio.setDepth(depth);
syncUI();

// --- 매듭 위치 계산 ---
function getKnotAnchor(pw, ph) {
  const topCoverPy = Math.round(ph * (0.10 + depth * 0.46));
  return {
    ax: Math.round(pw * 0.78),
    ay: topCoverPy,
    cordLen: 19,
  };
}

function getKnotBobCss() {
  const pw = buffer.width || Math.ceil(viewWidth / PIXEL_SIZE);
  const ph = buffer.height || Math.ceil(viewHeight / PIXEL_SIZE);
  const { ax, ay, cordLen } = getKnotAnchor(pw, ph);
  const bx = ax + Math.sin(knotAngle) * cordLen;
  const by = ay + Math.cos(knotAngle) * cordLen;
  return { x: bx * PIXEL_SIZE, y: by * PIXEL_SIZE };
}

// --- 포인터 조작 (위아래 드래그로 가림 조절 + 매듭 톡 건드리기) ---
let dragMode = null; // 'depth' | null
let dragStartY = 0;
let dragStartDepth = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const rect = canvas.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;

  // 매듭을 톡 건드렸는지 확인
  const bob = getKnotBobCss();
  if (Math.hypot(px - bob.x, py - bob.y) < 34) {
    markInteracted();
    const dir = px < bob.x ? 1 : -1;
    knotVel += dir * (0.14 + Math.random() * 0.06);
    audio.playSoftKnotTap(0.7);
    return;
  }

  // 화면을 위아래로 끌어 안팎의 깊이 연속 조절
  markInteracted();
  canvas.setPointerCapture(e.pointerId);
  dragMode = 'depth';
  dragStartY = py;
  dragStartDepth = targetDepth;
  canvas.style.cursor = 'ns-resize';
});

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;

  if (dragMode === 'depth') {
    const dy = py - dragStartY;
    const next = Math.max(0, Math.min(1, dragStartDepth + dy / (viewHeight * 0.55)));
    targetDepth = next;
    sliderDepth.value = String(Math.round(targetDepth * 100));
    audio.setDepth(targetDepth);
    return;
  }

  const bob = getKnotBobCss();
  if (Math.hypot(px - bob.x, py - bob.y) < 32) {
    canvas.style.cursor = 'pointer';
  } else {
    canvas.style.cursor = 'ns-resize';
  }
});

function endDrag(e) {
  if (dragMode === 'depth') {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    dragMode = null;
    saveState();
    canvas.style.cursor = 'default';
  }
}

canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

// 휠로도 아주 부드럽게 가림 정도 조절 가능
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    markInteracted();
    targetDepth = Math.max(0, Math.min(1, targetDepth + e.deltaY * 0.00055));
    sliderDepth.value = String(Math.round(targetDepth * 100));
    audio.setDepth(targetDepth);
    saveState();
  },
  { passive: false }
);

// --- 컨트롤 이벤트 ---
btnSound.addEventListener('click', () => {
  markInteracted();
  audio.setEnabled(!audio.isEnabled());
  audio.setVolume(savedVolume);
  audio.setDepth(depth);
  syncUI();
  announce(audio.isEnabled() ? '공간 소리를 켰습니다.' : '공간 소리를 껐습니다.');
});

sliderVolume.addEventListener('input', () => {
  savedVolume = Number(sliderVolume.value) / 100;
  audio.setVolume(savedVolume);
  if (!audio.isEnabled() && savedVolume > 0) {
    audio.setEnabled(true);
    syncUI();
  }
  saveState();
});

sliderDepth.addEventListener('input', () => {
  markInteracted();
  targetDepth = Number(sliderDepth.value) / 100;
  audio.setDepth(targetDepth);
  saveState();
});

btnLamp.addEventListener('click', () => {
  markInteracted();
  lampLevel = (lampLevel + 1) % 3;
  syncUI();
  saveState();
  announce(btnLamp.textContent);
});

// --- 리사이즈 ---
function resize() {
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(viewWidth * dpr);
  canvas.height = Math.round(viewHeight * dpr);

  const pw = Math.max(160, Math.ceil(viewWidth / PIXEL_SIZE));
  const ph = Math.max(100, Math.ceil(viewHeight / PIXEL_SIZE));
  buffer.width = pw;
  buffer.height = ph;
  pctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', resize);

// --- 픽셀 그리기 도우미 ---
function fillEllipse(cx, cy, rx, ry, color) {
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

let lastTime = performance.now();

function render(now) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  const timeSec = now * 0.001;

  // 부드러운 깊이 보간
  depth += (targetDepth - depth) * 0.16;
  if (Math.abs(targetDepth - depth) < 0.001) depth = targetDepth;
  audio.setDepth(depth);

  // 매듭 진자 물리
  const spring = -0.012 * knotAngle;
  knotVel = (knotVel + spring * (dt / 16.67)) * Math.pow(0.965, dt / 16.67);
  knotAngle += knotVel * (dt / 16.67);

  const pw = buffer.width;
  const ph = buffer.height;
  const sillTopPy = Math.round(ph * 0.72);
  const topCoverPy = Math.round(ph * (0.10 + depth * 0.46));
  const sideCoverPx = Math.round(pw * (0.04 + depth * 0.15));

  // 1. 바깥 비 오는 저녁 하늘
  const skyBands = ['#1d2134', '#262b42', '#333852', '#474660', '#63576c'];
  for (let y = 0; y < sillTopPy + 4; y++) {
    const t = y / Math.max(1, sillTopPy);
    const idx = Math.min(skyBands.length - 1, Math.floor(t * skyBands.length));
    pctx.fillStyle = skyBands[idx];
    pctx.fillRect(0, y, pw, 1);
  }

  // 2. 먼 산 실루엣 + 먼 마을 불빛
  const hillBase = Math.round(sillTopPy - 12);
  for (let x = 0; x < pw; x++) {
    const h1 = hillBase - Math.round(Math.sin((x / pw) * Math.PI * 2.1 + 0.5) * 7 + 4);
    pctx.fillStyle = '#24273a';
    pctx.fillRect(x, h1, 1, sillTopPy - h1 + 2);
    const h2 = hillBase + 4 - Math.round(Math.sin((x / pw) * Math.PI * 3.1 + 1.8) * 4);
    pctx.fillStyle = '#1b1d2c';
    pctx.fillRect(x, h2, 1, sillTopPy - h2 + 2);
  }

  for (const dl of distantLights) {
    const tw = 0.6 + 0.4 * Math.sin(timeSec * 1.3 + dl.phase);
    pctx.fillStyle = `rgba(255, 214, 140, ${tw * 0.75})`;
    pctx.fillRect(Math.round(dl.u * pw), Math.round(dl.v * ph), 1, 1);
  }

  // 3. 바깥에서 내리는 옅은 사선 빗줄기
  pctx.fillStyle = `rgba(176, 200, 224, ${0.34 - depth * 0.1})`;
  for (const rd of raindrops) {
    rd.v = (rd.v + rd.speed * (dt * 0.001)) % 1;
    rd.u = (rd.u - rd.speed * 0.12 * (dt * 0.001) + 1) % 1;
    const rx = Math.round(rd.u * pw);
    const ry = Math.round(rd.v * sillTopPy);
    for (let k = 0; k < rd.len; k++) {
      pctx.fillRect(rx - Math.floor(k * 0.25), ry + k, 1, 1);
    }
  }

  // 4. 안쪽 바닥/턱 (가림이 깊어질수록 바깥 빛이 줄고 안쪽 온기가 가까워짐)
  pctx.fillStyle = '#332c30';
  pctx.fillRect(0, sillTopPy, pw, ph - sillTopPy);
  pctx.fillStyle = '#473e42';
  pctx.fillRect(0, sillTopPy, pw, 2);

  // 바깥쪽 턱 끝의 잔잔한 빗방울 반짝임
  pctx.fillStyle = `rgba(162, 190, 216, ${0.28 - depth * 0.12})`;
  for (let i = 0; i < 6; i++) {
    const px = Math.round(((i * 0.16 + 0.12) * pw) + Math.sin(timeSec * 2 + i) * 2);
    pctx.fillRect(px, sillTopPy + 1, 3, 1);
  }

  // 5. 좌우·상단에서 연속적으로 감싸는 안쪽 경계(가림)
  // — 안쪽이 깊어질수록 따뜻하고 어둑한 직물/나무 결이 시야를 포근하게 감쌈
  const coverColor = '#1c1820';
  const coverInnerTrim = '#2d2630';
  const coverWeave = 'rgba(255, 240, 220, 0.035)';

  // 상단 덮개
  pctx.fillStyle = coverColor;
  pctx.fillRect(0, 0, pw, topCoverPy);
  // 부드러운 곡선/천 자락 느낌의 하단 끝단
  for (let x = 0; x < pw; x++) {
    const sag = Math.round(Math.sin((x / pw) * Math.PI) * (2 + depth * 3));
    pctx.fillStyle = coverColor;
    pctx.fillRect(x, topCoverPy, 1, sag);
    pctx.fillStyle = coverInnerTrim;
    pctx.fillRect(x, topCoverPy + sag, 1, 2);
  }

  // 좌·우 감쌈 경계
  pctx.fillStyle = coverColor;
  pctx.fillRect(0, 0, sideCoverPx, ph);
  pctx.fillRect(pw - sideCoverPx, 0, sideCoverPx, ph);
  pctx.fillStyle = coverInnerTrim;
  pctx.fillRect(sideCoverPx, topCoverPy, 2, ph - topCoverPy);
  pctx.fillRect(pw - sideCoverPx - 2, topCoverPy, 2, ph - topCoverPy);

  // 아주 미세한 안쪽 직물/나무결
  pctx.fillStyle = coverWeave;
  for (let y = 4; y < topCoverPy; y += 6) {
    pctx.fillRect(0, y, pw, 1);
  }

  // 6. 안쪽 작은 불빛 (좌측 하단 안쪽 구석 — depth가 깊어질수록 안쪽 온기가 훨씬 도드라짐!)
  const lampFactor = lampLevel === 2 ? 1.0 : lampLevel === 1 ? 0.55 : 0;
  const lampX = Math.max(sideCoverPx + 22, Math.round(pw * 0.24));
  const lampY = Math.round(sillTopPy + 16);

  if (lampFactor > 0) {
    const warmthBoost = 0.72 + depth * 0.55;
    const flicker = Math.sin(timeSec * 3.4) * 1.2;
    fillEllipse(lampX, lampY - 4, Math.round((56 + flicker) * warmthBoost), Math.round((34 + flicker * 0.6) * warmthBoost), `rgba(255, 182, 92, ${Math.min(0.22, 0.11 * lampFactor * warmthBoost)})`);
    fillEllipse(lampX, lampY - 4, Math.round((32 + flicker * 0.6) * warmthBoost), Math.round((20 + flicker * 0.4) * warmthBoost), `rgba(255, 206, 122, ${Math.min(0.32, 0.18 * lampFactor * warmthBoost)})`);
    fillEllipse(lampX, lampY - 4, 14, 9, `rgba(255, 232, 164, ${0.28 * lampFactor})`);

    // 상단 덮개 안쪽에도 은은하게 반사되는 따뜻한 불빛
    fillEllipse(lampX, topCoverPy, 36, 10, `rgba(255, 198, 114, ${0.14 * lampFactor * (0.4 + depth * 0.8)})`);
  }

  // 작은 안쪽 등불 본체
  pctx.fillStyle = '#2c242b';
  pctx.fillRect(lampX - 4, lampY - 10, 8, 10);
  if (lampFactor > 0) {
    pctx.fillStyle = lampLevel === 2 ? '#ffd982' : '#c98246';
    pctx.fillRect(lampX - 3, lampY - 8, 6, 6);
    pctx.fillStyle = '#fff9e6';
    pctx.fillRect(lampX - 1, lampY - 6, 2, 2);
  } else {
    pctx.fillStyle = '#4e5664';
    pctx.fillRect(lampX - 3, lampY - 8, 6, 6);
  }

  // 7. 목적 없는 작은 매듭/줄 손장난 (우측 상단 덮개 끝에 매달려 느리게 흔들림)
  const { ax, ay, cordLen } = getKnotAnchor(pw, ph);
  const bx = Math.round(ax + Math.sin(knotAngle) * cordLen);
  const by = Math.round(ay + Math.cos(knotAngle) * cordLen);

  // 줄 그리기
  pctx.fillStyle = '#8b7b6c';
  for (let i = 0; i <= cordLen; i++) {
    const t = i / cordLen;
    pctx.fillRect(Math.round(ax + (bx - ax) * t), Math.round(ay + (by - ay) * t), 1, 1);
  }
  // 작은 나무 매듭
  pctx.fillStyle = '#b98f66';
  pctx.fillRect(bx - 2, by - 1, 4, 3);
  pctx.fillStyle = '#e2be96';
  pctx.fillRect(bx - 1, by - 1, 2, 1);
  pctx.fillStyle = '#6b4e38';
  pctx.fillRect(bx - 1, by + 2, 2, 2);

  // 메인 캔버스에 출력
  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buffer, 0, 0, pw, ph, 0, 0, viewWidth, viewHeight);
  ctx.restore();

  requestAnimationFrame(render);
}

resize();
requestAnimationFrame(render);
