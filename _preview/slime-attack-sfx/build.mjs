// GEN_1 테이크 묶음에서 슬라임 공격음 후보 3개를 잘라 다듬는다.
// 사용: node _preview/slime-attack-sfx/build.mjs <gelatin_hit(GEN_1).wav 경로>
import fs from 'node:fs';
import path from 'node:path';
const src = process.argv[2];
import { fileURLToPath } from 'node:url';
const outDir = path.dirname(fileURLToPath(import.meta.url));
const b = fs.readFileSync(src);
let o = 12, sr = 48000, data;
while (o < b.length - 8) { const id = b.toString('ascii', o, o + 4), sz = b.readUInt32LE(o + 4); if (id === 'fmt ') sr = b.readUInt32LE(o + 12); if (id === 'data') data = b.subarray(o + 8, o + 8 + sz); o += 8 + sz + (sz & 1); }
const x = new Float32Array(data.length / 2); for (let i = 0; i < x.length; i++) x[i] = data.readInt16LE(i * 2) / 32768;

function wav(y) { const n = y.length, buf = Buffer.alloc(44 + n * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, y[i])) * 32767), 44 + i * 2); return buf; }
// RBJ high-shelf
function highShelf(y, f0, gainDb) { const A = 10 ** (gainDb / 40), w = 2 * Math.PI * f0 / sr, c = Math.cos(w), s = Math.sin(w), al = s / 2 * Math.SQRT2, sq = 2 * Math.sqrt(A) * al;
  const b0 = A * ((A + 1) + (A - 1) * c + sq), b1 = -2 * A * ((A - 1) + (A + 1) * c), b2 = A * ((A + 1) + (A - 1) * c - sq), a0 = (A + 1) - (A - 1) * c + sq, a1 = 2 * ((A - 1) - (A + 1) * c), a2 = (A + 1) - (A - 1) * c - sq;
  const r = new Float32Array(y.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < y.length; i++) { const v = (b0 * y[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = y[i]; y2 = y1; y1 = v; r[i] = v; } return r; }

const PEAK_DB = -8, LEN_MS = 220, FADE_MS = 70, PRE_MS = 3;
const takes = [{ name: 'a', at: 0.07 }, { name: 'b', at: 2.98 }, { name: 'c', at: 6.46 }];
const report = [];
for (const t of takes) {
  const s0 = Math.round((t.at - 0.05) * sr), s1 = Math.min(x.length, Math.round((t.at + 0.35) * sr));
  let pk = 0; for (let i = s0; i < s1; i++) pk = Math.max(pk, Math.abs(x[i]));
  let on = s0; while (on < s1 && Math.abs(x[on]) < pk * 0.01) on++;   // 최대치 -40dB 넘는 첫 지점
  const st = Math.max(0, on - Math.round(PRE_MS / 1000 * sr));
  const raw = x.slice(st, Math.min(x.length, st + Math.round(0.4 * sr)));
  fs.writeFileSync(path.join(outDir, `raw-${t.name}.wav`), wav(raw));
  const n = Math.min(raw.length, Math.round(LEN_MS / 1000 * sr)), fade = Math.round(FADE_MS / 1000 * sr), pre = Math.round(PRE_MS / 1000 * sr);
  let y = highShelf(raw.slice(0, n), 8000, -4);
  for (let i = 0; i < pre; i++) y[i] *= i / pre;
  for (let i = 0; i < fade; i++) y[n - 1 - i] *= (i / fade) ** 2;
  let p = 0; for (const v of y) p = Math.max(p, Math.abs(v)); const g = 10 ** (PEAK_DB / 20) / p; y = y.map(v => v * g);
  fs.writeFileSync(path.join(outDir, `slime-attack-${t.name}.wav`), wav(y));
  report.push(`${t.name}: 원본 ${t.at}s 지점, 시작 ${(st / sr).toFixed(3)}s, ${(n / sr * 1000).toFixed(0)}ms, 최대 ${PEAK_DB}dB`);
}
console.log(report.join('\n'));
