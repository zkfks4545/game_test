// 가고일 A안(급강하) vs B안(제자리 대스윙) vs 기존(Current) 자동 검증 및 비교 시트/GIF/HTML 뷰어 생성
// 실행: node --experimental-strip-types _preview/gargoyle-rig/verify-gargoyle.mjs
import fs from 'node:fs'
import path from 'node:path'
import { gargoylePalette, gargoyleRows } from '../../src/art/gargoyle-source.ts'
import { gargoyleAttackARows } from '../../src/art/gargoyle-attack-a-source.ts'
import { gargoyleAttackBRows } from '../../src/art/gargoyle-attack-b-source.ts'
import {
  gargoyleBaseRig, gargoyleAttackARig, gargoyleAttackBRig,
  gargoyleRigA, gargoyleRigB,
} from '../../src/art/gargoyle-rig.ts'
import { vampireRig } from '../../src/art/vampire-rig.ts'
import { shieldbearerRig } from '../../src/art/shieldbearer-rig.ts'
import { encodeGif, hexRgb, normHex, writePng } from '../../scripts/pixel-io.mjs'

const OUT_DIR = path.resolve(process.cwd(), '_preview', 'gargoyle-rig')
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

function flipFrame(px, w, h) {
  const out = new Array(w * h).fill(null)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) out[y * w + (w - 1 - x)] = px[y * w + x]
  }
  return out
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
  ['Attack-B', gargoyleAttackBRig, gargoyleAttackBRows],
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
for (const [name, rig] of [['gargoyleRigA', gargoyleRigA], ['gargoyleRigB', gargoyleRigB]]) {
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
const atkBFrames = gargoyleRigB.animation('attack').poses.map((p) => gargoyleRigB.render(p))

const fw = gargoyleRigA.frameW, fh = gargoyleRigA.frameH
for (const [label, list] of [
  ['Idle', idleFrames],
  ['Flight', walkFrames],
  ['Attack-A', atkAFrames],
  ['Attack-B', atkBFrames],
]) {
  list.forEach((px, idx) => {
    const b = frameBounds(px, fw, fh)
    const comps = countComponents(px, fw, fh)
    const clipped = b.mx <= 0 || b.my <= 0 || b.Mx >= fw - 1 || b.My >= fh - 1
    const tiny = comps.slice(1).filter((s) => s <= 4)
    console.log(`  [${label} F${idx}] box=(${b.mx}..${b.Mx},${b.my}..${b.My}) comps=${JSON.stringify(comps)}${clipped ? ' CLIPPED!' : ''}`)
    if (clipped) { console.error(`ERROR: ${label} F${idx} clipped!`); process.exit(1) }
    if (tiny.length) console.warn(`  WARN: tiny isolated specks ${JSON.stringify(tiny)} in ${label} F${idx}`)
  })
}

// ── 3. 기존 레거시 공격 프레임 재현 (90x86, 비교용) ──────────────────────────────────
function renderOldGargoyle() {
  const { w, h, px } = baseSrc
  const cutouts = [
    { pivot: [39, 41], outline: [[33,37],[36,32],[42,28],[50,25],[57,27],[54,32],[48,38],[46,42],[38,42],[34,40]] },
    { pivot: [47, 47], outline: [[44,46],[49,39],[57,31],[64,28],[73,30],[78,35],[79,38],[70,39],[65,48],[60,46],[49,47],[46,49]] },
    { pivot: [51, 56], outline: [[49,56],[55,52],[66,49],[73,50],[77,48],[75,43],[80,39],[88,42],[89,48],[85,54],[79,57],[71,59],[63,56],[54,59],[51,59]] },
    { pivot: [22, 59], outline: [[19,60],[23,59],[25,62],[23,66],[23,72],[20,75],[15,73],[16,68],[18,65]] },
    { pivot: [32, 59], outline: [[29,60],[34,59],[37,62],[36,66],[35,73],[32,76],[27,73],[28,68],[30,64]] },
  ]
  const inPoly = (poly, x, y) => {
    let inside = false
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j]
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside
    }
    return inside
  }
  const bodyLayer = [...px]
  const partLayers = cutouts.map(({ pivot, outline }) => {
    const layer = new Array(w * h).fill(null)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (inPoly(outline, x + 0.5, y + 0.5)) {
        layer[y * w + x] = bodyLayer[y * w + x]
        bodyLayer[y * w + x] = null
      }
    }
    return { layer, pivot }
  })
  const sampleKeys = (keys, loop = false) => keys.flatMap(([start, a], idx) => {
    const next = keys[idx + 1]
    if (!next) return loop ? [] : [a]
    const [end, b] = next
    return Array.from({ length: end - start }, (_, step) => {
      const t = step / (end - start)
      const eased = t * t * (3 - 2 * t)
      return a.map((v, i) => v + (b[i] - v) * eased)
    })
  })
  const neutral = [0, 0, 0, 0, 0, 0, 0]
  const windup = sampleKeys([[0, neutral], [2, [18, 21, -6, -8, 117, -2, -0.05]]])
  const strike = sampleKeys([
    [0, [11, 15, -4, -8, 105, -3, -0.04]],
    [1, [-18, -22, 6, -10, 40, 2, 0.11]],
    [2, [-11, -16, 7, -8, -18, 4, 0.04]],
    [4, neutral],
  ])
  const idleOld = sampleKeys([
    [0, neutral], [2, [13, 15, -4, 3, 1, -2, 0]], [5, [-12, -15, 4, -3, -2, 1, 0]], [8, neutral],
  ], true)
  const flightOld = sampleKeys([
    [0, [16, 21, -4, 6, 7, -2, 0]],
    [2, [-4, 2, -1, 3, 5, -3, 0]],
    [4, [-18, -22, 5, -5, -7, 1, 0]],
    [6, [16, 21, -4, 6, 7, -2, 0]],
  ], true)
  const drawLayer = (out, layer, px0, py0, deg, lift, stretch) => {
    const rad = Math.round(deg) * Math.PI / 180
    const cos = Math.cos(rad), sin = Math.sin(rad)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = layer[y * w + x]
      if (!c) continue
      const rx = (x - px0) * cos - (y - py0) * sin + px0
      const ry = (x - px0) * sin + (y - py0) * cos + py0
      const sx = Math.round((rx - 36) * (1 + stretch) + 36)
      const sy = Math.round((ry - 57) * (1 - stretch) + 57 + Math.round(lift))
      if (sx >= 0 && sx < w && sy >= 0 && sy < h) out[sy * w + sx] = c
    }
  }
  const renderPoses = (poses) => poses.map((pose) => {
    const out = new Array(w * h).fill(null)
    const [, , , , , lift, stretch] = pose
    partLayers.forEach((part, idx) => {
      if (idx === 3) drawLayer(out, bodyLayer, 36, 57, 0, lift, stretch)
      drawLayer(out, part.layer, part.pivot[0], part.pivot[1], pose[idx], lift, stretch)
    })
    return flipFrame(out, w, h)
  })
  return {
    w, h,
    idle: renderPoses(idleOld),
    walk: renderPoses(flightOld),
    attack: renderPoses([...windup, ...strike]),
  }
}
const oldGarg = renderOldGargoyle()

// ── 4. GIF 내보내기 (오른쪽 진행 방향, 3배 확대) ─────────────────────────────────────
const rightIdle = idleFrames.map((f) => flipFrame(f, fw, fh))
const rightWalk = walkFrames.map((f) => flipFrame(f, fw, fh))
const rightAtkA = atkAFrames.map((f) => flipFrame(f, fw, fh))
const rightAtkB = atkBFrames.map((f) => flipFrame(f, fw, fh))
const rightOldAtk = oldGarg.attack

fs.writeFileSync(path.join(OUT_DIR, 'gargoyle-flight.gif'), encodeGif(rightWalk, fw, fh, 3, false, 100))
fs.writeFileSync(path.join(OUT_DIR, 'gargoyle-attack-a.gif'), encodeGif(rightAtkA, fw, fh, 3, false, 80))
fs.writeFileSync(path.join(OUT_DIR, 'gargoyle-attack-b.gif'), encodeGif(rightAtkB, fw, fh, 3, false, 80))
console.log('Wrote gargoyle-flight.gif, gargoyle-attack-a.gif, gargoyle-attack-b.gif')

// ── 5. 비교 시트 PNG (gargoyle-compare-sheet.png) ────────────────────────────────────
// 상단: 3x 프레임 스트립 (기존 공격 6F / A안 8F / B안 8F / 공통 비행 6F)
// 하단: 전투 배율 (1x + 2x 확대) 지상 유닛(뱀파이어·방패병) 대비 고도 & 타격 비교
const vampRight = flipFrame(vampireRig.render(vampireRig.animation('idle').poses[0]), vampireRig.frameW, vampireRig.frameH)
const shieldRight = flipFrame(shieldbearerRig.render(shieldbearerRig.animation('idle').poses[0]), shieldbearerRig.frameW, shieldbearerRig.frameH)

const cellW = Math.round(fw * 0.75 * 2) // 2x game px display (~201) -> use exact integer scale 2 for top? Wait: 134*2 = 268 is clean!
const topScale = 2
const topGap = 8
const stripRows = [
  { frames: rightOldAtk, w: oldGarg.w, h: oldGarg.h, padY: (fh - oldGarg.h) },
  { frames: rightAtkA, w: fw, h: fh, padY: 0 },
  { frames: rightAtkB, w: fw, h: fh, padY: 0 },
  { frames: rightWalk, w: fw, h: fh, padY: 0 },
]
const maxCols = 8
const W = maxCols * (fw * topScale + topGap) + 40
const topSectionH = stripRows.length * (fh * topScale + 24) + 20
const sceneH = 340
const H = topSectionH + sceneH
const img = Buffer.alloc(W * H * 4)

for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const p = (y * W + x) * 4
  if (y < topSectionH) {
    const chk = ((x >> 3) + (y >> 3)) & 1
    img[p] = chk ? 34 : 26; img[p + 1] = chk ? 27 : 20; img[p + 2] = chk ? 48 : 38; img[p + 3] = 255
  } else {
    // 어두운 성채 야경 배경 그라데이션 + 지면선
    const sy = y - topSectionH
    img[p] = sy > 260 ? 44 : 24
    img[p + 1] = sy > 260 ? 35 : 19
    img[p + 2] = sy > 260 ? 58 : 38
    img[p + 3] = 255
  }
}

const putRect = (x0, y0, rw, rh, [r, g, b], a = 255) => {
  for (let dy = 0; dy < rh; dy++) for (let dx = 0; dx < rw; dx++) {
    const px = Math.round(x0 + dx), py = Math.round(y0 + dy)
    if (px < 0 || py < 0 || px >= W || py >= H) continue
    const p = (py * W + px) * 4
    if (a === 255) { img[p] = r; img[p + 1] = g; img[p + 2] = b; img[p + 3] = 255 }
    else {
      const k = a / 255
      img[p] = Math.round(img[p] * (1 - k) + r * k)
      img[p + 1] = Math.round(img[p + 1] * (1 - k) + g * k)
      img[p + 2] = Math.round(img[p + 2] * (1 - k) + b * k)
    }
  }
}

const drawPxScaled = (px, w, h, ox, oy, scale) => {
  const outW = Math.round(w * scale), outH = Math.round(h * scale)
  for (let dy = 0; dy < outH; dy++) {
    const sy = Math.min(h - 1, Math.floor(dy / scale))
    for (let dx = 0; dx < outW; dx++) {
      const sx = Math.min(w - 1, Math.floor(dx / scale))
      const c = normHex(px[sy * w + sx])
      if (!c) continue
      const [r, g, b] = hexRgb(c)
      const p = (Math.round(oy + dy) * W + Math.round(ox + dx)) * 4
      if (p < 0 || p + 3 >= img.length) continue
      img[p] = r; img[p + 1] = g; img[p + 2] = b; img[p + 3] = 255
    }
  }
}

// 상단 스트립 그리기
stripRows.forEach((row, rIdx) => {
  const baseY = 16 + rIdx * (fh * topScale + 24)
  const liftOld = rIdx === 0 ? 13 : 10
  // 공통 지면 기준선
  putRect(20, baseY + fh * topScale + 6, W - 40, 2, [90, 72, 120])
  row.frames.forEach((f, cIdx) => {
    const ox = 20 + cIdx * (fw * topScale + topGap)
    const oy = baseY + (fh - row.h) * topScale - (rIdx === 0 ? 6 : 0)
    // 타격 정점 프레임 강조 테두리
    const isPeak = (rIdx === 0 && cIdx === 3) || ((rIdx === 1 || rIdx === 2) && cIdx === 4)
    if (isPeak) putRect(ox - 2, baseY - 2, fw * topScale + 4, fh * topScale + 4, [242, 193, 78], 60)
    // 바닥 그림자
    putRect(ox + Math.round(row.w * topScale * 0.5) - 22, baseY + fh * topScale + 4, 44, 5, [19, 14, 33], 170)
    drawPxScaled(f, row.w, row.h, ox, oy - (liftOld - 10) * topScale, topScale)
  })
})

// 하단: 실제 전투 비율 비교 (2배 게임 확대 — 선명하게 고도 차이 확인)
const groundScreenY = topSectionH + 260
putRect(0, groundScreenY, W, 2, [130, 105, 165])
const scenes = [
  { frames: rightOldAtk[3], w: oldGarg.w, h: oldGarg.h, scale: 0.75 * 2, lift: 13 * 2, x: 240 },
  { frames: rightWalk[0], w: fw, h: fh, scale: 0.75 * 2, lift: 10 * 2, x: 760 },
  { frames: rightAtkA[4], w: fw, h: fh, scale: 0.75 * 2, lift: 10 * 2, x: 1280 },
  { frames: rightAtkB[4], w: fw, h: fh, scale: 0.75 * 2, lift: 10 * 2, x: 1800 },
]
for (const sc of scenes) {
  // 땅 위의 방패병(적)과 드라큘라(아군) 키 비교용 (서로 겹치지 않게 간격 확보)
  const shW = Math.round(shieldbearerRig.frameW * 0.58 * 2)
  const shH = Math.round(shieldbearerRig.frameH * 0.58 * 2)
  drawPxScaled(shieldRight, shieldbearerRig.frameW, shieldbearerRig.frameH, sc.x + 75, groundScreenY - shH, 0.58 * 2)

  const vW = Math.round(vampireRig.frameW * 0.56 * 2)
  const vH = Math.round(vampireRig.frameH * 0.56 * 2)
  drawPxScaled(vampRight, vampireRig.frameW, vampireRig.frameH, sc.x - 190, groundScreenY - vH, 0.56 * 2)

  // 가고일 그림자 + 가고일
  const gW = Math.round(sc.w * sc.scale)
  const gH = Math.round(sc.h * sc.scale)
  putRect(sc.x - 22, groundScreenY - 3, 44, 6, [19, 14, 33], 150)
  drawPxScaled(sc.frames, sc.w, sc.h, sc.x - Math.round(gW / 2), groundScreenY - sc.lift - gH, sc.scale)
}

writePng(path.join(OUT_DIR, 'gargoyle-compare-sheet.png'), W, H, img)
console.log(`Wrote _preview/gargoyle-rig/gargoyle-compare-sheet.png (${W}x${H})`)

// ── 6. 인터랙티브 HTML 비교 뷰어 생성 (gargoyle-compare.html) ──────────────────────────
const packFrames = (list, w, h) => list.map((f) => f.map((c) => normHex(c)))

const payload = {
  old: {
    w: oldGarg.w, h: oldGarg.h, scale: 0.75, defaultLift: 13,
    anims: {
      idle: { frameMs: 90, frames: packFrames(oldGarg.idle, oldGarg.w, oldGarg.h) },
      walk: { frameMs: 95, frames: packFrames(oldGarg.walk, oldGarg.w, oldGarg.h) },
      attack: { frameMs: 90, frames: packFrames(oldGarg.attack, oldGarg.w, oldGarg.h), strikeFrom: 3 },
    },
  },
  a: {
    w: fw, h: fh, scale: 0.75, defaultLift: 10,
    anims: {
      idle: { frameMs: 120, frames: packFrames(rightIdle, fw, fh) },
      walk: { frameMs: 100, frames: packFrames(rightWalk, fw, fh) },
      attack: { frameMs: 80, frames: packFrames(rightAtkA, fw, fh), strikeFrom: 3 },
    },
  },
  b: {
    w: fw, h: fh, scale: 0.75, defaultLift: 10,
    anims: {
      idle: { frameMs: 120, frames: packFrames(rightIdle, fw, fh) },
      walk: { frameMs: 100, frames: packFrames(rightWalk, fw, fh) },
      attack: { frameMs: 80, frames: packFrames(rightAtkB, fw, fh), strikeFrom: 3 },
    },
  },
  shield: {
    w: shieldbearerRig.frameW, h: shieldbearerRig.frameH, scale: 0.58,
    frame: flipFrame(shieldRight, shieldbearerRig.frameW, shieldbearerRig.frameH).map(normHex),
  },
  vamp: {
    w: vampireRig.frameW, h: vampireRig.frameH, scale: 0.56,
    frame: vampRight.map(normHex),
  },
}

const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>가고일 스프라이트 비교 뷰어 (기존 vs A안 급강하 vs B안 제자리 대스윙)</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:20px 24px 42px;background:#141022;color:#f3ebff;font-family:"Malgun Gothic",system-ui,sans-serif}
  h1{margin:0 0 6px;font-size:20px;color:#fff}
  .lead{margin:0 0 14px;color:#b9accf;font-size:13px;line-height:1.5}
  .toolbar{display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;background:#1e1733;border:1px solid #3c3060;border-radius:10px;padding:12px 16px;margin-bottom:16px}
  .group{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
  .label{font-size:12px;color:#cbbde4;margin-right:4px}
  button{font:inherit;font-size:12px;padding:5px 10px;border-radius:6px;cursor:pointer;background:#2a2146;color:#efe9ff;border:1px solid #4f3f7a}
  button.on{background:#7d2658;border-color:#f2c14e;color:#fff}
  input[type=range]{accent-color:#f2c14e;cursor:pointer}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px}
  .card{background:#1c1630;border:1px solid #3e3163;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px}
  .card.rec{border-color:#7d4a7a}
  .card h2{margin:0;font-size:15px;display:flex;justify-content:space-between;align-items:center}
  .tag{font-size:11px;padding:2px 7px;border-radius:999px;background:#322650;color:#e7d4ff}
  .card.rec .tag{background:#64244a;color:#ffd885}
  .desc{font-size:12px;color:#bfb2d8;line-height:1.45;margin:0}
  .views{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}
  canvas{image-rendering:pixelated;background:#171228;border:1px solid #342954;border-radius:6px}
  .meta{font-size:12px;color:#a89bc4;display:flex;justify-content:space-between}
</style></head><body>
<h1>가고일 공격 동작 &amp; 비행 고도 비교 — 기존 vs A안(급강하) vs B안(제자리 대스윙)</h1>
<p class="lead">모든 카드는 동일한 지면선과 실제 게임 내 지상 유닛(뱀파이어·방패병) 비율로 표시됩니다. 비행 고도 슬라이더로 원하는 체공 높이를 직접 조절해 보세요.</p>

<div class="toolbar">
  <div class="group"><span class="label">동작:</span>
    <button data-mode="combo" class="on">비행→공격 반복</button>
    <button data-mode="attack">공격만</button>
    <button data-mode="walk">비행</button>
    <button data-mode="idle">대기</button>
  </div>
  <div class="group"><span class="label">비행 고도(새 리그):</span>
    <button data-lift="-6">기존 수준 (~19.5px)</button>
    <button data-lift="10" class="on">추천 (~35.5px)</button>
    <button data-lift="16">고공 (~41.5px)</button>
    <input id="liftRange" type="range" min="-6" max="24" step="1" value="10">
    <span id="liftReadout" class="label">flightLift=10 (시각 고도 35.5px)</span>
  </div>
  <div class="group"><span class="label">속도:</span>
    <button data-speed="0.5">0.5×</button>
    <button data-speed="1" class="on">1×</button>
    <button data-speed="1.5">1.5×</button>
  </div>
  <div class="group">
    <button id="pauseBtn">일시정지</button>
    <button id="stepBtn">다음 프레임 (+1)</button>
    <label class="label"><input type="checkbox" id="fxToggle" checked> 할퀴기 FX</label>
    <label class="label"><input type="checkbox" id="refToggle" checked> 지상 유닛 비교</label>
  </div>
</div>

<div class="grid">
  <div class="card">
    <h2><span>기존 (Current)</span><span class="tag">6F · 고도 19px 고정</span></h2>
    <p class="desc">몸통을 수평 고정한 채 앞팔만 회전시키는 기존 컷아웃 리그. 지상 유닛과 높이가 비슷하고 공격 실루엣 변화가 작음.</p>
    <div class="views"><canvas id="oldBig" width="280" height="230"></canvas><canvas id="oldBat" width="160" height="140"></canvas></div>
    <div class="meta" id="oldMeta">-</div>
  </div>
  <div class="card rec">
    <h2><span>A안 · 급강하 내려찍기</span><span class="tag">8F · 솟구침→대각 급강하</span></h2>
    <p class="desc">높은 고도에서 날개를 활짝 펴고 위로 감아올렸다가(3F), 적을 향해 대각선 아래로 급강하하며 발톱으로 찍고 날갯짓으로 복귀(5F).</p>
    <div class="views"><canvas id="aBig" width="280" height="230"></canvas><canvas id="aBat" width="160" height="140"></canvas></div>
    <div class="meta" id="aMeta">-</div>
  </div>
  <div class="card rec">
    <h2><span>B안 · 공중 제자리 대스윙</span><span class="tag">8F · 고공 유지 광폭 할퀴기</span></h2>
    <p class="desc">높아진 비행 고도를 그대로 유지하면서 상체를 뒤로 젖혀 힘을 모았다가(3F), 날개를 펼쳐 반동을 잡으며 전방으로 크게 휘두름(5F).</p>
    <div class="views"><canvas id="bBig" width="280" height="230"></canvas><canvas id="bBat" width="160" height="140"></canvas></div>
    <div class="meta" id="bMeta">-</div>
  </div>
</div>

<script>
const DATA = ${JSON.stringify(payload)};
let mode = 'combo', newLift = 10, speed = 1, paused = false, stepTick = 0, showFx = true, showRef = true;
let simTime = 0, lastTs = performance.now();

const offCache = new Map();
function toCanvas(pixels, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const col = pixels[py * w + px];
    if (!col) continue;
    x.fillStyle = col; x.fillRect(px, py, 1, 1);
  }
  return c;
}
function getFrameCanvas(key, idx, pixels, w, h) {
  const k = key + ':' + idx;
  if (!offCache.has(k)) offCache.set(k, toCanvas(pixels, w, h));
  return offCache.get(k);
}
const shieldCanvas = toCanvas(DATA.shield.frame, DATA.shield.w, DATA.shield.h);
const vampCanvas = toCanvas(DATA.vamp.frame, DATA.vamp.w, DATA.vamp.h);

function pickClipAndIndex(unit, tMs, stepOffset = 0) {
  if (mode !== 'combo') {
    const a = unit.anims[mode];
    const baseIdx = Math.floor(tMs / a.frameMs);
    const idx = ((baseIdx + stepOffset) % a.frames.length + a.frames.length) % a.frames.length;
    return { animName: mode, anim: a, idx };
  }
  const wAnim = unit.anims.walk, aAnim = unit.anims.attack;
  const wCount = wAnim.frames.length, aCount = aAnim.frames.length;
  const wDur = wCount * wAnim.frameMs;
  const aDur = aCount * aAnim.frameMs;
  const cycle = wDur + aDur;
  const m = ((tMs % cycle) + cycle) % cycle;
  const baseSlot = m < wDur ? Math.floor(m / wAnim.frameMs) : wCount + Math.floor((m - wDur) / aAnim.frameMs);
  const totalSlots = wCount + aCount;
  const slot = ((baseSlot + stepOffset) % totalSlots + totalSlots) % totalSlots;
  if (slot < wCount) return { animName: 'walk', anim: wAnim, idx: slot };
  return { animName: 'attack', anim: aAnim, idx: slot - wCount };
}

function drawCard(key, bigId, batId, metaId) {
  const unit = DATA[key];
  const { animName, anim, idx } = pickClipAndIndex(unit, simTime, paused ? stepTick : 0);
  const fc = getFrameCanvas(key + '_' + animName, idx, anim.frames[idx], unit.w, unit.h);
  const lift = key === 'old' ? unit.defaultLift : newLift;

  const renderCanvas = (id, zoom) => {
    const cv = document.getElementById(id), ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const groundY = cv.height - Math.round(16 * zoom);
    ctx.fillStyle = '#251c3c';
    ctx.fillRect(0, groundY, cv.width, cv.height - groundY);
    ctx.fillStyle = '#6f5899';
    ctx.fillRect(0, groundY, cv.width, Math.max(1, Math.round(zoom)));

    const gx = Math.round(cv.width * 0.42);
    if (showRef) {
      const shW = Math.round(DATA.shield.w * DATA.shield.scale * zoom);
      const shH = Math.round(DATA.shield.h * DATA.shield.scale * zoom);
      ctx.globalAlpha = 0.88;
      ctx.drawImage(shieldCanvas, Math.round(gx + 34 * zoom - shW / 2), groundY - shH, shW, shH);
      const vW = Math.round(DATA.vamp.w * DATA.vamp.scale * zoom);
      const vH = Math.round(DATA.vamp.h * DATA.vamp.scale * zoom);
      ctx.drawImage(vampCanvas, Math.round(gx - 38 * zoom - vW / 2), groundY - vH, vW, vH);
      ctx.globalAlpha = 1;
    }

    // 바닥 그림자
    ctx.fillStyle = key === 'old' ? 'rgba(19,14,33,0.62)' : 'rgba(19,14,33,0.48)';
    ctx.beginPath();
    ctx.ellipse(gx, groundY, (key === 'old' ? 13 : 11) * zoom, (key === 'old' ? 2.5 : 2) * zoom, 0, 0, Math.PI * 2);
    ctx.fill();

    // 가고일 본체 (origin 0.5, 1)
    const gw = Math.round(unit.w * unit.scale * zoom);
    const gh = Math.round(unit.h * unit.scale * zoom);
    const lunge = animName === 'attack' && idx >= anim.strikeFrom ? 2 * Math.sin(Math.PI * Math.min(1, (idx - anim.strikeFrom + 1) / 3)) : 0;
    const drawX = Math.round(gx + lunge * zoom - gw / 2);
    const drawY = Math.round(groundY - lift * zoom - gh);
    ctx.drawImage(fc, drawX, drawY, gw, gh);

    // 할퀴기 발톱 FX 미리보기
    if (showFx && animName === 'attack' && idx >= anim.strikeFrom && idx <= anim.strikeFrom + 1) {
      const fxX = gx + 24 * zoom, fxY = groundY - 18 * zoom;
      ctx.strokeStyle = '#ffb3e5'; ctx.lineWidth = Math.max(1.5, 1.5 * zoom);
      for (let s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(fxX - 5 * zoom + s * 3 * zoom, fxY - 10 * zoom);
        ctx.lineTo(fxX + 6 * zoom + s * 3 * zoom, fxY + 8 * zoom);
        ctx.stroke();
      }
    }
  };

  renderCanvas(bigId, 2);
  renderCanvas(batId, 1);
  const visAlt = key === 'old' ? 19 : (25.5 + newLift);
  document.getElementById(metaId).textContent =
    animName + ' F' + (idx + 1) + '/' + anim.frames.length + ' (' + anim.frameMs + 'ms) · 발끝 고도 ' + visAlt.toFixed(1) + 'px';
}

function tick(now) {
  const dt = now - lastTs; lastTs = now;
  if (!paused) simTime += dt * speed;
  drawCard('old', 'oldBig', 'oldBat', 'oldMeta');
  drawCard('a', 'aBig', 'aBat', 'aMeta');
  drawCard('b', 'bBig', 'bBat', 'bMeta');
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

document.querySelectorAll('[data-mode]').forEach((btn) => btn.onclick = () => {
  mode = btn.dataset.mode;
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b === btn));
});
const setLift = (val) => {
  newLift = Number(val);
  document.getElementById('liftRange').value = val;
  document.getElementById('liftReadout').textContent = 'flightLift=' + newLift + ' (시각 고도 ' + (25.5 + newLift).toFixed(1) + 'px)';
  document.querySelectorAll('[data-lift]').forEach((b) => b.classList.toggle('on', Number(b.dataset.lift) === newLift));
};
document.querySelectorAll('[data-lift]').forEach((btn) => btn.onclick = () => setLift(btn.dataset.lift));
document.getElementById('liftRange').oninput = (e) => setLift(e.target.value);
document.querySelectorAll('[data-speed]').forEach((btn) => btn.onclick = () => {
  speed = Number(btn.dataset.speed);
  document.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', b === btn));
});
document.getElementById('pauseBtn').onclick = () => {
  paused = !paused;
  if (!paused) stepTick = 0;
  document.getElementById('pauseBtn').textContent = paused ? '재생' : '일시정지';
  document.getElementById('pauseBtn').classList.toggle('on', paused);
};
document.getElementById('stepBtn').onclick = () => {
  if (!paused) { paused = true; document.getElementById('pauseBtn').textContent = '재생'; document.getElementById('pauseBtn').classList.add('on'); }
  stepTick++;
};
document.getElementById('fxToggle').onchange = (e) => { showFx = e.target.checked; };
document.getElementById('refToggle').onchange = (e) => { showRef = e.target.checked; };
</script></body></html>`

fs.writeFileSync(path.join(OUT_DIR, 'gargoyle-compare.html'), html, 'utf8')
console.log('Wrote _preview/gargoyle-rig/gargoyle-compare.html')
