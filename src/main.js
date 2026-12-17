import {
  ITEM_META,
  PEBBLE_DEFS,
  getNookLayout,
  clampToNook,
  getWaterPresence,
  getNookDepthScale,
} from './nook-space.js';
import { createNookRenderer } from './nook-renderer.js';

const STORAGE_KEY = 'bbmyworld.nook.v10';
const LEGACY_STORAGE_KEY = 'bbmyworld.nook.v09';
const PERIOD_LABELS = { day: '낮', dusk: '해질녘', night: '밤' };
const TEA_COOL_MS = 270000; // 약 4분 30초에 걸쳐 천천히 식음
const TEA_STEEP_MS = 14000; // 약 14초에 걸쳐 찻물이 깊어짐

const canvas = document.getElementById('scene-canvas');
const ctx = canvas.getContext('2d');

const btnTimeAuto = document.getElementById('btn-time-auto');
const btnTimeDay = document.getElementById('btn-time-day');
const btnTimeDusk = document.getElementById('btn-time-dusk');
const btnTimeNight = document.getElementById('btn-time-night');
const btnJournalOpen = document.getElementById('btn-journal-open');
const btnReset = document.getElementById('btn-reset');

const journalPanel = document.getElementById('journal-panel');
const btnJournalClose = document.getElementById('btn-journal-close');
const journalForm = document.getElementById('journal-form');
const journalInput = document.getElementById('journal-input');
const journalList = document.getElementById('journal-list');
const journalCount = document.getElementById('journal-count');
const btnJournalExport = document.getElementById('btn-journal-export');
const btnJournalImport = document.getElementById('btn-journal-import');
const journalImportInput = document.getElementById('journal-import-input');
const journalBackupStatus = document.getElementById('journal-backup-status');
const srStatus = document.getElementById('sr-status');

const renderer = createNookRenderer(ctx);

let viewWidth = window.innerWidth;
let viewHeight = window.innerHeight;
let dpr = Math.min(window.devicePixelRatio || 1, 2);

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const alive = !reducedMotionQuery.matches;
const params = new URLSearchParams(window.location.search);

const timeParam = params.get('time');
let timeMode = ['day', 'dusk', 'night'].includes(timeParam) ? timeParam : 'auto';
let autoPeriod = detectClockPeriod();

function detectClockPeriod(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 6 && hour < 17) return 'day';
  if (hour >= 17 && hour < 20) return 'dusk';
  return 'night';
}

function getActivePeriod() {
  return timeMode === 'auto' ? autoPeriod : timeMode;
}

setInterval(() => {
  const next = detectClockPeriod();
  if (next !== autoPeriod) autoPeriod = next;
}, 60000);

// 상태
let lanternLevel = 2; // 0 꺼짐, 1 은은한 불씨, 2 따뜻한 등불
let posture = ['sit', 'walk', 'loaf', 'nap'].includes(params.get('posture'))
  ? params.get('posture')
  : 'sit';
let journalEntries = [];

let hoveredId = null;
let dragState = null; // { pointerId, id: 'lantern' | 'note', ... }

// 고양이 자율 리듬 상태
const catState = {
  blink: 0,
  earTwitch: 0,
  pawTap: 0,
  facing: 1,
  lookDir: 'out',
  nextBlinkAt: performance.now() + 3400,
  nextEarAt: performance.now() + 5800,
  nextGazeAt: performance.now() + 7200,
  lookHoldUntil: 0,
  walkTarget: null,
  nextDecisionAt: performance.now() + 9000 + Math.random() * 7000,
  pendingCuriosity: null,
  nextPawTapAt: 0,
  atPondEdge: false,
};

const ripples = [];
const leaves = [];
let branchShake = 0;
let nextDewTime = performance.now() + 9500;
let lastObservedPeriod = getActivePeriod();
const lift = { figure: 0, lantern: 0, note: 0, tea: 0 };
for (const def of PEBBLE_DEFS) lift[def.id] = 0;

function createInitialPebbles(w, h) {
  const { pond } = getNookLayout(w, h);
  const basePositions = [
    { x: pond.cx - pond.rx * 0.72, y: pond.cy + pond.ry + 24 },
    { x: pond.cx - pond.rx * 0.34, y: pond.cy + pond.ry + 32 },
    { x: pond.cx + pond.rx * 0.06, y: pond.cy + pond.ry + 28 },
    { x: pond.cx + pond.rx * 0.38, y: pond.cy + pond.ry + 20 },
  ];
  return PEBBLE_DEFS.map((def, idx) => {
    const pos = clampToNook(basePositions[idx].x, basePositions[idx].y, w, h);
    return {
      ...def,
      x: pos.x,
      y: pos.y,
      z: 0,
      tilt: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      falling: false,
      wobble: false,
      wobbleTimer: 0,
      wobblePhase: 0,
      wobbleDir: 1,
      splashed: false,
    };
  });
}

function createInitialPositions(w, h) {
  const layout = getNookLayout(w, h);
  return {
    figure: {
      x: layout.wallRightX + 114,
      y: h * 0.78,
    },
    lantern: {
      x: layout.wallRightX + 30,
      y: h * 0.72,
    },
    notePos: {
      x: layout.wallRightX + 64,
      y: h * 0.85,
    },
    tea: {
      x: layout.wallRightX + 148,
      y: h * 0.88,
      sips: 4,
      warmth: 0.76,
      steep: 0.72,
      brewedAt: Date.now() - 55000,
      pourAnim: 0,
      sipAnim: 0,
    },
    pebbles: createInitialPebbles(w, h),
  };
}

let { figure, lantern, notePos, tea, pebbles } = createInitialPositions(viewWidth, viewHeight);
let pebblesNeedSave = false;

function pickDrySpotNear(tx, ty) {
  const { pond } = getNookLayout(viewWidth, viewHeight);
  let pos = clampToNook(tx, ty, viewWidth, viewHeight);
  const safeRx = pond.rx + 46;
  const safeRy = pond.ry + 30;
  const dx = pos.x - pond.cx;
  const dy = pos.y - pond.cy;
  const normD = Math.hypot(dx / safeRx, dy / safeRy);
  if (normD < 1.0) {
    const ang = normD > 0.05 ? Math.atan2(dy / safeRy, dx / safeRx) : Math.PI * 0.85;
    pos = clampToNook(
      pond.cx + Math.cos(ang) * safeRx,
      pond.cy + Math.sin(ang) * safeRy,
      viewWidth,
      viewHeight
    );
  }
  return pos;
}

function getPondWatchSpot() {
  const { pond } = getNookLayout(viewWidth, viewHeight);
  return clampToNook(pond.cx - pond.rx - 40, pond.cy + 10, viewWidth, viewHeight);
}

function hitTestBranch(x, y) {
  return Math.hypot((x - viewWidth * 0.85) / (viewWidth * 0.17), (y - viewHeight * 0.12) / (viewHeight * 0.14)) <= 1.0;
}

function scheduleCuriosity(targetX, targetY, delayMs = 2200) {
  if (posture === 'nap' && Math.random() < 0.75) {
    catState.earTwitch = performance.now() + 220;
    return;
  }
  catState.pendingCuriosity = {
    at: performance.now() + delayMs + Math.random() * 1600,
    targetX,
    targetY,
    lookDir: targetX < figure.x ? 'left' : 'right',
  };
}

function dropBranchLeaf() {
  branchShake = 1.0;
  const layout = getNookLayout(viewWidth, viewHeight);
  const startX = viewWidth * (0.72 + Math.random() * 0.18);
  const startY = viewHeight * (0.07 + Math.random() * 0.06);
  const targetX = viewWidth * (0.36 + Math.random() * 0.32);
  const targetY = layout.ledgeTopY + 50 + Math.random() * (layout.ledgeBottomY - layout.ledgeTopY - 95);
  leaves.push({
    x: startX,
    y: startY,
    targetY,
    vx: (targetX - startX) * 0.0045,
    phase: Math.random() * Math.PI * 2,
    landedAt: 0,
    alpha: 0.92,
  });
  if (leaves.length > 5) leaves.shift();

  if (posture !== 'nap') {
    catState.lookDir = 'up';
    catState.lookHoldUntil = performance.now() + 2600;
    catState.earTwitch = performance.now() + 240;
    if (Math.random() < 0.55) {
      scheduleCuriosity(targetX - 24, targetY + 6, 2200);
    }
  }
}

// --- 로컬 자동 저장/복원 ---
function pickRevisitCatSpot(w, h, period) {
  const layout = getNookLayout(w, h);
  const pondSpot = getPondWatchSpot();
  let candidates;
  if (period === 'day') {
    candidates = [
      { x: layout.sunSpot.cx + (Math.random() - 0.5) * 60, y: layout.sunSpot.cy + 14, p: 'nap', face: 1, pond: false },
      { x: layout.sunSpot.cx - 24, y: layout.sunSpot.cy + 18, p: 'loaf', face: 1, pond: false },
      { x: pondSpot.x, y: pondSpot.y, p: 'sit', face: 1, pond: true },
    ];
  } else if (period === 'night') {
    candidates = [
      ...(lanternLevel > 0
        ? [
            { x: lantern.x + 56, y: lantern.y + 18, p: 'nap', face: -1, pond: false },
            { x: lantern.x + 62, y: lantern.y + 14, p: 'loaf', face: -1, pond: false },
          ]
        : []),
      { x: layout.wallRightX + 92, y: h * 0.79, p: 'nap', face: 1, pond: false },
    ];
  } else {
    candidates = [
      ...(lanternLevel > 0 ? [{ x: lantern.x + 58, y: lantern.y + 18, p: 'loaf', face: -1, pond: false }] : []),
      { x: w * 0.44, y: layout.ledgeTopY + 34, p: 'sit', face: 1, pond: false },
      { x: pondSpot.x, y: pondSpot.y, p: 'sit', face: 1, pond: true },
    ];
  }
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  const pos = pick.pond ? { x: pick.x, y: pick.y } : pickDrySpotNear(pick.x, pick.y);
  return { pos, posture: pick.p, face: pick.face, atPondEdge: pick.pond };
}

function saveLocalState() {
  try {
    const { cx, cy, rx, ry } = getNookLayout(viewWidth, viewHeight);
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        v: 10,
        lanternLevel,
        journalEntries,
        lastVisitedAt: Date.now(),
        figure: {
          nx: (figure.x - cx) / Math.max(1, rx),
          ny: (figure.y - cy) / Math.max(1, ry),
          posture: posture === 'walk' ? 'sit' : posture,
        },
        lantern: {
          nx: (lantern.x - cx) / Math.max(1, rx),
          ny: (lantern.y - cy) / Math.max(1, ry),
        },
        notePos: {
          nx: (notePos.x - cx) / Math.max(1, rx),
          ny: (notePos.y - cy) / Math.max(1, ry),
        },
        tea: {
          nx: (tea.x - cx) / Math.max(1, rx),
          ny: (tea.y - cy) / Math.max(1, ry),
          sips: tea.sips,
          brewedAt: tea.brewedAt,
        },
        pebbles: pebbles.map((pb) => ({
          id: pb.id,
          nx: (pb.x - cx) / Math.max(1, rx),
          ny: (pb.y - cy) / Math.max(1, ry),
          z: pb.falling ? 0 : pb.z,
          tilt: pb.falling ? 0 : pb.tilt,
        })),
      })
    );
  } catch {
    // 무시
  }
}

function loadLocalState(w, h) {
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data) return;
    const { cx, cy, rx, ry } = getNookLayout(w, h);
    // 사용자가 놓아둔 등불·수첩·일지·찻잔·돌멩이는 그대로 복원
    if (data.lantern) {
      lantern = clampToNook(cx + Number(data.lantern.nx || 0) * rx, cy + Number(data.lantern.ny || 0) * ry, w, h);
    }
    if (data.notePos) {
      notePos = clampToNook(cx + Number(data.notePos.nx || 0) * rx, cy + Number(data.notePos.ny || 0) * ry, w, h);
    }
    if (data.tea) {
      const tPos = clampToNook(cx + Number(data.tea.nx || 0) * rx, cy + Number(data.tea.ny || 0) * ry, w, h);
      tea.x = tPos.x;
      tea.y = tPos.y;
      if (typeof data.tea.sips === 'number') {
        tea.sips = Math.max(0, Math.min(4, Math.round(data.tea.sips)));
      }
      if (typeof data.tea.brewedAt === 'number') {
        tea.brewedAt = data.tea.brewedAt;
        const ageMs = Math.max(0, Date.now() - tea.brewedAt);
        tea.warmth = tea.sips > 0 ? Math.max(0, 1 - ageMs / TEA_COOL_MS) : 0;
        tea.steep = tea.sips > 0 ? Math.min(1, 0.1 + ageMs / TEA_STEEP_MS) : 0;
      }
    }
    if (Array.isArray(data.pebbles)) {
      for (const saved of data.pebbles) {
        const pb = pebbles.find((p) => p.id === saved.id);
        if (!pb) continue;
        const pPos = clampToNook(cx + Number(saved.nx || 0) * rx, cy + Number(saved.ny || 0) * ry, w, h);
        pb.x = pPos.x;
        pb.y = pPos.y;
        pb.z = Math.max(0, Math.min(60, Number(saved.z || 0)));
        pb.tilt = Math.max(-1, Math.min(1, Number(saved.tilt || 0)));
      }
    }
    if ([0, 1, 2].includes(data.lanternLevel)) lanternLevel = data.lanternLevel;
    if (Array.isArray(data.journalEntries)) {
      journalEntries = data.journalEntries.filter((e) => e && typeof e.text === 'string' && e.text.trim());
    }

    // 1시간 이상 지나 다시 열었으면, 고양이만 지금 시간대에 어울리는 자리에서 자연스럽게 맞이함
    const elapsedMs = typeof data.lastVisitedAt === 'number' ? Date.now() - data.lastVisitedAt : 0;
    const isLongRevisit = params.get('revisit') === '1' || elapsedMs >= 60 * 60 * 1000;

    if (isLongRevisit && !params.get('posture')) {
      const revisit = pickRevisitCatSpot(w, h, getActivePeriod());
      figure = revisit.pos;
      posture = revisit.posture;
      catState.facing = revisit.face;
      catState.atPondEdge = revisit.atPondEdge;
      if (revisit.atPondEdge) {
        catState.nextPawTapAt = performance.now() + 3000;
      }
    } else if (data.figure) {
      figure = pickDrySpotNear(cx + Number(data.figure.nx || 0) * rx, cy + Number(data.figure.ny || 0) * ry);
      if (!params.get('posture') && ['sit', 'loaf', 'nap'].includes(data.figure.posture)) {
        posture = data.figure.posture;
      }
    }
  } catch {
    // 무시
  }
}

loadLocalState(viewWidth, viewHeight);
// 창을 닫거나 떠날 때 마지막 방문 시각 조용히 갱신
window.addEventListener('pagehide', saveLocalState);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveLocalState();
});

function announce(msg) {
  srStatus.textContent = '';
  requestAnimationFrame(() => {
    srStatus.textContent = msg;
  });
}

function spawnRipple(x, y) {
  if (!alive) return;
  ripples.push({ x, y, start: performance.now(), duration: 1400 });
  if (ripples.length > 10) ripples.shift();
}

function formatEntryDate(ts) {
  const d = new Date(ts);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}월 ${day}일 ${hh}:${mm}`;
}

function renderJournalList() {
  journalCount.textContent = `${journalEntries.length}개의 기록`;
  btnJournalOpen.textContent =
    journalEntries.length > 0 ? `작은 일지 (${journalEntries.length})` : '작은 일지';

  journalList.innerHTML = '';
  if (journalEntries.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'journal-empty';
    empty.textContent = '아직 남겨둔 기록이 없습니다.\n마음이 가는 날에만 짧게 적어두세요.';
    journalList.appendChild(empty);
    return;
  }

  for (const entry of journalEntries) {
    const li = document.createElement('li');
    li.className = 'journal-entry';

    const meta = document.createElement('div');
    meta.className = 'journal-entry-meta';

    const dateWrap = document.createElement('span');
    dateWrap.className = 'journal-entry-date';

    const dot = document.createElement('span');
    const periodKey = ['day', 'dusk', 'night'].includes(entry.period) ? entry.period : 'dusk';
    dot.className = `period-dot is-${periodKey}`;
    dot.setAttribute('aria-hidden', 'true');

    const dateSpan = document.createElement('span');
    const periodLabel = PERIOD_LABELS[entry.period] || '';
    dateSpan.textContent = periodLabel
      ? `${formatEntryDate(entry.createdAt)} · ${periodLabel}`
      : formatEntryDate(entry.createdAt);

    dateWrap.appendChild(dot);
    dateWrap.appendChild(dateSpan);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'journal-entry-del';
    delBtn.textContent = '지우기';
    delBtn.addEventListener('click', () => {
      journalEntries = journalEntries.filter((e) => e.id !== entry.id);
      saveLocalState();
      renderJournalList();
      announce('기록을 지웠습니다.');
    });

    meta.appendChild(dateWrap);
    meta.appendChild(delBtn);

    const p = document.createElement('p');
    p.className = 'journal-entry-text';
    p.textContent = entry.text;

    li.appendChild(meta);
    li.appendChild(p);
    journalList.appendChild(li);
  }
}

function updateUI() {
  const timeBtns = [
    [btnTimeAuto, 'auto'],
    [btnTimeDay, 'day'],
    [btnTimeDusk, 'dusk'],
    [btnTimeNight, 'night'],
  ];
  for (const [btn, mode] of timeBtns) {
    const active = timeMode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  renderJournalList();
}

function openJournal() {
  journalPanel.classList.remove('is-hidden');
  setTimeout(() => journalInput.focus(), 30);
}

function closeJournal() {
  journalPanel.classList.add('is-hidden');
}

function addJournalEntry() {
  const text = journalInput.value.trim().slice(0, 240);
  if (!text) return;
  journalEntries.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    createdAt: Date.now(),
    period: getActivePeriod(),
  });
  journalInput.value = '';
  saveLocalState();
  renderJournalList();
  scheduleCuriosity(notePos.x + 24, notePos.y, 1800);
  announce('일지에 기록을 남겼습니다.');
}

// --- 돌멩이 쌓기/무너짐/물방울 헬퍼 ---
function getPebbleById(id) {
  return pebbles.find((p) => p.id === id) || null;
}

function isDraggableId(id) {
  return id === 'lantern' || id === 'note' || id === 'tea' || (typeof id === 'string' && id.startsWith('pebble-'));
}

function releaseUnsupportedPebbles(removedPb, removedZ) {
  for (const other of pebbles) {
    if (other.id === removedPb.id || other.falling || other.z <= removedZ) continue;
    if (Math.abs(other.x - removedPb.x) <= removedPb.rx + other.rx * 0.9 && Math.abs(other.y - removedPb.y) <= 22) {
      other.wobble = false;
      other.falling = true;
      other.vx = (Math.random() - 0.5) * 46;
      other.vy = (Math.random() - 0.5) * 14;
      other.vz = 14;
      other.splashed = false;
      pebblesNeedSave = true;
    }
  }
}

function settleDroppedPebble(pb) {
  // 아래에 받쳐줄 돌멩이(가장 높은 z 우선) 탐색
  const candidates = pebbles
    .filter((other) => other.id !== pb.id && !other.falling && !other.wobble)
    .sort((a, b) => b.z - a.z);

  let base = null;
  for (const other of candidates) {
    if (Math.abs(pb.x - other.x) <= other.rx * 1.15 + 6 && Math.abs(pb.y - other.y) <= 18) {
      base = other;
      break;
    }
  }

  if (base) {
    const offsetX = pb.x - base.x;
    const sizeRatio = pb.rx / Math.max(1, base.rx);
    const stableLimit = base.rx * (sizeRatio <= 1.08 ? 0.62 : 0.34);
    const wobbleLimit = base.rx * (sizeRatio <= 1.08 ? 0.95 : 0.68);
    const stackTopZ = base.z + base.stackH;

    if (Math.abs(offsetX) <= stableLimit) {
      // 안정적으로 쌓임 (작은 안착 탄성 + 자연스러운 미세 기울기)
      pb.y = base.y + 0.4;
      pb.z = stackTopZ;
      pb.tilt = Math.max(-0.85, Math.min(0.85, offsetX / Math.max(6, base.rx)));
      pb.wobble = false;
      pb.falling = false;
      pb.vx = 0;
      pb.vy = 0;
      pb.vz = 0;
      saveLocalState();
      return;
    }

    if (Math.abs(offsetX) <= wobbleLimit) {
      // 아슬아슬하게 0.4초 흔들리다 옆으로 톡 무너짐
      pb.y = base.y + 0.4;
      pb.z = stackTopZ;
      pb.tilt = offsetX >= 0 ? 0.75 : -0.75;
      pb.wobble = true;
      pb.wobbleTimer = 420;
      pb.wobblePhase = 0;
      pb.wobbleDir = offsetX >= 0 ? 1 : -1;
      pb.falling = false;
      pebblesNeedSave = true;
      return;
    }

    // 중심에서 많이 벗어나면 바로 미끄러져 떨어짐
    pb.z = stackTopZ * 0.75;
    pb.falling = true;
    pb.vx = (offsetX >= 0 ? 1 : -1) * (44 + Math.random() * 18);
    pb.vy = (Math.random() - 0.5) * 16;
    pb.vz = 16;
    pb.splashed = false;
    pebblesNeedSave = true;
    return;
  }

  // 바닥/물가로 내려놓기 (가벼운 무게감으로 톡 떨어짐)
  pb.z = 8;
  pb.tilt = 0;
  pb.wobble = false;
  pb.falling = true;
  pb.vx = 0;
  pb.vy = 0;
  pb.vz = -45;
  pb.splashed = false;
  pebblesNeedSave = true;
}

// --- 히트 테스트 (돌멩이 상단 우선 -> 수첩 -> 차 -> 등불 -> 고양이) ---
function hitTest(clientX, clientY) {
  // 돌멩이는 높이(z)가 높은 위쪽 돌부터 먼저 잡히도록 정렬
  const sortedPebbles = [...pebbles].sort((a, b) => (b.z !== a.z ? b.z - a.z : b.y - a.y));
  for (const pb of sortedPebbles) {
    const pScale = getNookDepthScale(pb.y, viewWidth, viewHeight);
    const pLift = lift[pb.id] || 0;
    const dx = (clientX - pb.x) / ((pb.rx + 8) * pScale);
    const dy = (clientY - (pb.y - pb.z - pLift - 5 * pScale)) / ((pb.ry + 8) * pScale);
    if (dx * dx + dy * dy <= 1.2) return pb.id;
  }

  const tm = ITEM_META.tea;
  const tScale = getNookDepthScale(tea.y, viewWidth, viewHeight);
  const tdx = (clientX - tea.x) / (tm.hitRx * tScale);
  const tdy = (clientY - (tea.y - lift.tea + tm.hitOffsetY * tScale)) / (tm.hitRy * tScale);
  if (tdx * tdx + tdy * tdy <= 1.2) return 'tea';

  const nm = ITEM_META.note;
  const ndx = (clientX - notePos.x) / nm.hitRx;
  const ndy = (clientY - (notePos.y - lift.note + nm.hitOffsetY)) / nm.hitRy;
  if (ndx * ndx + ndy * ndy <= 1.2) return 'note';

  const lm = ITEM_META.lantern;
  const lScale = getNookDepthScale(lantern.y, viewWidth, viewHeight);
  const ldx = (clientX - lantern.x) / (lm.hitRx * lScale);
  const ldy = (clientY - (lantern.y - lift.lantern + lm.hitOffsetY * lScale)) / (lm.hitRy * lScale);
  if (ldx * ldx + ldy * ldy <= 1.15) return 'lantern';

  const fm = ITEM_META.figure;
  const fScale = getNookDepthScale(figure.y, viewWidth, viewHeight);
  const fdx = (clientX - figure.x) / (fm.hitRx * fScale);
  const fdy = (clientY - (figure.y + fm.hitOffsetY * fScale)) / (fm.hitRy * fScale);
  if (fdx * fdx + fdy * fdy <= 1.1) return 'figure';

  return null;
}

function getCanvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (!journalPanel.classList.contains('is-hidden')) {
    closeJournal();
  }

  const pt = getCanvasPoint(e);
  const hit = hitTest(pt.x, pt.y);

  if (isDraggableId(hit)) {
    canvas.setPointerCapture(e.pointerId);
    let target;
    if (hit === 'lantern') target = lantern;
    else if (hit === 'note') target = notePos;
    else if (hit === 'tea') target = tea;
    else {
      target = getPebbleById(hit);
      if (target) {
        const prevZ = target.z;
        target.z = 0;
        target.tilt = 0;
        target.wobble = false;
        target.falling = false;
        target.vx = 0;
        target.vy = 0;
        target.vz = 0;
        releaseUnsupportedPebbles(target, prevZ);
      }
    }

    if (target) {
      dragState = {
        pointerId: e.pointerId,
        id: hit,
        offsetX: pt.x - target.x,
        offsetY: pt.y - target.y,
        startX: pt.x,
        startY: pt.y,
        moved: false,
      };
      canvas.style.cursor = 'grabbing';
      return;
    }
  }

  if (hit === 'figure') {
    catState.earTwitch = performance.now() + 240;
    if (posture !== 'nap') {
      catState.blink = performance.now() + 220;
    }
    return;
  }

  if (hitTestBranch(pt.x, pt.y)) {
    dropBranchLeaf();
    return;
  }

  if (getWaterPresence(pt.x, pt.y, viewWidth, viewHeight) > 0.2) {
    spawnRipple(pt.x, pt.y);
    if (posture !== 'nap' && Math.random() < 0.75) {
      setTimeout(() => {
        catState.lookDir = pt.x >= figure.x ? 'right' : 'left';
        catState.lookHoldUntil = performance.now() + 2400;
        catState.earTwitch = performance.now() + 220;
      }, 400);
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  const pt = getCanvasPoint(e);

  if (dragState && dragState.pointerId === e.pointerId) {
    if (Math.hypot(pt.x - dragState.startX, pt.y - dragState.startY) > 4) {
      dragState.moved = true;
    }
    if (dragState.moved) {
      const next = clampToNook(pt.x - dragState.offsetX, pt.y - dragState.offsetY, viewWidth, viewHeight);
      if (dragState.id === 'lantern') {
        lantern.x = next.x;
        lantern.y = next.y;
      } else if (dragState.id === 'note') {
        notePos.x = next.x;
        notePos.y = next.y;
      } else if (dragState.id === 'tea') {
        tea.x = next.x;
        tea.y = next.y;
      } else if (dragState.id.startsWith('pebble-')) {
        const pb = getPebbleById(dragState.id);
        if (pb) {
          pb.x = next.x;
          pb.y = next.y;
        }
      }
    }
    return;
  }

  hoveredId = hitTest(pt.x, pt.y);
  if (isDraggableId(hoveredId)) {
    canvas.style.cursor = 'grab';
  } else if (
    hitTestBranch(pt.x, pt.y) ||
    getWaterPresence(pt.x, pt.y, viewWidth, viewHeight) > 0.2
  ) {
    canvas.style.cursor = 'pointer';
  } else {
    canvas.style.cursor = 'default';
  }
});

function finishPointer(e) {
  if (!dragState || dragState.pointerId !== e.pointerId) return;
  const { id, moved } = dragState;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  dragState = null;

  if (id === 'lantern') {
    if (moved) {
      if (getWaterPresence(lantern.x, lantern.y, viewWidth, viewHeight) > 0.2) {
        spawnRipple(lantern.x, lantern.y);
      }
      if (lanternLevel > 0) scheduleCuriosity(lantern.x + 56, lantern.y + 18, 2000);
      saveLocalState();
    } else {
      lanternLevel = lanternLevel === 2 ? 1 : lanternLevel === 1 ? 0 : 2;
      if (lanternLevel > 0) scheduleCuriosity(lantern.x + 56, lantern.y + 18, 2200);
      saveLocalState();
      const labels = ['등불을 껐습니다.', '등불을 은은한 불씨로 낮췄습니다.', '등불을 따뜻하게 켰습니다.'];
      announce(labels[lanternLevel]);
    }
  } else if (id === 'note') {
    if (moved) {
      // 수첩은 물에 빠지지 않도록 마른 자리에 안착
      const dry = pickDrySpotNear(notePos.x, notePos.y);
      notePos.x = dry.x;
      notePos.y = dry.y;
      saveLocalState();
    } else {
      openJournal();
    }
  } else if (id === 'tea') {
    if (moved) {
      const dry = pickDrySpotNear(tea.x, tea.y);
      tea.x = dry.x;
      tea.y = dry.y;
      if (tea.sips > 0 && tea.warmth > 0.35 && Math.random() < 0.38) {
        scheduleCuriosity(tea.x + 48, tea.y + 6, 2200);
      }
      saveLocalState();
    } else {
      if (tea.sips > 0) {
        tea.sips -= 1;
        tea.sipAnim = 1.0;
        if (tea.sips === 0) tea.warmth = 0;
        saveLocalState();
        announce(tea.warmth > 0.15 ? '따뜻한 차를 한 모금 마셨습니다.' : '차분하게 식은 차를 한 모금 마셨습니다.');
      } else {
        tea.sips = 4;
        tea.warmth = 1.0;
        tea.steep = 0.06;
        tea.brewedAt = Date.now();
        tea.pourAnim = 1.0;
        saveLocalState();
        // 매번이 아니라 가끔(45%) 고양이가 따뜻한 차 기척에 슬쩍 관심을 보임
        if (Math.random() < 0.45) {
          scheduleCuriosity(tea.x + 50, tea.y + 8, 2500);
        }
        announce('따뜻한 차를 새로 우렸습니다.');
      }
    }
  } else if (id.startsWith('pebble-')) {
    const pb = getPebbleById(id);
    if (pb) {
      if (moved) {
        settleDroppedPebble(pb);
      } else {
        // 톡 클릭하면 가볍게 들썩였다가 내려앉는 손맛 (물가면 잔물결)
        pb.z = Math.max(pb.z, 6);
        pb.falling = true;
        pb.vx = (Math.random() - 0.5) * 14;
        pb.vy = 0;
        pb.vz = 24;
        pb.splashed = false;
        pebblesNeedSave = true;
      }
    }
  }

  const pt = getCanvasPoint(e);
  hoveredId = hitTest(pt.x, pt.y);
  canvas.style.cursor = isDraggableId(hoveredId) ? 'grab' : 'default';
}

canvas.addEventListener('pointerup', finishPointer);
canvas.addEventListener('pointercancel', finishPointer);
canvas.addEventListener('pointerleave', () => {
  if (!dragState) {
    hoveredId = null;
    canvas.style.cursor = 'default';
  }
});

// --- 버튼·일지 이벤트 ---
btnTimeAuto.addEventListener('click', () => {
  timeMode = 'auto';
  autoPeriod = detectClockPeriod();
  updateUI();
});
btnTimeDay.addEventListener('click', () => {
  timeMode = 'day';
  updateUI();
});
btnTimeDusk.addEventListener('click', () => {
  timeMode = 'dusk';
  updateUI();
});
btnTimeNight.addEventListener('click', () => {
  timeMode = 'night';
  updateUI();
});

btnJournalOpen.addEventListener('click', () => {
  if (journalPanel.classList.contains('is-hidden')) openJournal();
  else closeJournal();
});
btnJournalClose.addEventListener('click', closeJournal);

let backupStatusTimer = null;
function showBackupStatus(msg) {
  if (!journalBackupStatus) return;
  journalBackupStatus.textContent = msg;
  if (backupStatusTimer) clearTimeout(backupStatusTimer);
  backupStatusTimer = setTimeout(() => {
    journalBackupStatus.textContent = '브라우저에 자동 저장됩니다';
  }, 4000);
}

if (btnJournalExport) {
  btnJournalExport.addEventListener('click', () => {
    if (journalEntries.length === 0) {
      showBackupStatus('내보낼 일지 기록이 아직 없습니다');
      return;
    }
    const payload = {
      app: 'bbmyworld',
      version: '0.10',
      exportedAt: new Date().toISOString(),
      entries: journalEntries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `bbmyworld-journal-${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showBackupStatus(`${journalEntries.length}개의 기록을 저장했습니다`);
  });
}

if (btnJournalImport && journalImportInput) {
  btnJournalImport.addEventListener('click', () => {
    journalImportInput.value = '';
    journalImportInput.click();
  });

  journalImportInput.addEventListener('change', async () => {
    const file = journalImportInput.files && journalImportInput.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed && parsed.entries) ? parsed.entries : null;
      if (!list) {
        showBackupStatus('올바른 일지 백업 파일이 아닙니다');
        return;
      }
      const existingIds = new Set(journalEntries.map((e) => e.id));
      let added = 0;
      for (const item of list) {
        if (!item || typeof item.text !== 'string' || !item.text.trim()) continue;
        const id = typeof item.id === 'string' && item.id ? item.id : `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        if (existingIds.has(id)) continue;
        existingIds.add(id);
        journalEntries.push({
          id,
          text: item.text.trim().slice(0, 240),
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          period: ['day', 'dusk', 'night'].includes(item.period) ? item.period : 'dusk',
        });
        added += 1;
      }
      journalEntries.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      saveLocalState();
      renderJournalList();
      showBackupStatus(added > 0 ? `${added}개의 기록을 불러왔습니다` : '새로 추가된 기록이 없습니다');
    } catch {
      showBackupStatus('파일을 읽지 못했습니다');
    }
  });
}

journalForm.addEventListener('submit', (e) => {
  e.preventDefault();
  addJournalEntry();
});
journalInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    addJournalEntry();
  } else if (e.key === 'Escape') {
    closeJournal();
  }
});

btnReset.addEventListener('click', () => {
  const init = createInitialPositions(viewWidth, viewHeight);
  figure = init.figure;
  lantern = init.lantern;
  notePos = init.notePos;
  tea = init.tea;
  pebbles = init.pebbles;
  lanternLevel = 2;
  posture = 'sit';
  catState.walkTarget = null;
  catState.pendingCuriosity = null;
  catState.atPondEdge = false;
  saveLocalState();
  updateUI();
  announce('사물 배치를 처음 자리로 복원했습니다. 일지 기록은 유지됩니다.');
});

// --- 리사이즈 ---
function resizeCanvas() {
  const prevLayout = getNookLayout(viewWidth, viewHeight);
  viewWidth = window.innerWidth;
  viewHeight = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(viewWidth * dpr);
  canvas.height = Math.round(viewHeight * dpr);

  const nextLayout = getNookLayout(viewWidth, viewHeight);
  if (prevLayout.rx > 0 && prevLayout.ry > 0) {
    for (const pos of [figure, lantern, notePos, tea, ...pebbles]) {
      const nx = (pos.x - prevLayout.cx) / prevLayout.rx;
      const ny = (pos.y - prevLayout.cy) / prevLayout.ry;
      const clamped = clampToNook(
        nextLayout.cx + nx * nextLayout.rx,
        nextLayout.cy + ny * nextLayout.ry,
        viewWidth,
        viewHeight
      );
      pos.x = clamped.x;
      pos.y = clamped.y;
    }
  }
}
window.addEventListener('resize', resizeCanvas);

// --- 고양이 자율 행동 ---
function updateCatAutonomy(now, dt) {
  if (!alive) return;

  const currentPeriod = getActivePeriod();
  if (currentPeriod !== lastObservedPeriod) {
    lastObservedPeriod = currentPeriod;
    const layout = getNookLayout(viewWidth, viewHeight);
    if (currentPeriod === 'night' && lanternLevel > 0) {
      scheduleCuriosity(lantern.x + 56, lantern.y + 18, 1600);
    } else if (currentPeriod === 'day') {
      scheduleCuriosity(layout.sunSpot.cx, layout.sunSpot.cy + 14, 1600);
    }
  }

  if (now >= catState.nextBlinkAt) {
    catState.blink = now + 180;
    catState.nextBlinkAt = now + 3800 + Math.random() * 4400;
  }
  if (now >= catState.nextEarAt) {
    catState.earTwitch = now + 220;
    catState.nextEarAt = now + 5400 + Math.random() * 7000;
  }
  if (now >= catState.lookHoldUntil && now >= catState.nextGazeAt) {
    const dirs = catState.atPondEdge
      ? ['right', 'down', 'right', 'up']
      : ['out', 'up', 'right', 'left'];
    catState.lookDir = dirs[Math.floor(Math.random() * dirs.length)];
    catState.nextGazeAt = now + 6200 + Math.random() * 6000;
  }

  if (catState.atPondEdge && posture === 'sit' && now >= catState.nextPawTapAt && catState.nextPawTapAt > 0) {
    catState.pawTap = now + 420;
    catState.facing = 1;
    catState.lookDir = 'down';
    catState.lookHoldUntil = now + 2000;
    const { pond } = getNookLayout(viewWidth, viewHeight);
    spawnRipple(pond.cx - pond.rx * 0.72, pond.cy + 8);
    catState.nextPawTapAt = now + 7500 + Math.random() * 8000;
  }

  if (catState.pendingCuriosity && now >= catState.pendingCuriosity.at) {
    const cur = catState.pendingCuriosity;
    catState.pendingCuriosity = null;
    catState.lookDir = cur.lookDir;
    catState.lookHoldUntil = now + 2600;
    catState.earTwitch = now + 220;

    const dist = Math.hypot(cur.targetX - figure.x, cur.targetY - figure.y);
    if (dist > 56 && Math.random() < 0.7) {
      const dest = pickDrySpotNear(cur.targetX, cur.targetY);
      catState.walkTarget = {
        x: dest.x,
        y: dest.y,
        settlePosture: Math.random() < 0.55 ? 'loaf' : 'sit',
        faceDir: null,
        isPondEdge: false,
      };
      catState.atPondEdge = false;
      posture = 'walk';
    }
  }

  if (posture === 'walk' && catState.walkTarget) {
    const dx = catState.walkTarget.x - figure.x;
    const dy = catState.walkTarget.y - figure.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) {
      figure.x = catState.walkTarget.x;
      figure.y = catState.walkTarget.y;
      posture = catState.walkTarget.settlePosture;
      if (catState.walkTarget.faceDir) catState.facing = catState.walkTarget.faceDir;
      catState.atPondEdge = Boolean(catState.walkTarget.isPondEdge);
      catState.nextPawTapAt = catState.atPondEdge ? now + 2400 + Math.random() * 2200 : 0;
      catState.walkTarget = null;
      catState.nextDecisionAt = now + 13000 + Math.random() * 14000;
      saveLocalState();
    } else {
      const speed = 44 * (dt / 1000);
      figure.x += (dx / dist) * Math.min(speed, dist);
      figure.y += (dy / dist) * Math.min(speed, dist);
      if (Math.abs(dx) > 2) catState.facing = dx >= 0 ? 1 : -1;
    }
    return;
  }

  if (now >= catState.nextDecisionAt) {
    catState.nextDecisionAt = now + 14000 + Math.random() * 16000;
    const roll = Math.random();

    if (posture === 'nap') {
      if (roll < 0.35) {
        posture = 'loaf';
        saveLocalState();
      }
      return;
    }

    if (roll < 0.38) {
      posture = posture === 'sit' ? 'loaf' : 'nap';
      if (posture !== 'sit') catState.atPondEdge = false;
      saveLocalState();
    } else if (roll < 0.85) {
      const layout = getNookLayout(viewWidth, viewHeight);
      const period = getActivePeriod();
      const pondSpot = getPondWatchSpot();
      const spots = [
        ...(lanternLevel > 0 ? [{ x: lantern.x + 62, y: lantern.y + 18, p: 'loaf', faceDir: -1, isPondEdge: false }] : []),
        ...(tea.sips > 0 && tea.warmth > 0.25 ? [{ x: tea.x + 52, y: tea.y + 6, p: 'loaf', faceDir: -1, isPondEdge: false }] : []),
        ...(period !== 'night' ? [{ x: layout.sunSpot.cx + (Math.random() - 0.5) * 70, y: layout.sunSpot.cy + 14, p: 'nap', faceDir: 1, isPondEdge: false }] : []),
        { x: pondSpot.x, y: pondSpot.y, p: 'sit', faceDir: 1, isPondEdge: true },
        { x: viewWidth * 0.44, y: layout.ledgeTopY + 34, p: 'sit', faceDir: 1, isPondEdge: false },
        { x: layout.wallRightX + 90, y: viewHeight * 0.79, p: 'loaf', faceDir: 1, isPondEdge: false },
      ];
      const pick = spots[Math.floor(Math.random() * spots.length)];
      const dest = pick.isPondEdge ? { x: pick.x, y: pick.y } : pickDrySpotNear(pick.x, pick.y);
      if (Math.hypot(dest.x - figure.x, dest.y - figure.y) > 44) {
        catState.walkTarget = {
          x: dest.x,
          y: dest.y,
          settlePosture: pick.p,
          faceDir: pick.faceDir,
          isPondEdge: pick.isPondEdge,
        };
        catState.atPondEdge = false;
        posture = 'walk';
      }
    }
  }
}

// --- 차 상태(우러남·식음·애니메이션) & 돌멩이 물리 업데이트 ---
function updateTea(dt) {
  if (tea.pourAnim > 0) {
    tea.pourAnim = Math.max(0, tea.pourAnim - dt / 1500);
  }
  if (tea.sipAnim > 0) {
    tea.sipAnim = Math.max(0, tea.sipAnim - dt / 620);
  }
  if (tea.sips > 0) {
    const ageMs = Math.max(0, Date.now() - tea.brewedAt);
    tea.warmth = Math.max(0, 1 - ageMs / TEA_COOL_MS);
    tea.steep = Math.min(1, 0.08 + ageMs / TEA_STEEP_MS);
  } else {
    tea.warmth = 0;
  }
}

function updatePebbles(now, dt) {
  const dtSec = dt / 1000;
  let anyMoving = false;

  for (const pb of pebbles) {
    if (dragState && dragState.id === pb.id) continue;

    if (pb.wobble) {
      anyMoving = true;
      pb.wobbleTimer -= dt;
      pb.wobblePhase += dt * 0.032;
      if (pb.wobbleTimer <= 0) {
        pb.wobble = false;
        pb.falling = true;
        pb.vx = pb.wobbleDir * (42 + Math.random() * 16);
        pb.vy = (Math.random() - 0.5) * 14;
        pb.vz = 14;
        pb.splashed = false;
      }
      continue;
    }

    if (pb.falling) {
      anyMoving = true;
      pb.vz -= 540 * dtSec;
      pb.z += pb.vz * dtSec;
      pb.x += pb.vx * dtSec;
      pb.y += pb.vy * dtSec;

      const clamped = clampToNook(pb.x, pb.y, viewWidth, viewHeight);
      pb.x = clamped.x;
      pb.y = clamped.y;

      if (pb.z <= 0) {
        pb.z = 0;
        const inWater = getWaterPresence(pb.x, pb.y, viewWidth, viewHeight) > 0.14;
        if (inWater && !pb.splashed) {
          pb.splashed = true;
          spawnRipple(pb.x, pb.y);
          if (pb.rx >= 12) {
            setTimeout(() => spawnRipple(pb.x + 2, pb.y + 1), 160);
          }
          // 가끔(40%) 고양이가 물방울 소리에 귀를 쫑긋하거나 고개를 돌림
          if (posture !== 'nap' && Math.random() < 0.4) {
            catState.earTwitch = now + 240;
            catState.lookDir = pb.x >= figure.x ? 'right' : 'left';
            catState.lookHoldUntil = now + 2200;
          }
        }

        if (!inWater && Math.abs(pb.vz) > 55) {
          pb.vz = -pb.vz * 0.24;
          pb.vx *= 0.58;
          pb.vy *= 0.58;
        } else {
          pb.falling = false;
          pb.vx = 0;
          pb.vy = 0;
          pb.vz = 0;
          pb.tilt = 0;
        }
      }
    }
  }

  if (pebblesNeedSave && !anyMoving) {
    pebblesNeedSave = false;
    saveLocalState();
  }
}

// --- 렌더 루프 ---
let lastFrameTime = performance.now();

function render(now) {
  const dt = Math.min(50, now - lastFrameTime);
  lastFrameTime = now;

  const lerpRate = alive ? 0.22 : 1;
  const liftIds = ['lantern', 'note', 'tea', ...pebbles.map((p) => p.id)];
  for (const id of liftIds) {
    const isPebble = id.startsWith('pebble-');
    const target =
      dragState && dragState.id === id
        ? isPebble
          ? 14
          : 10
        : hoveredId === id && !dragState
        ? 3
        : 0;
    lift[id] += (target - lift[id]) * lerpRate;
    if (Math.abs(target - lift[id]) < 0.05) lift[id] = target;
  }

  updateTea(dt);
  updatePebbles(now, dt);
  updateCatAutonomy(now, dt);
  branchShake = Math.max(0, branchShake - dt * 0.0024);

  for (let i = leaves.length - 1; i >= 0; i--) {
    const lf = leaves[i];
    if (lf.landedAt === 0) {
      lf.y += 0.45 * (dt * 0.14);
      lf.x += lf.vx * (dt / 16.67) + Math.sin(now * 0.003 + lf.phase) * 0.4;
      if (lf.y >= lf.targetY) {
        lf.y = lf.targetY;
        lf.landedAt = now;
        if (getWaterPresence(lf.x, lf.y, viewWidth, viewHeight) > 0.2) {
          spawnRipple(lf.x, lf.y);
        }
      }
    } else {
      const restAge = now - lf.landedAt;
      if (restAge > 6000) {
        lf.alpha = Math.max(0, 0.92 * (1 - (restAge - 6000) / 1800));
        if (lf.alpha <= 0.02) leaves.splice(i, 1);
      }
    }
  }

  const activeCatState = {
    blink: alive && now < catState.blink ? 1 : 0,
    earTwitch: alive && now < catState.earTwitch ? 1 : 0,
    pawTap: alive && now < catState.pawTap ? 1 : 0,
    facing: catState.facing,
    lookDir: catState.lookDir,
  };

  if (alive && now >= nextDewTime) {
    const { pond } = getNookLayout(viewWidth, viewHeight);
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 0.6;
    spawnRipple(pond.cx + Math.cos(a) * pond.rx * r, pond.cy + Math.sin(a) * pond.ry * r);
    nextDewTime = now + 10500 + Math.random() * 6000;
  }

  for (let i = ripples.length - 1; i >= 0; i--) {
    if (now - ripples[i].start >= ripples[i].duration) ripples.splice(i, 1);
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  renderer.renderFrame(
    viewWidth,
    viewHeight,
    {
      figure,
      lantern,
      lanternLevel,
      posture,
      notePos,
      tea,
      pebbles,
      draggingId: dragState ? dragState.id : null,
      hasEntries: journalEntries.length > 0,
      hoveredId,
      alive,
      lift,
      ripples,
      leaves,
      branchShake,
      catState: activeCatState,
      period: getActivePeriod(),
    },
    now
  );
  ctx.restore();

  requestAnimationFrame(render);
}

resizeCanvas();
updateUI();
requestAnimationFrame(render);
