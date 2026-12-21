// healing_bells GEN_1·2·3 에서 성직자 힐 효과음 후보를 1초 안팎으로 잘라 다듬는다.
// 사용: node _preview/heal-sfx/build.mjs <GEN_1.wav> <GEN_2.wav> <GEN_3.wav>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const outDir = path.dirname(fileURLToPath(import.meta.url));

function read(src) {
  const b = fs.readFileSync(src); let o = 12, sr = 48000, data;
  while (o < b.length - 8) { const id = b.toString('ascii', o, o + 4), sz = b.readUInt32LE(o + 4); if (id === 'fmt ') sr = b.readUInt32LE(o + 12); if (id === 'data') data = b.subarray(o + 8, o + 8 + sz); o += 8 + sz + (sz & 1); }
  const x = new Float32Array(data.length / 2); for (let i = 0; i < x.length; i++) x[i] = data.readInt16LE(i * 2) / 32768;
  return { x, sr };
}
function wav(y, sr) { const n = y.length, buf = Buffer.alloc(44 + n * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, y[i])) * 32767), 44 + i * 2); return buf; }
const db = v => 20 * Math.log10(v + 1e-12);
const rmsOf = y => Math.sqrt(y.reduce((s, v) => s + v * v, 0) / y.length);
const peakOf = y => y.reduce((p, v) => Math.max(p, Math.abs(v)), 0);

// 세 후보를 같은 크기로 들리게: 평균 음량(RMS)을 맞추되 최대 음량은 PEAK_CAP 을 넘지 않게 한다.
const RMS_DB = -22, PEAK_CAP_DB = -6, RAW_MS = 2500;
// at: 자를 시작점(초). null 이면 소리가 처음 -40dB 를 넘는 지점부터.
const takes = [
  { name: 'gen1', at: null, lenMs: 1000, fadeInMs: 3, fadeOutMs: 350, note: '첫 종소리부터 1초. 0.3초·0.85초 두 번 반짝임' },
  { name: 'gen2', at: null, lenMs: 1100, fadeInMs: 3, fadeOutMs: 450, note: '처음부터 1.1초. 한 번 울리고 사라지는 구간' },
  { name: 'gen3', at: 1.2, lenMs: 1100, fadeInMs: 40, fadeOutMs: 400, note: '1.2초부터 1.1초. 천천히 커지는 앞부분을 건너뛰고 최고점 근처만' },
];
const report = [];
process.argv.slice(2, 5).forEach((src, i) => {
  const t = takes[i], { x, sr } = read(src);
  const pk = peakOf(x);
  let st;
  if (t.at == null) { st = 0; while (st < x.length && Math.abs(x[st]) < pk * 0.01) st++; st = Math.max(0, st - Math.round(0.003 * sr)); }
  else st = Math.round(t.at * sr);
  const n = Math.round(t.lenMs / 1000 * sr), fi = Math.round(t.fadeInMs / 1000 * sr), fo = Math.round(t.fadeOutMs / 1000 * sr);
  let y = x.slice(st, st + n);
  for (let k = 0; k < fi; k++) y[k] *= k / fi;
  for (let k = 0; k < fo; k++) y[n - 1 - k] *= (k / fo) ** 2;
  let g = 10 ** (RMS_DB / 20) / rmsOf(y);
  g = Math.min(g, 10 ** (PEAK_CAP_DB / 20) / peakOf(y));
  y = y.map(v => v * g);
  fs.writeFileSync(path.join(outDir, `heal-${t.name}.wav`), wav(y, sr));
  // 비교용 원본: 같은 시작점에서 2.5초, 자르기·페이드 없이 같은 배율만 적용
  const raw = x.slice(st, st + Math.round(RAW_MS / 1000 * sr)).map(v => Math.max(-1, Math.min(1, v * g)));
  fs.writeFileSync(path.join(outDir, `raw-${t.name}.wav`), wav(raw, sr));
  report.push(`${t.name}: 시작 ${(st / sr).toFixed(3)}s, ${t.lenMs}ms, 배율 ${db(g).toFixed(1)}dB → 최대 ${db(peakOf(y)).toFixed(1)}dB, 평균 ${db(rmsOf(y)).toFixed(1)}dB  (${t.note})`);
});
console.log(report.join('\n'));
