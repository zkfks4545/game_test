// 기준 원화(90x86), A안 공격(78x72), B안 공격(84x78)의 도트 단위 파츠 분할기.
// 색상·윤곽·연결 요소를 함께 사용해 9개 해부학 파츠로 분리하고 src/art/gargoyle-partmap.ts 를 생성한다.
// 실행: node --experimental-strip-types _preview/gargoyle-rig/segment-gargoyle.mjs
import fs from 'node:fs'
import path from 'node:path'
import { gargoyleRows } from '../../src/art/gargoyle-source.ts'
import { gargoyleAttackARows } from '../../src/art/gargoyle-attack-a-source.ts'
import { gargoyleAttackBRows } from '../../src/art/gargoyle-attack-b-source.ts'

const ROOT = process.cwd()
const OUT_TS = path.join(ROOT, 'src', 'art', 'gargoyle-partmap.ts')

// W=wingBack, t=tail, w=wingFront, a=armBack, L=legs, H=hairBack, B=body, h=head, F=armFront
const CODE = {
  wingBack: 'W',
  tail: 't',
  wingFront: 'w',
  armBack: 'a',
  legs: 'L',
  hairBack: 'H',
  body: 'B',
  head: 'h',
  armFront: 'F',
}

function makeGrid(rows) {
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  return {
    w,
    h,
    at: (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? rows[y][x] ?? '.' : '.'),
  }
}

const isHorn = (c) => 'jklm'.includes(c)

function segmentBase() {
  const g = makeGrid(gargoyleRows)
  const assign = Array.from({ length: g.h }, () => new Array(g.w).fill('.'))
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const ch = g.at(x, y)
      if (ch === '.') continue
      let p = 'body'

      // 1) 머리 (뿔 포함: 오른쪽 뿔 x<=36 y<=40 먼저 보호해 날개와 섞이지 않게)
      if (y <= 40 && x <= 36 && (x <= 32 || y <= 38 || isHorn(ch) || ch === 'a')) p = 'head'
      else if (y <= 55 && x <= 29) p = 'head'
      else if (y <= 55 && x <= 31 && y >= 48) p = 'head'
      else if (y === 56 && x <= 25) p = 'head'
      // 2) 꼬리 (줄기 y>=49 x>=50, 꼬리 끝 y 39..48 x>=73 — 날개 x<=79 y<=48과 분리)
      else if (y >= 39 && y <= 48 && x >= 73) p = 'tail'
      else if (y >= 49 && y <= 61 && x >= 55) p = 'tail'
      else if (y >= 55 && y <= 60 && x >= 50 && x <= 54) p = 'tail'
      // 3) 앞날개·뒷날개
      else if (y <= 49 && x >= 44 && (y <= 46 || x >= 46) && !(y >= 47 && x <= 57)) p = 'wingFront'
      else if (y >= 27 && y <= 45 && x >= 32 && x <= 58 && !(y >= 41 && x <= 37)) p = 'wingBack'
      // 4) 뒷머리 (귀 뒤 x 30..56, y 33..56)
      else if (x >= 30 && x <= 56 && y >= 33 && y <= 56 && !(y >= 55 && x <= 44)) p = 'hairBack'
      else if (x === 29 && y >= 34 && y <= 48) p = 'hairBack'
      // 5) 양팔 (어깨 경계 y=59..60 아래)
      else if (y >= 59 && x >= 15 && x <= 25 && !(y === 59 && x >= 24)) p = 'armBack'
      else if (y >= 59 && x >= 27 && x <= 37 && !(y === 59 && x <= 28)) p = 'armFront'
      // 6) 다리 (부츠·허벅지: 비키니 아래)
      else if (y >= 64 && x >= 39 && x <= 64) p = 'legs'
      else if (y === 63 && x >= 48 && x <= 56) p = 'legs'
      // 7) 나머지 몸통
      else p = 'body'

      assign[y][x] = CODE[p]
    }
  }
  return assign.map((r) => r.join(''))
}

function segmentAttackA() {
  const g = makeGrid(gargoyleAttackARows)
  const assign = Array.from({ length: g.h }, () => new Array(g.w).fill('.'))
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const ch = g.at(x, y)
      if (ch === '.') continue
      let p = 'body'

      // 1) 뒷날개 (왼쪽 위 날개)
      if (y <= 16 && x <= 40) p = 'wingBack'
      else if (y >= 17 && y <= 27 && x >= 27 && x <= 41 && !(x <= 32 && y >= 19)) p = 'wingBack'
      else if (y >= 28 && y <= 31 && x >= 33 && x <= 40) p = 'wingBack'
      // 2) 앞날개 (오른쪽 위 날개: 꼬리 x>=56 y>=20, x>=60 y<=19 와 분리)
      else if (y <= 18 && x >= 39 && x <= 61) p = 'wingFront'
      else if (y === 19 && x >= 39 && x <= 58) p = 'wingFront'
      else if (y >= 20 && y <= 28 && x >= 39 && x <= 55) p = 'wingFront'
      else if (y >= 29 && y <= 30 && x >= 41 && x <= 49) p = 'wingFront'
      // 3) 꼬리 (위-오른쪽 스페이드 꼬리)
      else if (y >= 15 && y <= 19 && x >= 62) p = 'tail'
      else if (y >= 20 && y <= 29 && x >= 56) p = 'tail'
      else if (y >= 30 && y <= 38 && x >= 49 && x <= 58) p = 'tail'
      // 4) 다리 (오른쪽 위로 뻗은 부츠 + 엉덩이 아래 접힌 부츠/허벅지)
      else if (y >= 30 && y <= 44 && x >= 56) p = 'legs'
      else if (y >= 40 && y <= 46 && x >= 49 && x <= 62 && !(y >= 44 && x <= 48)) p = 'legs'
      else if (y >= 45 && y <= 53 && x >= 51 && x <= 61) p = 'legs'
      // 5) 앞팔 (가까운 쪽 구부린 팔+소매+금팔찌+손가락: x 43..51, y 38..53)
      else if (y >= 38 && y <= 44 && x >= 44 && x <= 49) p = 'armFront'
      else if (y >= 45 && y <= 47 && x >= 43 && x <= 49) p = 'armFront'
      else if (y >= 48 && y <= 53 && x >= 44 && x <= 51) p = 'armFront'
      // 6) 뒤쪽 뻗은 팔 (왼쪽 아래로 뻗어 할퀴는 팔)
      else if (y >= 54 && x <= 28) p = 'armBack'
      else if (y >= 52 && y <= 53 && x <= 25) p = 'armBack'
      else if (y === 51 && x <= 18) p = 'armBack'
      // 7) 뒷머리 (x 34..56, y 27..40)
      else if (y >= 27 && y <= 39 && x >= 34 && x <= 56 && !(y <= 32 && x <= 38 && isHorn(ch))) p = 'hairBack'
      else if (y === 40 && x >= 46 && x <= 52) p = 'hairBack'
      // 8) 머리
      else if (y <= 37 && x <= 35) p = 'head'
      else if (y >= 38 && y <= 45 && x <= 33 && !(y >= 43 && x >= 32)) p = 'head'
      else if (y >= 46 && y <= 51 && x <= 28 && !(y >= 50 && x >= 27)) p = 'head'
      else if (y === 52 && x <= 16) p = 'head'
      // 9) 몸통
      else p = 'body'

      assign[y][x] = CODE[p]
    }
  }
  return assign.map((r) => r.join(''))
}

function segmentAttackB() {
  const g = makeGrid(gargoyleAttackBRows)
  const assign = Array.from({ length: g.h }, () => new Array(g.w).fill('.'))
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const ch = g.at(x, y)
      if (ch === '.') continue
      let p = 'body'

      // 1) 뒷날개 (왼쪽 날개, x<=20, y 4..30)
      if (x <= 19 && y >= 4 && y <= 30) p = 'wingBack'
      else if (x === 20 && y >= 21 && y <= 26) p = 'wingBack'
      // 2) 앞날개 (오른쪽 날개 전체, x>=49 y 3..25)
      else if (x >= 52 && y >= 3 && y <= 25) p = 'wingFront'
      else if (x >= 49 && x <= 51 && y >= 10 && y <= 22) p = 'wingFront'
      // 3) 뒷머리 (귀 뒤 x 41..66, y 15..39)
      else if (x >= 44 && x <= 66 && y >= 15 && y <= 37) p = 'hairBack'
      else if (x >= 54 && x <= 60 && y >= 38 && y <= 39) p = 'hairBack'
      else if (x >= 41 && x <= 43 && y >= 21 && y <= 36 && !(x === 41 && y >= 27 && y <= 31)) p = 'hairBack'
      // 4) 앞팔 (오른쪽 어깨 소매부터 손가락 끝, x 48..65, y 38..51 — 왼쪽 아래 엉덩이/허벅지 x<=52 y>=48 제외)
      else if (x >= 48 && x <= 65 && y >= 38 && y <= 50 && !(x <= 52 && y >= 48)) p = 'armFront'
      // 5) 꼬리 (오른쪽 아래에서 솟구치는 꼬리: 줄기 y 51..55 x 55..68, 끝부분 y 39..55 x>=66)
      else if (x >= 66 && y >= 39 && y <= 55) p = 'tail'
      else if (x >= 55 && x <= 65 && y >= 51 && y <= 55) p = 'tail'
      // 6) 뒤쪽 뻗은 팔 (왼쪽으로 크게 휘두르는 팔)
      else if (x <= 24 && y >= 32 && y <= 45) p = 'armBack'
      else if (x === 25 && y >= 36 && y <= 41) p = 'armBack'
      // 7) 다리 (비키니 하의 아래 두 다리·부츠)
      else if (y >= 56) p = 'legs'
      else if (y === 55 && x >= 27 && x <= 55) p = 'legs'
      else if (y === 54 && ((x >= 28 && x <= 36) || (x >= 44 && x <= 56))) p = 'legs'
      else if (y === 53 && ((x >= 29 && x <= 35) || (x >= 45 && x <= 55))) p = 'legs'
      else if (y === 52 && ((x >= 30 && x <= 33) || (x >= 46 && x <= 55))) p = 'legs'
      else if (y >= 48 && y <= 51 && x >= 47 && x <= 52) p = 'legs'
      // 8) 머리 (오른쪽 뿔 끝 x<=48 y<=17 포함)
      else if (y <= 17 && x <= 48) p = 'head'
      else if (y <= 34 && x <= 44 && !(y === 34 && x >= 25 && x <= 32)) p = 'head'
      else if (y === 35 && (x <= 25 || (x >= 34 && x <= 43))) p = 'head'
      // 9) 몸통
      else p = 'body'

      assign[y][x] = CODE[p]
    }
  }
  return assign.map((r) => r.join(''))
}

const baseRows = segmentBase()
const attackARows = segmentAttackA()
const attackBRows = segmentAttackB()

function checkCoverageAndComponents(name, src, map) {
  let missing = 0, extra = 0
  const counts = {}
  const h = src.length, w = src[0].length
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = src[y][x] !== '.'
      const m = (map[y]?.[x] ?? '.') !== '.'
      if (s && !m) missing++
      if (!s && m) extra++
      if (m) counts[map[y][x]] = (counts[map[y][x]] || 0) + 1
    }
  }
  // 파츠별 연결 요소 수 및 작은 파편 좌표 확인
  const multiParts = {}
  for (const code of Object.values(CODE)) {
    const vis = Array.from({ length: h }, () => new Uint8Array(w))
    const comps = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (map[y][x] !== code || vis[y][x]) continue
      let sz = 0, mx = w, Mx = -1, my = h, My = -1
      const st = [[x, y]]; vis[y][x] = 1
      while (st.length) {
        const [cx, cy] = st.pop(); sz++
        if (cx < mx) mx = cx; if (cx > Mx) Mx = cx
        if (cy < my) my = cy; if (cy > My) My = cy
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || vis[ny][nx] || map[ny][nx] !== code) continue
          vis[ny][nx] = 1; st.push([nx, ny])
        }
      }
      comps.push(`${sz}(${mx}..${Mx},${my}..${My})`)
    }
    if (comps.length > 1) multiParts[code] = comps
  }
  console.log(`[${name}] missing=${missing}, extra=${extra}, parts=`, counts)
  if (Object.keys(multiParts).length) console.log(`  multi-component parts:`, multiParts)
  if (missing || extra) process.exit(1)
}

checkCoverageAndComponents('Base', gargoyleRows, baseRows)
checkCoverageAndComponents('Attack-A', gargoyleAttackARows, attackARows)
checkCoverageAndComponents('Attack-B', gargoyleAttackBRows, attackBRows)

const ts = `// 가고일 기준 원화·A안·B안 도트 단위 파트맵 (_preview/gargoyle-rig/segment-gargoyle.mjs 로 생성)
// W=wingBack, t=tail, w=wingFront, a=armBack, L=legs, H=hairBack, B=body, h=head, F=armFront
export const gargoyleBasePartRows: string[] = [
${baseRows.map((r) => `  '${r}',`).join('\n')}
]

export const gargoyleAttackAPartRows: string[] = [
${attackARows.map((r) => `  '${r}',`).join('\n')}
]

export const gargoyleAttackBPartRows: string[] = [
${attackBRows.map((r) => `  '${r}',`).join('\n')}
]
`
fs.writeFileSync(OUT_TS, ts, 'utf8')
console.log(`Wrote ${OUT_TS}`)
