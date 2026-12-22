// 서큐버스 원화 3장(대기·걷기 키포즈·매혹 키스 키포즈)의 도트 단위 파트맵을 만든다 → src/art/succubus-partmap.ts
// 실행: node scripts/sprite/succubus/segment-succubus.mjs   (작업 폴더 = 저장소 루트), 그다음 node scripts/sprite/succubus/render-succubus.mjs 로 검수
//
// 1. 외곽선(밝기 27 이하의 짙은 색)으로 둘러싸인 면을 이어진 덩어리로 묶는다.
// 2. 덩어리마다 대략적인 부위 영역(seed)으로 투표해 한 파츠가 70% 이상이면 덩어리를 통째로 그 파츠에 준다.
//    외곽선 없이 이어진 면(예: 머리카락 결 사이)은 seed 경계로 나누되, 잘린 작은 조각은 둘러싼 파츠에 붙인다.
// 3. 외곽선 도트는 맞닿은 파츠 중 seed 가 가리키는 파츠, 없으면 앞(나중에 그려지는) 파츠에 준다.
// 4. 원화의 도트 형태를 직접 보고 고친 곳은 각 원화의 fix 에 도트 좌표로 적는다.
import fs from 'node:fs'
import path from 'node:path'
import { succubusPalette, succubusRows } from '../../../src/art/succubus-side-source.ts'
import { succubusWalkRows } from '../../../src/art/succubus-walk-source.ts'
import { succubusAttackRows } from '../../../src/art/succubus-attack-source.ts'
import { writeArtSource } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const lum = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 }
const isLine = (ch) => ch !== '.' && lum(succubusPalette[CHARS.indexOf(ch)]) <= 27
/**
 * 재질: 외곽선이 없어도 재질이 바뀌는 곳은 면의 경계로 본다.
 * 짙은 음영(머리카락 결 사이 선) / 머리카락·날개·꼬리 / 스타킹 / 피부. 금·빨강 장신구는 어느 쪽과도 이어진다.
 */
const ACCENT = new Set(['#f3bb76', '#f9c87d', '#e7c88a', '#e84659', '#f55d66', '#b92a44', '#ffe9b2', '#dca576', '#e7c88a', '#fdc59d'])
function material(ch) {
  const hex = succubusPalette[CHARS.indexOf(ch)]
  if (ACCENT.has(hex)) return 'accent'
  const l = lum(hex)
  // 머리카락은 중간 톤(j 이하)도 결 사이 음영으로 보아, 결 단위로 나뉘게 한다
  return l < 58 ? 'shade' : l < 100 ? 'hair' : l < 168 ? 'stocking' : 'skin'
}
const joins = (a, b) => { const ma = material(a), mb = material(b); return ma === mb || ma === 'accent' || mb === 'accent' }

function segment({ rows, order, codes, seed, fix = () => null, keepMixed = 3 }) {
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? '.' : rows[y][x] ?? '.')
  const rank = new Map(order.map((p, i) => [p, i]))
  const part = Array.from({ length: h }, () => new Array(w).fill(null))
  // 1~2. 외곽선 아닌 덩어리 투표
  const seen = Array.from({ length: h }, () => new Array(w).fill(false))
  for (let y0 = 0; y0 < h; y0++) for (let x0 = 0; x0 < w; x0++) {
    const ch = at(x0, y0)
    if (ch === '.' || isLine(ch) || seen[y0][x0]) continue
    const comp = []
    const q = [[x0, y0]]
    seen[y0][x0] = true
    while (q.length) {
      const [x, y] = q.pop()
      comp.push([x, y])
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, c = at(nx, ny)
        if (c === '.' || isLine(c) || seen[ny]?.[nx] || !joins(at(x, y), c)) continue
        seen[ny][nx] = true
        q.push([nx, ny])
      }
    }
    const votes = new Map()
    for (const [x, y] of comp) { const p = seed(x, y, at(x, y)); votes.set(p, (votes.get(p) ?? 0) + 1) }
    const [top, n] = [...votes].sort((a, b) => b[1] - a[1])[0]
    // 결 하나(150도트 미만)는 과반 파츠에 통째로, 큰 면은 70% 이상일 때만 통째로 준다
    const whole = n / comp.length >= (comp.length < 150 ? 0.5 : 0.7)
    for (const [x, y] of comp) part[y][x] = whole ? top : seed(x, y, at(x, y))
  }
  // 원화를 보고 직접 정한 도트는 외곽선을 나누기 전에 먼저 반영한다 (외곽선이 맞는 파츠를 따라가게)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!part[y][x]) continue
    const p = fix(x, y, at(x, y))
    if (p) part[y][x] = p
  }
  // 3. 외곽선 도트: 바깥에서 안쪽으로 한 겹씩, 이웃 파츠 중 seed 와 같은 파츠 → 없으면 가장 앞 파츠
  for (let pass = 0; pass < 12; pass++) {
    const add = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (part[y][x] || at(x, y) === '.') continue
      const near = new Set()
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const p = part[y + dy]?.[x + dx]; if (p) near.add(p) }
      if (!near.size) continue
      const s = seed(x, y, at(x, y))
      add.push([x, y, near.has(s) ? s : [...near].sort((a, b) => rank.get(b) - rank.get(a))[0]])
    }
    if (!add.length) break
    for (const [x, y, p] of add) part[y][x] = p
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) !== '.' && !part[y][x]) part[y][x] = seed(x, y, at(x, y))
  // 4-a. 원화를 보고 직접 정한 도트
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (at(x, y) === '.') continue
    const p = fix(x, y, at(x, y))
    if (p) part[y][x] = p
  }
  // 4-b. 파츠 본체에서 떨어진 작은 조각(keepMixed 도트 이하가 아니라 본체 1/40 미만)은 가장 많이 맞닿은 파츠에 붙인다
  for (let round = 0; round < 3; round++) {
    const done = Array.from({ length: h }, () => new Array(w).fill(false))
    const pieces = []
    for (let y0 = 0; y0 < h; y0++) for (let x0 = 0; x0 < w; x0++) {
      const p = part[y0][x0]
      if (!p || done[y0][x0]) continue
      const comp = []
      const q = [[x0, y0]]
      done[y0][x0] = true
      while (q.length) {
        const [x, y] = q.pop()
        comp.push([x, y])
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy
          if (part[ny]?.[nx] !== p || done[ny][nx]) continue
          done[ny][nx] = true
          q.push([nx, ny])
        }
      }
      pieces.push({ p, comp })
    }
    const biggest = new Map()
    for (const { p, comp } of pieces) biggest.set(p, Math.max(biggest.get(p) ?? 0, comp.length))
    let changed = 0
    for (const { p, comp } of pieces) {
      if (comp.length === biggest.get(p) || comp.length > Math.max(keepMixed, biggest.get(p) / 40)) continue
      if (comp.length > keepMixed && comp.some(([x, y]) => fix(x, y, at(x, y)) === p)) continue
      const touch = new Map()
      for (const [x, y] of comp) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const o = part[y + dy]?.[x + dx]
        if (o && o !== p) touch.set(o, (touch.get(o) ?? 0) + 1)
      }
      const best = [...touch].sort((a, b) => b[1] - a[1])[0]
      if (!best) continue
      for (const [x, y] of comp) part[y][x] = best[0]
      changed++
    }
    if (!changed) break
  }
  return part.map((row, y) => row.map((p, x) => (at(x, y) === '.' ? '.' : codes[p])).join(''))
}

// ── 대기 원화 90x133 ─────────────────────────────────────────────────────────
const idle = {
  rows: succubusRows,
  order: ['hairBack', 'wing', 'tail', 'thighBack', 'shinBack', 'shinFront', 'thighFront', 'body', 'armBack', 'head', 'upperArm', 'forearm'],
  codes: { hairBack: 'H', wing: 'w', tail: 't', thighBack: 'b', shinBack: 'S', shinFront: 's', thighFront: 'f', body: 'B', armBack: 'a', head: 'h', upperArm: 'u', forearm: 'F' },
  // 원화 도트를 보고 정한 경계 (외곽선 도트는 여기서 정하지 않고 맞닿은 면을 따라간다)
  fix(x, y, ch) {
    if (isLine(ch)) return null
    const m = material(ch)
    // 비키니 하의: 골반에서 사타구니로 좁아지는 짙은 V (22~37칸, 76~90줄) — 허벅지가 아니라 몸통
    if (m === 'shade' && inside(x, y, [[22, 76], [38, 76], [35, 82], [31, 90], [28, 90], [23, 82]])) return 'body'
    // 비키니 컵 왼쪽 아래 하트 장식 — 팔이 아니라 몸통(비키니)
    if (m === 'accent' && x >= 22 && x <= 28 && y >= 63 && y <= 68) return 'body'
    // 앞팔 위팔: 머리 다발 아래 어깨에서 비키니 컵 왼쪽을 따라 내려오는 피부 (20~26칸 56~60줄, 20~28칸 61~65줄)
    if ((m === 'skin' || m === 'stocking') && ((y >= 56 && y <= 60 && x >= 20 && x <= 26) || (y >= 61 && y <= 65 && x >= 20 && x <= 28))) return 'upperArm'
    // 가슴 윗부분(컵 위 피부)은 위팔이 아니라 몸통
    if (m === 'skin' && y >= 53 && y <= 61 && x >= 27 && x <= 38) return 'body'
    // 팔꿈치(17~24칸 66~72줄): 위쪽 세 줄은 위팔 끝, 그 아래는 아래팔 시작
    if (m !== 'hair' && y >= 66 && y <= 72 && x >= 17 && x <= 24) return y <= 68 && x >= 19 ? 'upperArm' : 'forearm'
    // 엉덩이 높이(77~99줄): 스타킹 = 앞허벅지, 허벅지 오른쪽 외곽선 밖은 꼬리 뿌리(89줄~)와 긴 머리 끝
    if (y >= 77 && y <= 99) {
      if (m === 'stocking' && x >= 22 && x <= 48) return 'thighFront'
      if (m === 'hair' && x <= 32 && y >= 80) return 'thighFront'
      if (m !== 'skin' && x >= 47 && x <= 64) return y >= 89 ? 'tail' : 'hairBack'
    }
    // 무릎 아래: 밝은 스타킹 = 앞다리, 짙은 자주 = 뒷다리 (경계는 두 색 사이 외곽선)
    if (y >= 100) {
      if (m === 'stocking') return 'shinFront'
      if (x >= 36) return 'shinBack'
    }
    return null
  },
  seed(x, y, ch) {
    // 꼬리: 엉덩이 뒤(50,88)에서 나와 아래로 휘었다가 오른쪽 위 화살촉(76~86, 74~82)으로
    if ((y >= 88 && y <= 99 && x >= 50) || (x >= 76 && y >= 72)) return 'tail'
    // 다리: 스타킹 재질부터 허벅지 (비키니 끈·배는 몸통), 무릎(100줄) 아래 정강이
    if (y >= 100) return x <= 45 - (y - 100) * 0.2 ? 'shinFront' : 'shinBack'
    if (y >= 77 && x >= 23 && x <= 49 && (material(ch) === 'stocking' || y >= 82)) return 'thighFront'
    // 앞팔: 머리 다발 아래 어깨에서 비키니 컵 왼쪽을 따라 내려오는 위팔(20~27칸), 팔꿈치(17~23, 66~69)부터 아래팔·팔찌·손
    if (y >= 57 && y <= 65 && x >= 20 && x <= 27) return 'upperArm'
    if (y >= 66 && y <= 68 && x >= 19 && x <= 23) return 'upperArm'
    if (y >= 64 && y <= 81 && x <= 23 && !(y <= 68 && x >= 19)) return 'forearm'
    // 뒤팔: 몸통 오른쪽 가장자리를 따라 팔꿈치(47,64)까지 내려가는 위팔, 다시 엉덩이로 돌아온 손
    if (y >= 56 && y <= 68 && x >= 44 && x <= 50) return 'armBack'
    if (y >= 66 && y <= 79 && x >= 40 && x <= 50) return 'armBack'
    // 머리: 뿔·얼굴·귀·정수리, 왼쪽 어깨 앞으로 흘러내린 머리 다발
    // 귀(38~46, 36~48)까지 머리. 그 뒤로 흘러내리는 머리는 귀 높이부터 뒷머리
    if (y <= 30 || (y <= 49 && x <= 46) || (y <= 49 && material(ch) === 'skin')) return 'head'
    if (y <= 49 && x >= 47) return 'hairBack'
    if (y <= 66 && x <= 19) return 'head'
    if (y <= 58 && x <= 26) return 'head'
    // 날개 막: 시안에서 (47,60)-(64,49)-(72,78)-(52,73) 사이, 머리카락에 반쯤 묻혀 있다
    if (inside(x, y, [[47, 60], [64, 49], [72, 78], [52, 73]])) return 'wing'
    // 등 뒤로 흘러내린 긴 머리
    if (x >= 44) return 'hairBack'
    return 'body'
  },
}
function inside(x, y, poly) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

// ── 걷기 키포즈 87x134 ───────────────────────────────────────────────────────
const WALK_EDGE_100 = [38, 36, 35, 34, 34, 33, 33, 33, 33, 34, 35, 36, 37]
const walkFrontEdge = (y) => (y < 91 ? 43 : y < 100 ? 43 - (y - 91) * 0.5 : y <= 112 ? WALK_EDGE_100[y - 100] : 34)
const walk = {
  rows: succubusWalkRows,
  order: ['hairBack', 'wing', 'tail', 'armBack', 'thighBack', 'shinBack', 'shinFront', 'thighFront', 'body', 'head', 'armFront'],
  codes: { hairBack: 'H', wing: 'w', tail: 't', armBack: 'a', thighBack: 'b', shinBack: 'S', shinFront: 's', thighFront: 'f', body: 'B', head: 'h', armFront: 'F' },
  // 비키니 왼쪽 옆의 짙은 띠(19~22칸, 83~88줄)는 비키니 옆선 그림자라 몸통에 둔다. 허벅지에 두면 다리를 돌릴 때 지느러미처럼 튀어나온다
  fix(x, y, ch) {
    if (y >= 79 && y <= 88 && x >= 18 && x <= 22) return 'body'
    if (isLine(ch)) return null
    const m = material(ch)
    // 비키니 하의: 골반 선에서 사타구니로 좁아지는 짙은 V (19~33칸, 79~90줄) — 허벅지가 아니라 몸통
    if (m === 'shade' && inside(x, y, [[19, 79], [34, 79], [32, 84], [29, 91], [24, 91], [20, 84]])) return 'body'
    // 골반 옆면: 스타킹이 엉덩이까지 덮고 있다. 사타구니 끝(29,91)에서 바깥 엉덩이(46,84)로 올라가는 접힘선 위는 골반(몸통),
    // 그 아래부터 앞허벅지. 골반을 허벅지에 두면 다리를 돌릴 때 골반까지 딸려 움직인다
    if (m === 'stocking' && y >= 77 && y <= 91 && x >= 30 && x <= 47 && y < 91 - (x - 29) * 0.41) return 'body'
    // 엉덩이 높이(80~99줄): 밝은 스타킹 = 앞허벅지. 허벅지 오른쪽 외곽선 밖 짙은 면은 늘어진 머리 끝과 꼬리 뿌리(92줄~)
    if (y >= 80 && y <= 99) {
      if (m === 'stocking' && x >= 19 && x <= 44) return 'thighFront'
      if (m !== 'skin' && m !== 'accent' && m !== 'stocking' && x >= 40 && x <= 60 && !(y <= 91 && x >= 48 && x <= 59 && m === 'accent')) return y >= 92 ? 'tail' : 'hairBack'
    }
    // 100줄 아래: 밝은 스타킹 = 앞다리, 짙은 자주 = 뒷다리 (무릎 앞 107 / 뒤 112)
    if (y >= 100) {
      if (m === 'stocking' && x >= 5) return y >= 107 ? 'shinFront' : 'thighFront'
      if (x >= 33 && x <= 52) return y >= 112 ? 'shinBack' : 'thighBack'
    }
    return null
  },
  seed(x, y, ch) {
    // 꼬리: 엉덩이 뒤(46~51, 94~99)에서 나와 오른쪽 화살촉(87, 92~107)까지
    if (y >= 92 && y <= 108 && x >= 47) return 'tail'
    if (y >= 86 && x >= 74) return 'tail'
    // 다리: 앞다리는 비키니 옆 골반부터, 뒷다리는 앞허벅지 뒤에서 100줄부터 보인다. 무릎 앞 107 / 뒤 112
    if (y >= 100 && x > walkFrontEdge(y)) return y >= 112 ? 'shinBack' : 'thighBack'
    const bikini = y >= 79 && y <= 88 && x >= 19 && x <= 30
    if (y >= 71 && y <= 92 && x <= 18) return 'armFront'
    if (!bikini && ((y >= 80 && x >= 31) || y >= 83) && x >= 19 && x <= walkFrontEdge(y) && material(ch) !== 'skin') return y >= 107 ? 'shinFront' : 'thighFront'
    if (y >= 89 && x <= 30) return y >= 107 ? 'shinFront' : 'thighFront'
    // 앞팔: 머리 다발 아래 어깨(19,70)에서 손(5~13, 80~92)까지
    if (y >= 71 && y <= 92 && x <= 21) return 'armFront'
    // 뒤팔: 어깨(37~43, 59~63) → 팔찌(48~52, 80) → 손(51~59, 82~90)
    if (y >= 57 && y <= 78 && x >= 39 && x <= 49) return 'armBack'
    if (y >= 76 && y <= 81 && x >= 44 && x <= 53) return 'armBack'
    if (y >= 82 && y <= 91 && x >= 49 && x <= 59) return 'armBack'
    // 머리: 뿔·얼굴·귀·정수리, 왼쪽 어깨 앞으로 늘어진 머리 다발
    // 귀(42~55, 36~48)까지 머리. 그 뒤로 흘러내리는 머리는 귀 높이부터 뒷머리
    if (y <= 30 || (y <= 55 && x <= 44) || (y <= 50 && x <= 56 && material(ch) === 'skin')) return 'head'
    if (y <= 70 && x <= 21) return 'head'
    // 날개: 긴 머리 뒤에 반쯤 가려 오른쪽 위 모서리와 아래 들쭉날쭉한 막만 보인다
    if (inside(x, y, [[46, 62], [58, 56], [76, 66], [78, 82], [68, 94], [50, 90], [44, 78]])) return 'wing'
    if (x >= 40) return 'hairBack'
    return 'body'
  },
}

// ── 매혹 키스 키포즈 110x134 ─────────────────────────────────────────────────
const kiss = {
  rows: succubusAttackRows,
  order: ['wingBack', 'hairBack', 'tail', 'legBack', 'legFront', 'body', 'armBack', 'head', 'wingFront', 'armFront'],
  codes: { wingBack: 'W', hairBack: 'H', tail: 't', legBack: 'b', legFront: 'f', body: 'B', armBack: 'a', head: 'h', wingFront: 'w', armFront: 'F' },
  fix(x, y, ch) {
    if (isLine(ch)) return null
    const m = material(ch)
    // 키스하는 팔의 위팔: 팔이 접혀 있어 팔꿈치(26,74)에서 어깨(33,59)로 아래팔 오른쪽을 따라 올라간다 (28~34칸 58~63줄, 26~33칸 64~67줄)
    if ((m === 'skin' || m === 'stocking') && ((y >= 58 && y <= 63 && x >= 28 && x <= 34) || (y >= 64 && y <= 67 && x >= 26 && x <= 33))) return 'armFront'
    // 비키니 하의: 짙은 V (40~57칸, 79~91줄)
    if (m === 'shade' && inside(x, y, [[40, 79], [57, 79], [54, 85], [50, 92], [46, 92], [42, 85]])) return 'body'
    // 얼굴 아래쪽: 턱선(54줄) 위의 볼·턱 피부는 머리 (목은 턱선 아래부터 몸통)
    if ((m === 'skin' || m === 'stocking') && y <= 53 && x >= 26 && x <= 46) return 'head'
    // 허리에 얹은 팔은 어깨(55칸)부터. 그 왼쪽 가슴·어깨 윗면 피부는 몸통
    if ((m === 'skin' || m === 'stocking') && y >= 54 && y <= 80 && x >= 35 && x <= 54) return 'body'
    // 골반 옆면: 다리는 사타구니에서 바깥 엉덩이로 올라가는 접힘선 아래부터.
    // 왼다리 접힘선 (48,88)→(37,85), 오른다리 접힘선 (52,88)→(69,82). 그 위는 골반(몸통). 오른쪽은 엉덩이에 얹은 손(72~80줄) 아래부터
    if (m === 'skin' || m === 'stocking') {
      if (y >= 76 && x >= 36 && x <= 48 && y < 85 + (x - 37) * 0.27) return 'body'
      if (y >= 81 && x >= 52 && x <= 70 && y < 88 - (x - 52) * 0.35) return 'body'
    }
    // 오른쪽 날개 막 아래(75줄~)의 곱슬 머리카락은 날개가 아니라 뒷머리
    if (y >= 75 && y <= 88 && x >= 66 && x <= 90 && m !== 'skin') return 'hairBack'
    return null
  },
  seed(x, y, ch) {
    // 키스하는 팔: 손끝(9,55)~손목 팔찌(22~25, 63~64) → 팔꿈치(27,76)까지 내려오는 아래팔 → 어깨(34,61)로 올라가는 위팔
    if (y >= 52 && y <= 61 && x >= 8 && x <= 26 && !(y >= 59 && x <= 14)) return 'armFront'
    if (y >= 62 && y <= 66 && x >= 20 && x <= 33) return 'armFront'
    if (y >= 67 && y <= 77 && x >= 21 && x <= 31) return 'armFront'
    // 왼쪽 날개: 팔 뒤 (0~20, 56~82)
    if (y >= 56 && y <= 82 && x <= 20) return 'wingFront'
    // 꼬리: 엉덩이 뒤(70,93)에서 아래로 휘어 오른쪽 위 화살촉(88~108, 68~92)
    if (y >= 88 && y <= 101 && x >= 69) return 'tail'
    if (y >= 66 && y <= 92 && x >= 88) return 'tail'
    // 두 다리: 비키니(41~52) 양옆 맨 허벅지부터 스타킹·발끝까지
    if (y >= 89) return x <= 51 ? 'legFront' : 'legBack'
    if (y >= 85 && x >= 36 && x <= 46) return 'legFront'
    if (y >= 83 && x >= 53 && x <= 69) return 'legBack'
    // 허리에 얹은 팔: 어깨(58,60) → 엉덩이의 손(58~66, 69~79)
    if (y >= 57 && y <= 75 && x >= 56 && x <= 65) return 'armBack'
    if (y >= 76 && y <= 81 && x >= 53 && x <= 66) return 'armBack'
    // 머리: 뿔·얼굴·귀·정수리, 얼굴 왼쪽으로 늘어진 머리
    // 귀(55~64, 39~50)까지 머리. 그 뒤로 흘러내리는 머리는 뒷머리
    if (y <= 35 || (y <= 56 && x <= 56) || (y <= 52 && x <= 64 && material(ch) === 'skin')) return 'head'
    // 오른쪽 날개: 긴 머리 뒤에서 오른쪽 위로 펼친 막 (72~110, 37~82). 그 왼쪽 머리카락 결은 뒷머리
    if (inside(x, y, [[72, 42], [78, 37], [110, 40], [108, 62], [92, 76], [80, 82], [74, 74]])) return 'wingBack'
    // 등 뒤로 흘러내린 긴 머리
    if (x >= 52) return 'hairBack'
    return 'body'
  },
}

const maps = { idle: segment(idle), walk: segment(walk), kiss: segment(kiss) }
const legend = (r) => Object.entries(r.codes).map(([p, c]) => `${c}=${p}`).join(' ')
const body = (name, rows) => `export const ${name}: string[] = [\n${rows.map((r) => `  '${r}',`).join('\n')}\n]\n`
writeArtSource('src/art/succubus-partmap.ts',
  `// 서큐버스 도트 단위 파트맵 (원화 도트 하나 = 글자 하나, '.' = 투명). scripts/sprite/succubus/segment-succubus.mjs 가 만든다.\n` +
  `// 대기: ${legend(idle)}\n// 걷기: ${legend(walk)}\n// 키스: ${legend(kiss)}\n` +
  body('succubusIdlePartRows', maps.idle) + body('succubusWalkPartRows', maps.walk) + body('succubusKissPartRows', maps.kiss))
console.log('wrote src/art/succubus-partmap.ts')
