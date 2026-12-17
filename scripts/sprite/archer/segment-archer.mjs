import fs from 'node:fs'
import path from 'node:path'
import { archerPalette, archerRows } from '../../../src/art/archer-source.ts'
import { archerAttackRows } from '../../../src/art/archer-attack-source.ts'
import { writePng, hexRgb } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'

function segmentSprite(rows, partsOrder, seedPasses, postCleanup) {
  const H = rows.length
  const W = rows[0].length
  const idxAt = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return -1
    const ch = rows[y][x]
    return ch === '.' ? -1 : CHARS.indexOf(ch)
  }
  const map = Array.from({ length: H }, () => new Array(W).fill('.'))

  function flood(seeds, part, pred, use8 = false) {
    const q = []
    const seen = new Set()
    for (const [sx, sy] of seeds) {
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue
      if (idxAt(sx, sy) < 0) continue
      const k = sy * W + sx
      if (seen.has(k)) continue
      seen.add(k)
      q.push([sx, sy])
    }
    const dirs = use8
      ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]
      : [[1, 0], [-1, 0], [0, 1], [0, -1]]
    while (q.length) {
      const [x, y] = q.shift()
      const ci = idxAt(x, y)
      if (ci < 0 || !pred(x, y, ci, map)) continue
      map[y][x] = part
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
        const nk = ny * W + nx
        if (seen.has(nk)) continue
        seen.add(nk)
        q.push([nx, ny])
      }
    }
  }

  for (const pass of seedPasses) {
    flood(pass.seeds, pass.part, pass.pred, pass.use8 ?? false)
  }

  // Remaining interior non-outline pixels -> body ('B')
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ci = idxAt(x, y)
      if (ci <= 0 || map[y][x] !== '.') continue
      map[y][x] = 'B'
    }
  }

  if (postCleanup) postCleanup(map, idxAt, W, H)

  // Clean small disconnected 'B' islands (keep only the largest torso component)
  {
    const seenB = Array.from({ length: H }, () => Array(W).fill(false))
    const comps = []
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (map[y][x] !== 'B' || seenB[y][x]) continue
        const q = [[x, y]]
        const pts = []
        seenB[y][x] = true
        while (q.length) {
          const [cx, cy] = q.shift()
          pts.push([cx, cy])
          for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1], [cx + 1, cy + 1], [cx - 1, cy - 1], [cx + 1, cy - 1], [cx - 1, cy + 1]]) {
            if (nx >= 0 && ny >= 0 && nx < W && ny < H && !seenB[ny][nx] && map[ny][nx] === 'B') {
              seenB[ny][nx] = true
              q.push([nx, ny])
            }
          }
        }
        comps.push(pts)
      }
    }
    comps.sort((a, b) => b.length - a.length)
    for (const small of comps.slice(1)) {
      if (small.length > 12) continue // keep multi-part torso sections (e.g. chest above belt + skirt below belt) in 'B'
      for (const [sx, sy] of small) {
        const vis = Array.from({ length: H }, () => Array(W).fill(false))
        const q = [[sx, sy]]
        vis[sy][sx] = true
        let found = 'h'
        while (q.length) {
          const [cx, cy] = q.shift()
          const p = map[cy][cx]
          if (p !== '.' && p !== 'B') {
            found = p
            break
          }
          for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
            if (nx >= 0 && ny >= 0 && nx < W && ny < H && !vis[ny][nx] && idxAt(nx, ny) >= 0) {
              vis[ny][nx] = true
              q.push([nx, ny])
            }
          }
        }
        map[sy][sx] = found
      }
    }
  }

  // Assign each outline pixel (ci === 0) to highest-priority adjacent part
  const nextMap = map.map((r) => [...r])
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (idxAt(x, y) !== 0 || map[y][x] !== '.') continue
      const counts = new Map()
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], [x + 1, y + 1], [x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
        const p = map[ny][nx]
        if (p !== '.') counts.set(p, (counts.get(p) ?? 0) + 1)
      }
      let best = 'B', bestScore = -1
      for (const p of partsOrder) {
        const c = counts.get(p) ?? 0
        if (c > 0) {
          const score = c * 10 + (10 - partsOrder.indexOf(p))
          if (score > bestScore) { bestScore = score; best = p }
        }
      }
      nextMap[y][x] = best
    }
  }

  return nextMap.map((r) => r.join(''))
}

const isHair = (ci) => ci >= 1 && ci <= 4
const isCloak = (ci) => ci >= 5 && ci <= 7
const isRibbon = (ci) => ci >= 8 && ci <= 10
const isGold = (ci) => ci >= 11 && ci <= 13
const isCream = (ci) => ci >= 14 && ci <= 15
const isSkin = (ci) => ci >= 16 && ci <= 18
const isLeather = (ci) => ci >= 19 && ci <= 20
const isThigh = (ci) => ci === 21

// === 1. IDLE (64x107) ===
// Parts: H=ponytail, h=head, q=quiver, w=bowArm, a=armBack, f=legFront, b=legBack, c=cape, B=body
const idleMap = segmentSprite(
  archerRows,
  ['H', 'h', 'w', 'q', 'a', 'f', 'b', 'c', 'B'],
  [
    // 1. Ponytail + ribbon (top-right hair mass behind head)
    {
      part: 'H',
      seeds: [[44, 6], [49, 15], [53, 24], [48, 33], [56, 28], [58, 34]],
      pred: (x, y, ci) => {
        if (ci <= 0) return false
        if (y > 40 || x < 38) return false
        if (y >= 12 && x <= 39) return false // stop before head crown
        return isHair(ci) || isRibbon(ci) || isLeather(ci) || isThigh(ci) || ci === 18
      },
    },
    // 2. Head (face + bangs + neck, above cloak clasp y<=38)
    {
      part: 'h',
      seeds: [[29, 18], [26, 27], [28, 33], [20, 24]],
      pred: (x, y, ci) => {
        if (ci <= 0) return false
        if (y > 38) return false
        if (x >= 40 && y <= 30) return false // ponytail
        if (x <= 14 && y >= 24) return false // bow tip
        return true
      },
    },
    // 3. Quiver + feathers (x=42..56, y=32..56)
    {
      part: 'q',
      seeds: [[46, 36], [49, 41], [46, 48], [50, 48]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (x < 41 || y < 32 || y > 56) return false
        return true
      },
    },
    // 4. Bow + Bowstring + Front Bow Arm (left side x<=24, y=22..87)
    {
      part: 'w',
      seeds: [[5, 25], [3, 45], [9, 53], [15, 52], [12, 68], [16, 76], [19, 82], [13, 33], [17, 41]],
      use8: true,
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (y < 22 || y > 87) return false
        if (x > 24) return false
        if (x >= 16 && y <= 49 && isCloak(ci)) return false // shoulder capelet belongs to body
        if (y >= 55 && x >= 21 && !(y >= 78 && y <= 84 && x === 21 && !isCloak(ci) && !isThigh(ci))) return false
        if (y >= 58 && x >= 16 && x <= 20 && (isCloak(ci) || isThigh(ci) || isSkin(ci))) return false
        return true
      },
    },
    // 5. Back Arm (right arm with puffy cream sleeve + fingerless glove, x=34..45, y=47..70)
    {
      part: 'a',
      seeds: [[39, 53], [40, 62], [41, 66]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (x < 34 || x > 45 || y < 47 || y > 70) return false
        if (isCloak(ci) && y <= 52) return false
        if (isCloak(ci) && x >= 42) return false
        return true
      },
    },
    // 6. legFront (left leg from bare thigh y=68 + stocking + boot y=105)
    {
      part: 'f',
      seeds: [[24, 70], [24, 74], [24, 78], [24, 88], [23, 99], [23, 103]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (y < 68 || x > 30 || x < 16) return false
        if (isCloak(ci)) return false
        if (y <= 70 && x >= 27) return false // skirt hem center
        if (y <= 85 && x <= 20) return false // bow tip & skirt hem on left
        if (y <= 80 && x >= 28) return false // cape between legs
        return true
      },
    },
    // 7. legBack (right leg from bare thigh y=68 + stocking + boot y=105)
    {
      part: 'b',
      seeds: [[35, 70], [35, 74], [35, 78], [36, 88], [37, 99], [37, 103]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (y < 68 || x < 31 || x > 46) return false
        if (isCloak(ci)) return false
        if (y <= 70 && x <= 32) return false // skirt hem
        if (y <= 82 && x >= 39) return false // cape on right
        return true
      },
    },
    // 8. Cape (fluttering olive/gold cloak behind right side & between legs)
    {
      part: 'c',
      seeds: [[50, 64], [52, 74], [49, 80], [44, 77], [40, 75], [30, 75]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (y < 54) return false
        if (x >= 42) return true
        if (y >= 71 && x >= 38 && x <= 42) return true // cape behind right thigh
        if (y >= 72 && x >= 28 && x <= 32) return true // cape between legs
        return false
      },
    },
  ],
)

// === 2. ATTACK (94x102) ===
// Parts: H=ponytail, h=head, q=quiver, r=arrow, w=bowArm, a=drawArm, f=legFront, b=legBack, c=cape, B=body
const attackMap = segmentSprite(
  archerAttackRows,
  ['r', 'H', 'h', 'w', 'a', 'q', 'f', 'b', 'c', 'B'],
  [
    // 1. Arrow (horizontal shaft + tip at y=39..42, x=1..40, stopping cleanly before chin!)
    {
      part: 'r',
      seeds: [[5, 40], [21, 41], [31, 41], [36, 41]],
      pred: (x, y, ci) => {
        if (ci <= 0) return false
        if (y < 39 || y > 42) return false
        if (x > 40) return false
        if (x >= 11 && x <= 19 && (y < 40 || y > 41)) return false // bow grip/fingers
        if (x >= 20 && y < 40) return false
        if (x >= 20 && y > 41) return false
        return true
      },
    },
    // 2. Ponytail + ribbon (x=56..92, y=8..44)
    {
      part: 'H',
      seeds: [[60, 12], [68, 14], [76, 20], [83, 27], [86, 34], [69, 28]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (x < 56 || y > 44) return false
        if (x <= 63 && y >= 17) return false // head back
        if (y >= 36 && x <= 74 && (isCream(ci) || isSkin(ci))) return false // drawArm puffy sleeve
        return isHair(ci) || isRibbon(ci) || isLeather(ci) || isThigh(ci) || isSkin(ci)
      },
    },
    // 3. Head (y=14..39, x=36..62)
    {
      part: 'h',
      seeds: [[50, 24], [48, 32], [52, 36]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (y > 39 || x < 35 || x > 63) return false
        if (y >= 36 && x >= 60) return false // drawArm sleeve
        if (y >= 37 && x <= 43 && (ci === 23 || ci === 14)) return false // bowstring crossing face
        return true
      },
    },
    // 4. Bow + Bowstring + Extended Front Arm (x=10..44, y=2..82)
    {
      part: 'w',
      seeds: [[29, 4], [16, 22], [14, 42], [25, 48], [21, 66], [32, 81], [35, 16], [40, 52]],
      use8: true,
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (x < 10 || x > 44) return false
        if (x >= 36 && y >= 42 && !isCream(ci) && ci !== 23 && !isCloak(ci)) {
          if (y >= 52) return false
        }
        if (x >= 39 && y >= 46) return false
        return true
      },
    },
    // 5. Draw Arm (pulling hand, forearm & puffy sleeve at y=39..47, x=51..75)
    {
      part: 'a',
      seeds: [[54, 42], [62, 43], [67, 43], [72, 43], [71, 45]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (x < 51 || x > 75 || y < 38 || y > 48) return false
        if (y <= 39 && x >= 60) return false
        return true
      },
    },
    // 6. Quiver (lower-right x=72..92, y=45..64)
    {
      part: 'q',
      seeds: [[82, 49], [87, 51], [80, 58], [76, 60]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (x < 72 || y < 45 || y > 64) return false
        if (x <= 75 && y <= 55) return false // drawArm sleeve/shoulder
        return true
      },
    },
    // 7. legFront (wide left leg x=21..46, y=73..100 — including bare thigh y=74..76)
    {
      part: 'f',
      seeds: [[40, 75], [36, 78], [33, 88], [28, 97]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (y < 73 || x > 46 || x < 21) return false
        if (y <= 76 && isCloak(ci)) return false
        if (y <= 76 && x <= 37) return false // skirt on left
        return true
      },
    },
    // 8. legBack (wide right leg x=62..88, y=73..100 — including bare thigh y=74..76)
    {
      part: 'b',
      seeds: [[65, 76], [71, 78], [76, 88], [81, 97]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (y < 73 || x < 62 || x > 88) return false
        if (y <= 76 && isCloak(ci)) return false
        if (y <= 76 && x >= 74) return false // cape on right
        return true
      },
    },
    // 9. Cape (trailing cloak right & between legs y=64..88)
    {
      part: 'c',
      seeds: [[82, 73], [61, 82], [50, 78]],
      pred: (x, y, ci, map) => {
        if (ci <= 0 || map[y][x] !== '.') return false
        if (y < 64) return false
        if (x >= 77 && y <= 76) return true
        if (y >= 76 && x >= 47 && x <= 66) return true
        return false
      },
    },
  ],
)

fs.writeFileSync(
  path.resolve(process.cwd(), 'src/art/archer-partmap.ts'),
  `// 픽셀 단위 연결 성분 분석으로 생성한 궁수 파츠 맵\n` +
    `export const archerPartRows: string[] = ${JSON.stringify(idleMap, null, 2)}\n\n` +
    `export const archerAttackPartRows: string[] = ${JSON.stringify(attackMap, null, 2)}\n`,
  'utf8',
)
console.log('Wrote src/art/archer-partmap.ts')

// Render exploded parts preview (Row 0 = Idle 9 parts, Row 1 = Attack 10 parts)
const palRgb = archerPalette.map(hexRgb)
const IDLE_PARTS = ['H', 'h', 'w', 'a', 'q', 'B', 'f', 'b', 'c']
const ATK_PARTS = ['H', 'h', 'w', 'a', 'r', 'q', 'B', 'f', 'b', 'c']
const cellW = 90, cellH = 98, sc = 2, cols = 10, rowsCnt = 2
const PW = cols * cellW * sc, PH = rowsCnt * cellH * sc
const buf = Buffer.alloc(PW * PH * 4)
for (let y = 0; y < PH; y++) {
  for (let x = 0; x < PW; x++) {
    const border = x % (cellW * sc) === 0 || y % (cellH * sc) === 0
    const p = (y * PW + x) * 4
    buf[p] = border ? 62 : 24
    buf[p + 1] = border ? 54 : 18
    buf[p + 2] = border ? 88 : 38
    buf[p + 3] = 255
  }
}

function drawExplodedRow(srcRows, partMap, partsList, rowIdx) {
  const H = srcRows.length, W = srcRows[0].length
  const ox = Math.floor((cellW - W) / 2), oy = Math.floor((cellH - H) / 2)
  partsList.forEach((code, c) => {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (partMap[y][x] !== code) continue
        const ch = srcRows[y][x]
        if (ch === '.') continue
        const [rv, gv, bv] = palRgb[CHARS.indexOf(ch)]
        for (let dy = 0; dy < sc; dy++) {
          for (let dx = 0; dx < sc; dx++) {
            const px = (c * cellW + ox + x) * sc + dx
            const py = (rowIdx * cellH + oy + y) * sc + dy
            const p = (py * PW + px) * 4
            buf[p] = rv; buf[p + 1] = gv; buf[p + 2] = bv; buf[p + 3] = 255
          }
        }
      }
    }
  })
}
drawExplodedRow(archerRows, idleMap, IDLE_PARTS, 0)
drawExplodedRow(archerAttackRows, attackMap, ATK_PARTS, 1)
writePng(path.resolve(process.cwd(), '_preview/archer-rig/archer-parts-exploded.png'), PW, PH, buf)
console.log('Wrote _preview/archer-rig/archer-parts-exploded.png')
