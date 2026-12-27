(function (global) {
'use strict';

// ==================== 纯逻辑层（可在 Node 中单独自测） ====================
const GW = 20, GH = 26;
const DIRS = { R: [1, 0], D: [0, 1], L: [-1, 0], U: [0, -1] };
const DIR_KEYS = ['R', 'D', 'L', 'U'];
const CW = ['R', 'D', 'L', 'U'];
const OPP = { R: 'L', L: 'R', D: 'U', U: 'D' };
const COLORS = ['#63b3ed', '#f472b6', '#68d391', '#f6c744', '#ed8936',
                '#a78bfa', '#4fd1c5', '#fc8181', '#b794f4', '#f6ad55', '#7dd3fc', '#f9a8d4'];
const SUPER_COLOR = '#ffd166';
const BG = '#2b334f';
const key = (x, y) => x + ',' + y;
const inB = (x, y) => x >= 0 && x < GW && y >= 0 && y < GH;

function stepDir(p, q) {
  return p[0] === q[0] ? (q[1] > p[1] ? 'D' : 'U') : (q[0] > p[0] ? 'R' : 'L');
}
function head(line) { return line.path[line.path.length - 1]; }
function sweepToEdge(p, dir) {
  const d = DIRS[dir], out = [];
  let x = p[0] + d[0], y = p[1] + d[1];
  while (inB(x, y)) { out.push([x, y]); x += d[0]; y += d[1]; }
  return out;
}
function occupiedMap(lines, exceptId) {
  const m = new Set();
  for (const l of lines) {
    if (l.id === exceptId) continue;
    for (const [x, y] of l.path) m.add(key(x, y));
  }
  return m;
}
function firstBlockDist(lines, line) {
  if (line.special === 'super') return sweepToEdge(head(line), line.dir).length;
  const occ = occupiedMap(lines, line.id);
  const sw = sweepToEdge(head(line), line.dir);
  for (let i = 0; i < sw.length; i++) {
    if (occ.has(key(sw[i][0], sw[i][1]))) return i;
  }
  return sw.length;
}
function canPull(lines, line) {
  return firstBlockDist(lines, line) === sweepToEdge(head(line), line.dir).length;
}
function pullable(lines) { return lines.filter((l) => canPull(lines, l)); }

function countForLevel(lv) { return Math.min(40, 12 + lv * 2); }
function fillForLevel(lv) { return Math.min(0.78, 0.55 + lv * 0.015); }

// 障碍驱动转弯：从盘边进入，一路直行，遇阻就 90° 转弯绕行，
// 自然形成长直段、回形折返与层层贴边包裹的细线缠绕。
// 末端保证「头部前方到出界全空」，按放置逆序抽必全通。
function buildSnake(occupied, rand, wantLen, hugWeight, id, color) {
  const TRIES = 140;
  for (let t = 0; t < TRIES; t++) {
    const side = Math.floor(rand() * 4);
    let sx, sy, dir;
    if (side === 0) { sx = 0; sy = Math.floor(rand() * GH); dir = 'R'; }
    else if (side === 1) { sx = GW - 1; sy = Math.floor(rand() * GH); dir = 'L'; }
    else if (side === 2) { sx = Math.floor(rand() * GW); sy = 0; dir = 'D'; }
    else { sx = Math.floor(rand() * GW); sy = GH - 1; dir = 'U'; }
    let found = false;
    for (let tries = 0; tries < 40; tries++) {
      if (!occupied.has(key(sx, sy))) { found = true; break; }
      if (side === 0 || side === 1) sy = Math.floor(rand() * GH);
      else sx = Math.floor(rand() * GW);
    }
    if (!found) continue;
    const self = new Set([key(sx, sy)]);
    const path = [[sx, sy]];
    const minLen = 8 + Math.floor(rand() * 10);
    const blocked = (x, y) => !inB(x, y) || occupied.has(key(x, y)) || self.has(key(x, y));
    const sideDirs = (d) => [CW[(CW.indexOf(d) + 1) % 4], CW[(CW.indexOf(d) + 3) % 4]];
    let runLeft = 4 + Math.floor(rand() * 7);
    for (let step = 0; step < wantLen; step++) {
      const last = path[path.length - 1];
      if (runLeft <= 0) {
        const ok = sideDirs(dir).filter((td) => !blocked(last[0] + DIRS[td][0], last[1] + DIRS[td][1]));
        if (ok.length && rand() < 0.78) {
          dir = ok[Math.floor(rand() * ok.length)];
          runLeft = 4 + Math.floor(rand() * 7);
        } else runLeft = 1;
      }
      const d = DIRS[dir];
      let nx = last[0] + d[0], ny = last[1] + d[1];
      if (blocked(nx, ny)) {
        const okTurns = sideDirs(dir).filter((td) => {
          const tv = DIRS[td];
          return !blocked(last[0] + tv[0], last[1] + tv[1]);
        });
        if (!okTurns.length) break;
        dir = okTurns[Math.floor(rand() * okTurns.length)];
        const tv = DIRS[dir];
        nx = last[0] + tv[0]; ny = last[1] + tv[1];
      }
      runLeft--;
      path.push([nx, ny]);
      self.add(key(nx, ny));
      if (path.length >= minLen && rand() < 0.08) {
        const sw = sweepToEdge([nx, ny], dir);
        const tail = new Set(path.slice(-2).map(([x, y]) => key(x, y)));
        if (sw.every(([x, y]) => !occupied.has(key(x, y)) && !tail.has(key(x, y)))) break;
      }
    }
    if (path.length < 10) continue;
    for (let j = path.length - 1; j >= Math.min(9, path.length - 1); j--) {
      const dk = j === path.length - 1 ? dir : stepDir(path[j], path[j + 1]);
      const finalPath = path.slice(0, j + 1);
      const finalSet = new Set(finalPath.map(([x, y]) => key(x, y)));
      const sw = sweepToEdge(finalPath[j], dk);
      if (sw.every(([x, y]) => !occupied.has(key(x, y)) && !finalSet.has(key(x, y)))) {
        return { id, color, special: null, path: finalPath, dir: dk };
      }
    }
  }
  return null;
}

function generateLevel(lv, rng) {
  const rand = rng || Math.random;
  const target = countForLevel(lv);
  const fillTarget = fillForLevel(lv) * GW * GH;
  const lines = [], occupied = new Set();
  for (let i = 0; i < target && occupied.size < fillTarget; i++) {
    const wantLen = 16 + Math.floor(rand() * Math.min(40, 16 + lv * 2));
    const hug = 0.1 + rand() * 0.3;
    const line = buildSnake(occupied, rand, wantLen, hug, 'a' + i, COLORS[i % COLORS.length]);
    if (!line) continue;
    lines.push(line);
    for (const [x, y] of line.path) occupied.add(key(x, y));
  }
  if (lv >= 5 && (lv - 5) % 5 === 0) {
    for (let t = 0; t < 120; t++) {
      const sx = Math.floor(rand() * GW), sy = Math.floor(rand() * GH);
      const line = buildSnake(occupied, rand, 16, 0.3, 'super', SUPER_COLOR);
      if (line && !occupied.has(key(sx, sy))) { line.special = 'super'; lines.push(line); break; }
    }
  }
  // 逆序验证：按放置逆序抽，每根都必须通畅
  let solvable = true;
  const rem = lines.slice();
  while (rem.length) {
    const a = rem.pop();
    if (!canPull(rem, a)) { solvable = false; break; }
  }
  return { lines, solvable, fill: occupied.size / (GW * GH) };
}

const Logic = { GW, GH, DIRS, DIR_KEYS, COLORS, stepDir, head, sweepToEdge,
                occupiedMap, firstBlockDist, canPull, pullable, buildSnake,
                generateLevel, countForLevel, fillForLevel };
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

let level = 1, lines = [], lives = 3, timeLeft = 180, timeMax = 180;
let anim = null, drag = null, hintIds = null, hintUntil = 0, overlayMode = null;
let best = 1, recentTimes = [];
try { best = parseInt(localStorage.getItem('arrow_escape_best') || '1', 10) || 1; } catch (e) {}
try { recentTimes = JSON.parse(localStorage.getItem('arrow_escape_times') || '[]'); } catch (e) {}
if (!Array.isArray(recentTimes)) recentTimes = [];
let W = 600, H = 780, cell = 30, dpr = 1, lastTs = 0, lastSec = -1, toastTimer = null, levelElapsed = 0;

function timeForLevel(lv) {
  if (recentTimes.length >= 2) {
    const avg = recentTimes.reduce((s, v) => s + v, 0) / recentTimes.length;
    return Math.max(60, Math.min(300, Math.round(avg * 1.35 + 15)));
  }
  return 90 + countForLevel(lv) * 3;
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  W = rect.width || 600; H = rect.height || 780;
  cell = W / GW;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);

function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1700);
}
function syncHud() {
  ui.lv.textContent = level;
  ui.left.textContent = lines.length;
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
  const gen = generateLevel(lv);
  lines = gen.lines;
  lives = 3;
  timeMax = timeForLevel(lv);
  timeLeft = timeMax;
  levelElapsed = 0;
  anim = null; drag = null; hintIds = null; overlayMode = null;
  ui.overlay.classList.remove('show');
  if (level > best) {
    best = level;
    try { localStorage.setItem('arrow_escape_best', String(best)); } catch (e) {}
  }
  syncHud();
  toast('第 ' + level + ' 关 · ' + lines.length + ' 条线');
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

function hitLine(px, py) {
  const gx = Math.floor(px / cell), gy = Math.floor(py / cell);
  for (let i = lines.length - 1; i >= 0; i--) {
    for (const [x, y] of lines[i].path) if (x === gx && y === gy) return lines[i];
  }
  return null;
}
function triggerPull(a) {
  if (anim || overlayMode || lines.indexOf(a) < 0) return;
  if (canPull(lines, a)) {
    let victims = [];
    if (a.special === 'super') {
      const sw = new Set(sweepToEdge(head(a), a.dir).map(([x, y]) => key(x, y)));
      victims = lines.filter((b) => b !== a && b.path.some(([x, y]) => sw.has(key(x, y))));
    }
    anim = { type: 'out', line: a, t: 0, dur: 0.36, victims };
  } else {
    const d = firstBlockDist(lines, a);
    const sw = sweepToEdge(head(a), a.dir);
    anim = { type: 'bounce', line: a, t: 0, dur: 0.36, hitDist: Math.min(d, 1.6),
             hitCell: d < sw.length ? sw[d] : null };
    lives--;
    syncHud();
    if (navigator.vibrate) navigator.vibrate(55);
    if (lives <= 0) setTimeout(() => showOverlay('retry', '挑战失败', '生命用完了，再来一次吧', '重开本关'), 380);
  }
}

function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}
canvas.addEventListener('pointerdown', (e) => {
  if (anim || overlayMode) return;
  const [px, py] = pointerPos(e);
  const a = hitLine(px, py);
  if (!a) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { line: a, x: px, y: py, offset: 0 };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const [px, py] = pointerPos(e);
  const d = DIRS[drag.line.dir];
  const proj = ((px - drag.x) * d[0] + (py - drag.y) * d[1]) / cell;
  drag.offset = Math.max(0, Math.min(0.5, proj)) * cell;
});
canvas.addEventListener('pointerup', () => {
  if (!drag) return;
  const a = drag.line;
  drag = null;
  triggerPull(a);
});
canvas.addEventListener('pointercancel', () => { drag = null; });

el('btnNext').addEventListener('click', () => startLevel(level));
el('btnHint').addEventListener('click', () => {
  if (anim || overlayMode) return;
  const ps = pullable(lines);
  if (!ps.length) { toast('没有可抽的线'); return; }
  hintIds = [ps[Math.floor(Math.random() * ps.length)].id];
  hintUntil = performance.now() + 1800;
  toast('高亮的就是可抽的');
});
el('btnGuide').addEventListener('click', () => {
  if (anim || overlayMode) return;
  const ps = pullable(lines);
  hintIds = ps.map((l) => l.id);
  hintUntil = performance.now() + 2200;
  toast('辅助线：当前可抽 ' + ps.length + ' 条');
});
ui.ovBtn.addEventListener('click', () => {
  if (overlayMode === 'win') startLevel(level + 1);
  else startLevel(level);
});

function pathPoint(line, s) {
  const p = line.path, L = p.length - 1;
  if (s <= 0) return [(p[0][0] + 0.5) * cell, (p[0][1] + 0.5) * cell];
  if (s >= L) {
    const d = DIRS[line.dir], h = p[L];
    return [(h[0] + 0.5 + d[0] * (s - L)) * cell, (h[1] + 0.5 + d[1] * (s - L)) * cell];
  }
  const j = Math.floor(s), f = s - j;
  return [((p[j][0] + 0.5) * (1 - f) + (p[j + 1][0] + 0.5) * f) * cell,
          ((p[j][1] + 0.5) * (1 - f) + (p[j + 1][1] + 0.5) * f) * cell];
}

function drawLine(line, advance, flash) {
  const L = line.path.length - 1;
  const startS = advance, endS = advance + L;
  const pts = [pathPoint(line, startS)];
  const first = Math.max(0, Math.ceil(startS));
  const last = Math.min(L, Math.floor(endS));
  for (let j = first; j <= last; j++) pts.push([(line.path[j][0] + 0.5) * cell, (line.path[j][1] + 0.5) * cell]);
  pts.push(pathPoint(line, endS));
  const tipPt = pts[pts.length - 1];
  const fd = DIRS[line.dir], perp = [-fd[1], fd[0]];
  const tip = [tipPt[0] + fd[0] * cell * 0.28, tipPt[1] + fd[1] * cell * 0.28];
  const base = [tipPt[0] - fd[0] * cell * 0.05, tipPt[1] - fd[1] * cell * 0.05];
  const b1 = [base[0] + perp[0] * cell * 0.17, base[1] + perp[1] * cell * 0.17];
  const b2 = [base[0] - perp[0] * cell * 0.17, base[1] - perp[1] * cell * 0.17];
  const w = cell * (line.special === 'super' ? 0.22 : 0.14);
  const hint = hintIds && hintIds.indexOf(line.id) >= 0 && performance.now() < hintUntil;

  function paint(color, extra, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color; ctx.fillStyle = color;
    ctx.lineWidth = w + extra; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tip[0] + fd[0] * extra * 0.5, tip[1] + fd[1] * extra * 0.5);
    ctx.lineTo(b1[0] + perp[0] * extra * 0.4, b1[1] + perp[1] * extra * 0.4);
    ctx.lineTo(b2[0] - perp[0] * extra * 0.4, b2[1] - perp[1] * extra * 0.4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  paint(BG, 2.6, 1);
  if (hint) paint('#ffffff', 3.2, 0.75);
  paint(flash ? '#ff5d6c' : line.color, 0, 1);
}

function draw(now) {
  const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0;
  lastTs = now;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,.03)'; ctx.lineWidth = 1;
  for (let i = 1; i < GW; i++) {
    ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, H); ctx.stroke();
  }
  for (let i = 1; i < GH; i++) {
    ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(W, i * cell); ctx.stroke();
  }

  let animLine = null, advance = 0, animFlash = false;
  if (anim) {
    anim.t += dt;
    const p = Math.min(1, anim.t / anim.dur);
    animLine = anim.line;
    if (anim.type === 'out') {
      const ease = 1 - Math.pow(1 - p, 3);
      advance = ease * (GW + GH + 12);
    } else {
      const travel = anim.hitDist;
      if (p < 0.45) advance = (p / 0.45) * travel;
      else if (p < 0.65) advance = travel;
      else advance = travel * (1 - (p - 0.65) / 0.35);
      animFlash = true;
    }
  }

  const list = lines.filter((l) => l !== animLine);
  if (anim) list.push(animLine);
  for (const l of list) {
    let adv = 0, flash = false;
    if (l === animLine) { adv = advance; flash = animFlash; }
    else if (drag && drag.line === l) { adv = drag.offset / cell; }
    drawLine(l, adv, flash);
  }
  if (anim && anim.type === 'bounce' && anim.hitCell) {
    const [hx, hy] = anim.hitCell, p = Math.min(1, anim.t / anim.dur);
    ctx.save(); ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#ff5d6c'; ctx.lineWidth = 2;
    ctx.strokeRect(hx * cell + 2, hy * cell + 2, cell - 4, cell - 4); ctx.restore();
  }

  if (anim && anim.t >= anim.dur) {
    const a = anim.line, finishedType = anim.type, victims = anim.victims || [];
    anim = null;
    if (finishedType === 'out') {
      const drop = new Set([a.id].concat(victims.map((v) => v.id)));
      lines = lines.filter((x) => !drop.has(x.id));
      if (victims.length) toast('金色线带走 ' + victims.length + ' 条');
    }
    syncHud();
    if (lines.length === 0 && !overlayMode) finishLevel();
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
