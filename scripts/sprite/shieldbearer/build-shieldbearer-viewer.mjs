import fs from 'node:fs'
import path from 'node:path'
import { shieldbearerRig } from '../../../src/art/shieldbearer-rig.ts'

const fw = shieldbearerRig.frameW
const fh = shieldbearerRig.frameH
const colorMap = new Map()
const palette = []
const encodeLayer = (layer) => {
  const out = []
  for (let i = 0; i < layer.length; i++) {
    const c = layer[i]
    if (!c) { out.push(0); continue }
    let idx = colorMap.get(c)
    if (!idx) { palette.push(c); idx = palette.length; colorMap.set(c, idx) }
    out.push(idx)
  }
  return out
}
const rle = (arr) => {
  const out = []
  for (let i = 0; i < arr.length; ) {
    const v = arr[i]
    let n = 1
    while (i + n < arr.length && arr[i + n] === v) n++
    out.push(n > 1 ? `${v}:${n}` : `${v}`)
    i += n
  }
  return out.join(',')
}

const anims = {
  idle: { label: 'Idle (대기 · 6F)', frameMs: 195, frames: shieldbearerRig.animation('idle').poses.map((p) => encodeLayer(shieldbearerRig.render(p))) },
  walk: { label: 'Walk (중갑 행군 · 6F)', frameMs: 115, frames: shieldbearerRig.animation('walk').poses.map((p) => encodeLayer(shieldbearerRig.render(p))) },
  attack: { label: 'Attack (방패 밀기 · 6F)', frameMs: 90, frames: shieldbearerRig.animation('attack').poses.map((p) => encodeLayer(shieldbearerRig.render(p))) },
}

const payload = {
  w: fw, h: fh, scale: shieldbearerRig.def.scale, palette,
  anims: Object.fromEntries(Object.entries(anims).map(([k, a]) => [k, { label: a.label, frameMs: a.frameMs, frames: a.frames.map(rle) }])),
}

const html = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Shieldbearer (방패병) — Sprite Viewer</title>
  <script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"><\/script>
  <style>canvas { image-rendering: pixelated; image-rendering: crisp-edges; }</style>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen p-5 font-sans">
  <div class="max-w-4xl mx-auto space-y-5">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-rose-300">방패병 (Shieldbearer) — Sprite Viewer</h1>
        <p class="text-xs text-slate-400 mt-1">87×90 Base · Scale 0.58 · 7-Part Rig · 방패 밀기(Shield Push)</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button data-anim="idle" class="anim-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700">Idle (6F)</button>
        <button data-anim="walk" class="anim-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700">Walk (6F)</button>
        <button data-anim="attack" class="anim-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 text-white">Attack · 방패 밀기 (6F)</button>
      </div>
    </header>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="md:col-span-2 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col items-center">
        <div class="w-full flex items-center justify-between text-xs text-slate-400 mb-3">
          <span id="anim-title" class="font-medium text-slate-200">Attack (방패 밀기 · 6F)</span>
          <span id="frame-info">F1 / 6</span>
        </div>
        <div class="bg-slate-950/90 border border-slate-800/80 rounded-xl p-4 flex items-center justify-center min-h-[280px] w-full">
          <canvas id="stage"></canvas>
        </div>
        <div class="w-full flex flex-wrap items-center justify-between gap-2 mt-4">
          <div class="flex items-center gap-2">
            <button id="play-btn" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium">Pause</button>
            <button id="prev-btn" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs">◀</button>
            <button id="next-btn" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs">▶</button>
          </div>
          <div class="flex items-center gap-2 text-xs">
            <label class="flex items-center gap-1.5 cursor-pointer bg-slate-800 px-2.5 py-1.5 rounded-lg">
              <input id="flip-toggle" type="checkbox" checked class="accent-rose-400" />
              <span>Flip (In-Game →)</span>
            </label>
            <select id="zoom-select" class="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs">
              <option value="2">2×</option>
              <option value="3" selected>3×</option>
              <option value="4">4×</option>
            </select>
            <select id="speed-select" class="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs">
              <option value="0.5">0.5×</option>
              <option value="1" selected>1×</option>
              <option value="1.5">1.5×</option>
            </select>
          </div>
        </div>
      </div>
      <div class="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-4">
        <div>
          <h2 class="text-sm font-semibold text-rose-300 mb-2">방패 밀기 동작</h2>
          <ul class="text-xs text-slate-300 space-y-1.5 leading-relaxed">
            <li>• <span class="text-slate-100 font-medium">F1~F2 (준비)</span>: 방패 뒤에 몸을 낮추며 체중을 뒤로 모음</li>
            <li>• <span class="text-slate-100 font-medium">F3~F4 (밀치기)</span>: 타워 실드를 전방으로 강하게 밀어냄</li>
            <li>• <span class="text-slate-100 font-medium">F5~F6 (복귀)</span>: 가드 자세로 자연스럽게 복귀</li>
          </ul>
        </div>
        <div>
          <h2 class="text-sm font-semibold text-rose-300 mb-2">All Frames Strip</h2>
          <div id="strip" class="flex flex-wrap gap-1.5"></div>
        </div>
      </div>
    </div>
  </div>
  <script>
    const DATA = ${JSON.stringify(payload)};
    function decodeRle(str, len) {
      const out = new Uint16Array(len);
      let p = 0;
      for (const tok of str.split(',')) {
        const idx = tok.indexOf(':');
        if (idx < 0) out[p++] = Number(tok);
        else { const v = Number(tok.slice(0, idx)), n = Number(tok.slice(idx + 1)); out.fill(v, p, p + n); p += n; }
      }
      return out;
    }
    const decoded = {};
    for (const [k, a] of Object.entries(DATA.anims)) decoded[k] = { ...a, frames: a.frames.map((s) => decodeRle(s, DATA.w * DATA.h)) };
    let curAnim = 'attack', curFrame = 0, playing = true, flip = true, zoom = 3, speed = 1, lastTick = performance.now();
    const canvas = document.getElementById('stage'), ctx = canvas.getContext('2d');
    const off = document.createElement('canvas'); off.width = DATA.w; off.height = DATA.h; const octx = off.getContext('2d');
    function drawFrame(animKey, idx, targetCtx, targetW, targetH, sc, doFlip) {
      const base = decoded[animKey].frames[idx], img = octx.createImageData(DATA.w, DATA.h), d = img.data;
      for (let i = 0; i < base.length; i++) {
        const ci = base[i]; if (!ci) continue;
        const hex = DATA.palette[ci - 1];
        const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16), p = i * 4;
        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      targetCtx.clearRect(0, 0, targetW, targetH); targetCtx.imageSmoothingEnabled = false;
      targetCtx.save();
      if (doFlip) { targetCtx.translate(targetW, 0); targetCtx.scale(-1, 1); }
      targetCtx.drawImage(off, 0, 0, DATA.w * sc, DATA.h * sc);
      targetCtx.restore();
    }
    function render() {
      const a = decoded[curAnim];
      canvas.width = DATA.w * zoom; canvas.height = DATA.h * zoom;
      drawFrame(curAnim, curFrame, ctx, canvas.width, canvas.height, zoom, flip);
      document.getElementById('anim-title').textContent = a.label;
      document.getElementById('frame-info').textContent = 'F' + (curFrame + 1) + ' / ' + a.frames.length;
      document.querySelectorAll('#strip button').forEach((b, i) => {
        b.classList.toggle('ring-2', i === curFrame); b.classList.toggle('ring-rose-400', i === curFrame);
      });
    }
    function rebuildStrip() {
      const strip = document.getElementById('strip'); strip.innerHTML = '';
      decoded[curAnim].frames.forEach((_, i) => {
        const btn = document.createElement('button');
        btn.className = 'bg-slate-950 border border-slate-800 rounded p-0.5 hover:border-slate-600';
        const c = document.createElement('canvas'); c.width = Math.round(DATA.w * 0.5); c.height = Math.round(DATA.h * 0.5);
        drawFrame(curAnim, i, c.getContext('2d'), c.width, c.height, 0.5, flip);
        btn.appendChild(c);
        btn.onclick = () => { playing = false; document.getElementById('play-btn').textContent = 'Play'; curFrame = i; render(); };
        strip.appendChild(btn);
      });
    }
    document.querySelectorAll('.anim-btn').forEach((btn) => {
      btn.onclick = () => {
        curAnim = btn.dataset.anim; curFrame = 0;
        document.querySelectorAll('.anim-btn').forEach((b) => {
          b.className = 'anim-btn px-3 py-1.5 rounded-lg text-xs font-semibold ' + (b === btn ? 'bg-rose-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700');
        });
        rebuildStrip(); render();
      };
    });
    document.getElementById('play-btn').onclick = () => { playing = !playing; document.getElementById('play-btn').textContent = playing ? 'Pause' : 'Play'; };
    document.getElementById('prev-btn').onclick = () => { playing = false; document.getElementById('play-btn').textContent = 'Play'; const n = decoded[curAnim].frames.length; curFrame = (curFrame - 1 + n) % n; render(); };
    document.getElementById('next-btn').onclick = () => { playing = false; document.getElementById('play-btn').textContent = 'Play'; const n = decoded[curAnim].frames.length; curFrame = (curFrame + 1) % n; render(); };
    document.getElementById('flip-toggle').onchange = (e) => { flip = e.target.checked; rebuildStrip(); render(); };
    document.getElementById('zoom-select').onchange = (e) => { zoom = Number(e.target.value); render(); };
    document.getElementById('speed-select').onchange = (e) => { speed = Number(e.target.value); };
    function loop(now) {
      if (playing && now - lastTick >= decoded[curAnim].frameMs / speed) {
        lastTick = now; curFrame = (curFrame + 1) % decoded[curAnim].frames.length; render();
      }
      requestAnimationFrame(loop);
    }
    rebuildStrip(); render(); requestAnimationFrame(loop);
  <\/script>
</body>
</html>`

fs.writeFileSync(path.resolve(process.cwd(), '_preview/shieldbearer-rig/shieldbearer-rig-viewer.html'), html, 'utf8')
console.log('Wrote _preview/shieldbearer-rig/shieldbearer-rig-viewer.html')
