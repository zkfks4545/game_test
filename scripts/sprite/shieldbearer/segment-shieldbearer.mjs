import fs from 'node:fs'
import path from 'node:path'
import { shieldbearerPalette, shieldbearerRows } from '../../../src/art/shieldbearer-source.ts'
import { writePng, hexRgb } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const H = shieldbearerRows.length
const W = shieldbearerRows[0].length

// Material groups from shieldbearerPalette indices:
// 0: outline (#1b0e20)
// 1..5: silver armor
// 6..9: crimson (shield/cape/scarf/tabard)
// 10..12: gold
// 13..15: skin
// 16..18: brown hair/boots
// 19..21: eyes
const idxAt = (x, y) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return -1
  const ch = shieldbearerRows[y][x]
  return ch === '.' ? -1 : CHARS.indexOf(ch)
}
const isArmor = (i) => i >= 1 && i <= 5
const isCrimson = (i) => i >= 6 && i <= 9
const isGold = (i) => i >= 10 && i <= 12
const isSkin = (i) => i >= 13 && i <= 15
const isBrown = (i) => i >= 16 && i <= 18
const isEye = (i) => i >= 19 && i <= 21
const isOutline = (i) => i === 0

// Pixel-exact part assignment:
// 'h' = head, 's' = shield, 'f' = legFront, 'b' = legBack, 'a' = swordArm, 'c' = cape, 'B' = body
const map = Array.from({ length: H }, () => new Array(W).fill('.'))

// Helper: 4-neighbor BFS flood fill from seed pixels while predicate holds
function flood(seeds, part, pred, maxDist = 9999) {
  const q = []
  const seen = new Set()
  for (const [sx, sy] of seeds) {
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue
    if (idxAt(sx, sy) < 0) continue
    const k = sy * W + sx
    if (seen.has(k)) continue
    seen.add(k)
    q.push([sx, sy, 0])
  }
  while (q.length) {
    const [x, y, d] = q.shift()
    const ci = idxAt(x, y)
    if (ci < 0 || !pred(x, y, ci)) continue
    map[y][x] = part
    if (d >= maxDist) continue
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
      const nk = ny * W + nx
      if (seen.has(nk)) continue
      seen.add(nk)
      q.push([nx, ny, d + 1])
    }
  }
}

// 1. Head: flood-fill helmet + face + brown hair from helmet crown (42, 10) & face (39, 29), bounded above scarf (y<=36, stopping at crimson scarf & shield)
flood([[42, 10], [39, 29], [31, 31], [50, 26]], 'h', (x, y, ci) => {
  if (y > 37) return false
  if (y >= 34 && isCrimson(ci)) return false // stop at crimson scarf
  if (y >= 29 && x <= 23) return false // shield top finial
  if (y >= 34 && x <= 35 && isArmor(ci) && y >= 34) return false // shield silver rim
  if (y === 36 && x >= 50 && isArmor(ci)) return false // pauldron top
  return !isOutline(ci)
})

// 2. Shield: flood-fill crimson face + gold cross/laurel + silver rim from shield center (20, 52), stopping at head/boot/body outlines
flood([[20, 52], [18, 35], [22, 72], [14, 44]], 's', (x, y, ci) => {
  if (map[y][x] !== '.') return false
  if (isOutline(ci)) return false
  if (x > 36) return false
  if (y > 82) return false
  if (y >= 75 && x >= 26) return false // front greave starts at x=26, y=75
  if (y >= 68 && x >= 30) return false // front thigh starts at x=30, y=68
  return true
})

// 3. swordArm: flood-fill from sword blade (75, 72), hand (66, 62), leather glove (65, 57), vambrace (62, 53), pauldron (55, 43 & 55, 37)
flood([[75, 72], [66, 62], [65, 57], [66, 58], [62, 53], [55, 43], [58, 43], [55, 37]], 'a', (x, y, ci) => {
  if (map[y][x] !== '.') return false
  if (isOutline(ci)) return false
  if (x < 50) return false
  if (y < 33) return false
  if (y <= 38 && x <= 50) return false
  if (isCrimson(ci) && x >= 60) return false // stop at crimson cape behind arm
  if (y >= 57 && x <= 61) return false // stop before torso/skirt/back leg
  if (y === 56 && x <= 60) return false
  return true
})

// 4. legFront: flood-fill from front boot (25, 85) and knee greave (33, 73), stopping at crimson cape & shield
flood([[25, 85], [29, 79], [33, 73]], 'f', (x, y, ci) => {
  if (map[y][x] !== '.') return false
  if (isOutline(ci)) return false
  if (isCrimson(ci)) return false // never grab crimson cape!
  if (y < 68 || x > 38) return false
  if (y <= 74 && x <= 29) return false // shield rim
  return true
})

// 5. legBack: flood-fill from back boot (60, 85) and back knee (58, 72), stopping at crimson cape & swordArm
flood([[60, 85], [58, 72]], 'b', (x, y, ci) => {
  if (map[y][x] !== '.') return false
  if (isOutline(ci)) return false
  if (isCrimson(ci)) return false // never grab crimson cape!
  if (y < 66 || x < 52 || x > 69) return false
  return true
})

// 6. cape: flood-fill crimson cape behind right shoulder/back (72, 56) & between legs (42, 76), excluding center tabard (x=44..51, y<=75)
flood([[72, 56], [76, 65], [42, 77], [51, 74]], 'c', (x, y, ci) => {
  if (map[y][x] !== '.') return false
  if (isOutline(ci)) return false
  if (y < 46) return false
  if (y <= 75 && x >= 44 && x <= 51 && y >= 55) return false // center tabard is body
  return isCrimson(ci) || (y >= 70 && x >= 34 && x <= 52 && (isCrimson(ci) || ci === 5))
})

// 7. Remaining interior non-outline pixels -> body ('B')
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const ci = idxAt(x, y)
    if (ci < 0 || isOutline(ci) || map[y][x] !== '.') continue
    map[y][x] = 'B'
  }
}

// 7b. Clean disconnected 'B' islands (keep only the largest connected torso component)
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
    for (const [sx, sy] of small) {
      // BFS to nearest assigned non-'B' part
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

// 8. Assign each outline pixel (ci === 0) to the highest-priority adjacent part (or majority neighbor)
const PRIO = ['h', 's', 'a', 'f', 'b', 'B', 'c']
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
    if ((counts.get('a') ?? 0) >= 2 && x >= 51 && y >= 32 && y <= 64) {
      best = 'a'
    } else {
      for (const p of PRIO) {
        const c = counts.get(p) ?? 0
        if (c > 0) {
          const score = c * 10 + (10 - PRIO.indexOf(p))
          if (score > bestScore) { bestScore = score; best = p }
        }
      }
    }
    nextMap[y][x] = best
  }
}

const mapRows = nextMap.map((r) => r.join(''))
fs.writeFileSync(
  path.resolve(process.cwd(), 'src/art/shieldbearer-partmap.ts'),
  `// 픽셀 단위 연결 성분 분석으로 생성한 방패병 파츠 맵 (${W}x${H})\nexport const shieldbearerPartRows: string[] = ${JSON.stringify(mapRows, null, 2)}\n`,
  'utf8',
)
console.log('Wrote src/art/shieldbearer-partmap.ts')
