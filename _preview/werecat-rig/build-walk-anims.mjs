// 웨어캣 2-키포즈(Contact + Passing) + 좌우 깊이 교대 기반 8프레임 보행/질주 애니메이션 생성기
// - 모든 프레임 회전각을 ±12° 이내로 제한해 다리 뭉개짐/잘림을 없애고,
// - F0(착지1)→F2(교차1: 앞다리 앞/뒷다리 뒤)→F4(착지2: 깊이 교대)→F6(교차2: 앞다리 앞/뒷다리 뒤)로 완전한 다리 교차 구현
// - F0~F7 전 프레임에서 동일한 머리 도트(0° 회전) 고정
// 실행: node --experimental-strip-types _preview/werecat-rig/build-walk-anims.mjs
import fs from 'node:fs'
import path from 'node:path'
import { werecatPalette } from '../../src/art/werecat-source.ts'
import { werecatRig } from '../../src/art/werecat-rig.ts'
import { Rig, together } from '../../src/art/rig.ts'
import { writePng, hexRgb, normHex, encodeGif } from '../../scripts/pixel-io.mjs'

const OUT_DIR = path.resolve(process.cwd(), '_preview', 'werecat-rig')
const CHARS = 'abcdefghijklmnopqrstuvwxyz'
const contactData = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'walk-keyposes-rows.json'), 'utf8'))
const passingData = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'walk-passing-rows.json'), 'utf8'))

const ORDER_NORMAL = ['tail', 'armFar', 'legBack', 'legFront', 'body', 'armNear', 'head']
const ORDER_SWAPPED = ['tail', 'armFar', 'legFront', 'legBack', 'body', 'armNear', 'head']
const PART_CODE = {
  tail: 't', armFar: 'F', legBack: 'b', legFront: 'f', body: 'B', armNear: 'A', head: 'h',
}
const CODE_TO_PART = Object.fromEntries(Object.entries(PART_CODE).map(([k, v]) => [v, k]))
const PART_LABELS = {
  tail: '꼬리',
  armFar: '반대팔',
  legBack: '뒷다리 슬롯',
  legFront: '앞다리 슬롯',
  body: '몸통·치마',
  armNear: '가까운 팔',
  head: '머리 (고정)',
}
const PART_COLORS = {
  tail: '#7a5cff',
  armFar: '#9cc45e',
  legBack: '#e05a4a',
  legFront: '#4fb0e0',
  body: '#d870ff',
  armNear: '#ff5f96',
  head: '#f2c14e',
}

const outline = werecatPalette[0]
const skinMain = werecatPalette[5]  // f #fed0ad
const skinShade = werecatPalette[4] // e #e97988
const skinSoft = werecatPalette[14] // o #e09488
const hairPink = werecatPalette[1]  // b #f7a2b3
const bootDark = werecatPalette[3]  // d #4a254a
const bootMidDark = werecatPalette[6] // g #62315f
const bootMid = werecatPalette[8]   // i #793470
const bootBright = werecatPalette[7] // h #934082
const hairShade = werecatPalette[8] // i #793470
const keepColors = [werecatPalette[9], werecatPalette[10], werecatPalette[13]]

// ── 도트 파편 정리 (8방향 연결 기준 6칸 미만 부스러기를 인접 주 파츠로 병합) ──
function buildPartRows(rows, w, h, rawClassify) {
  const grid = Array.from({ length: h }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      const ch = rows[y]?.[x] ?? '.'
      return ch !== '.' ? rawClassify(x, y, ch) : null
    }),
  )
  for (let pass = 0; pass < 3; pass++) {
    const seen = Array.from({ length: h }, () => new Uint8Array(w))
    const byPart = new Map()
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = grid[y][x]
      if (!p || seen[y][x]) continue
      const cells = []
      const stack = [[x, y]]
      seen[y][x] = 1
      while (stack.length) {
        const [cx, cy] = stack.pop()
        cells.push([cx, cy])
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny][nx] || grid[ny][nx] !== p) continue
          seen[ny][nx] = 1; stack.push([nx, ny])
        }
      }
      byPart.set(p, [...(byPart.get(p) ?? []), cells])
    }
    let moved = 0
    for (const [p, comps] of byPart) {
      const biggest = Math.max(...comps.map((c) => c.length))
      for (const cells of comps) {
        if (cells.length >= 6 || cells.length === biggest) continue
        const counts = new Map()
        for (const [cx, cy] of cells) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const np = grid[cy + dy]?.[cx + dx]
            if (np && np !== p) counts.set(np, (counts.get(np) ?? 0) + 1)
          }
        }
        let best = null, bestN = 0
        for (const [np, n] of counts) if (n > bestN) { bestN = n; best = np }
        if (best) {
          for (const [cx, cy] of cells) grid[cy][cx] = best
          moved += cells.length
        }
      }
    }
    if (!moved) break
  }
  return grid.map((r) => r.map((p) => (p ? PART_CODE[p] : '.')).join(''))
}

// ── 관절 메움 (작고 정밀한 2~3px 범위, ORDER 기준 rank > mine & !edge(i) 준수) ─
function fillDisk(layers, owner, w, h, order, part, cx, cy, r, col) {
  const rank = new Map(order.map((p, i) => [p, i]))
  const myRank = rank.get(part)
  const edge = (i) => {
    const x = i % w, y = (i - x) / w
    return x <= 0 || y <= 0 || x >= w - 1 || y >= h - 1 || !owner[i - 1] || !owner[i + 1] || !owner[i - w] || !owner[i + w]
  }
  const r2 = r * r
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, Math.ceil(cy + r)); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, Math.ceil(cx + r)); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r2) continue
      const i = y * w + x
      if (layers[part][i] || edge(i)) continue
      const over = owner[i]
      if (!over || rank.get(over) <= myRank) continue
      layers[part][i] = col
    }
  }
}

/** 다리 레이어의 피부·부츠 명암을 역할(near 밝음 / far 깊이음영)에 맞게 재채색 (1px 외곽선 보존) */
function recolorLegLayer(layer, w, h, role) {
  const norm = (c) => c?.toLowerCase() ?? null
  const out = [...layer]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const c = norm(layer[i])
      if (!c || c === outline) continue
      if (role === 'far') {
        if (c === skinMain || c === skinSoft || c === hairPink) out[i] = skinShade
        else if (c === bootBright) out[i] = bootMid
        else if (c === bootMid) out[i] = bootMidDark
        else if (c === bootMidDark) out[i] = bootDark
      } else {
        if (c === skinShade || c === skinSoft) {
          // 뒤쪽/아래쪽 외곽선 바로 안쪽 1px은 입체 음영(e)으로 남기고 나머지는 밝은 살구(f)로 승격
          const rightRim = norm(layer[i + 1]) === outline || norm(layer[i + w]) === outline
          out[i] = rightRim ? skinShade : skinMain
        } else if (c === bootDark) out[i] = bootMidDark
        else if (c === bootMidDark) out[i] = bootMid
        else if (c === bootMid) out[i] = bootBright
      }
    }
  }
  return out
}

/** Passing 리그는 Contact 의 head 픽셀을 (dxHead, dyHead) 만큼 맞춰 그대로 덮어씌워 전 프레임 얼굴 깜빡임 0 보장 */
function lockHeadFromContact(rig, contactRig, dxHead, dyHead) {
  const dst = rig.layers.head
  dst.fill(null)
  const src = contactRig.layers.head
  for (let y = 0; y < contactRig.h; y++) {
    for (let x = 0; x < contactRig.w; x++) {
      const c = src[y * contactRig.w + x]
      if (!c) continue
      const tx = x + dxHead, ty = y + dyHead
      if (tx >= 0 && ty >= 0 && tx < rig.w && ty < rig.h) dst[ty * rig.w + tx] = c
    }
  }
}

/** Contact / Passing 공용 리그 빌더 (swapped=true 시 다리 z-order 및 명암을 반대 반주기용으로 교체) */
function makePoseRig(name, label, rows, partRows, w, h, pivots, swapped, fillFn, headSource, swapRoles) {
  const order = swapped ? ORDER_SWAPPED : ORDER_NORMAL
  const rig = new Rig({
    name,
    label,
    palette: werecatPalette,
    rows,
    order,
    labels: PART_LABELS,
    pivots,
    classify: (x, y) => CODE_TO_PART[partRows[y]?.[x]] ?? 'body',
    fill(layers, owner, fw) {
      fillFn(layers, owner, order)
    },
    extendHidden: {
      depth: 1,
      outline,
      partDepth: { legFront: 1, legBack: 1, armNear: 0, armFar: 0, body: 1, tail: 1 },
      keepColors,
    },
    protectOutlineEdges: true,
    pad: { left: 16, right: 16, top: 10, bottom: 10 },
    windupFrames: 0,
    scale: 60 / 72,
    animations: [{ name: 'idle', label: 'rest', frameMs: 80, poses: [{ parts: {} }] }],
  })

  if (headSource) lockHeadFromContact(rig, headSource.rig, headSource.dx, headSource.dy)
  if (swapped) {
    const frontRole = swapRoles?.legFront ?? 'far'
    const backRole = swapRoles?.legBack ?? 'near'
    rig.layers.legFront = recolorLegLayer(rig.layers.legFront, w, h, frontRole)
    rig.layers.legBack = recolorLegLayer(rig.layers.legBack, w, h, backRole)
  }
  return rig
}

// ── A안: 이족 달리기 (56x69 Contact + 54x69 Passing) ──────────────────────
function buildAnimA() {
  const { w: cw, h: ch, rows: cRows } = contactData.proposalA
  const { w: pw, h: ph, rows: pRows } = passingData.passingA
  const purpleChars = new Set(['a', 'c', 'd', 'g', 'h', 'i', 'k', 'n', 'j'])
  const skinChars = new Set(['f', 'e', 'o', 'b'])

  // 1. Contact (56x69) 분할
  const cPartRows = buildPartRows(cRows, cw, ch, (x, y, chx) => {
    if (y >= 31 && y <= 45 && x >= 40) return 'tail'
    if (y >= 41 && y <= 44 && x >= 36) return 'tail'
    if (y >= 26 && y <= 29 && x >= 22) return 'armNear'
    if (y >= 30 && y <= 37 && x >= 29) return 'armNear'
    if (y >= 38 && y <= 39 && x >= 31 && x <= 39) return 'armNear'
    if (y <= 25) return 'head'
    if (y >= 26 && y <= 28 && x <= 13) return 'head'
    if (y >= 26 && y <= 27 && x >= 14 && x <= 21 && (chx === 'i' || chx === 'c' || chx === 'e')) return 'head'
    if (y >= 28 && y <= 35 && x <= 9) return 'armFar'
    if (y === 35 && x >= 10 && x <= 11) return 'armFar'
    if (y >= 36 && y <= 39 && x <= 14) return 'armFar'
    if (y >= 59 && x <= 22) return 'legFront'
    if (y >= 49 && y <= 58 && x >= 37) return 'legBack'
    if (y >= 50 && y <= 56 && x >= 26 && x <= 36) return 'legBack'
    if (y === 49 && x >= 30 && x <= 36) return 'legBack'
    if (y >= 45 && y <= 48 && x >= 20 && x <= 25 && skinChars.has(chx)) return 'legFront'
    if (y >= 48 && y <= 50 && x >= 16 && x <= 25) return 'legFront'
    if (y >= 51 && y <= 53 && x >= 14 && x <= 23 && !purpleChars.has(chx)) return 'legFront'
    if (y >= 54 && y <= 58 && x <= 22) return 'legFront'
    return 'body'
  })

  // 2. Passing (54x69) 분할
  const pPartRows = buildPartRows(pRows, pw, ph, (x, y, chx) => {
    if (y >= 31 && y <= 41 && x >= 38) return 'tail'
    if (y >= 42 && y <= 44 && x >= 35) return 'tail'
    if (y >= 27 && y <= 30 && x >= 20 && x <= 33) return 'armNear'
    if (y >= 31 && y <= 39 && x >= 26 && x <= 35) return 'armNear'
    if (y === 40 && x >= 25 && x <= 31) return 'armNear'
    if (y <= 25) return 'head'
    if (y >= 26 && y <= 28 && x <= 13) return 'head'
    if (y >= 26 && y <= 27 && x >= 14 && x <= 18 && (chx === 'i' || chx === 'c' || chx === 'e')) return 'head'
    if (y >= 36 && y <= 40 && x <= 10) return 'armFar'
    if (y === 41 && x <= 9) return 'armFar'
    if (y >= 51 && y <= 60 && x >= 29) return 'legBack'
    if (y >= 46 && y <= 50 && x >= 18 && x <= 27 && skinChars.has(chx)) return 'legFront'
    if (y >= 49 && y <= 56 && x >= 17 && x <= 28) return 'legFront'
    if (y >= 57 && x >= 20 && x <= 30) return 'legFront'
    return 'body'
  })

  const cPivots = {
    tail: [38, 43], armFar: [12, 35], legBack: [27, 48], legFront: [22, 47],
    body: [22, 42], armNear: [24, 29], head: [18, 25],
  }
  const pPivots = {
    tail: [36, 42], armFar: [11, 37], legBack: [26, 48], legFront: [22, 47],
    body: [21, 41], armNear: [23, 29], head: [16, 25],
  }

  const fillContact = (layers, owner, order) => {
    fillDisk(layers, owner, cw, ch, order, 'legFront', 22, 46, 3.2, skinMain)
    fillDisk(layers, owner, cw, ch, order, 'legBack', 27, 48, 3.2, skinShade)
    fillDisk(layers, owner, cw, ch, order, 'tail', 36, 43, 2.8, hairShade)
    fillDisk(layers, owner, cw, ch, order, 'armFar', 12, 35, 1.8, skinShade)
    fillDisk(layers, owner, cw, ch, order, 'armNear', 24, 29, 2.0, skinMain)
    fillDisk(layers, owner, cw, ch, order, 'body', 22, 30, 2.2, skinShade)
  }

  const fillPassing = (layers, owner, order) => {
    fillDisk(layers, owner, pw, ph, order, 'legFront', 22, 46, 3.0, skinMain)
    // Passing 2(F6)에서 legBack 이 앞쪽으로 밝게 드러날 때 지지 허벅지 앞을 자연스럽게 가로지르도록 굽은 허벅지 채움
    fillDisk(layers, owner, pw, ph, order, 'legBack', 23, 47, 3.2, skinShade)
    fillDisk(layers, owner, pw, ph, order, 'legBack', 22, 50, 3.4, skinShade)
    fillDisk(layers, owner, pw, ph, order, 'legBack', 25, 53, 3.4, skinShade)
    fillDisk(layers, owner, pw, ph, order, 'legBack', 28, 54, 2.8, skinShade)
    fillDisk(layers, owner, pw, ph, order, 'tail', 34, 42, 2.6, hairShade)
    fillDisk(layers, owner, pw, ph, order, 'armFar', 11, 37, 2.0, skinShade)
    fillDisk(layers, owner, pw, ph, order, 'armNear', 23, 29, 2.0, skinMain)
    fillDisk(layers, owner, pw, ph, order, 'body', 21, 30, 2.2, skinShade)
  }

  const cRig1 = makePoseRig('a-c1', 'A-Contact1', cRows, cPartRows, cw, ch, cPivots, false, fillContact)
  const cRig2 = makePoseRig('a-c2', 'A-Contact2', cRows, cPartRows, cw, ch, cPivots, true, fillContact)
  const pRig1 = makePoseRig('a-p1', 'A-Passing1', pRows, pPartRows, pw, ph, pPivots, false, fillPassing, { rig: cRig1, dx: -1, dy: 0 })
  const pRig2 = makePoseRig('a-p2', 'A-Passing2', pRows, pPartRows, pw, ph, pPivots, true, fillPassing, { rig: cRig1, dx: -1, dy: 0 })

  // 8프레임: F0(C1) → F1(C1 흡수) → F2(P1) → F3(C2 도약) → F4(C2) → F5(C2 흡수) → F6(P2) → F7(C1 도약)
  const frames = [
    // F0: Contact 1 (0° 원형, 앞다리 앞으로, 뒷다리 뒤로)
    { source: 'c1', rig: cRig1, pose: { parts: { head: { rot: 0 } } } },
    // F1: 흡수 착지 (상체·뒷다리 +1px 내려앉고 앞다리는 바닥 고정 -6° 모음)
    { source: 'c1', rig: cRig1, pose: { parts: { ...together(['tail', 'armFar', 'body', 'armNear', 'head'], 1, { head: { rot: 0 }, tail: { rot: 4 }, armNear: { rot: 10 }, armFar: { rot: -12 } }), legFront: { dy: 0, rot: -6 }, legBack: { dy: 1, rot: 9 } } } },
    // F2: Passing 1 (밝은 앞다리 지지, 어두운 뒷다리 뒤로 접혀 교차)
    { source: 'p1', rig: pRig1, pose: { parts: { head: { rot: 0 }, tail: { rot: 6 } } } },
    // F3: Pre-Contact 2 (탄력 도약, C2 자세 직전 각도)
    { source: 'c2', rig: cRig2, pose: { parts: { ...together(['tail', 'armFar', 'body', 'armNear', 'head'], 0, { head: { rot: 0 }, tail: { rot: 2 }, armNear: { rot: 18 }, armFar: { rot: -22 } }), legFront: { rot: -7 }, legBack: { rot: 7 } } } },
    // F4: Contact 2 (0° 원형 · 깊이 교대: 어두운 다리 앞, 밝은 다리 뒤, 팔도 반대 스윙)
    { source: 'c2', rig: cRig2, pose: { parts: { head: { rot: 0 }, tail: { rot: -2 }, armNear: { rot: 26 }, armFar: { rot: -30 } } } },
    // F5: 흡수 착지 (상체 +1px 내려앉고 다리 모음)
    { source: 'c2', rig: cRig2, pose: { parts: { ...together(['tail', 'armFar', 'body', 'armNear', 'head'], 1, { head: { rot: 0 }, tail: { rot: -5 }, armNear: { rot: 13 }, armFar: { rot: -14 } }), legFront: { dy: 0, rot: -6 }, legBack: { dy: 1, rot: 9 } } } },
    // F6: Passing 2 (어두운 다리 뒤로 지지, 밝은 다리 앞에서 접혀 교차!)
    { source: 'p2', rig: pRig2, pose: { parts: { head: { rot: 0 }, tail: { rot: -6 }, armNear: { rot: 6 }, armFar: { rot: -6 } } } },
    // F7: Pre-Contact 1 (탄력 도약, C1 자세 직전)
    { source: 'c1', rig: cRig1, pose: { parts: { ...together(['tail', 'armFar', 'body', 'armNear', 'head'], 0, { head: { rot: 0 }, tail: { rot: -2 }, armNear: { rot: -5 }, armFar: { rot: 5 } }), legFront: { rot: -7 }, legBack: { rot: 7 } } } },
  ]

  return finalizeSequence('werecat-walk-a', 'A안 · 이족 달리기 (2-키포즈 8F)', frames, [cRig1, pRig1], 80, ch - 1)
}

// ── B안: 낮은 자세의 맹수 질주 (60x53 Contact + 60x53 Passing) ────────────
function buildAnimB() {
  const { w: cw, h: ch, rows: cRows } = contactData.proposalB
  const { w: pw, h: ph, rows: pRows } = passingData.passingB
  const skinChars = new Set(['f', 'e', 'o', 'b'])

  // 1. Contact (60x53) 분할
  const cPartRows = buildPartRows(cRows, cw, ch, (x, y, chx) => {
    if (y >= 25 && y <= 34 && x >= 39) return 'tail'
    if (y >= 31 && y <= 33 && x >= 37) return 'tail'
    if (y >= 19 && y <= 24 && x >= 22 && x <= 44) {
      if (y === 19 && x < 28) return 'head'
      if (y === 20 && x < 25) return 'head'
      return 'armNear'
    }
    if (y >= 25 && y <= 28 && x >= 31 && x <= 41) return 'armNear'
    if (y >= 25 && y <= 26 && x >= 22 && x <= 30) return 'armNear'
    if (y <= 24) return 'head'
    if (y === 25 && x <= 18) return 'head'
    if (y >= 26 && y <= 27 && x <= 10) return 'head'
    if (y >= 28 && y <= 33 && x <= 14) return 'armFar'
    if (y >= 34 && y <= 40 && x <= 13) return 'armFar'
    if (y >= 42 && x >= 14 && x <= 26) return 'legFront'
    if (y === 41 && x >= 14 && x <= 21) return 'legFront'
    if (y >= 35 && y <= 40 && x >= 14 && x <= 23 && (skinChars.has(chx) || chx === 'a')) return 'legFront'
    if (y === 34 && x >= 18 && x <= 21 && skinChars.has(chx)) return 'legFront'
    if (y >= 44 && x >= 39) return 'legBack'
    if (y === 43 && x >= 44) return 'legBack'
    if (y >= 37 && y <= 43 && x >= 32 && x <= 49) return 'legBack'
    if (y === 37 && x === 31 && skinChars.has(chx)) return 'legBack'
    return 'body'
  })

  // 2. Passing (60x53) 분할
  const pPartRows = buildPartRows(pRows, pw, ph, (x, y, chx) => {
    if (y >= 25 && y <= 34 && x >= 39) return 'tail'
    if (y >= 32 && y <= 34 && x >= 37) return 'tail'
    if (y >= 21 && y <= 29 && x >= 21 && x <= 37) {
      if (y === 21 && x < 22) return 'head'
      return 'armNear'
    }
    if (y === 30 && x >= 25 && x <= 33) return 'armNear'
    if (y === 31 && x >= 28 && x <= 32) return 'armNear'
    if (y <= 24) return 'head'
    if (y === 25 && x <= 18) return 'head'
    if (y >= 26 && y <= 27 && x <= 10) return 'head'
    if (y >= 33 && y <= 40 && x <= 16) return 'armFar'
    if (y >= 41 && y <= 48 && x >= 30 && x <= 37) return 'legBack'
    if (y >= 36 && y <= 41 && x >= 18 && x <= 29 && (skinChars.has(chx) || chx === 'a')) return 'legFront'
    if (y >= 42 && x >= 19 && x <= 31) return 'legFront'
    return 'body'
  })

  const cPivots = {
    tail: [38, 31], armFar: [14, 29], legBack: [31, 36], legFront: [24, 36],
    body: [24, 32], armNear: [25, 23], head: [17, 23],
  }
  const pPivots = {
    tail: [38, 31], armFar: [14, 32], legBack: [28, 37], legFront: [24, 36],
    body: [24, 32], armNear: [24, 23], head: [17, 23],
  }

  const fillContact = (layers, owner, order) => {
    fillDisk(layers, owner, cw, ch, order, 'legFront', 24, 36, 3.0, skinMain)
    fillDisk(layers, owner, cw, ch, order, 'legBack', 31, 36, 3.0, skinShade)
    fillDisk(layers, owner, cw, ch, order, 'tail', 36, 31, 2.8, hairShade)
    fillDisk(layers, owner, cw, ch, order, 'armFar', 14, 29, 2.0, skinShade)
    fillDisk(layers, owner, cw, ch, order, 'armNear', 25, 24, 2.0, skinMain)
    fillDisk(layers, owner, cw, ch, order, 'body', 23, 25, 2.2, skinShade)
  }

  const fillPassing = (layers, owner, order) => {
    fillDisk(layers, owner, pw, ph, order, 'legFront', 24, 36, 2.8, skinMain)
    fillDisk(layers, owner, pw, ph, order, 'legBack', 30, 40, 2.0, skinShade)
    fillDisk(layers, owner, pw, ph, order, 'tail', 36, 31, 2.8, hairShade)
    fillDisk(layers, owner, pw, ph, order, 'armFar', 14, 32, 2.0, skinShade)
    fillDisk(layers, owner, pw, ph, order, 'armNear', 24, 24, 2.0, skinMain)
    fillDisk(layers, owner, pw, ph, order, 'body', 23, 25, 2.2, skinShade)
  }

  const cRig1 = makePoseRig('b-c1', 'B-Contact1', cRows, cPartRows, cw, ch, cPivots, false, fillContact)
  // B-Contact 원형은 뒷다리(legBack)가 밝고 앞다리(legFront)가 어둡므로, 반대 반주기(c2)에서는 명암 역할을 반전해 좌우 다리 교차를 명확히 표현
  const cRig2 = makePoseRig('b-c2', 'B-Contact2', cRows, cPartRows, cw, ch, cPivots, true, fillContact, null, { legFront: 'near', legBack: 'far' })
  const pRig1 = makePoseRig('b-p1', 'B-Passing1', pRows, pPartRows, pw, ph, pPivots, false, fillPassing, { rig: cRig1, dx: 0, dy: 0 })
  const pRig2 = makePoseRig('b-p2', 'B-Passing2', pRows, pPartRows, pw, ph, pPivots, true, fillPassing, { rig: cRig1, dx: 0, dy: 0 })

  // 8프레임: 회전각 ±10° 이내 유지, 흡수(F1/F5) 시 뒷발이 바닥을 뚫지 않게 살짝 들어 착지 튕김(10→7) 방지
  const frames = [
    { source: 'c1', rig: cRig1, pose: { parts: { head: { rot: 0 } } } },
    { source: 'c1', rig: cRig1, pose: { parts: { ...together(['tail', 'armFar', 'body', 'armNear', 'head'], 1, { head: { rot: 0 }, tail: { rot: 3 }, armNear: { rot: 9 }, armFar: { rot: -9 } }), legFront: { dy: 0, rot: 4 }, legBack: { dy: 0, rot: -5 } } } },
    { source: 'p1', rig: pRig1, pose: { parts: { head: { rot: 0 }, tail: { rot: 5 } } } },
    { source: 'c2', rig: cRig2, pose: { parts: { ...together(['tail', 'armFar', 'body', 'armNear', 'head'], 0, { head: { rot: 0 }, tail: { rot: 2 }, armNear: { rot: 14 }, armFar: { rot: -14 } }), legFront: { rot: -6 }, legBack: { rot: -3 } } } },
    { source: 'c2', rig: cRig2, pose: { parts: { head: { rot: 0 }, tail: { rot: -2 }, armNear: { rot: 20 }, armFar: { rot: -18 } } } },
    { source: 'c2', rig: cRig2, pose: { parts: { ...together(['tail', 'armFar', 'body', 'armNear', 'head'], 1, { head: { rot: 0 }, tail: { rot: -5 }, armNear: { rot: 10 }, armFar: { rot: -10 } }), legFront: { dy: 0, rot: 4 }, legBack: { dy: 0, rot: -5 } } } },
    { source: 'p2', rig: pRig2, pose: { parts: { head: { rot: 0 }, tail: { rot: -5 }, armNear: { rot: 5 }, armFar: { rot: -5 } } } },
    { source: 'c1', rig: cRig1, pose: { parts: { ...together(['tail', 'armFar', 'body', 'armNear', 'head'], 0, { head: { rot: 0 }, tail: { rot: -2 }, armNear: { rot: -5 }, armFar: { rot: 5 } }), legFront: { rot: -6 }, legBack: { rot: -3 } } } },
  ]

  return finalizeSequence('werecat-walk-b', 'B안 · 낮은 맹수 질주 (2-키포즈 8F)', frames, [cRig1, pRig1], 72, ch - 1)
}

// ── 프레임 통일 캔버스 & 지면 접지 맞추기 ─────────────────────────────────
function countComponents(px, w, h) {
  const vis = new Uint8Array(w * h)
  const comps = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (!px[i] || vis[i]) continue
    const q = [[x, y]]; vis[i] = 1; let sz = 0
    while (q.length) {
      const [cx, cy] = q.pop(); sz++
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue
        const nx = cx + dx, ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const ni = ny * w + nx
        if (px[ni] && !vis[ni]) { vis[ni] = 1; q.push([nx, ny]) }
      }
    }
    comps.push(sz)
  }
  return comps.sort((a, b) => b - a)
}

function finalizeSequence(name, label, frames, partmapRigs, frameMs, targetGroundOffset) {
  const fw = Math.max(...frames.map((f) => f.rig.frameW))
  const fh = Math.max(...frames.map((f) => f.rig.frameH))
  const groundRow = frames[0].rig.def.pad.top + targetGroundOffset

  const bobPattern = [0, 1, 0, -2, 0, 1, 0, -2]
  // F0 의 머리 Y 높이를 기준점으로 삼아 F0~F7 전 프레임의 상하 바운스를 자연스러운 [0,+1,0,-2] 궤적으로 맞춤
  const raw0 = frames[0].rig.render(frames[0].pose)
  let headY0 = frames[0].rig.frameH
  for (let y = 0; y < frames[0].rig.frameH && headY0 === frames[0].rig.frameH; y++) {
    for (let x = 0; x < frames[0].rig.frameW; x++) if (raw0[y * frames[0].rig.frameW + x]) { headY0 = y; break }
  }
  const renderedFrames = frames.map((f, idx) => {
    const raw = f.rig.render(f.pose)
    let maxY = -1, headMinY = f.rig.frameH
    for (let y = 0; y < f.rig.frameH; y++) {
      for (let x = 0; x < f.rig.frameW; x++) {
        if (raw[y * f.rig.frameW + x]) {
          maxY = y
          if (y < headMinY) headMinY = y
        }
      }
    }
    const [hx] = f.rig.pointAt('head', f.rig.def.pivots.head, f.pose)
    const [hx0] = frames[0].rig.pointAt('head', frames[0].rig.def.pivots.head, frames[0].pose)
    const dxAlign = Math.round((fw / 2 - f.rig.frameW / 2) + (hx0 - hx))
    // 기본적으로 바닥선 정렬하되, 흡수(F1/F5)·도약(F3/F7) 시 머리가 역방향으로 솟지 않도록 기준 궤적 적용
    const dyGround = groundRow - maxY
    const dyHeadArc = (headY0 - headMinY) + bobPattern[idx]
    const dyAlign = Math.min(dyGround, Math.max(dyGround - 2, dyHeadArc))

    const out = new Array(fw * fh).fill(null)
    for (let y = 0; y < f.rig.frameH; y++) {
      for (let x = 0; x < f.rig.frameW; x++) {
        const c = raw[y * f.rig.frameW + x]
        if (!c) continue
        const tx = x + dxAlign, ty = y + dyAlign
        if (tx >= 0 && ty >= 0 && tx < fw && ty < fh) out[ty * fw + tx] = c
      }
    }
    return { pixels: out, comps: countComponents(out, fw, fh), headTopY: headMinY + dyAlign }
  })

  // 검증 로그
  const c0Rest = frames[0].rig.render({ parts: {} })
  const srcRows = name === 'werecat-walk-a' ? contactData.proposalA.rows : contactData.proposalB.rows
  let diffs = 0
  const r0 = frames[0].rig
  for (let y = 0; y < r0.h; y++) for (let x = 0; x < r0.w; x++) {
    const ch = srcRows[y]?.[x] ?? '.'
    const exp = ch === '.' ? null : werecatPalette[CHARS.indexOf(ch)]
    const act = c0Rest[(y + r0.def.pad.top) * r0.frameW + x + r0.def.pad.left]
    if ((exp?.toLowerCase() ?? null) !== (act?.toLowerCase() ?? null)) diffs++
  }
  const maxComps = Math.max(...renderedFrames.map((r) => r.comps.length))
  const headYs = renderedFrames.map((r) => r.headTopY)
  const headSpan = Math.max(...headYs) - Math.min(...headYs)
  console.log(`[${name}] fw=${fw}x${fh} | rest-diff=${diffs} | maxFrameComps=${maxComps} | headYRange=${headSpan}px (${headYs.join(',')})`)
  if (diffs !== 0 || maxComps !== 1) console.warn('  COMP DETAILS:', renderedFrames.map((r) => r.comps))

  return { name, label, fw, fh, frameMs, groundRow, frames: renderedFrames.map((r) => r.pixels), partmapRigs }
}

// ── PNG/GIF 출력 ──────────────────────────────────────────────────────────
const BG = [26, 20, 36]
function makeImg(W, H, bg = BG) {
  const buf = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) {
    buf[i * 4] = bg[0]; buf[i * 4 + 1] = bg[1]; buf[i * 4 + 2] = bg[2]; buf[i * 4 + 3] = 255
  }
  const put = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return
    const p = (y * W + x) * 4
    buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = 255
  }
  const rect = (x, y, w, h, col) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, col)
  }
  return { buf, put, rect, W, H }
}

function drawPixels(img, px, fw, fh, ox, oy, scale, flip = false) {
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    const c = px[y * fw + x]
    if (!c) continue
    const dx = (flip ? fw - 1 - x : x) * scale
    img.rect(ox + dx, oy + y * scale, scale, scale, hexRgb(normHex(c)))
  }
}

function renderDualPartmapPng(rigs, file) {
  const S = 5, T = 2, cols = 4
  const blocks = rigs.map((rig) => {
    const { w, h, def, frameW: fw, frameH: fh } = rig
    const thumbRows = Math.ceil(ORDER_NORMAL.length / cols)
    const bw = Math.max(w * S + 20, cols * (fw * T + 8) + 12)
    const bh = 18 + h * S + thumbRows * (fh * T + 10)
    return { rig, bw, bh }
  })
  const W = blocks.reduce((a, b) => a + b.bw, 16)
  const H = Math.max(...blocks.map((b) => b.bh)) + 16
  const img = makeImg(W, H)

  let bx = 8
  for (const { rig } of blocks) {
    const { w, h, owner, def, frameW: fw, frameH: fh } = rig
    const rest = rig.render({ parts: {} })
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const part = owner[y * w + x]
      const src = rest[(y + def.pad.top) * fw + x + def.pad.left]
      if (!part || !src) continue
      const [sr, sg, sb] = hexRgb(normHex(src))
      const [pr, pg, pb] = hexRgb(PART_COLORS[part])
      img.rect(bx + x * S, 10 + y * S, S, S, [Math.round(sr * 0.35 + pr * 0.65), Math.round(sg * 0.35 + pg * 0.65), Math.round(sb * 0.35 + pb * 0.65)])
    }
    for (let y = 0; y <= h; y += 10) img.rect(bx, 10 + y * S, w * S, 1, [0, 200, 110])
    for (let x = 0; x <= w; x += 10) img.rect(bx + x * S, 10, 1, h * S, [0, 200, 110])

    ORDER_NORMAL.forEach((part, idx) => {
      const ox = bx + (idx % cols) * (fw * T + 8)
      const oy = 20 + h * S + Math.floor(idx / cols) * (fh * T + 10)
      img.rect(ox, oy - 3, fw * T, 2, hexRgb(PART_COLORS[part]))
      const mark = rig.filled[part]
      const layer = rig.layers[part]
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
        const sx = x - def.pad.left, sy = y - def.pad.top
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue
        const v = layer[sy * w + sx]
        if (!v) continue
        let col = hexRgb(normHex(v))
        if (mark[sy * w + sx]) col = [Math.min(255, col[0] + 100), Math.max(0, col[1] - 40), Math.min(255, col[2] + 100)]
        img.rect(ox + x * T, oy + y * T, T, T, col)
      }
    })
    bx += Math.max(w * S + 20, cols * (fw * T + 8) + 12)
  }
  writePng(path.join(OUT_DIR, file), W, H, img.buf)
}

function renderSheetPng(spec, file) {
  const S = 4
  const cellW = spec.fw * S + 8
  const cellH = spec.fh * S + 16
  const W = spec.frames.length * cellW + 12
  const H = cellH + 8
  const img = makeImg(W, H)
  const groundLine = 8 + spec.groundRow * S
  img.rect(6, groundLine, W - 12, 1, [105, 88, 140])
  spec.frames.forEach((px, idx) => {
    drawPixels(img, px, spec.fw, spec.fh, 6 + idx * cellW + 4, 8, S, true)
  })
  writePng(path.join(OUT_DIR, file), W, H, img.buf)
}

function writeReviewHtml(specA, specB) {
  const packWerecat = (animName) => {
    const a = werecatRig.animation(animName)
    return a.poses.map((p) => werecatRig.render(p))
  }
  const packPartmap = (rig, title) => {
    const { w, h, def } = rig
    const rest = rig.render({ parts: {} })
    const src = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) src.push(rest[(y + def.pad.top) * rig.frameW + x + def.pad.left] ?? null)
    return {
      title, w, h,
      parts: ORDER_NORMAL.map((id) => ({ id, label: PART_LABELS[id], color: PART_COLORS[id] })),
      src,
      owner: rig.owner.map((p) => (p ? ORDER_NORMAL.indexOf(p) : -1)),
      layers: ORDER_NORMAL.map((p) => rig.layers[p]),
      filled: ORDER_NORMAL.map((p) => Array.from(rig.filled[p])),
    }
  }

  const data = {
    anims: [
      { id: 'curWalk', title: '기존 걷기 (4F · 140ms)', fw: werecatRig.frameW, fh: werecatRig.frameH, groundRow: werecatRig.frameH - werecatRig.def.pad.bottom, ms: 140, frames: packWerecat('walk') },
      { id: 'animA', title: specA.label, fw: specA.fw, fh: specA.fh, groundRow: specA.groundRow, ms: specA.frameMs, frames: specA.frames },
      { id: 'animB', title: specB.label, fw: specB.fw, fh: specB.fh, groundRow: specB.groundRow, ms: specB.frameMs, frames: specB.frames },
      { id: 'curIdle', title: '기존 대기 (4F · 160ms)', fw: werecatRig.frameW, fh: werecatRig.frameH, groundRow: werecatRig.frameH - werecatRig.def.pad.bottom, ms: 160, frames: packWerecat('idle') },
      { id: 'curAtk', title: '기존 공격 (5F · 100ms)', fw: werecatRig.frameW, fh: werecatRig.frameH, groundRow: werecatRig.frameH - werecatRig.def.pad.bottom, ms: 100, frames: packWerecat('attack') },
    ],
    partmaps: [
      packPartmap(specA.partmapRigs[0], 'A안 Contact 키포즈'),
      packPartmap(specA.partmapRigs[1], 'A안 Passing 키포즈'),
      packPartmap(specB.partmapRigs[0], 'B안 Contact 키포즈'),
      packPartmap(specB.partmapRigs[1], 'B안 Passing 키포즈'),
    ],
  }

  const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>웨어캣 이동 애니메이션 비교 — 2-키포즈 교차 개선판</title>
<style>
  body{margin:0;padding:20px 26px 48px;background:#161022;color:#f3e6f6;font-family:"Malgun Gothic",system-ui,sans-serif}
  h1{margin:0 0 6px;font-size:20px} h2{margin:24px 0 10px;font-size:15px;color:#f2c14e}
  p.lead{margin:0 0 14px;color:#b7a8c9;font-size:13px}
  .cards{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end}
  .card{background:#221933;border:1px solid #443366;border-radius:8px;padding:12px;display:grid;gap:8px;justify-items:center}
  .card h3{margin:0;font-size:13px;color:#f7d7ff}
  canvas,img{image-rendering:pixelated;background:#261e36;border:1px solid #3c2e58}
  .tabs,.legend{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
  button{font:inherit;font-size:12px;padding:5px 10px;border-radius:6px;cursor:pointer;background:#2a1f3d;color:#eee;border:1px solid #4f3d72}
  button.on{background:#6e244c;border-color:#f2c14e}
  .sw{display:inline-block;width:10px;height:10px;margin-right:5px;vertical-align:-1px}
  .row{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}
</style></head><body>
<h1>웨어캣 이동 애니메이션 비교 — 2-키포즈(Contact + Passing) 교차 개선판</h1>
<p class="lead">실제 이동 속도(27 px/s) 바닥 스크롤 · 4배 확대 & 1배 전투 배율(60/72) 동기 재생. Contact와 Passing 두 키포즈 사이를 ±10° 소폭 회전으로 연결해 다리 교차와 선명한 도트를 모두 확보했습니다.</p>
<div style="margin-bottom:12px;display:flex;gap:8px;align-items:center">
  <button id="togglePlay">일시정지</button>
  <button id="slowBtn">0.5x 슬로우</button>
  <button id="stepBtn">다음 프레임</button>
  <button id="scrollBtn" class="on">바닥 스크롤: 켜짐 (27 px/s)</button>
  <span id="frameInfo" style="font-size:12px;color:#c9bdd8"></span>
</div>
<div class="cards" id="animCards"></div>
<h2>8프레임 연속 시트 (F0 착지1 · F2 교차1 · F4 착지2 · F6 교차2)</h2>
<div class="row">
  <div><div style="font-size:12px;color:#c9bdd8;margin-bottom:4px">A안 · 이족 달리기 (F0~F7)</div><img src="./walk-anim-a-sheet.png" style="max-width:100%"></div>
  <div><div style="font-size:12px;color:#c9bdd8;margin-bottom:4px">B안 · 낮은 맹수 질주 (F0~F7)</div><img src="./walk-anim-b-sheet.png" style="max-width:100%"></div>
</div>
<h2>Contact / Passing 도트 파트맵 · 관절 메움 검수</h2>
<div class="tabs" id="pmTabs"></div>
<div class="legend" id="pmLegend"></div>
<div class="row"><canvas id="pmMap"></canvas><canvas id="pmPart"></canvas></div>
<div id="pmInfo" style="margin-top:8px;font-size:12px;color:#c9bdd8"></div>
<script>
const D = ${JSON.stringify(data)};
const maxGround = Math.max(...D.anims.map((a) => a.groundRow));
const maxH = Math.max(...D.anims.map((a) => a.fh));
const cardsEl = document.getElementById('animCards');
const ctxs = D.anims.map((a) => {
  const card = document.createElement('div'); card.className = 'card';
  const h = document.createElement('h3'); h.textContent = a.title;
  const row = document.createElement('div'); row.style.display = 'flex'; row.style.gap = '10px'; row.style.alignItems = 'flex-end';
  const c4 = document.createElement('canvas'); c4.width = a.fw * 4; c4.height = maxH * 4 + 16;
  const c1 = document.createElement('canvas'); c1.width = Math.round(a.fw * 60 / 72); c1.height = Math.round(maxH * 60 / 72) + 8;
  row.append(c4, c1); card.append(h, row); cardsEl.appendChild(card);
  return { a, c4: c4.getContext('2d'), c1: c1.getContext('2d') };
});
let playing = true, slow = false, scrollFloor = true, t0 = performance.now(), manualTick = 0;
function drawAnim(now) {
  const speedMul = slow ? 0.5 : 1;
  const elapsed = Math.max(0, now - t0) * speedMul; // 첫 프레임 시각이 t0보다 이를 수 있어 음수 프레임 번호를 막는다
  const floorOffset = scrollFloor ? (elapsed / 1000) * 27 : 0;
  ctxs.forEach(({ a, c4, c1 }) => {
    const fi = playing ? Math.floor(elapsed / a.ms) % a.frames.length : manualTick % a.frames.length;
    const px = a.frames[fi];
    const isMoving = a.id !== 'curIdle' && a.id !== 'curAtk';
    const g4 = c4.canvas.height - 14;
    const oy4 = g4 - a.groundRow * 4;
    c4.clearRect(0, 0, c4.canvas.width, c4.canvas.height);
    c4.fillStyle = '#4e3c6b'; c4.fillRect(0, g4, c4.canvas.width, 1);
    if (isMoving && scrollFloor) {
      c4.fillStyle = '#8b6bb8';
      const step = 16 * 4, sh = (floorOffset * 4) % step;
      for (let gx = c4.canvas.width - sh; gx > -12; gx -= step) c4.fillRect(Math.round(gx), g4 + 2, 12, 3);
    }
    for (let y = 0; y < a.fh; y++) for (let x = 0; x < a.fw; x++) {
      const col = px[y * a.fw + x]; if (!col) continue;
      c4.fillStyle = col; c4.fillRect((a.fw - 1 - x) * 4, oy4 + y * 4, 4, 4);
    }
    const ow = c1.canvas.width, sc = 60 / 72;
    const g1 = c1.canvas.height - 6;
    const oy1 = g1 - Math.round(a.groundRow * sc);
    c1.clearRect(0, 0, c1.canvas.width, c1.canvas.height);
    c1.fillStyle = '#4e3c6b'; c1.fillRect(0, g1, ow, 1);
    if (isMoving && scrollFloor) {
      c1.fillStyle = '#8b6bb8';
      const step = 12, sh = (floorOffset * sc) % step;
      for (let gx = ow - sh; gx > -4; gx -= step) c1.fillRect(Math.round(gx), g1 + 1, 3, 2);
    }
    const sh1 = Math.round(a.fh * sc);
    for (let y = 0; y < sh1; y++) {
      const sy = Math.min(a.fh - 1, Math.floor(y / sc));
      for (let x = 0; x < ow; x++) {
        const sx = a.fw - 1 - Math.min(a.fw - 1, Math.floor(x / sc));
        const col = px[sy * a.fw + sx]; if (!col) continue;
        c1.fillStyle = col; c1.fillRect(x, oy1 + y, 1, 1);
      }
    }
  });
  document.getElementById('frameInfo').textContent = playing ? (slow ? '0.5배속 재생' : '정상 속도 재생') : ('수동 프레임 #' + manualTick);
  requestAnimationFrame(drawAnim);
}
requestAnimationFrame(drawAnim);
document.getElementById('togglePlay').onclick = (e) => { playing = !playing; e.target.textContent = playing ? '일시정지' : '재생'; };
document.getElementById('slowBtn').onclick = (e) => { slow = !slow; e.target.className = slow ? 'on' : ''; };
document.getElementById('scrollBtn').onclick = (e) => { scrollFloor = !scrollFloor; e.target.className = scrollFloor ? 'on' : ''; e.target.textContent = '바닥 스크롤: ' + (scrollFloor ? '켜짐 (27 px/s)' : '꺼짐'); };
document.getElementById('stepBtn').onclick = () => { playing = false; document.getElementById('togglePlay').textContent = '재생'; manualTick++; };

let curPm = D.partmaps[0], selPart = -1;
const pmMap = document.getElementById('pmMap'), pmPart = document.getElementById('pmPart'), S = 6;
function hex(c) { const n = parseInt(c.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function drawPm() {
  const { w, h } = curPm;
  pmMap.width = pmPart.width = w * S + 30; pmMap.height = pmPart.height = h * S + 20;
  const g = pmMap.getContext('2d'), q = pmPart.getContext('2d');
  g.fillStyle = q.fillStyle = '#221c30'; g.fillRect(0, 0, pmMap.width, pmMap.height); q.fillRect(0, 0, pmPart.width, pmPart.height);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, c = curPm.src[i], o = curPm.owner[i];
    if (c && o >= 0) {
      const [r, gg, b] = hex(c), [pr, pg, pb] = hex(curPm.parts[o].color);
      const k = selPart < 0 ? 0.62 : (o === selPart ? 0.72 : 0.14);
      g.fillStyle = 'rgb(' + Math.round(r * (1 - k) + pr * k) + ',' + Math.round(gg * (1 - k) + pg * k) + ',' + Math.round(b * (1 - k) + pb * k) + ')';
      if (selPart >= 0 && o !== selPart) g.globalAlpha = 0.4;
      g.fillRect(30 + x * S, y * S, S, S); g.globalAlpha = 1;
    }
    if (selPart >= 0) {
      const v = curPm.layers[selPart][i];
      if (v) { q.fillStyle = v; q.fillRect(30 + x * S, y * S, S, S); if (curPm.filled[selPart][i]) { q.strokeStyle = '#ffe14d'; q.strokeRect(30 + x * S + 1.5, y * S + 1.5, S - 3, S - 3); } }
    }
  }
  for (const c of [g, q]) {
    c.fillStyle = '#00c86e'; c.font = '10px monospace';
    for (let y = 0; y <= h; y += 10) { c.fillRect(30, y * S, w * S, 1); c.fillText(y, 2, y * S + 10); }
    for (let x = 0; x <= w; x += 10) { c.fillRect(30 + x * S, 0, 1, h * S); c.fillText(x, 30 + x * S + 2, h * S + 14); }
  }
  const fn = selPart < 0 ? 0 : curPm.filled[selPart].reduce((a, b) => a + b, 0);
  const on = selPart < 0 ? 0 : curPm.owner.filter((o) => o === selPart).length;
  document.getElementById('pmInfo').textContent = selPart < 0 ? '파츠를 고르면 오른쪽에 단독 레이어와 노란 테두리(가려진 관절 메움 픽셀)가 표시됩니다.' : curPm.parts[selPart].label + ' (' + curPm.parts[selPart].id + ') — 원본 ' + on + 'px / 메움 ' + fn + 'px';
}
function drawLegend() {
  const L = document.getElementById('pmLegend'); L.innerHTML = '';
  curPm.parts.forEach((p, i) => {
    const b = document.createElement('button');
    b.innerHTML = '<span class="sw" style="background:' + p.color + '"></span>' + p.label;
    b.className = i === selPart ? 'on' : '';
    b.onclick = () => { selPart = selPart === i ? -1 : i; drawLegend(); drawPm(); };
    L.appendChild(b);
  });
}
D.partmaps.forEach((pm, i) => {
  const b = document.createElement('button'); b.textContent = pm.title; b.className = i === 0 ? 'on' : '';
  b.onclick = () => { curPm = pm; selPart = -1; document.querySelectorAll('#pmTabs button').forEach((x, j) => x.className = j === i ? 'on' : ''); drawLegend(); drawPm(); };
  document.getElementById('pmTabs').appendChild(b);
});
drawLegend(); drawPm();
</script></body></html>`
  fs.writeFileSync(path.join(OUT_DIR, 'walk-proposals-preview.html'), html, 'utf8')
}

// ── 실행 ──────────────────────────────────────────────────────────────────
export { buildAnimA, buildAnimB, makeImg, drawPixels }
if (import.meta.main) {
const specA = buildAnimA()
const specB = buildAnimB()

renderDualPartmapPng(specA.partmapRigs, 'walk-anim-a-partmap.png')
renderDualPartmapPng(specB.partmapRigs, 'walk-anim-b-partmap.png')
renderSheetPng(specA, 'walk-anim-a-sheet.png')
renderSheetPng(specB, 'walk-anim-b-sheet.png')
fs.writeFileSync(path.join(OUT_DIR, 'walk-anim-a.gif'), encodeGif(specA.frames, specA.fw, specA.fh, 4, true, specA.frameMs))
fs.writeFileSync(path.join(OUT_DIR, 'walk-anim-b.gif'), encodeGif(specB.frames, specB.fw, specB.fh, 4, true, specB.frameMs))
writeReviewHtml(specA, specB)
console.log('Done! Generated 2-keypose 8F walk animations for A and B.')
}
