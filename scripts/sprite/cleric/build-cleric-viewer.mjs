import fs from 'node:fs'
import path from 'node:path'
import { clericRig } from '../../../src/art/cleric-rig.ts'

const fw = clericRig.frameW
const fh = clericRig.frameH
const animations = ['idle', 'walk', 'attack'].map((name) => {
  const anim = clericRig.animation(name)
  return {
    name: anim.name,
    label: anim.label,
    frameMs: anim.frameMs,
    frames: anim.poses.map((pose) => clericRig.render(pose)),
  }
})

const html = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<title>성직자(Cleric) 리그 애니메이션 뷰어</title>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; background: #141022; color: #ece6ff; display: flex; flex-direction: column; align-items: center; padding: 20px; gap: 14px; }
  .controls { display: flex; gap: 8px; flex-wrap: wrap; }
  button { background: #261f3f; color: #ece6ff; border: 1px solid #4d4278; padding: 8px 14px; border-radius: 6px; cursor: pointer; font-weight: 600; }
  button.active { background: #2e5d96; border-color: #8ce0ff; }
  canvas { image-rendering: pixelated; background: radial-gradient(circle at 50% 60%, #241e3c, #130f21); border: 1px solid #3c325e; border-radius: 10px; }
  .info { font-size: 13px; color: #b7aed8; }
</style>
</head>
<body>
  <h2 style="margin:0">성직자 (Cleric · 힐러) · Idle / Walk / 성광 치유</h2>
  <div class="controls" id="btns"></div>
  <canvas id="cv" width="${fw * 4}" height="${fh * 4}"></canvas>
  <div class="info" id="info"></div>
<script>
const FW = ${fw}, FH = ${fh}, SCALE = 4;
const ANIMS = ${JSON.stringify(animations)};
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const btns = document.getElementById('btns');
const info = document.getElementById('info');
let cur = ANIMS[0], idx = 0, timer = null;

function render() {
  ctx.clearRect(0, 0, cv.width, cv.height);
  const frame = cur.frames[idx];
  for (let y = 0; y < FH; y++) {
    for (let x = 0; x < FW; x++) {
      const c = frame[y * FW + x];
      if (!c) continue;
      ctx.fillStyle = c;
      ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
    }
  }
  info.textContent = cur.label + ' — Frame ' + (idx + 1) + '/' + cur.frames.length + ' (' + cur.frameMs + 'ms)';
}

function select(anim) {
  cur = anim; idx = 0;
  document.querySelectorAll('#btns button').forEach((b, i) => b.classList.toggle('active', ANIMS[i] === anim));
  if (timer) clearInterval(timer);
  render();
  timer = setInterval(() => { idx = (idx + 1) % cur.frames.length; render(); }, cur.frameMs);
}

ANIMS.forEach((a) => {
  const b = document.createElement('button');
  b.textContent = a.label;
  b.onclick = () => select(a);
  btns.appendChild(b);
});
select(ANIMS[0]);
</script>
</body>
</html>`

const out = path.resolve(process.cwd(), '_preview/cleric-rig/cleric-rig-viewer.html')
fs.writeFileSync(out, html, 'utf8')
console.log('Wrote _preview/cleric-rig/cleric-rig-viewer.html')
