// 웨어캣 대기 원본(werecat-source.ts)을 오른쪽 진행 방향으로 반전해 8배 확대(504x640, 순백 배경) 레퍼런스 PNG로 저장한다.
// 실행: node --experimental-strip-types _preview/werecat-rig/make-ref.mjs
import path from 'node:path'
import { werecatPalette, werecatRows } from '../../src/art/werecat-source.ts'
import { writePng, hexRgb } from '../../scripts/pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyz'
const palRgb = werecatPalette.map(hexRgb)

const srcW = Math.max(...werecatRows.map((r) => r.length))
const srcH = werecatRows.length
const scale = 8
const margin = 32
const outW = srcW * scale + margin * 2
const outH = srcH * scale + margin * 2

const rgba = Buffer.alloc(outW * outH * 4, 255)

for (let y = 0; y < srcH; y++) {
  const row = werecatRows[y] ?? ''
  for (let x = 0; x < srcW; x++) {
    const ch = row[x] ?? '.'
    if (ch === '.') continue
    const idx = CHARS.indexOf(ch)
    if (idx < 0) continue
    const [r, g, b] = palRgb[idx]
    // 오른쪽을 보도록 좌우 반전
    const dx = (srcW - 1 - x) * scale + margin
    const dy = y * scale + margin
    for (let sy = 0; sy < scale; sy++) {
      for (let sx = 0; sx < scale; sx++) {
        const p = ((dy + sy) * outW + (dx + sx)) * 4
        rgba[p] = r
        rgba[p + 1] = g
        rgba[p + 2] = b
        rgba[p + 3] = 255
      }
    }
  }
}

const outPath = path.resolve(process.cwd(), '_preview', 'werecat-rig', 'werecat-ref-8x.png')
writePng(outPath, outW, outH, rgba)
console.log(`Wrote ${outPath} (${outW}x${outH}, src=${srcW}x${srcH}, scale=${scale}x)`)
