import fs from 'node:fs'
import path from 'node:path'
import { clericPalette, clericRows } from '../../../src/art/cleric-source.ts'
import { writePng, hexRgb } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const H = clericRows.length
const W = clericRows[0].length

const idxAt = (x, y) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return -1
  const ch = clericRows[y][x]
  return ch === '.' ? -1 : CHARS.indexOf(ch)
}

const isWhite = (ci) => ci >= 1 && ci <= 3
const isNavy = (ci) => ci >= 4 && ci <= 6
const isGold = (ci) => ci >= 7 && ci <= 9
const isHair = (ci) => ci >= 10 && ci <= 12
const isSkin = (ci) => ci >= 13 && ci <= 15
const isWood = (ci) => ci >= 16 && ci <= 17
const isCrystal = (ci) => ci >= 18 && ci <= 21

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
    if (ci < 0 || !pred(x, y, ci)) continue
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

// 1. Hat (beret + gold cross: y=1..22, x=28..55, stopping before hair & ribbon)
flood([[40, 4], [36, 8], [46, 10], [49, 14]], 't', (x, y, ci) => {
  if (ci <= 0 || map[y][x] !== '.') return false
  if (y > 22 || x < 27) return false
  if (y >= 11 && x <= 44 && (isHair(ci) || ci === 13 || ci === 14)) return false // bangs
  if (y >= 19 && x >= 50) return false // ribbon behind hat
  return isWhite(ci) || isNavy(ci) || isGold(ci) || isSkin(ci)
})

// 2. Braid + Navy Ribbon behind head (x=42..61, y=20..44)
flood([[54, 24], [58, 30], [47, 29], [46, 37], [53, 39]], 'H', (x, y, ci) => {
  if (ci <= 0 || map[y][x] !== '.') return false
  if (x < 42 || y < 19 || y > 44) return false
  if (x <= 44 && y <= 33) return false // ear/face
  if (y >= 34 && x <= 48 && (isWhite(ci) || isSkin(ci))) return false // capelet
  return isHair(ci) || isNavy(ci) || isGold(ci) || isSkin(ci)
})

// 3. Head (face + bangs + eyes: y=12..34, x=23..45)
flood([[36, 17], [34, 25], [31, 28], [29, 21]], 'h', (x, y, ci) => {
  if (ci <= 0 || map[y][x] !== '.') return false
  if (y > 34 || x < 22 || x > 45) return false
  return true
})

// 4. Staff + Ribbon + Front Arm holding staff (left side x=1..27, y=5..90)
flood([[7, 8], [8, 17], [9, 36], [17, 37], [21, 44], [20, 62], [23, 86], [22, 88]], 's', (x, y, ci) => {
  if (ci <= 0 || map[y][x] !== '.') return false
  if (x > 28) return false
  if (y < 5 || y > 90) return false
  if (x >= 26 && y >= 76) return false // legFront boot
  if (x >= 25 && y >= 47 && y < 76) return false // stop before skirt
  if (x >= 20 && y >= 50 && y < 76 && !isWood(ci) && !isGold(ci) && !isWhite(ci) && !isSkin(ci)) return false
  if (x >= 22 && y >= 47 && isNavy(ci)) return false // torso navy robe
  if (x >= 23 && y >= 34 && y <= 41 && (isWhite(ci) || isSkin(ci))) return false // capelet shoulder
  return true
}, true)

// 5. Back Arm (right sleeve + hand behind tome: x=46..58, y=42..64)
flood([[50, 48], [53, 52], [54, 58]], 'a', (x, y, ci) => {
  if (ci <= 0 || map[y][x] !== '.') return false
  if (x < 46 || x > 58 || y < 42 || y > 64) return false
  if (x <= 47 && y >= 53) return false // tome
  return true
})

// 6. legFront (left leg + boot: y=76..92, x=26..39, excluding staff tip x<=25)
flood([[32, 79], [32, 85], [30, 90]], 'f', (x, y, ci) => {
  if (ci <= 0 || map[y][x] !== '.') return false
  if (y < 76 || x < 26 || x > 39) return false
  if (y <= 78 && (isWhite(ci) || ci === 13 || ci === 14)) return false // white skirt lace hem
  return true
})

// 7. legBack (right leg + boot: y=76..92, x=41..52)
flood([[46, 79], [46, 85], [46, 90]], 'b', (x, y, ci) => {
  if (ci <= 0 || map[y][x] !== '.') return false
  if (y < 76 || x < 41 || x > 52) return false
  if (y <= 78 && isWhite(ci)) return false // white skirt lace hem
  return true
})

// 8. Remaining interior non-outline pixels -> body ('B')
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const ci = idxAt(x, y)
    if (ci <= 0 || map[y][x] !== '.') continue
    map[y][x] = 'B'
  }
}

// Clean tiny disconnected 'B' islands (<= 12px)
{
  const seenB = Array.from({ length: H }, () => Array(W).fill(false))
  const comps = []
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (map[y][x] !== 'B' || seenB[y][x]) continue
      const q = [[x, y]], pts = []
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
    if (small.length > 12) continue
    for (const [sx, sy] of small) {
      const vis = Array.from({ length: H }, () => Array(W).fill(false))
      const q = [[sx, sy]]
      vis[sy][sx] = true
      let found = 'B'
      while (q.length) {
        const [cx, cy] = q.shift()
        const p = map[cy][cx]
        if (p !== '.' && p !== 'B') { found = p; break }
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

// 9. Assign outline pixels (ci === 0) to highest-priority adjacent part
const PRIO = ['t', 'h', 'H', 's', 'a', 'f', 'b', 'B']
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
    for (const p of PRIO) {
      const c = counts.get(p) ?? 0
      if (c > 0) {
        const score = c * 10 + (10 - PRIO.indexOf(p))
        if (score > bestScore) { bestScore = score; best = p }
      }
    }
    if (bestScore < 0) {
      // BFS to nearest assigned interior part if outer corner outline pixel only touches other outline pixels
      const vis = Array.from({ length: H }, () => Array(W).fill(false))
      const q = [[x, y]]
      vis[y][x] = true
      while (q.length) {
        const [cx, cy] = q.shift()
        const p = map[cy][cx]
        if (p !== '.') { best = p; break }
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
          if (nx >= 0 && ny >= 0 && nx < W && ny < H && !vis[ny][nx] && idxAt(nx, ny) >= 0) {
            vis[ny][nx] = true
            q.push([nx, ny])
          }
        }
      }
    }
    nextMap[y][x] = best
  }
}

const mapRows = nextMap.map((r) => r.join(''))
fs.writeFileSync(
  path.resolve(process.cwd(), 'src/art/cleric-partmap.ts'),
  `// 픽셀 단위 연결 성분 분석으로 생성한 성직자 파츠 맵 (${W}x${H})\nexport const clericPartRows: string[] = ${JSON.stringify(mapRows, null, 2)}\n`,
  'utf8',
)
console.log('Wrote src/art/cleric-partmap.ts')

// Render exploded parts preview (8 parts)
const palRgb = clericPalette.map(hexRgb)
const PARTS = ['t', 'h', 'H', 's', 'a', 'B', 'f', 'b']
const cellW = 76, cellH = 100, sc = 2
const PW = PARTS.length * cellW * sc, PH = cellH * sc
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
const ox = Math.floor((cellW - W) / 2), oy = Math.floor((cellH - H) / 2)
PARTS.forEach((code, c) => {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (nextMap[y][x] !== code) continue
      const ch = clericRows[y][x]
      if (ch === '.') continue
      const [rv, gv, bv] = palRgb[CHARS.indexOf(ch)]
      for (let dy = 0; dy < sc; dy++) {
        for (let dx = 0; dx < sc; dx++) {
          const px = (c * cellW + ox + x) * sc + dx
          const py = (oy + y) * sc + dy
          const p = (py * PW + px) * 4
          buf[p] = rv; buf[p + 1] = gv; buf[p + 2] = bv; buf[p + 3] = 255
        }
      }
    }
  }
})
writePng(path.resolve(process.cwd(), '_preview/cleric-rig/cleric-parts-exploded.png'), PW, PH, buf)
console.log('Wrote _preview/cleric-rig/cleric-parts-exploded.png')
