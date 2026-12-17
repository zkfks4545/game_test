import fs from 'node:fs'
import path from 'node:path'
import { witchRig, witchAttackFxPoses } from '../../../src/art/witch-rig.ts'

const fw = witchRig.frameW
const fh = witchRig.frameH

const colorMap = new Map()
const palette = []
const encodeLayer = (layer) => {
  const out = []
  for (let i = 0; i < layer.length; i++) {
    const c = layer[i]
    if (!c) { out.push(0); continue }
    let idx = colorMap.get(c)
    if (!idx) {
      palette.push(c)
      idx = palette.length
      colorMap.set(c, idx)
    }
    out.push(idx)
  }
  return out
}

const anims = {
  idle: {
    label: 'Idle (대기 · 6F)',
    frameMs: 185,
    frames: witchRig.animation('idle').poses.map((p) => encodeLayer(witchRig.render(p))),
  },
  walk: {
    label: 'Walk (걷기 · 8F)',
    frameMs: 75,
    frames: witchRig.animation('walk').poses.map((p) => encodeLayer(witchRig.render(p))),
  },
  attack: {
    label: 'Attack (독물약 투척 · 8F)',
    frameMs: 95,
    frames: witchRig.animation('attack').poses.map((p) => encodeLayer(witchRig.render(p))),
    fx: witchAttackFxPoses.map((p) => encodeLayer(witchRig.render(p))),
  },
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

const payload = {
  w: fw,
  h: fh,
  scale: witchRig.def.scale,
  palette,
  anims: Object.fromEntries(
    Object.entries(anims).map(([k, a]) => [
      k,
      {
        label: a.label,
        frameMs: a.frameMs,
        frames: a.frames.map(rle),
        ...(a.fx ? { fx: a.fx.map(rle) } : {}),
      },
    ]),
  ),
}

const html = `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Witch (마녀) — Parts-Rigged Sprite Viewer</title>
  <script src="https://www.gstatic.com/antigravity/web/dev/tailwindcss.min.js"><\/script>
  <style>
    canvas { image-rendering: pixelated; image-rendering: crisp-edges; }
  </style>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen p-5 font-sans">
  <div class="max-w-5xl mx-auto space-y-5">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
      <div>
        <h1 class="text-xl font-bold tracking-tight text-emerald-300">마녀 (Witch) — Parts-Rigged Sprite Viewer</h1>
        <p class="text-xs text-slate-400 mt-1">81×106 Base · 125×120 Padded Frame · Scale 0.56 · Separated Character &amp; Alchemy Potion FX</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button data-anim="idle" class="anim-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white">Idle (6F)</button>
        <button data-anim="walk" class="anim-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700">Walk (8F)</button>
        <button data-anim="attack" class="anim-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-300 hover:bg-slate-700">Attack (8F)</button>
      </div>
    </header>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="md:col-span-2 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col items-center justify-center relative">
        <div class="w-full flex items-center justify-between text-xs text-slate-400 mb-3">
          <span id="anim-title" class="font-medium text-slate-200">Idle (대기 · 6F)</span>
          <span id="frame-info">F1 / 6</span>
        </div>
        <div class="bg-slate-950/90 border border-slate-800/80 rounded-xl p-4 flex items-center justify-center min-h-[300px] w-full">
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
              <input id="fx-toggle" type="checkbox" checked class="accent-emerald-400" />
              <span>FX Layer</span>
            </label>
            <label class="flex items-center gap-1.5 cursor-pointer bg-slate-800 px-2.5 py-1.5 rounded-lg">
              <input id="flip-toggle" type="checkbox" class="accent-emerald-400" />
              <span>Flip (In-Game →)</span>
            </label>
            <select id="zoom-select" class="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs">
              <option value="2">2× Zoom</option>
              <option value="3" selected>3× Zoom</option>
              <option value="4">4× Zoom</option>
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
          <h2 class="text-sm font-semibold text-emerald-300 mb-2">스킬 · 공격 구조</h2>
          <ul class="text-xs text-slate-300 space-y-1.5 leading-relaxed">
            <li>• <span class="text-slate-100 font-medium">Idle (6F)</span>: 호흡, 모자·뒷머리 흔들림, 에메랄드 물약 부유·발광</li>
            <li>• <span class="text-slate-100 font-medium">Walk (8F)</span>: 치마 아래 허벅지 연장(gap-free) + 보폭 스트라이드</li>
            <li>• <span class="text-slate-100 font-medium">Attack (8F)</span>: 3F 충전 와인드업 → F4 물약 투척 릴리즈 → 새 물약 보충</li>
            <li>• <span class="text-slate-100 font-medium">Separated FX</span>: 캐릭터 시트와 분리된 연금술 궤적 · 착탄 독웅덩이</li>
          </ul>
        </div>
        <div>
          <h2 class="text-sm font-semibold text-emerald-300 mb-2">9-Part Rig Hierarchy</h2>
          <div class="grid grid-cols-2 gap-1.5 text-xs text-slate-300">
            <span class="bg-slate-800/80 px-2 py-1 rounded">hat (모자)</span>
            <span class="bg-slate-800/80 px-2 py-1 rounded">head (얼굴)</span>
            <span class="bg-slate-800/80 px-2 py-1 rounded">hairBack (뒷머리)</span>
            <span class="bg-slate-800/80 px-2 py-1 rounded">body (원피스)</span>
            <span class="bg-slate-800/80 px-2 py-1 rounded">armFront (투척팔)</span>
            <span class="bg-slate-800/80 px-2 py-1 rounded">armBack (오른팔)</span>
            <span class="bg-slate-800/80 px-2 py-1 rounded">potion (독물약)</span>
            <span class="bg-slate-800/80 px-2 py-1 rounded">legFront / legBack</span>
          </div>
        </div>
        <div>
          <h2 class="text-sm font-semibold text-emerald-300 mb-2">All Frames Strip</h2>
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
        if (idx < 0) { out[p++] = Number(tok); }
        else {
          const v = Number(tok.slice(0, idx)), n = Number(tok.slice(idx + 1));
          out.fill(v, p, p + n);
          p += n;
        }
      }
      return out;
    }

    const decoded = {};
    for (const [k, a] of Object.entries(DATA.anims)) {
      decoded[k] = {
        ...a,
        frames: a.frames.map((s) => decodeRle(s, DATA.w * DATA.h)),
        fx: a.fx ? a.fx.map((s) => decodeRle(s, DATA.w * DATA.h)) : null,
      };
    }

    let curAnim = 'idle';
    let curFrame = 0;
    let playing = true;
    let showFx = true;
    let flip = false;
    let zoom = 3;
    let speed = 1;
    let lastTick = performance.now();

    const canvas = document.getElementById('stage');
    const ctx = canvas.getContext('2d');
    const off = document.createElement('canvas');
    off.width = DATA.w;
    off.height = DATA.h;
    const octx = off.getContext('2d');

    function drawFrame(animKey, idx, targetCtx, targetW, targetH, sc, doFlip, withFx) {
      const a = decoded[animKey];
      const base = a.frames[idx];
      const fx = withFx && a.fx ? a.fx[idx] : null;
      const img = octx.createImageData(DATA.w, DATA.h);
      const d = img.data;
      for (let i = 0; i < base.length; i++) {
        const ci = (fx && fx[i]) ? fx[i] : base[i];
        if (!ci) continue;
        const hex = DATA.palette[ci - 1];
        let r = 0, g = 0, b = 0;
        if (hex[0] === '#') {
          r = parseInt(hex.slice(1, 3), 16);
          g = parseInt(hex.slice(3, 5), 16);
          b = parseInt(hex.slice(5, 7), 16);
        } else {
          const m = hex.match(/\\d+/g);
          if (m) { r = +m[0]; g = +m[1]; b = +m[2]; }
        }
        const p = i * 4;
        d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      targetCtx.clearRect(0, 0, targetW, targetH);
      targetCtx.imageSmoothingEnabled = false;
      targetCtx.save();
      if (doFlip) {
        targetCtx.translate(targetW, 0);
        targetCtx.scale(-1, 1);
      }
      targetCtx.drawImage(off, 0, 0, DATA.w * sc, DATA.h * sc);
      targetCtx.restore();
    }

    function render() {
      const a = decoded[curAnim];
      canvas.width = DATA.w * zoom;
      canvas.height = DATA.h * zoom;
      drawFrame(curAnim, curFrame, ctx, canvas.width, canvas.height, zoom, flip, showFx);
      document.getElementById('anim-title').textContent = a.label;
      document.getElementById('frame-info').textContent = 'F' + (curFrame + 1) + ' / ' + a.frames.length;
      document.querySelectorAll('#strip button').forEach((b, i) => {
        b.classList.toggle('ring-2', i === curFrame);
        b.classList.toggle('ring-emerald-400', i === curFrame);
      });
    }

    function rebuildStrip() {
      const strip = document.getElementById('strip');
      strip.innerHTML = '';
      const a = decoded[curAnim];
      a.frames.forEach((_, i) => {
        const btn = document.createElement('button');
        btn.className = 'bg-slate-950 border border-slate-800 rounded p-0.5 hover:border-slate-600';
        const c = document.createElement('canvas');
        c.width = Math.round(DATA.w * 0.5);
        c.height = Math.round(DATA.h * 0.5);
        drawFrame(curAnim, i, c.getContext('2d'), c.width, c.height, 0.5, flip, showFx);
        btn.appendChild(c);
        btn.onclick = () => { playing = false; document.getElementById('play-btn').textContent = 'Play'; curFrame = i; render(); };
        strip.appendChild(btn);
      });
    }

    document.querySelectorAll('.anim-btn').forEach((btn) => {
      btn.onclick = () => {
        curAnim = btn.dataset.anim;
        curFrame = 0;
        document.querySelectorAll('.anim-btn').forEach((b) => {
          const active = b === btn;
          b.className = 'anim-btn px-3 py-1.5 rounded-lg text-xs font-semibold ' + (active ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700');
        });
        rebuildStrip();
        render();
      };
    });

    document.getElementById('play-btn').onclick = () => {
      playing = !playing;
      document.getElementById('play-btn').textContent = playing ? 'Pause' : 'Play';
    };
    document.getElementById('prev-btn').onclick = () => {
      playing = false; document.getElementById('play-btn').textContent = 'Play';
      const n = decoded[curAnim].frames.length;
      curFrame = (curFrame - 1 + n) % n;
      render();
    };
    document.getElementById('next-btn').onclick = () => {
      playing = false; document.getElementById('play-btn').textContent = 'Play';
      const n = decoded[curAnim].frames.length;
      curFrame = (curFrame + 1) % n;
      render();
    };
    document.getElementById('fx-toggle').onchange = (e) => { showFx = e.target.checked; rebuildStrip(); render(); };
    document.getElementById('flip-toggle').onchange = (e) => { flip = e.target.checked; rebuildStrip(); render(); };
    document.getElementById('zoom-select').onchange = (e) => { zoom = Number(e.target.value); render(); };
    document.getElementById('speed-select').onchange = (e) => { speed = Number(e.target.value); };

    function loop(now) {
      if (playing) {
        const a = decoded[curAnim];
        if (now - lastTick >= a.frameMs / speed) {
          lastTick = now;
          curFrame = (curFrame + 1) % a.frames.length;
          render();
        }
      }
      requestAnimationFrame(loop);
    }

    rebuildStrip();
    render();
    requestAnimationFrame(loop);
  <\/script>
</body>
</html>
`

fs.writeFileSync(path.resolve(process.cwd(), '_preview/witch-rig/witch-rig-viewer.html'), html, 'utf8')
console.log('Wrote _preview/witch-rig/witch-rig-viewer.html')
