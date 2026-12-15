import { gargoylePalette, gargoyleRows } from '../src/art/gargoyle-source.ts'
import { gargoyleAttackARows } from '../src/art/gargoyle-attack-a-source.ts'
import {
  gargoyleBaseRig, gargoyleAttackARig, gargoyleRigA,
} from '../src/art/gargoyle-rig.ts'
import { normHex } from './pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyz'

function rowsToPixels(rows) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length))
  const px = new Array(w * h).fill(null)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y]?.[x] ?? '.'
      if (ch !== '.') px[y * w + x] = gargoylePalette[CHARS.indexOf(ch)]
    }
  }
  return { w, h, px }
}

function countComponents(px, w, h) {
  const vis = new Uint8Array(w * h)
  const sizes = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!px[y * w + x] || vis[y * w + x]) continue
    let sz = 0
    const st = [[x, y]]; vis[y * w + x] = 1
    while (st.length) {
      const [cx, cy] = st.pop(); sz++
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const ni = ny * w + nx
        if (vis[ni] || !px[ni]) continue
        vis[ni] = 1; st.push([nx, ny])
      }
    }
    sizes.push(sz)
  }
  sizes.sort((a, b) => b - a)
  return sizes
}

function frameBounds(px, w, h) {
  let mx = w, Mx = -1, my = h, My = -1
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[y * w + x]) {
      if (x < mx) mx = x; if (x > Mx) Mx = x
      if (y < my) my = y; if (y > My) My = y
    }
  }
  return { mx, Mx, my, My }
}

// ── 1. 무변형 0-diff 검증 ──────────────────────────────────────────────────────────
for (const [name, rig, rows] of [
  ['Base', gargoyleBaseRig, gargoyleRows],
  ['Attack-A', gargoyleAttackARig, gargoyleAttackARows],
]) {
  const out = rig.render({ parts: {} })
  const { left, top } = rig.def.pad
  let diffs = 0
  for (let y = 0; y < rig.h; y++) for (let x = 0; x < rig.w; x++) {
    const ch = rows[y]?.[x] ?? '.'
    const src = ch === '.' ? null : gargoylePalette[CHARS.indexOf(ch)]
    const got = normHex(out[(y + top) * rig.frameW + (x + left)])
    if (src !== got) diffs++
  }
  console.log(`[0-diff] ${name}: ${diffs} diffs`)
  if (diffs !== 0) process.exit(1)
}

// Idle F0 === Base 원화 0-diff 확인
const baseSrc = rowsToPixels(gargoyleRows)
for (const [name, rig] of [['gargoyleRigA', gargoyleRigA]]) {
  const f0 = rig.render(rig.animation('idle').poses[0])
  const { left, top } = rig.def.pad
  let diffs = 0
  for (let y = 0; y < baseSrc.h; y++) for (let x = 0; x < baseSrc.w; x++) {
    const got = normHex(f0[(y + top) * rig.frameW + (x + left)])
    if (baseSrc.px[y * baseSrc.w + x] !== got) diffs++
  }
  console.log(`[Idle F0 0-diff] ${name}: ${diffs} diffs`)
  if (diffs !== 0) process.exit(1)
}

// ── 2. 모든 프레임 렌더링 + 경계 잘림 및 고립 도트 검사 ───────────────────────────────
const idleFrames = gargoyleRigA.animation('idle').poses.map((p) => gargoyleRigA.render(p))
const walkFrames = gargoyleRigA.animation('walk').poses.map((p) => gargoyleRigA.render(p))
const atkAFrames = gargoyleRigA.animation('attack').poses.map((p) => gargoyleRigA.render(p))

const fw = gargoyleRigA.frameW, fh = gargoyleRigA.frameH
for (const [label, list] of [
  ['Idle', idleFrames],
  ['Flight', walkFrames],
  ['Attack-A', atkAFrames],
]) {
  list.forEach((px, idx) => {
    const b = frameBounds(px, fw, fh)
    const comps = countComponents(px, fw, fh)
    const clipped = b.mx <= 0 || b.my <= 0 || b.Mx >= fw - 1 || b.My >= fh - 1
    const tiny = comps.slice(1).filter((s) => s <= 4)
    console.log(`  [${label} F${idx}] box=(${b.mx}..${b.Mx},${b.my}..${b.My}) comps=${JSON.stringify(comps)}${clipped ? ' CLIPPED!' : ''}`)
    if (clipped) { console.error(`ERROR: ${label} F${idx} clipped!`); process.exit(1) }
    if (tiny.length) throw Error(`  WARN: tiny isolated specks ${JSON.stringify(tiny)} in ${label} F${idx}`)
  })
}


// Compare the face in all eight rendered attack frames against the flight artwork.
const offsets = [[2,-2], [4,-5], [5,-8], [-3,4], [-11,17], [-12,19], [-3,10], [-1,3]]
if (atkAFrames.length !== offsets.length) throw Error('Expected eight attack frames')
const { left, top } = gargoyleRigA.def.pad
atkAFrames.forEach((frame, i) => {
  const [dx, dy] = offsets[i]
  for (let y = 45; y <= 56; y++) for (let x = 12; x <= 24; x++) {
    const got = normHex(frame[(top + dy + y) * fw + left + dx + x])
    if (got !== baseSrc.px[y * baseSrc.w + x]) throw Error('Face changed in frame ' + i + ' at ' + x + ',' + y)
  }
})
console.log('Face matches flight in all eight attack frames')
