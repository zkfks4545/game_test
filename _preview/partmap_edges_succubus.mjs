// 파트맵 경계 검수: 파츠 색 + 원화 명암, 파츠 경계는 흰 선. node pm.mjs <repo> <idle|walk|kiss> <out> [x0,y0,x1,y1] [scale]
import { pathToFileURL } from 'node:url'
const [root, which, outFile, cropArg, sArg] = process.argv.slice(2)
const imp = (p) => import(pathToFileURL(root + '/' + p).href)
const { writePng } = await imp('scripts/pixel-io.mjs')
const pm = await imp('src/art/succubus-partmap.ts')
const { succubusPalette: P, succubusRows } = await imp('src/art/succubus-side-source.ts')
const { succubusWalkRows } = await imp('src/art/succubus-walk-source.ts')
const { succubusAttackRows } = await imp('src/art/succubus-attack-source.ts')
const CH = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const src = { idle: succubusRows, walk: succubusWalkRows, kiss: succubusAttackRows }[which]
const map = { idle: pm.succubusIdlePartRows, walk: pm.succubusWalkPartRows, kiss: pm.succubusKissPartRows }[which]
const COL = { H: [122, 92, 255], w: [255, 138, 58], W: [255, 138, 58], t: [79, 176, 224], b: [156, 196, 94], S: [95, 223, 154], s: [224, 90, 74], f: [242, 193, 78], B: [255, 95, 208], a: [154, 240, 255], h: [255, 59, 110], u: [199, 255, 95], F: [200, 200, 200] }
const kissCol = { w: [154, 240, 255], a: [242, 193, 78], f: [95, 223, 154], b: [156, 196, 94] }
const h = src.length, w = Math.max(...src.map((r) => r.length))
const [x0, y0, x1, y1] = cropArg && cropArg !== 'all' ? cropArg.split(',').map(Number) : [0, 0, w, h]
const S = Number(sArg ?? 6), W = (x1 - x0) * S, H = (y1 - y0) * S
const buf = Buffer.alloc(W * H * 4)
const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const p = (y * W + x) * 4; buf[p] = c[0]; buf[p + 1] = c[1]; buf[p + 2] = c[2]; buf[p + 3] = 255 }
for (let i = 0; i < W * H; i++) { buf[i * 4] = 30; buf[i * 4 + 1] = 32; buf[i * 4 + 2] = 40; buf[i * 4 + 3] = 255 }
const code = (x, y) => map[y]?.[x] ?? '.'
for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
  const ch = src[y][x]; if (!ch || ch === '.') continue
  const n = parseInt(P[CH.indexOf(ch)].slice(1), 16)
  const l = (((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255
  const base = (which === 'kiss' && kissCol[code(x, y)]) || COL[code(x, y)] || [255, 255, 255]
  const c = base.map((v) => Math.round(v * (0.35 + 0.65 * l)))
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) put((x - x0) * S + i, (y - y0) * S + j, c)
  // 경계: 오른쪽·아래 이웃이 다른 파츠면 흰 선
  if (code(x + 1, y) !== '.' && code(x + 1, y) !== code(x, y)) for (let j = 0; j < S; j++) put((x - x0 + 1) * S - 1, (y - y0) * S + j, [255, 255, 255])
  if (code(x, y + 1) !== '.' && code(x, y + 1) !== code(x, y)) for (let i = 0; i < S; i++) put((x - x0) * S + i, (y - y0 + 1) * S - 1, [255, 255, 255])
}
for (let y = y0; y <= y1; y++) if (y % 10 === 0) for (let x = 0; x < W; x++) put(x, (y - y0) * S, [0, 120, 70])
for (let x = x0; x <= x1; x++) if (x % 10 === 0) for (let y = 0; y < H; y++) put((x - x0) * S, y, [0, 120, 70])
writePng(outFile, W, H, buf)
