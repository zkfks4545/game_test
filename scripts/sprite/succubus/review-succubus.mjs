// 서큐버스 통합 검수 페이지: 애니메이션(대기·걷기·공격, 원본·전투 배율) + 원화 3장의 파트맵(경계·파츠 단독·메운 곳)
// 실행: node scripts/sprite/succubus/review-succubus.mjs  → _preview/succubus-rig/succubus-review.html (파일만 열어도 보인다)
import fs from 'node:fs'
import path from 'node:path'
import { succubusRig, succubusWalkKeyRig, succubusKissKeyRig } from '../../../src/art/succubus-rig.ts'

const PART_COLORS = ['#7a5cff', '#ff8a3a', '#4fb0e0', '#9cc45e', '#5fdf9a', '#e05a4a', '#f2c14e', '#ff5fd0', '#9af0ff', '#ff3b6e', '#c7ff5f', '#c8c8c8']

// 애니메이션: 프레임마다 팔레트 번호 배열로 줄여 담는다
const palette = []
const pIndex = new Map()
const encode = (frame) => frame.map((c) => {
  if (!c) return 0
  if (!pIndex.has(c)) { pIndex.set(c, palette.length + 1); palette.push(c) }
  return pIndex.get(c)
})
const anims = ['idle', 'walk', 'attack'].map((name) => {
  const a = succubusRig.animation(name)
  return { name, label: a.label, frameMs: a.frameMs, frames: a.poses.map((p) => encode(succubusRig.render(p))) }
})

// 파트맵: 원화 도트, 파츠 소유, 파츠별 레이어(메운 도트 포함)
const maps = [[succubusRig, '대기 원화 (90×133)'], [succubusWalkKeyRig, '걷기 키포즈 (87×134)'], [succubusKissKeyRig, '매혹 키스 키포즈 (110×134)']].map(([rig, title]) => {
  const { w, h, def, frameW } = rig
  const rest = rig.render({ parts: {} })
  const src = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) src.push(encodeOne(rest[(y + def.pad.top) * frameW + x + def.pad.left]))
  return {
    title, w, h,
    parts: def.order.map((p, i) => ({ label: def.labels[p] ?? p, color: PART_COLORS[i % PART_COLORS.length] })),
    src,
    owner: rig.owner.map((p) => (p ? def.order.indexOf(p) : -1)),
    layers: def.order.map((p) => rig.layers[p].map(encodeOne)),
    filled: def.order.map((p) => Array.from(rig.filled[p]).join('')),
  }
})
function encodeOne(c) { return encode([c ?? null])[0] }

const data = { palette, frameW: succubusRig.frameW, frameH: succubusRig.frameH, battle: succubusRig.def.scale, anims, maps }

const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>서큐버스 검수</title>
<style>
:root{--bg:#141022;--panel:#1d1830;--line:#3c325e;--text:#ece6ff;--sub:#b7aed8;--accent:#7a2956}
body{margin:0;background:var(--bg);color:var(--text);font-family:system-ui,"Malgun Gothic",sans-serif}
header{padding:14px 20px;border-bottom:1px solid var(--line)}h1{margin:0;font-size:20px}header p{margin:4px 0 0;color:var(--sub);font-size:13px}
nav{display:flex;gap:6px;padding:10px 20px;flex-wrap:wrap;position:sticky;top:0;background:var(--bg);border-bottom:1px solid var(--line);z-index:2}
button{background:#261f3f;color:var(--text);border:1px solid #4d4278;padding:6px 12px;border-radius:6px;cursor:pointer;font:inherit;font-size:14px}
button.on{background:var(--accent);border-color:#ff8bc8}
section{padding:14px 20px}h2{font-size:17px;margin:4px 0 10px}
.row{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start}
canvas{image-rendering:pixelated;background:var(--panel);border:1px solid var(--line);border-radius:6px}
.cap{font-size:13px;color:var(--sub);margin-top:4px;text-align:center}
.ctl{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 0;font-size:14px}
.legend button{font-size:13px;padding:4px 8px}.sw{display:inline-block;width:11px;height:11px;margin-right:5px;vertical-align:-1px;border:1px solid #000}
.strip{overflow-x:auto;max-width:100%}
.note{font-size:13px;color:var(--sub);max-width:900px;line-height:1.5}
</style></head><body>
<header><h1>서큐버스 스프라이트 검수 — 지금까지의 수정본</h1>
<p>애니메이션: 대기 6F · 걷기 8F · 매혹 키스 8F. 파츠 분할: 대기 원화, 걷기 키포즈, 매혹 키스 키포즈. 걷기·매혹 키스는 파트맵·채움까지 다시 했고, 공격 애니메이션 동작은 아직 다시 짜기 전이다.</p></header>
<nav id="tabs"></nav>
<section id="anim">
  <h2>애니메이션</h2>
  <div class="ctl" id="animBtns"></div>
  <div class="ctl"><button id="play">일시정지</button><button id="prev">◀ 이전 프레임</button><button id="next">다음 프레임 ▶</button>
    <label>속도 <select id="speed"><option value="1">1배</option><option value="0.5">0.5배</option><option value="0.25">0.25배</option></select></label>
    <span id="info"></span></div>
  <div class="row"><div><canvas id="big"></canvas><div class="cap">원본 배율 ×3</div></div><div><canvas id="bat"></canvas><div class="cap">전투 배율(0.5배) ×3</div></div></div>
  <h2 style="margin-top:18px">프레임 나란히</h2><div class="strip"><canvas id="strip"></canvas></div>
</section>
<section id="map">
  <h2>파츠 분할</h2>
  <div class="ctl" id="mapBtns"></div>
  <p class="note">왼쪽: 원화 도트. 가운데: 파트맵 — 파츠 색, 흰 선은 파츠 경계, 초록 선은 10칸 격자(숫자는 좌표). 범례에서 파츠를 누르면 그 파츠만 강조된다.
  오른쪽: 고른 파츠만 떼어 낸 모습 — 원화 도트는 원래 색, 노란 빗금은 가려진 면을 메운 도트.</p>
  <div class="ctl legend" id="legend"></div>
  <div class="row"><div><canvas id="mSrc"></canvas><div class="cap">원화</div></div><div><canvas id="mMap"></canvas><div class="cap">파트맵</div></div><div><canvas id="mPart"></canvas><div class="cap" id="partCap">파츠 단독 (범례에서 고르기)</div></div></div>
</section>
<script>
const D = ${JSON.stringify(data)}
const P = [null, ...D.palette]
const $ = (id) => document.getElementById(id)
// 탭
for (const [id, label] of [['anim', '애니메이션'], ['map', '파츠 분할']]) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => $(id).scrollIntoView({ behavior: 'smooth' }); $('tabs').append(b) }
// ── 애니메이션 ──
const FW = D.frameW, FH = D.frameH, BS = D.battle
let cur = D.anims[0], k = 0, playing = true, last = 0, speed = 1
const big = $('big'), bat = $('bat'); big.width = FW * 3; big.height = FH * 3
const bw = Math.ceil(FW * BS), bh = Math.ceil(FH * BS); bat.width = bw * 3; bat.height = bh * 3
function drawFrame(ctx, f, s, ox = 0, oy = 0) { for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const c = P[f[y * FW + x]]; if (c) { ctx.fillStyle = c; ctx.fillRect(ox + x * s, oy + y * s, s, s) } } }
function draw() {
  const f = cur.frames[k], g = big.getContext('2d'), h = bat.getContext('2d')
  g.clearRect(0, 0, big.width, big.height); h.clearRect(0, 0, bat.width, bat.height)
  drawFrame(g, f, 3)
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) { const c = P[f[Math.min(FH - 1, Math.floor(y / BS)) * FW + Math.min(FW - 1, Math.floor(x / BS))]]; if (c) { h.fillStyle = c; h.fillRect(x * 3, y * 3, 3, 3) } }
  $('info').textContent = cur.label + ' — ' + (k + 1) + ' / ' + cur.frames.length + ' 프레임 (' + cur.frameMs + 'ms)'
}
function strip() {
  const c = $('strip'), s = 2, gap = 6; c.width = cur.frames.length * (FW * s + gap); c.height = FH * s + 18
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#b7aed8'; g.font = '12px sans-serif'
  cur.frames.forEach((f, i) => { drawFrame(g, f, s, i * (FW * s + gap), 0); g.fillText((i + 1) + 'F', i * (FW * s + gap) + 4, FH * s + 14) })
}
function pick(a) { cur = a; k = 0; document.querySelectorAll('#animBtns button').forEach((b, i) => b.className = D.anims[i] === a ? 'on' : ''); draw(); strip() }
D.anims.forEach((a) => { const b = document.createElement('button'); b.textContent = a.label; b.onclick = () => pick(a); $('animBtns').append(b) })
$('play').onclick = () => { playing = !playing; $('play').textContent = playing ? '일시정지' : '재생' }
$('prev').onclick = () => { playing = false; $('play').textContent = '재생'; k = (k - 1 + cur.frames.length) % cur.frames.length; draw() }
$('next').onclick = () => { playing = false; $('play').textContent = '재생'; k = (k + 1) % cur.frames.length; draw() }
$('speed').onchange = (e) => { speed = Number(e.target.value) }
function tick(t) { if (playing && t - last >= cur.frameMs / speed) { last = t; k = (k + 1) % cur.frames.length; draw() } requestAnimationFrame(tick) }
pick(D.anims[0]); requestAnimationFrame(tick)
// ── 파츠 분할 ──
let M = D.maps[0], sel = -1
const S = 5
const hex = (c) => { const n = parseInt(c.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255] }
function size(c) { c.width = M.w * S + 24; c.height = M.h * S + 16 }
function grid(g) { g.fillStyle = 'rgba(0,200,110,.55)'; g.font = '10px monospace'; for (let y = 0; y <= M.h; y += 10) { g.fillRect(24, y * S, M.w * S, 1); g.fillText(y, 2, y * S + 10) } for (let x = 0; x <= M.w; x += 10) { g.fillRect(24 + x * S, 0, 1, M.h * S); g.fillText(x, 24 + x * S + 2, M.h * S + 12) } }
function drawMap() {
  const src = $('mSrc'), map = $('mMap'), part = $('mPart'); [src, map, part].forEach(size)
  const a = src.getContext('2d'), b = map.getContext('2d'), c = part.getContext('2d')
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const i = y * M.w + x, col = P[M.src[i]], o = M.owner[i]
    if (col) { a.fillStyle = col; a.fillRect(24 + x * S, y * S, S, S) }
    if (col && o >= 0) {
      const [r, g2, bl] = hex(col), [pr, pg, pb] = hex(M.parts[o].color), t = sel < 0 ? 0.6 : o === sel ? 0.7 : 0.1
      b.globalAlpha = sel >= 0 && o !== sel ? 0.45 : 1
      b.fillStyle = 'rgb(' + Math.round(r * (1 - t) + pr * t) + ',' + Math.round(g2 * (1 - t) + pg * t) + ',' + Math.round(bl * (1 - t) + pb * t) + ')'
      b.fillRect(24 + x * S, y * S, S, S); b.globalAlpha = 1
    }
    if (sel >= 0) { const v = P[M.layers[sel][i]]; if (v) { c.fillStyle = v; c.fillRect(24 + x * S, y * S, S, S); if (M.filled[sel][i] === '1') { c.fillStyle = 'rgba(255,225,40,.9)'; for (let d = 0; d < S; d += 2) c.fillRect(24 + x * S + d, y * S + (S - 1 - d), 1, 1) } } }
  }
  b.fillStyle = '#fff'
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const o = M.owner[y * M.w + x]; if (o < 0) continue
    const r = x + 1 < M.w ? M.owner[y * M.w + x + 1] : -1, d = y + 1 < M.h ? M.owner[(y + 1) * M.w + x] : -1
    if (r >= 0 && r !== o) b.fillRect(24 + (x + 1) * S - 1, y * S, 1, S)
    if (d >= 0 && d !== o) b.fillRect(24 + x * S, (y + 1) * S - 1, S, 1)
  }
  [a, b, c].forEach(grid)
  $('partCap').textContent = sel < 0 ? '파츠 단독 (범례에서 고르기)' : M.parts[sel].label + ' — 원화 ' + M.owner.filter((o) => o === sel).length + '도트, 메움 ' + [...M.filled[sel]].filter((v) => v === '1').length + '도트'
}
function legend() { const L = $('legend'); L.innerHTML = ''; M.parts.forEach((p, i) => { const b = document.createElement('button'); b.innerHTML = '<span class="sw" style="background:' + p.color + '"></span>' + p.label; b.className = i === sel ? 'on' : ''; b.onclick = () => { sel = sel === i ? -1 : i; legend(); drawMap() }; L.append(b) }) }
D.maps.forEach((m, i) => { const b = document.createElement('button'); b.textContent = m.title; b.onclick = () => { M = m; sel = -1; document.querySelectorAll('#mapBtns button').forEach((x, j) => x.className = j === i ? 'on' : ''); legend(); drawMap() }; $('mapBtns').append(b) })
document.querySelector('#mapBtns button').className = 'on'; legend(); drawMap()
</script></body></html>`
const out = path.resolve(process.cwd(), '_preview/succubus-rig', 'succubus-review.html')
fs.writeFileSync(out, html, 'utf8')
console.log('wrote', out, Math.round(html.length / 1024) + 'KB')
