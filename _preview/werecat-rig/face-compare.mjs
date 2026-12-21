// 웨어캣 얼굴 비교: 기존 대기 원본과 걷기 A·B안 Contact·Passing 키포즈의 머리 부분을 같은 배율로 나란히 그린다.
// 게임과 같은 방향(오른쪽을 봄)으로 좌우 반전하고 도트 격자를 함께 그린다.
// 실행: node --experimental-strip-types _preview/werecat-rig/face-compare.mjs [출력 파일 이름] [Contact JSON]
import fs from 'node:fs'
import path from 'node:path'
import { werecatPalette, werecatRows } from '../../src/art/werecat-source.ts'
import { writePng, hexRgb } from '../../scripts/pixel-io.mjs'

const DIR = path.resolve(process.cwd(), '_preview', 'werecat-rig')
const CHARS = 'abcdefghijklmnopqrstuvwxyz'
// 두 번째 인자로 Contact 키포즈 JSON 파일 이름을 바꿀 수 있다 (예: face-restore-preview.json)
const contact = JSON.parse(fs.readFileSync(path.join(DIR, process.argv[3] ?? 'walk-keyposes-rows.json'), 'utf8'))
const passing = JSON.parse(fs.readFileSync(path.join(DIR, 'walk-passing-rows.json'), 'utf8'))

// [이름, 행 배열, 위, 아래] — 머리 영역만 자른다
const crops = [
  ['idle', werecatRows, 0, 32],
  ['A contact', contact.proposalA.rows, 0, 33],
  ['A passing', passing.passingA.rows, 0, 30],
  ['B contact', contact.proposalB.rows, 0, 30],
  ['B passing', passing.passingB.rows, 0, 26],
]
const S = 10
const W = 44
const gap = 2
const H = Math.max(...crops.map(([, , a, b]) => b - a + 1))
const width = crops.length * (W + gap) * S
const height = H * S
const rgba = Buffer.alloc(width * height * 4)
const put = (x, y, [r, g, b]) => {
  const i = (y * width + x) * 4
  rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255
}
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) put(x, y, [38, 30, 54])
crops.forEach(([, rows, a, b], ci) => {
  const ox = ci * (W + gap) * S
  const rowW = Math.max(...rows.map((r) => r.length))
  for (let y = a; y <= b; y++) {
    const row = rows[y] ?? ''
    for (let x = 0; x < Math.min(rowW, W); x++) {
      const ch = row[x]
      if (!ch || ch === '.') continue
      const color = hexRgb(werecatPalette[CHARS.indexOf(ch)])
      const fx = W - 1 - x // 좌우 반전 (게임은 오른쪽을 봄)
      for (let dy = 0; dy < S; dy++) for (let dx = 0; dx < S; dx++) {
        const edge = dx === 0 || dy === 0
        put(ox + fx * S + dx, (y - a) * S + dy, edge ? color.map((v) => Math.max(0, v - 28)) : color)
      }
    }
  }
})
const out = path.join(DIR, process.argv[2] ?? 'face-compare.png')
writePng(out, width, height, rgba)
console.log('저장:', path.relative(process.cwd(), out), `${width}x${height}`)
