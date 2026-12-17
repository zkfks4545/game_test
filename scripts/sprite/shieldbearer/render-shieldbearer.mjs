import path from 'node:path'
import { shieldbearerRig } from '../../../src/art/shieldbearer-rig.ts'
import { shieldbearerRows, shieldbearerPalette } from '../../../src/art/shieldbearer-source.ts'
import { writePng, hexRgb } from '../../pixel-io.mjs'

const outDir = path.resolve(process.cwd(), '_preview/shieldbearer-rig')

// 1. Render exploded parts (7 parts)
const PARTS = ['head', 'shield', 'legFront', 'body', 'swordArm', 'legBack', 'cape']
{
  const cellW = 104
  const cellH = 108
  const sc = 3
  const W = PARTS.length * cellW * sc
  const H = cellH * sc
  const buf = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const border = x % (cellW * sc) === 0 || y % (cellH * sc) === 0
      const p = (y * W + x) * 4
      buf[p] = border ? 62 : 24
      buf[p + 1] = border ? 54 : 18
      buf[p + 2] = border ? 88 : 38
      buf[p + 3] = 255
    }
  }
  const ox = Math.floor((cellW - shieldbearerRig.w) / 2)
  const oy = Math.floor((cellH - shieldbearerRig.h) / 2)
  PARTS.forEach((part, c) => {
    const layer = shieldbearerRig.layers[part]
    if (!layer) return
    for (let y = 0; y < shieldbearerRig.h; y++) {
      for (let x = 0; x < shieldbearerRig.w; x++) {
        const hex = layer[y * shieldbearerRig.w + x]
        if (!hex) continue
        const [rv, gv, bv] = hexRgb(hex)
        for (let dy = 0; dy < sc; dy++) {
          for (let dx = 0; dx < sc; dx++) {
            const px = (c * cellW + ox + x) * sc + dx
            const py = (oy + y) * sc + dy
            const p = (py * W + px) * 4
            buf[p] = rv; buf[p + 1] = gv; buf[p + 2] = bv; buf[p + 3] = 255
          }
        }
      }
    }
  })
  writePng(path.join(outDir, 'shieldbearer-parts-exploded.png'), W, H, buf)
  console.log('Wrote _preview/shieldbearer-rig/shieldbearer-parts-exploded.png')
}

// 2. Render 3x6 sprite sheet (idle, walk, attack) + verify Idle F0 diff === 0
{
  const fw = shieldbearerRig.frameW
  const fh = shieldbearerRig.frameH
  const cols = 6
  const anims = ['idle', 'walk', 'attack']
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
  const ox = shieldbearerRig.def.pad.left
  const oy = shieldbearerRig.def.pad.top
  let f0Diff = 0
  anims.forEach((anim, r) => {
    const poses = shieldbearerRig.animation(anim).poses
    for (let c = 0; c < cols; c++) {
      const frame = shieldbearerRig.render(poses[c])
      for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
          const hex = frame[y * fw + x]
          if (anim === 'idle' && c === 0) {
            const sx = x - ox
            const sy = y - oy
            let srcHex = null
            if (sx >= 0 && sx < shieldbearerRig.w && sy >= 0 && sy < shieldbearerRig.h) {
              const ch = shieldbearerRows[sy][sx]
              if (ch !== '.') srcHex = shieldbearerPalette[ch.charCodeAt(0) - 97] ?? null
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
  writePng(path.join(outDir, 'shieldbearer-sheet.png'), W, H, buf)
  console.log(`Wrote _preview/shieldbearer-rig/shieldbearer-sheet.png (Idle F0 diff: ${f0Diff})`)
}
