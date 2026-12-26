(function (global) {
'use strict';

// ==================== 纯逻辑层（可在 Node 中单独自测） ====================
const GRID = 9;
const DIRS = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] };
const DIR_KEYS = ['R', 'L', 'U', 'D'];
const COLORS = ['#4ea8ff', '#ff7a6b', '#2dd4bf', '#ffc857', '#a78bfa', '#5ee08a', '#f472b6', '#fb923c'];
const key = (x, y) => x + ',' + y;

function cells(a) {
  const d = DIRS[a.dir], out = [];
  for (let i = 0; i < a.len; i++) out.push([a.x + d[0] * i, a.y + d[1] * i]);
  return out;
}
function head(a) {
  const d = DIRS[a.dir];
  return [a.x + d[0] * (a.len - 1), a.y + d[1] * (a.len - 1)];
}
function sweep(a) {
  const d = DIRS[a.dir], h = head(a), out = [];
  let x = h[0] + d[0], y = h[1] + d[1];
  while (x >= 0 && x < GRID && y >= 0 && y < GRID) {
    out.push([x, y]);
    x += d[0]; y += d[1];
  }
  return out;
}
function occupiedMap(arrows, exceptId) {
  const m = new Set();
  for (const a of arrows) {
    if (a.id === exceptId) continue;
    for (const [x, y] of cells(a)) m.add(key(x, y));
  }
  return m;
}
function canPull(arrows, a) {
  const m = occupiedMap(arrows, a.id);
  return sweep(a).every(([x, y]) => !m.has(key(x, y)));
}
function pullable(arrows) {
  return arrows.filter((a) => canPull(arrows, a));
}
function solve(arrows) {
  let solutions = 0;
  const LIMIT = 500;
  function dfs(rem) {
    if (solutions >= LIMIT) return;
    if (!rem.length) { solutions++; return; }
    const ps = pullable(rem);
    for (const a of ps) dfs(rem.filter((x) => x.id !== a.id));
  }
  dfs(arrows);
  return { solvable: solutions > 0, solutions };
}

// 逆向构造：先放「最后被抽走」的箭头，再逐层放「更早被抽走」的箭头。
// 放每根新箭头时要求自身滑出路径通畅，因此按放置逆序抽必全通。
function generateLevel(count, rng) {
  const rand = rng || Math.random;
  const maxTries = count >= 6 ? 12 : 4;
  let bestLevel = null, bestSol = Infinity, made = 0;
  for (let attempt = 0; attempt < 120 && made < maxTries && bestSol > 1; attempt++) {
    const placed = [];
    let ok = true;
    for (let k = 0; k < count; k++) {
      const occ = occupiedMap(placed, null);
      const sweepSet = new Set();
      for (const p of placed) for (const [x, y] of sweep(p)) sweepSet.add(key(x, y));
      const cand = [];
      for (const dir of DIR_KEYS) {
        const d = DIRS[dir];
        for (let len = 2; len <= 4; len++) {
          for (let y = 0; y < GRID; y++) {
            for (let x = 0; x < GRID; x++) {
              const a = { id: 'a' + k, x, y, dir, len, color: COLORS[k % COLORS.length] };
              const cs = cells(a);
              if (cs.some(([cx, cy]) => cx < 0 || cx >= GRID || cy < 0 || cy >= GRID)) continue;
              if (cs.some(([cx, cy]) => occ.has(key(cx, cy)))) continue;
              const sw = sweep(a);
              if (sw.some(([sx, sy]) => occ.has(key(sx, sy)))) continue;
              let blocks = 0;
              for (const [cx, cy] of cs) if (sweepSet.has(key(cx, cy))) blocks++;
              cand.push({ a, blocks });
            }
          }
        }
      }
      if (!cand.length) { ok = false; break; }
      const maxB = Math.max.apply(null, cand.map((c) => c.blocks));
      const pool = maxB > 0 ? cand.filter((c) => c.blocks >= Math.max(1, maxB - 1)) : cand;
      placed.push(pool[Math.floor(rand() * pool.length)].a);
    }
    if (!ok) continue;
    const info = solve(placed);
    if (info.solvable) {
      made++;
      if (info.solutions < bestSol) { bestSol = info.solutions; bestLevel = { arrows: placed, info }; }
    }
  }
  if (bestLevel) return bestLevel;
  if (count <= 3) {
    return { arrows: [{ id: 'a0', x: 1, y: 1, dir: 'R', len: 3, color: COLORS[0] }], info: { solvable: true, solutions: 1 } };
  }
  return generateLevel(count - 1, rng);
}

const Logic = { GRID, DIRS, COLORS, cells, head, sweep, canPull, pullable, solve, generateLevel };
if (typeof module !== 'undefined' && module.exports) module.exports = Logic;
if (typeof document === 'undefined') return;

// ==================== 渲染与交互层 ====================
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const el = (id) => document.getElementById(id);
const ui = {
  lv: el('lv'), left: el('left'), hearts: el('hearts'), time: el('time'),
  timeBar: el('timeBar'), best: el('best'), toast: el('toast'),
  overlay: el('overlay'), ovTitle: el('ovTitle'), ovText: el('ovText'), ovBtn: el('ovBtn')
};

let level = 1, arrows = [], lives = 3, timeLeft = 60, timeMax = 60;
let anim = null, drag = null, hintId = null, hintUntil = 0, overlayMode = null;
let best = 1;
try { best = parseInt(localStorage.getItem('arrow_escape_best') || '1', 10) || 1; } catch (e) {}
let S = 600, dpr = 1, lastTs = 0, lastSec = -1, toastTimer = null;

function countForLevel(lv) { return Math.min(10, 2 + lv); }
function timeForLevel(lv) { return 45 + countForLevel(lv) * 3; }

function resize() {
  const rect = canvas.getBoundingClientRect();
  S = rect.width || 600;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(S * dpr);
  canvas.height = Math.round(S * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);

function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1400);
}

function syncHud() {
  ui.lv.textContent = level;
  ui.left.textContent = arrows.length;
  let h = '';
  for (let i = 0; i < 3; i++) h += i < lives ? '♥' : '<span class="off">♥</span>';
  ui.hearts.innerHTML = h;
  ui.time.textContent = Math.ceil(timeLeft);
  const pct = Math.max(0, Math.min(1, timeLeft / timeMax));
  ui.timeBar.style.width = (pct * 100) + '%';
  ui.timeBar.classList.toggle('urgent', pct < 0.25);
  ui.best.textContent = best;
}

function startLevel(lv) {
  level = lv;
  const n = countForLevel(lv);
  const gen = generateLevel(n);
  arrows = gen.arrows;
  lives = 3;
  timeMax = timeForLevel(lv);
  timeLeft = timeMax;
  anim = null; drag = null; hintId = null; overlayMode = null;
  ui.overlay.classList.remove('show');
  if (level > best) {
    best = level;
    try { localStorage.setItem('arrow_escape_best', String(best)); } catch (e) {}
  }
  syncHud();
  toast('第 ' + level + ' 关 · ' + n + ' 根箭头');
}

function showOverlay(mode, title, text, btnText) {
  overlayMode = mode;
  ui.ovTitle.textContent = title;
  ui.ovText.textContent = text;
  ui.ovBtn.textContent = btnText;
  ui.overlay.classList.add('show');
}

function hitArrow(px, py) {
  const cell = S / GRID;
  const cx = Math.floor(px / cell), cy = Math.floor(py / cell);
  for (let i = arrows.length - 1; i >= 0; i--) {
    for (const [x, y] of cells(arrows[i])) {
      if (x === cx && y === cy) return arrows[i];
    }
  }
  return null;
}

function triggerPull(a) {
  if (anim || overlayMode || arrows.indexOf(a) < 0) return;
  if (canPull(arrows, a)) {
    anim = { type: 'out', arrow: a, t: 0, dur: 0.24 };
  } else {
    anim = { type: 'bounce', arrow: a, t: 0, dur: 0.3 };
    lives--;
    syncHud();
    if (navigator.vibrate) navigator.vibrate(60);
    if (lives <= 0) {
      setTimeout(() => showOverlay('retry', '挑战失败', '生命用完了，再来一次吧', '重开本关'), 320);
    }
  }
}

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
canvas.addEventListener('pointerdown', (e) => {
  if (anim || overlayMode) return;
  const [px, py] = pointerPos(e);
  const a = hitArrow(px, py);
  if (!a) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { arrow: a, x: px, y: py, offset: 0, moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const [px, py] = pointerPos(e);
  const d = DIRS[drag.arrow.dir];
  const cell = S / GRID;
  const proj = ((px - drag.x) * d[0] + (py - drag.y) * d[1]) / cell;
  if (Math.abs(px - drag.x) + Math.abs(py - drag.y) > 6) drag.moved = true;
  drag.offset = Math.max(0, Math.min(0.45, proj)) * cell;
});
canvas.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const a = drag.arrow;
  drag = null;
  triggerPull(a);
});
canvas.addEventListener('pointercancel', () => { drag = null; });

el('btnNext').addEventListener('click', () => startLevel(level));
el('btnHint').addEventListener('click', () => {
  if (anim || overlayMode) return;
  const ps = pullable(arrows);
  if (!ps.length) { toast('没有可抽的箭头'); return; }
  hintId = ps[0].id;
  hintUntil = performance.now() + 1600;
  toast('高亮的就是可抽的');
});
ui.ovBtn.addEventListener('click', () => {
  if (overlayMode === 'win') startLevel(level + 1);
  else startLevel(level);
});

function drawArrow(a, offsetPx, flash) {
  const cell = S / GRID;
  const d = DIRS[a.dir];
  const perp = [-d[1], d[0]];
  const p = (i) => [(a.x + d[0] * i + 0.5) * cell + d[0] * offsetPx,
                    (a.y + d[1] * i + 0.5) * cell + d[1] * offsetPx];
  const p0 = p(0), pLast = p(a.len - 1);
  const tip = [pLast[0] + d[0] * cell * 0.34, pLast[1] + d[1] * cell * 0.34];
  const base = [pLast[0] - d[0] * cell * 0.12, pLast[1] - d[1] * cell * 0.12];
  const b1 = [base[0] + perp[0] * cell * 0.42, base[1] + perp[1] * cell * 0.42];
  const b2 = [base[0] - perp[0] * cell * 0.42, base[1] - perp[1] * cell * 0.42];
  const w = cell * 0.52;
  const hint = (hintId === a.id && performance.now() < hintUntil);

  function paint(color, extra, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = w + extra;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(pLast[0], pLast[1]); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tip[0] + d[0] * extra * 0.5, tip[1] + d[1] * extra * 0.5);
    ctx.lineTo(b1[0] + perp[0] * extra * 0.4, b1[1] + perp[1] * extra * 0.4);
    ctx.lineTo(b2[0] - perp[0] * extra * 0.4, b2[1] - perp[1] * extra * 0.4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  paint('#101725', 9, 1);
  if (hint) paint('#ffffff', 8, 0.65);
  paint(flash ? '#ff5d6c' : a.color, 0, 1);
}

function draw(now) {
  const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0;
  lastTs = now;
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = '#101725';
  ctx.fillRect(0, 0, S, S);
  const cell = S / GRID;
  ctx.strokeStyle = 'rgba(255,255,255,.045)';
  ctx.lineWidth = 1;
  for (let i = 1; i < GRID; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(S, i * cell); ctx.stroke();
  }

  let animArrow = null, animOffset = 0, animFlash = false;
  if (anim) {
    anim.t += dt;
    const p = Math.min(1, anim.t / anim.dur);
    animArrow = anim.arrow;
    if (anim.type === 'out') {
      const ease = 1 - Math.pow(1 - p, 3);
      animOffset = ease * (GRID + 3) * cell;
    } else {
      animOffset = Math.sin(Math.PI * p) * cell * 0.42;
      animFlash = true;
    }
  }

  const list = arrows.filter((a) => a !== animArrow);
  if (anim) list.push(animArrow);
  for (const a of list) {
    let offset = 0, flash = false;
    if (a === animArrow) { offset = animOffset; flash = animFlash; }
    else if (drag && drag.arrow === a) { offset = drag.offset; }
    drawArrow(a, offset, flash);
  }

  if (anim && anim.t >= anim.dur) {
    const a = anim.arrow, finishedType = anim.type;
    anim = null;
    if (finishedType === 'out') {
      const idx = arrows.indexOf(a);
      if (idx >= 0) arrows.splice(idx, 1);
    }
    syncHud();
    if (arrows.length === 0 && !overlayMode) {
      showOverlay('win', '过关！', '第 ' + level + ' 关清空，继续下一关', '下一关');
    }
  }

  if (!overlayMode && !anim) {
    timeLeft -= dt;
    if (timeLeft <= 0) {
      timeLeft = 0;
      showOverlay('retry', '时间到了', '倒计时归零，重开本关再试', '重开本关');
    }
    const sec = Math.ceil(timeLeft);
    if (sec !== lastSec) { lastSec = sec; syncHud(); }
  }
  requestAnimationFrame(draw);
}

resize();
startLevel(1);
requestAnimationFrame(draw);
})(typeof window !== 'undefined' ? window : globalThis);
