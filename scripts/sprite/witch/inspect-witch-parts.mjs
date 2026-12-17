import fs from 'node:fs'
import path from 'node:path'
import { witchRig, walkKeyRig, attackKeyRig } from '../../../src/art/witch-rig.ts'
import { writePng, hexRgb } from '../../pixel-io.mjs'

const outDir = path.resolve(process.cwd(), '_preview/witch-rig')

const PART_COLORS = {
  hairBack: [175, 130, 230], // 보라
  legBack: [80, 130, 230],   // 진파랑
  legFront: [130, 210, 255], // 하늘
  body: [240, 180, 70],      // 노랑/주황
  armBack: [230, 100, 90],   // 빨강
  head: [255, 220, 175],     // 살구
  hat: [120, 70, 210],       // 진보라
  armFront: [255, 120, 185], // 분홍
  potion: [70, 240, 150],    // 초록
}

// 1. Idle partmap (classify)
const paintPartmap = (w, h, classifyFn) => {
  const buf = new Uint8Array(w * h * 3)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = classifyFn(x, y)
      if (!p) continue
      const c = PART_COLORS[p] ?? [255, 255, 255]
      const i = (y * w + x) * 3
      buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]
    }
  }
  return buf
}

const idleW = witchRig.w, idleH = witchRig.h
const idleMap = paintPartmap(idleW, idleH, (x, y) => witchRig.owner[y * idleW + x])
const walkW = walkKeyRig.w, walkH = walkKeyRig.h
const walkMap = paintPartmap(walkW, walkH, (x, y) => walkKeyRig.owner[y * walkW + x])
const atkW = attackKeyRig.w, atkH = attackKeyRig.h
const atkMap = paintPartmap(atkW, atkH, (x, y) => attackKeyRig.owner[y * atkW + x])

const sc = 3
const totalW = (idleW + walkW + atkW) * sc
const maxH = Math.max(idleH, walkH, atkH) * sc
const pmBuf = Buffer.alloc(totalW * maxH * 4)
const blitMap = (map, mw, mh, ox) => {
  for (let y = 0; y < mh; y++) {
    for (let x = 0; x < mw; x++) {
      const si = (y * mw + x) * 3
      const r = map[si], g = map[si + 1], b = map[si + 2]
      if (!r && !g && !b) continue
      for (let dy = 0; dy < sc; dy++) for (let dx = 0; dx < sc; dx++) {
        const p = ((y * sc + dy) * totalW + ((ox + x) * sc + dx)) * 4
        pmBuf[p] = r; pmBuf[p + 1] = g; pmBuf[p + 2] = b; pmBuf[p + 3] = 255
      }
    }
  }
}
blitMap(idleMap, idleW, idleH, 0)
blitMap(walkMap, walkW, walkH, idleW)
blitMap(atkMap, atkW, atkH, idleW + walkW)
writePng(path.join(outDir, 'witch-all-partmaps.png'), totalW, maxH, pmBuf)

// 2. Zoomed 3x Walk F0, F3, F4 + Attack F3, F4, F5
const walkPoses = witchRig.animation('walk').poses
const atkPoses = witchRig.animation('attack').poses
const samples = [
  witchRig.render(walkPoses[0]),
  witchRig.render(walkPoses[3]),
  witchRig.render(walkPoses[4]),
  witchRig.render(atkPoses[3]),
  witchRig.render(atkPoses[4]),
  witchRig.render(atkPoses[5]),
]
const fw = witchRig.frameW, fh = witchRig.frameH
const zsc = 3
const zw = fw * 3 * zsc, zh = fh * 2 * zsc
const zBuf = Buffer.alloc(zw * zh * 4)
samples.forEach((layer, idx) => {
  const gx = idx % 3, gy = Math.floor(idx / 3)
  for (let y = 0; y < fh; y++) {
    for (let x = 0; x < fw; x++) {
      const hex = layer[y * fw + x]
      const [r, g, b] = hex ? (hex.startsWith('#') ? hexRgb(hex) : [0, 0, 0]) : [34, 28, 52]
      for (let dy = 0; dy < zsc; dy++) for (let dx = 0; dx < zsc; dx++) {
        const p = (((gy * fh + y) * zsc + dy) * zw + ((gx * fw + x) * zsc + dx)) * 4
        zBuf[p] = r; zBuf[p + 1] = g; zBuf[p + 2] = b; zBuf[p + 3] = 255
      }
    }
  }
})
writePng(path.join(outDir, 'witch-crack-zoom.png'), zw, zh, zBuf)
console.log('Generated witch-all-partmaps.png and witch-crack-zoom.png')
