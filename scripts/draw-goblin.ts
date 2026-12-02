// 고블린 레이더 도트를 코드로 그린다 (34x38, 왼쪽을 봄). 실행: node scripts/draw-goblin.ts out.json → src/art/goblin-source.ts 로 옮긴다.
// 임프와 같은 크기·같은 얼굴 구조(큰 머리, 3칸 눈)로 그린다.
import { writeFileSync } from 'node:fs'

const W = 34, H = 38
const P: Record<string, string> = {
  a: '#1b1210', // 외곽선
  H: '#3a3020', h: '#5a4c2c', i: '#7a6a3c', j: '#a08e54', // 머리카락
  r: '#c8384c', R: '#7a2032', // 리본
  s: '#a6c25e', S: '#c8de82', d: '#7a9844', // 피부
  e: '#f4a628', E: '#b0581a', w: '#ffffff', // 눈
  m: '#5a1420', t: '#e8707a', f: '#ffffff', p: '#ec9a8a', // 입·볼
  y: '#f6c63c', // 금장식
  l: '#7c4a30', L: '#4e2c1e', k: '#e6d2b0', // 가죽·붕대
  c: '#b02a40', C: '#701a2a', // 목도리
  g: '#c8c4cc', G: '#7a7484', // 쇠
  q: '#6a4026', // 창 자루
  b: '#6a3e24', B: '#3e2416', // 부츠
}
const g: string[] = new Array(W * H).fill('.')
const set = (x: number, y: number, c: string) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = c }
const get = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? '.' : g[y * W + x])
const rect = (x: number, y: number, w: number, h: number, c: string) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c) }
const ellipse = (cx: number, cy: number, rx: number, ry: number, c: string, when: (x: number, y: number) => boolean = () => true) => {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const dx = (x - cx) / (rx + 0.4), dy = (y - cy) / (ry + 0.4)
    if (dx * dx + dy * dy <= 1 && when(x, y)) set(x, y, c)
  }
}
const line = (x0: number, y0: number, x1: number, y1: number, c: string) => {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
  for (let k = 0; k <= n; k++) set(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, c)
}
const poly = (pts: [number, number][], c: string) => {
  const ys = pts.map((p) => p[1])
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
    const xs: number[] = []
    pts.forEach(([ax, ay], i) => { const [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= y + 0.5 && by > y + 0.5) || (by <= y + 0.5 && ay > y + 0.5)) xs.push(ax + (y + 0.5 - ay) / (by - ay) * (bx - ax)) })
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) set(x, y, c)
  }
}
const pix = (x: number, y: number, rows: string[]) => rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== ' ') set(x + i, y + j, c) }))

// ── 등 뒤: 꼬리머리 (오른쪽 위로 솟는다) ──
// 묶은 곳에서 위로 솟았다가 뒤로 흘러내리는 다발
poly([[20, 6], [22, 1], [25, 0], [29, 2], [31, 6], [30, 11], [28, 9], [27, 13], [25, 8], [22, 8]], 'h')
line(22, 2, 25, 1, 'j'); line(23, 3, 28, 3, 'i'); line(26, 4, 29, 7, 'i')
line(25, 6, 27, 11, 'H'); line(28, 5, 30, 9, 'H')
// 뒤로 날리는 목도리 자락
poly([[21, 21], [28, 22], [30, 26], [27, 25], [28, 29], [24, 25], [21, 24]], 'c')
line(23, 23, 28, 26, 'C')

// ── 다리·부츠 ──
rect(17, 29, 2, 5, 'd') // 뒷다리
rect(13, 29, 3, 5, 's') // 앞다리
rect(13, 31, 3, 1, 'k') // 붕대
rect(17, 33, 4, 4, 'B'); rect(17, 33, 4, 1, 'b'); set(18, 34, 'y')
rect(12, 33, 4, 4, 'b'); rect(12, 36, 4, 1, 'B'); set(13, 34, 'y')

// ── 몸통 ──
rect(13, 22, 7, 6, 's'); rect(19, 23, 1, 4, 'd')
rect(13, 22, 7, 2, 'l') // 가죽 윗옷
line(13, 22, 19, 23, 'L')
set(16, 25, 'd') // 배꼽
rect(12, 27, 9, 1, 'L'); set(16, 27, 'y') // 벨트
poly([[12, 28], [21, 28], [21, 31], [19.5, 29.5], [18, 31], [16.5, 29.5], [15, 31], [13.5, 29.5], [12, 31]], 'l') // 가죽 치마
set(14, 29, 'C'); set(17, 29, 'c'); set(20, 29, 'C')
// 허리에 손 올린 뒷팔
rect(20, 23, 2, 3, 'd'); rect(20, 25, 3, 2, 'L')
// 어깨 보호대
ellipse(13, 22, 1.6, 1, 'g'); set(14, 23, 'G')

// ── 머리 ──
ellipse(16, 14, 8, 6.5, 's')
// 귀 (뾰족하게 양옆으로)
poly([[9, 13], [9, 17], [2, 12]], 's'); line(4, 13, 8, 15, 'd')
poly([[23, 13], [23, 17], [31, 12]], 's'); line(25, 13, 29, 13, 'd')
set(8, 17, 'y') // 귀걸이
// 머리카락: 정수리 + 옆머리 + 들쭉날쭉한 앞머리
ellipse(16, 10.5, 9.5, 6.5, 'h', (x, y) => y <= 11 || Math.abs(x - 16) >= 7)
ellipse(16, 9, 7.5, 4, 'i', (x, y) => y <= 9)
line(11, 6, 15, 5, 'j'); line(18, 6, 20, 7, 'j')
for (const x of [8, 9, 12, 13, 17, 18, 21, 22, 23]) set(x, 12, 'h')
for (const x of [8, 12, 18, 23]) set(x, 13, 'h')
set(8, 14, 'H'); set(24, 14, 'H'); set(24, 15, 'H'); set(7, 15, 'H')
// 리본 (꼬리머리 묶은 곳)
rect(19, 5, 3, 2, 'r'); set(18, 6, 'r'); set(20, 7, 'R'); set(21, 7, 'r'); set(20, 5, 'R')
// 금색 머리핀
set(10, 9, 'y'); set(11, 9, 'y'); set(11, 10, 'y')

// ── 얼굴: 임프처럼 3x3 눈 + 속눈썹, 송곳니 웃음 ──
pix(10, 13, [
  'aaaa',
  ' Ewe',
  ' eeE',
])
pix(18, 13, [
  'aaaa',
  'Ewe ',
  'eeE ',
])
set(10, 17, 'p'); set(11, 17, 'p'); set(21, 17, 'p'); set(22, 17, 'p')
pix(14, 18, [
  'afmma',
  ' amta',
])
set(16, 17, 'S') // 콧등 빛
// 목도리 (턱 아래를 두른다)
rect(12, 20, 10, 2, 'c'); rect(13, 21, 8, 1, 'C'); set(12, 21, 'c')

// ── 창 (앞): 자루, 붉은 끈, 쇠 창날 ──
line(5, 11, 8, 36, 'q')
rect(5, 12, 2, 3, 'c'); set(4, 14, 'c'); set(3, 15, 'C') // 묶은 끈 자락
poly([[2.5, 11], [5.5, 1], [7.5, 11]], 'g')
line(5, 3, 5, 10, 'G')
// 창 쥔 앞팔
line(12, 23, 9, 25, 's'); line(12, 24, 9, 26, 's'); line(12, 25, 10, 26, 'd')
rect(6, 24, 3, 3, 'L') // 장갑

// ── 외곽선 자동 ──
const filled = (x: number, y: number) => { const c = get(x, y); return c !== '.' && c !== 'a' }
const marks: number[] = []
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (get(x, y) !== '.') continue
  if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) marks.push(y * W + x)
}
for (const i of marks) g[i] = 'a'

const keys = Object.keys(P)
const CH = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const palette = keys.map((k) => P[k])
const rows: string[] = []
for (let y = 0; y < H; y++) { let s = ''; for (let x = 0; x < W; x++) { const c = g[y * W + x]; s += c === '.' ? '.' : CH[keys.indexOf(c)] } rows.push(s) }
writeFileSync(process.argv[2], JSON.stringify({ palette, rows }))
console.log(rows.join('\n'))
