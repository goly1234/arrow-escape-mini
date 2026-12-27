(function (global) {
'use strict';

// ==================== 纯逻辑层（可在 Node 中单独自测） ====================
const GRID = 11;
const DIRS = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] };
const DIR_KEYS = ['R', 'L', 'U', 'D'];
const CW = ['R', 'D', 'L', 'U'];
const COLORS = ['#4ea8ff', '#ff7a6b', '#2dd4bf', '#ffc857', '#a78bfa', '#5ee08a', '#f472b6', '#fb923c'];
const SUPER_COLOR = '#ffd166';
const key = (x, y) => x + ',' + y;

function turnDir(dir, turn) {
  if (!turn) return dir;
  const i = CW.indexOf(dir);
  return CW[(i + (turn === 'R' ? 1 : 3)) % 4];
}
function finalDir(a) { return turnDir(a.dir, a.turn); }
function bendCell(a) {
  const d = DIRS[a.dir];
  return [a.x + d[0] * (a.len1 - 1), a.y + d[1] * (a.len1 - 1)];
}
function pathCells(a) {
  const out = [], d = DIRS[a.dir];
  for (let i = 0; i < a.len1; i++) out.push([a.x + d[0] * i, a.y + d[1] * i]);
  if (a.turn) {
    const b = bendCell(a), td = DIRS[turnDir(a.dir, a.turn)];
    for (let j = 1; j <= a.len2; j++) out.push([b[0] + td[0] * j, b[1] + td[1] * j]);
  }
  return out;
}
function cells(a) { return pathCells(a); }
function head(a) { const c = pathCells(a); return c[c.length - 1]; }
function sweep(a) {
  const d = DIRS[finalDir(a)], h = head(a), out = [];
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
  if (a.special === 'super') return true;
  const m = occupiedMap(arrows, a.id);
  return sweep(a).every(([x, y]) => !m.has(key(x, y)));
}
function hitDist(arrows, a) {
  if (a.special === 'super') return sweep(a).length;
  const m = occupiedMap(arrows, a.id);
  const sw = sweep(a);
  for (let i = 0; i < sw.length; i++) {
    if (m.has(key(sw[i][0], sw[i][1]))) return i;
  }
  return sw.length;
}
function pullable(arrows) { return arrows.filter((a) => canPull(arrows, a)); }
function solve(arrows, limit) {
  let solutions = 0;
  const LIMIT = limit || 400;
  function dfs(rem) {
    if (solutions >= LIMIT) return;
    if (!rem.length) { solutions++; return; }
    const ps = pullable(rem);
    for (const a of ps) dfs(rem.filter((x) => x.id !== a.id));
  }
  dfs(arrows);
  return { solvable: solutions > 0, solutions };
}

function countForLevel(lv) { return Math.min(14, 2 + lv); }
function bendProb(lv) { return lv <= 2 ? 0 : Math.min(0.72, 0.22 + lv * 0.06); }

function randomCand(rand, k, bend) {
  const dir = DIR_KEYS[Math.floor(rand() * 4)];
  const len1 = 2 + Math.floor(rand() * 3);
  const turn = bend ? (rand() < 0.5 ? 'L' : 'R') : null;
  const len2 = turn ? 2 + Math.floor(rand() * 3) : 0;
  const x = Math.floor(rand() * GRID), y = Math.floor(rand() * GRID);
  return { id: 'a' + k, x, y, dir, len1, turn, len2,
           color: COLORS[k % COLORS.length], special: null };
}

// 逆向构造：先放「最后被抽走」的箭头，再逐层放「更早被抽走」的箭头。
// 每根新箭头必须自身滑出路径通畅（不被更晚抽的箭头阻挡），按放置逆序抽必全通。
// 用随机采样候选代替全枚举，保证 11x11 折线盘面也能快速产关。
function generateLevel(count, lv, rng) {
  const rand = rng || Math.random;
  const bend = bendProb(lv || 1);
  const maxTries = count >= 8 ? 8 : 4;
  let bestLevel = null, bestSol = Infinity, made = 0;
  for (let attempt = 0; attempt < 80 && made < maxTries && bestSol > 1; attempt++) {
    const placed = [];
    let ok = true;
    for (let k = 0; k < count; k++) {
      const occ = occupiedMap(placed, null);
      const sweepSet = new Set();
      for (const p of placed) for (const [x, y] of sweep(p)) sweepSet.add(key(x, y));
      const cand = [];
      const SAMPLES = 260;
      for (let s = 0; s < SAMPLES; s++) {
        const a = randomCand(rand, k, rand() < bend);
        const cs = cells(a);
        if (cs.length !== a.len1 + a.len2) continue;
        if (cs.some(([cx, cy]) => cx < 0 || cx >= GRID || cy < 0 || cy >= GRID)) continue;
        if (cs.some(([cx, cy]) => occ.has(key(cx, cy)))) continue;
        const sw = sweep(a);
        if (sw.some(([sx, sy]) => occ.has(key(sx, sy)))) continue;
        let blocks = 0;
        for (const [cx, cy] of cs) if (sweepSet.has(key(cx, cy))) blocks++;
        cand.push({ a, blocks });
      }
      if (!cand.length) { ok = false; break; }
      cand.sort((u, v) => v.blocks - u.blocks);
      const top = cand.slice(0, Math.max(1, Math.min(24, Math.ceil(cand.length * 0.25))));
      placed.push(top[Math.floor(rand() * top.length)].a);
    }
    if (!ok) continue;
    const info = solve(placed);
    if (info.solvable) {
      made++;
      if (info.solutions < bestSol) { bestSol = info.solutions; bestLevel = { arrows: placed, info }; }
    }
  }
  if (!bestLevel) {
    if (count <= 3) {
      return { arrows: [{ id: 'a0', x: 1, y: 1, dir: 'R', len1: 3, turn: null, len2: 0, color: COLORS[0], special: null }],
               info: { solvable: true, solutions: 1 } };
    }
    return generateLevel(count - 1, lv, rng);
  }
  const arrows = bestLevel.arrows;
  // 超级箭头：低频奖励关（第 5、9、13… 关），无视阻挡并可带走沿途箭头
  if (lv && lv >= 5 && (lv - 5) % 4 === 0) {
    const occ = occupiedMap(arrows, null);
    for (let t = 0; t < 200; t++) {
      const a = randomCand(rand, 'super', false);
      a.len1 = 2 + Math.floor(rand() * 2);
      a.color = SUPER_COLOR;
      a.special = 'super';
      const cs = cells(a);
      if (cs.every(([cx, cy]) => cx >= 0 && cx < GRID && cy >= 0 && cy < GRID && !occ.has(key(cx, cy)))) {
        arrows.push(a);
        break;
      }
    }
  }
  return { arrows, info: bestLevel.info };
}

const Logic = { GRID, DIRS, COLORS, turnDir, finalDir, pathCells, cells, head, sweep,
                canPull, hitDist, pullable, solve, generateLevel, countForLevel, bendProb };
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
let best = 1, recentTimes = [];
try { best = parseInt(localStorage.getItem('arrow_escape_best') || '1', 10) || 1; } catch (e) {}
try { recentTimes = JSON.parse(localStorage.getItem('arrow_escape_times') || '[]'); } catch (e) {}
if (!Array.isArray(recentTimes)) recentTimes = [];
let S = 600, dpr = 1, lastTs = 0, lastSec = -1, toastTimer = null, levelElapsed = 0;

function timeForLevel(lv) {
  if (recentTimes.length >= 2) {
    const avg = recentTimes.reduce((s, v) => s + v, 0) / recentTimes.length;
    return Math.max(25, Math.min(90, Math.round(avg * 1.4 + 6)));
  }
  return 32 + countForLevel(lv) * 3;
}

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
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1600);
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
  const gen = generateLevel(n, lv);
  arrows = gen.arrows;
  lives = 3;
  timeMax = timeForLevel(lv);
  timeLeft = timeMax;
  levelElapsed = 0;
  anim = null; drag = null; hintId = null; overlayMode = null;
  ui.overlay.classList.remove('show');
  if (level > best) {
    best = level;
    try { localStorage.setItem('arrow_escape_best', String(best)); } catch (e) {}
  }
  syncHud();
  const tags = [];
  if (bendProb(lv) > 0) tags.push('弯折');
  if (arrows.some((a) => a.special === 'super')) tags.push('超级箭头');
  toast('第 ' + level + ' 关 · ' + n + ' 根' + (tags.length ? ' · ' + tags.join('/') : ''));
}

function finishLevel() {
  recentTimes.push(Math.max(1, Math.round(levelElapsed)));
  if (recentTimes.length > 5) recentTimes.shift();
  try { localStorage.setItem('arrow_escape_times', JSON.stringify(recentTimes)); } catch (e) {}
  showOverlay('win', '过关！', '用时 ' + Math.round(levelElapsed) + ' 秒 · 下一关时间已按你的节奏调整', '下一关');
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
    let victims = [];
    if (a.special === 'super') {
      const sw = new Set(sweep(a).map(([x, y]) => key(x, y)));
      victims = arrows.filter((b) => b !== a && cells(b).some(([x, y]) => sw.has(key(x, y))));
    }
    anim = { type: 'out', arrow: a, t: 0, dur: 0.3, victims };
  } else {
    const d = hitDist(arrows, a);
    const sw = sweep(a);
    anim = { type: 'bounce', arrow: a, t: 0, dur: 0.36, hitDist: Math.min(d, 1.1),
             hitCell: d < sw.length ? sw[d] : null };
    lives--;
    syncHud();
    if (navigator.vibrate) navigator.vibrate(60);
    if (lives <= 0) {
      setTimeout(() => showOverlay('retry', '挑战失败', '生命用完了，再来一次吧', '重开本关'), 380);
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
  drag = { arrow: a, x: px, y: py, offset: 0 };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const [px, py] = pointerPos(e);
  const d = DIRS[finalDir(drag.arrow)];
  const cell = S / GRID;
  const proj = ((px - drag.x) * d[0] + (py - drag.y) * d[1]) / cell;
  drag.offset = Math.max(0, Math.min(0.45, proj)) * cell;
});
canvas.addEventListener('pointerup', () => {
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

function pathPoint(a, s, cell) {
  const d = DIRS[a.dir], bendS = a.len1 - 1;
  const p0 = [(a.x + 0.5) * cell, (a.y + 0.5) * cell];
  if (!a.turn || s <= bendS) return [p0[0] + d[0] * s * cell, p0[1] + d[1] * s * cell];
  const b = bendCell(a), td = DIRS[turnDir(a.dir, a.turn)];
  return [(b[0] + 0.5 + td[0] * (s - bendS)) * cell,
          (b[1] + 0.5 + td[1] * (s - bendS)) * cell];
}

function drawArrow(a, advance, flash) {
  const cell = S / GRID;
  const L = a.len1 + (a.turn ? a.len2 : 0);
  const startS = advance, endS = advance + L - 1;
  const bendS = a.len1 - 1;
  const pts = [pathPoint(a, startS, cell)];
  if (a.turn && startS < bendS && bendS < endS) {
    pts.push([(bendCell(a)[0] + 0.5) * cell, (bendCell(a)[1] + 0.5) * cell]);
  }
  pts.push(pathPoint(a, endS, cell));
  const tipPt = pts[pts.length - 1];
  const fd = DIRS[finalDir(a)], perp = [-fd[1], fd[0]];
  const tip = [tipPt[0] + fd[0] * cell * 0.3, tipPt[1] + fd[1] * cell * 0.3];
  const base = [tipPt[0] - fd[0] * cell * 0.06, tipPt[1] - fd[1] * cell * 0.06];
  const b1 = [base[0] + perp[0] * cell * 0.24, base[1] + perp[1] * cell * 0.24];
  const b2 = [base[0] - perp[0] * cell * 0.24, base[1] - perp[1] * cell * 0.24];
  const w = a.special === 'super' ? cell * 0.34 : cell * 0.28;
  const hint = (hintId === a.id && performance.now() < hintUntil);

  function paint(color, extra, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = w + extra;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tip[0] + fd[0] * extra * 0.5, tip[1] + fd[1] * extra * 0.5);
    ctx.lineTo(b1[0] + perp[0] * extra * 0.35, b1[1] + perp[1] * extra * 0.35);
    ctx.lineTo(b2[0] - perp[0] * extra * 0.35, b2[1] - perp[1] * extra * 0.35);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  paint('#101725', 5, 1);
  if (hint) paint('#ffffff', 6, 0.75);
  paint(flash ? '#ff5d6c' : (a.special === 'super' && !flash ? SUPER_COLOR : a.color), 0, 1);
  if (a.special === 'super') {
    ctx.save();
    ctx.fillStyle = '#3a2600';
    ctx.font = 'bold ' + Math.round(cell * 0.34) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★', pts[0][0] + fd[0] * cell * 0.5, pts[0][1] + fd[1] * cell * 0.5);
    ctx.restore();
  }
}

function draw(now) {
  const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0;
  lastTs = now;
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = '#101725';
  ctx.fillRect(0, 0, S, S);
  const cell = S / GRID;
  ctx.strokeStyle = 'rgba(255,255,255,.04)';
  ctx.lineWidth = 1;
  for (let i = 1; i < GRID; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(S, i * cell); ctx.stroke();
  }

  let animArrow = null, advance = 0, animFlash = false;
  if (anim) {
    anim.t += dt;
    const p = Math.min(1, anim.t / anim.dur);
    animArrow = anim.arrow;
    if (anim.type === 'out') {
      const ease = 1 - Math.pow(1 - p, 3);
      advance = ease * (GRID + 4);
    } else {
      const travel = anim.hitDist;
      if (p < 0.45) advance = (p / 0.45) * travel;
      else if (p < 0.65) advance = travel;
      else advance = travel * (1 - (p - 0.65) / 0.35);
      animFlash = true;
    }
  }

  const list = arrows.filter((a) => a !== animArrow);
  if (anim) list.push(animArrow);
  for (const a of list) {
    let adv = 0, flash = false;
    if (a === animArrow) { adv = advance; flash = animFlash; }
    else if (drag && drag.arrow === a) { adv = drag.offset / cell; }
    drawArrow(a, adv, flash);
  }

  if (anim && anim.type === 'bounce' && anim.hitCell) {
    const [hx, hy] = anim.hitCell;
    const p = Math.min(1, anim.t / anim.dur);
    ctx.save();
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = '#ff5d6c';
    ctx.lineWidth = 2;
    ctx.strokeRect(hx * cell + 3, hy * cell + 3, cell - 6, cell - 6);
    ctx.restore();
  }

  if (anim && anim.t >= anim.dur) {
    const a = anim.arrow, finishedType = anim.type, victims = anim.victims || [];
    anim = null;
    if (finishedType === 'out') {
      const drop = new Set([a.id].concat(victims.map((v) => v.id)));
      arrows = arrows.filter((x) => !drop.has(x.id));
      if (victims.length) toast('超级箭头带走 ' + victims.length + ' 根');
    }
    syncHud();
    if (arrows.length === 0 && !overlayMode) finishLevel();
  }

  if (!overlayMode && !anim) {
    timeLeft -= dt;
    levelElapsed += dt;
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
