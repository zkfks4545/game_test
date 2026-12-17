// 서큐버스 리그 검수 출력: 파트맵(대기·걷기 키포즈·매혹 키스 키포즈), 애니메이션 시트, 전투 배율 시트, 재생 뷰어.
// 실행: node scripts/sprite/succubus/render-succubus.mjs   (작업 폴더 = 저장소 루트)
import fs from 'node:fs'
import path from 'node:path'
import { succubusRig, succubusWalkKeyRig, succubusKissKeyRig } from '../../../src/art/succubus-rig.ts'
import { succubusRows, succubusPalette } from '../../../src/art/succubus-side-source.ts'
import { succubusWalkRows } from '../../../src/art/succubus-walk-source.ts'
import { succubusAttackRows } from '../../../src/art/succubus-attack-source.ts'
import { writePng, hexRgb, encodeGif } from '../../pixel-io.mjs'

const out = (f) => path.resolve(process.cwd(), '_preview/succubus-rig', f)
const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const PART_COLORS = ['#7a5cff', '#ff8a3a', '#4fb0e0', '#9cc45e', '#5fdf9a', '#e05a4a', '#f2c14e', '#ff5fd0', '#9af0ff', '#ff3b6e', '#c7ff5f', '#a8385a']
const BG = [24, 20, 32]

function canvas(W, H) {
  const buf = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) { buf[i * 4] = BG[0]; buf[i * 4 + 1] = BG[1]; buf[i * 4 + 2] = BG[2]; buf[i * 4 + 3] = 255 }
  const put = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return
    const p = (y * W + x) * 4
    buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = 255
  }
  const block = (x, y, s, c) => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) put(x + i, y + j, c) }
  return { buf, put, block, W, H }
}
const rgbOf = (hex) => hexRgb(hex.slice(0, 7))

/** 파트맵: 위는 원화 위 파츠 색 오버레이(10칸 격자), 아래는 파츠별 단독 렌더(메운 픽셀은 밝게) */
function partmap(rig, file) {
  const { w, h, owner, def, frameW: fw, frameH: fh } = rig
  const S = 5, T = 2, cols = 6
  const order = def.order
  const thumbRows = Math.ceil(order.length / cols)
  const W = Math.max(w * S + 16, cols * (fw * T + 8) + 8)
  const H = 16 + h * S + thumbRows * (fh * T + 8)
  const c = canvas(W, H)
  const rest = rig.render({ parts: {} })
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const part = owner[y * w + x]
    const src = rest[(y + def.pad.top) * fw + x + def.pad.left]
    if (!part || !src) continue
    const [sr, sg, sb] = rgbOf(src)
    const [pr, pg, pb] = rgbOf(PART_COLORS[order.indexOf(part) % PART_COLORS.length])
    c.block(8 + x * S, 8 + y * S, S, [Math.round(sr * 0.4 + pr * 0.6), Math.round(sg * 0.4 + pg * 0.6), Math.round(sb * 0.4 + pb * 0.6)])
  }
  for (let y = 0; y <= h; y += 10) for (let x = 0; x < w * S; x++) c.put(8 + x, 8 + y * S, [0, 200, 110])
  for (let x = 0; x <= w; x += 10) for (let y = 0; y < h * S; y++) c.put(8 + x * S, 8 + y, [0, 200, 110])
  order.forEach((part, idx) => {
    const px = rig.render({ parts: {} }, part)
    const ox = 8 + (idx % cols) * (fw * T + 8)
    const oy = 16 + h * S + Math.floor(idx / cols) * (fh * T + 8)
    const mark = rig.filled[part]
    const layer = rig.layers[part]
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const sx = x - def.pad.left, sy = y - def.pad.top
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue
      const v = layer[sy * w + sx]
      if (!v) continue
      let col = rgbOf(v)
      if (mark[sy * w + sx]) col = col.map((k) => Math.min(255, k + 70))
      c.block(ox + x * T, oy + y * T, T, col)
    }
    for (let x = 0; x < fw * T; x++) c.put(ox + x, oy - 2, rgbOf(PART_COLORS[idx % PART_COLORS.length]))
  })
  writePng(out(file), W, H, c.buf)
  console.log(`partmap ${file}: ${order.map((p, i) => `${p}=${PART_COLORS[i % PART_COLORS.length]}`).join(' ')}`)
}

partmap(succubusRig, 'succubus-partmap-idle.png')
partmap(succubusWalkKeyRig, 'succubus-partmap-walk.png')
partmap(succubusKissKeyRig, 'succubus-partmap-kiss.png')

// 파트맵 검수 페이지: 원화 위 파츠 색 오버레이(좌표 격자) + 파츠 단독 보기(원본 픽셀 / 메운 픽셀 구분)
{
  const rigs = [[succubusRig, '대기 원화 90×133'], [succubusWalkKeyRig, '걷기 키포즈 87×134'], [succubusKissKeyRig, '매혹 키스 키포즈 110×134']]
  const data = rigs.map(([rig, title]) => {
    const rest = rig.render({ parts: {} })
    const { w, h, def } = rig
    const src = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) src.push(rest[(y + def.pad.top) * rig.frameW + x + def.pad.left] ?? null)
    return {
      title, w, h,
      parts: def.order.map((p) => ({ id: p, label: def.labels[p] ?? p })),
      src,
      owner: rig.owner.map((p) => (p ? def.order.indexOf(p) : -1)),
      layers: def.order.map((p) => rig.layers[p]),
      filled: def.order.map((p) => Array.from(rig.filled[p])),
    }
  })
  fs.writeFileSync(out('succubus-partmap.html'), `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>서큐버스 파트맵</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#141022;color:#ece6ff;padding:16px}
.tabs button,.legend button{background:#261f3f;color:#ece6ff;border:1px solid #4d4278;padding:5px 10px;border-radius:6px;cursor:pointer;margin:2px}
.tabs button.on{background:#7a2956}.legend button.on{outline:2px solid #fff}
.row{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-top:10px}canvas{image-rendering:pixelated;background:#2a2f3a;border:1px solid #3c325e}
.sw{display:inline-block;width:12px;height:12px;vertical-align:middle;margin-right:4px;border:1px solid #000}small{color:#b7aed8}</style></head><body>
<h3 style="margin:0 0 6px">서큐버스 파트맵 검수</h3>
<small>왼쪽: 원화 위 파츠 색(초록 선 = 10칸 격자, 좌표 표시). 오른쪽: 고른 파츠만 — 원본 픽셀은 원래 색, 메워 그린 픽셀은 노란 테두리 점. 범례를 누르면 그 파츠만 강조.</small>
<div class="tabs" id="tabs"></div><div class="legend" id="legend"></div>
<div class="row"><canvas id="map"></canvas><canvas id="part"></canvas></div><div id="info"></div>
<script>
const D=${JSON.stringify(data)};const COL=${JSON.stringify(PART_COLORS)};const S=6;
let cur=D[0],sel=-1;
const map=document.getElementById('map'),part=document.getElementById('part');
function hex(c){const n=parseInt(c.slice(1,7),16);return[n>>16&255,n>>8&255,n&255]}
function draw(){const {w,h}=cur;map.width=part.width=w*S+30;map.height=part.height=h*S+20;
const g=map.getContext('2d'),q=part.getContext('2d');g.fillStyle=q.fillStyle='#2a2f3a';g.fillRect(0,0,map.width,map.height);q.fillRect(0,0,part.width,part.height);
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,c=cur.src[i];const o=cur.owner[i];
if(c&&o>=0){const [r,gg,b]=hex(c),[pr,pg,pb]=hex(COL[o%COL.length]);const k=sel<0?0.6:(o===sel?0.7:0.12);
g.fillStyle='rgb('+Math.round(r*(1-k)+pr*k)+','+Math.round(gg*(1-k)+pg*k)+','+Math.round(b*(1-k)+pb*k)+')';if(sel>=0&&o!==sel)g.globalAlpha=0.45;g.fillRect(30+x*S,y*S,S,S);g.globalAlpha=1}
if(sel>=0){const v=cur.layers[sel][i];if(v){q.fillStyle=v;q.fillRect(30+x*S,y*S,S,S);if(cur.filled[sel][i]){q.strokeStyle='#ffe14d';q.strokeRect(30+x*S+1.5,y*S+1.5,S-3,S-3)}}}}
for(const c of[g,q]){c.fillStyle='#00c86e';c.font='10px monospace';for(let y=0;y<=h;y+=10){c.fillRect(30,y*S,w*S,1);c.fillText(y,2,y*S+10)}for(let x=0;x<=w;x+=10){c.fillRect(30+x*S,0,1,h*S);c.fillText(x,30+x*S+2,h*S+14)}}
const n=sel<0?0:cur.filled[sel].reduce((a,b)=>a+b,0),m=sel<0?0:cur.owner.filter(o=>o===sel).length;
document.getElementById('info').textContent=sel<0?'파츠를 고르세요':cur.parts[sel].label+' ('+cur.parts[sel].id+') — 원본 '+m+'픽셀, 메움 '+n+'픽셀'}
function legend(){const L=document.getElementById('legend');L.innerHTML='';cur.parts.forEach((p,i)=>{const b=document.createElement('button');b.innerHTML='<span class=sw style="background:'+COL[i%COL.length]+'"></span>'+p.label;b.className=i===sel?'on':'';b.onclick=()=>{sel=sel===i?-1:i;legend();draw()};L.appendChild(b)})}
D.forEach((d,i)=>{const b=document.createElement('button');b.textContent=d.title;b.onclick=()=>{cur=d;sel=-1;document.querySelectorAll('#tabs button').forEach((x,j)=>x.className=j===i?'on':'');legend();draw()};document.getElementById('tabs').appendChild(b)});
document.querySelector('#tabs button').className='on';legend();draw();
</script></body></html>`, 'utf8')
  console.log('partmap page: succubus-partmap.html')
}

// 애니메이션 시트 (원본 배율 x2, 가로 줄 = 원화 바닥선)
const anims = ['idle', 'walk', 'attack']
const fw = succubusRig.frameW, fh = succubusRig.frameH
const cols = Math.max(...anims.map((a) => succubusRig.animation(a).poses.length))
const frames = Object.fromEntries(anims.map((a) => [a, succubusRig.animation(a).poses.map((p) => succubusRig.render(p))]))
{
  const S = 2
  const c = canvas(cols * fw * S, anims.length * fh * S)
  const groundY = succubusRig.def.pad.top + 130
  anims.forEach((a, r) => frames[a].forEach((f, col) => {
    for (let x = 0; x < fw * S; x++) c.put(col * fw * S + x, (r * fh + groundY) * S, [70, 60, 100])
    for (let y = 0; y < fh * S; y++) c.put(col * fw * S, r * fh * S + y, [62, 54, 88])
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const v = f[y * fw + x]
      if (v) c.block((col * fw + x) * S, (r * fh + y) * S, S, rgbOf(v))
    }
  }))
  writePng(out('succubus-sheet.png'), c.W, c.H, c.buf)
}
let diff = 0
{
  const { left, top } = succubusRig.def.pad
  const f = frames.idle[0]
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    const sx = x - left, sy = y - top
    const ch = succubusRows[sy]?.[sx]
    const src = ch && ch !== '.' ? succubusPalette[CHARS.indexOf(ch)] : null
    if ((f[y * fw + x] ?? null) !== src) diff++
  }
}
console.log(`sheet: succubus-sheet.png (${fw}x${fh}/frame) · Idle F1 vs 원화 diff = ${diff}`)

// 키포즈 리그를 움직이지 않고 합성했을 때 키포즈 원화와 같은지 (걷기 F1, 공격 F4 정점이 이 상태다)
for (const [rig, rows, label] of [[succubusWalkKeyRig, succubusWalkRows, '걷기 키포즈'], [succubusKissKeyRig, succubusAttackRows, '매혹 키스 키포즈']]) {
  const f = rig.render({ parts: {} })
  const { left, top } = rig.def.pad
  let d = 0
  for (let y = 0; y < rig.frameH; y++) for (let x = 0; x < rig.frameW; x++) {
    const ch = rows[y - top]?.[x - left]
    const src = ch && ch !== '.' ? succubusPalette[CHARS.indexOf(ch)] : null
    if ((f[y * rig.frameW + x] ?? null) !== src) d++
  }
  console.log(`${label} 무변형 합성 vs 원화 diff = ${d}`)
}

// 전투 배율 시트: 게임과 같은 0.5배(최근접 샘플)로 줄인 뒤 3배로 확대해 본다
{
  const s = succubusRig.def.scale
  const bw = Math.ceil(fw * s), bh = Math.ceil(fh * s), Z = 3
  const c = canvas(cols * bw * Z, anims.length * bh * Z)
  anims.forEach((a, r) => frames[a].forEach((f, col) => {
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const v = f[Math.min(fh - 1, Math.floor(y / s)) * fw + Math.min(fw - 1, Math.floor(x / s))]
      if (v) c.block((col * bw + x) * Z, (r * bh + y) * Z, Z, rgbOf(v))
    }
  }))
  writePng(out('succubus-sheet-battle.png'), c.W, c.H, c.buf)
}

// 루프 GIF (원본 배율 x2)
for (const a of anims) {
  if (!frames[a].length) continue
  fs.writeFileSync(out(`succubus-${a}.gif`), encodeGif(frames[a], fw, fh, 2, false, succubusRig.animation(a).frameMs))
}

// 재생 뷰어 (왼쪽: 원본 x3, 오른쪽: 전투 배율 x3)
const data = anims.map((a) => ({ label: succubusRig.animation(a).label, frameMs: succubusRig.animation(a).frameMs, frames: frames[a] }))
fs.writeFileSync(out('succubus-rig-viewer.html'), `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>서큐버스 리그 뷰어</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#141022;color:#ece6ff;display:flex;flex-direction:column;align-items:center;padding:20px;gap:12px}
button{background:#261f3f;color:#ece6ff;border:1px solid #4d4278;padding:6px 12px;border-radius:6px;cursor:pointer}button.on{background:#7a2956}
canvas{image-rendering:pixelated;background:#1d1830;border:1px solid #3c325e}</style></head><body>
<h3 style="margin:0">서큐버스 · 대기 / 걷기 / 매혹 키스</h3><div id="b"></div>
<div style="display:flex;gap:16px;align-items:flex-end"><canvas id="big"></canvas><canvas id="bat"></canvas></div>
<div id="i"></div><label><input type="checkbox" id="step"> 멈춤 (원본 캔버스를 누르면 다음 프레임)</label>
<script>
const FW=${fw},FH=${fh},S=3,BS=${succubusRig.def.scale},A=${JSON.stringify(data)};
const big=document.getElementById('big'),bat=document.getElementById('bat');big.width=FW*S;big.height=FH*S;
const bw=Math.ceil(FW*BS),bh=Math.ceil(FH*BS);bat.width=bw*3;bat.height=bh*3;
let cur=A[0],k=0,t;
function draw(){const f=cur.frames[k];const g=big.getContext('2d'),h=bat.getContext('2d');g.clearRect(0,0,big.width,big.height);h.clearRect(0,0,bat.width,bat.height);
for(let y=0;y<FH;y++)for(let x=0;x<FW;x++){const c=f[y*FW+x];if(c){g.fillStyle=c;g.fillRect(x*S,y*S,S,S)}}
for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){const c=f[Math.min(FH-1,Math.floor(y/BS))*FW+Math.min(FW-1,Math.floor(x/BS))];if(c){h.fillStyle=c;h.fillRect(x*3,y*3,3,3)}}
document.getElementById('i').textContent=cur.label+' — '+(k+1)+'/'+cur.frames.length+' ('+cur.frameMs+'ms) · 오른쪽: 전투 배율 x3'}
function sel(a){cur=a;k=0;document.querySelectorAll('#b button').forEach((b,i)=>b.className=A[i]===a?'on':'');clearInterval(t);draw();
t=setInterval(()=>{if(document.getElementById('step').checked)return;k=(k+1)%cur.frames.length;draw()},cur.frameMs)}
big.onclick=()=>{k=(k+1)%cur.frames.length;draw()};
A.forEach(a=>{const b=document.createElement('button');b.textContent=a.label;b.onclick=()=>sel(a);document.getElementById('b').appendChild(b)});sel(A[0]);
</script></body></html>`, 'utf8')
console.log('viewer: succubus-rig-viewer.html · gif: succubus-{idle,walk,attack}.gif · 전투 배율: succubus-sheet-battle.png')
