import path from 'node:path'
import { archerRig } from '../../../src/art/archer-rig.ts'
import { archerRows, archerPalette } from '../../../src/art/archer-source.ts'
import { writePng, hexRgb } from '../../pixel-io.mjs'

const outDir = path.resolve(process.cwd(), '_preview/archer-rig')
const fw = archerRig.frameW
const fh = archerRig.frameH
const anims = ['idle', 'walk', 'attack']
const cols = Math.max(...anims.map((a) => archerRig.animation(a).poses.length))
const sc = 2
const W = cols * fw * sc
const H = anims.length * fh * sc
const buf = Buffer.alloc(W * H * 4)

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const border = x % (fw * sc) === 0 || y % (fh * sc) === 0
    const p = (y * W + x) * 4
    buf[p] = border ? 62 : 24
    buf[p + 1] = border ? 54 : 18
    buf[p + 2] = border ? 88 : 38
    buf[p + 3] = 255
  }
}

const ox = archerRig.def.pad.left
const oy = archerRig.def.pad.top
let f0Diff = 0

anims.forEach((anim, r) => {
  const poses = archerRig.animation(anim).poses
  for (let c = 0; c < poses.length; c++) {
    const frame = archerRig.render(poses[c])
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const hex = frame[y * fw + x]
        if (anim === 'idle' && c === 0) {
          const sx = x - ox
          const sy = y - oy
          let srcHex = null
          if (sx >= 0 && sx < archerRig.w && sy >= 0 && sy < archerRig.h) {
            const ch = archerRows[sy][sx]
            if (ch !== '.') srcHex = archerPalette[ch.charCodeAt(0) - 97] ?? null
          }
          if ((hex ?? null) !== srcHex) f0Diff++
        }
        if (!hex) continue
        const [rv, gv, bv] = hexRgb(hex)
        for (let dy = 0; dy < sc; dy++) {
          for (let dx = 0; dx < sc; dx++) {
            const px = (c * fw + x) * sc + dx
            const py = (r * fh + y) * sc + dy
            const p = (py * W + px) * 4
            buf[p] = rv; buf[p + 1] = gv; buf[p + 2] = bv; buf[p + 3] = 255
          }
        }
      }
    }
  }
})

writePng(path.join(outDir, 'archer-sheet.png'), W, H, buf)
console.log(`Wrote _preview/archer-rig/archer-sheet.png (Idle F0 diff: ${f0Diff})`)
