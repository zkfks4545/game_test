// 궁수(Archer) 리그:
// - 대기/걷기: 64x107 시안(2026-12-07 재복원)을 9개 파츠로 픽셀 단위 분할 (Idle 6F · Walk 6F)
// - 공격: 94x102 사격 키포즈를 10개 파츠로 분할해 6F 시위 당김~화살 발사 애니메이션 구성
import { archerPalette, archerRows } from './archer-source.ts'
import { archerAttackRows } from './archer-attack-source.ts'
import { archerPartRows, archerAttackPartRows } from './archer-partmap.ts'
import { Rig, together } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

type Paint = (x: number, y: number, color: string) => void

export type ArcherPart =
  | 'cape'
  | 'quiver'
  | 'ponytail'
  | 'legBack'
  | 'legFront'
  | 'armBack'
  | 'body'
  | 'head'
  | 'bowArm'

const IDLE_PART_BY_CODE: Record<string, ArcherPart> = {
  c: 'cape',
  q: 'quiver',
  H: 'ponytail',
  b: 'legBack',
  f: 'legFront',
  a: 'armBack',
  B: 'body',
  h: 'head',
  w: 'bowArm',
}

type ArcherAttackKeyPart =
  | 'cape'
  | 'quiver'
  | 'ponytail'
  | 'legBack'
  | 'legFront'
  | 'body'
  | 'head'
  | 'bowArm'
  | 'drawArm'
  | 'arrow'

const ATTACK_PART_BY_CODE: Record<string, ArcherAttackKeyPart> = {
  c: 'cape',
  q: 'quiver',
  H: 'ponytail',
  b: 'legBack',
  f: 'legFront',
  B: 'body',
  h: 'head',
  w: 'bowArm',
  a: 'drawArm',
  r: 'arrow',
}

const upperParts: ArcherPart[] = ['cape', 'quiver', 'ponytail', 'armBack', 'body', 'head', 'bowArm']
const upper = (dy: number, extra: Pose<ArcherPart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

const outline = archerPalette[0]

// ── 파편 정리 (2026-12-07) ──
// 파트맵에서 파츠 본체와 떨어진 작은 조각(8방향 연결 기준 12칸 미만, 또는 본체의 30% 미만)은 가장 많이 맞닿은 이웃 파츠로 돌려보낸다.
// 몸이 움직일 때 다른 부위 부스러기가 따라 떠다니던 것을 막는다. 점선 시위·화살처럼 원래 끊긴 파츠는 제외.
function cleanFragments<P extends string>(rows: string[], partAt: (x: number, y: number) => P, keep: P[]): P[][] {
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  const grid: (P | null)[][] = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    const c = rows[y][x]
    return c && c !== '.' ? partAt(x, y) : null
  }))
  for (let pass = 0; pass < 3; pass++) {
    const seen = Array.from({ length: h }, () => new Uint8Array(w))
    const pieces = new Map<P, [number, number][][]>()
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = grid[y][x]
      if (!p || seen[y][x]) continue
      const cells: [number, number][] = []
      const stack: [number, number][] = [[x, y]]
      seen[y][x] = 1
      while (stack.length) {
        const [cx, cy] = stack.pop()!
        cells.push([cx, cy])
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx
          const ny = cy + dy
          if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny][nx] || grid[ny][nx] !== p) continue
          seen[ny][nx] = 1
          stack.push([nx, ny])
        }
      }
      pieces.set(p, [...(pieces.get(p) ?? []), cells])
    }
    let moved = 0
    for (const [p, list] of pieces) {
      if (keep.includes(p)) continue
      const biggest = Math.max(...list.map((c) => c.length))
      for (const cells of list) {
        if (cells.length === biggest || (cells.length >= 12 && cells.length >= biggest * 0.3)) continue
        const touch = new Map<P, number>()
        for (const [cx, cy] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const q = grid[cy + dy]?.[cx + dx]
          if (q && q !== p) touch.set(q, (touch.get(q) ?? 0) + 1)
        }
        const to = [...touch].sort((a, b) => b[1] - a[1])[0]?.[0]
        if (!to) continue
        for (const [cx, cy] of cells) grid[cy][cx] = to
        moved++
      }
    }
    if (!moved) break
  }
  return grid.map((r) => r.map((p) => p ?? ('body' as P)))
}

const attackOwners = cleanFragments<ArcherAttackKeyPart>(
  archerAttackRows,
  (x, y) => {
    // 턱 아래 화살깃·화살대 끝(x=49~53, y=41~43)이 몸통에 붙어 있어 발사 때 제자리에 남았다 → 화살로 옮긴다
    if (y >= 41 && y <= 43 && x >= 49 && x <= 53) return 'arrow'
    return ATTACK_PART_BY_CODE[archerAttackPartRows[y]?.[x] ?? 'B'] ?? 'body'
  },
  ['bowArm', 'arrow', 'drawArm', 'quiver', 'ponytail'],
)

// ── 1. 사격 키포즈 Rig (83x90) ────────────────────────────────────────────────────────────
const attackKeyDef: RigDef<ArcherAttackKeyPart> = {
  name: 'archer-attack-key',
  label: '궁수 사격 키포즈',
  palette: archerPalette,
  rows: archerAttackRows,
  order: ['cape', 'quiver', 'ponytail', 'legBack', 'legFront', 'body', 'head', 'bowArm', 'drawArm', 'arrow'],
  labels: {
    cape: '망토',
    quiver: '화살통',
    ponytail: '포니테일',
    legBack: '뒷다리',
    legFront: '앞다리',
    body: '몸통',
    head: '머리',
    bowArm: '활과 앞팔',
    drawArm: '시위 당기는 팔',
    arrow: '화살',
  },
  pivots: {
    cape: [64, 70],
    quiver: [82, 52],
    ponytail: [73, 20],
    legBack: [74, 80],
    legFront: [37, 80],
    body: [52, 59],
    head: [50, 27],
    bowArm: [23, 41],
    drawArm: [61, 42],
    arrow: [27, 41],
  },
  classify(x, y) {
    return attackOwners[y]?.[x] ?? 'body'
  },
  fill(layers, owner, w) {
    const skinShadow = archerPalette[18]
    const skinMid = archerPalette[17]
    const bowWood = archerPalette[19]
    const cloakMid = archerPalette[6]
    const cloakDark = archerPalette[7]
    // 1) 활 그립·앞손 뒤쪽 (화살이 날아가도 활대와 손가락이 비지 않게)
    for (let y = 39; y <= 43; y++) {
      for (let x = 13; x <= 22; x++) {
        const i = y * w + x
        if (owner[i] === 'arrow' && !layers.bowArm[i]) {
          layers.bowArm[i] = x <= 18 ? bowWood : skinMid
        }
      }
    }
    // 2) 시위 당기는 팔(drawArm)·화살 뒤쪽의 목·망토·상의 채움
    for (let y = 38; y <= 50; y++) {
      for (let x = 48; x <= 62; x++) {
        const i = y * w + x
        if ((owner[i] === 'drawArm' || owner[i] === 'arrow') && !layers.body[i]) {
          if (y <= 40 && x <= 57) layers.body[i] = skinShadow
          else layers.body[i] = y <= 44 ? cloakMid : cloakDark
        }
      }
    }
  },
  // 가려진 부분: 각 파츠의 색·결을 가려진 쪽으로 이어 그린다 (2026-12-07, 이전 단색 채우기 대체)
  extendHidden: { depth: 5, outline },
  // 회전할 때 실루엣 가장자리 외곽선(활대 등)이 끊기지 않게 지킨다
  protectOutlineEdges: true,
  preserveOutline: false,
  pad: { left: 11, right: 11, top: 9, bottom: 5 },
  windupFrames: 0,
  scale: 0.5,
  animations: [{ name: 'idle', label: 'attack-key', frameMs: 95, poses: [{ parts: {} }] }],
}

export const archerAttackKeyRig = new Rig(attackKeyDef)

function paintRigOn<P extends string>(
  p: Paint,
  srcRig: Rig<P>,
  pose: Pose<P>,
  ox: number,
  oy: number,
) {
  const px = srcRig.render(pose)
  const w = srcRig.frameW
  const h = srcRig.frameH
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = px[y * w + x]
      if (c) p(x + ox, y + oy, c)
    }
  }
}

// ── 대기/걷기 파츠 분할 보정 (2026-12-07) ──
// archer-partmap.ts 의 분할 위에서 다리 경계만 더 정교하게 나눈다.
//  1) 다리 양옆 외곽선(a·v)이 몸통에 붙어 있어 걸을 때 외곽선만 제자리에 남던 것 → 바로 옆 다리로 옮긴다 (y=67~84)
//  2) 치마 밑 허벅지 맨살(b·r) 중 몸통에 붙은 것 → 왼쪽은 앞다리, 오른쪽은 뒷다리로 옮긴다 (y=67~71)
const LEG_OUTLINE = new Set(['a', 'v'])
const LEG_SKIN = new Set(['b', 'r'])
function basePart(x: number, y: number): ArcherPart {
  return IDLE_PART_BY_CODE[archerPartRows[y]?.[x] ?? 'B'] ?? 'body'
}
function classifyIdle(x: number, y: number): ArcherPart {
  const part = basePart(x, y)
  if (part !== 'body' || y < 67 || y > 84) return part
  const dot = archerRows[y]?.[x]
  if (LEG_OUTLINE.has(dot)) {
    const right = basePart(x + 1, y)
    const left = basePart(x - 1, y)
    if (right === 'legFront' || right === 'legBack') return right
    if (left === 'legFront' || left === 'legBack') return left
  }
  if (y <= 71 && LEG_SKIN.has(dot) && x >= 20 && x <= 37) return x <= 29 ? 'legFront' : 'legBack'
  return part
}
const idleOwners = cleanFragments<ArcherPart>(archerRows, classifyIdle, ['bowArm'])

const EMPTY_BODY: Pose<ArcherPart>['parts'] = {}
const HIDE_CHAR: Pose<ArcherPart>['customParts'] = {
  cape: () => {},
  quiver: () => {},
  ponytail: () => {},
  legBack: () => {},
  legFront: () => {},
  armBack: () => {},
  body: () => {},
  head: () => {},
  bowArm: () => {},
}

// ── 2. 메인 궁수 Rig (64x107) ─────────────────────────────────────────────────────────────
export const archerDef: RigDef<ArcherPart> = {
  name: 'archer',
  label: '궁수 (원거리 딜러 · 활 사격)',
  palette: archerPalette,
  rows: archerRows,
  order: ['cape', 'quiver', 'ponytail', 'legBack', 'legFront', 'armBack', 'body', 'head', 'bowArm'],
  labels: {
    cape: '초록 망토',
    quiver: '화살통',
    ponytail: '포니테일 · 리본',
    legBack: '오른쪽 다리',
    legFront: '왼쪽 다리',
    armBack: '오른팔',
    body: '망토 견장 · 몸통 · 스커트',
    head: '머리 · 얼굴',
    bowArm: '장궁 · 왼팔',
  },
  pivots: {
    cape: [48, 64],
    quiver: [47, 43],
    ponytail: [48, 18],
    legBack: [38, 75],
    legFront: [23, 75],
    armBack: [39, 55],
    body: [34, 55],
    head: [30, 25],
    bowArm: [14, 52],
  },
  classify: (x, y) => idleOwners[y]?.[x] ?? 'body',
  fill(layers, owner, w) {
    // 망토 밑칠: 다리·몸통·오른팔이 가린 망토 자리를, 같은 줄에서 가장 가까운 망토 올리브색으로 가로로 이어 칠한다 (망토 가장자리에서 6칸까지).
    // (자동 이어 그리기는 점선 무늬나 망토 문장의 분홍이 끌려와 얼룩이 생겼다)
    const olive = new Set([archerPalette[5], archerPalette[6], archerPalette[7]])
    const front = new Set(['legBack', 'legFront', 'body', 'armBack'])
    for (let y = 50; y <= 90; y++) {
      for (let x = 28; x <= 50; x++) {
        const i = y * w + x
        if (layers.cape[i] || !front.has(owner[i] ?? '')) continue
        // 두 다리 사이(x<38)는 원본에서 안감이 보이는 높이(y≤79)까지만: 그 아래는 망토 밑단보다 낮다
        if (x < 38 && y > 79) continue
        for (let d = 1; d <= 6; d++) {
          const r = layers.cape[i + d]
          if (x + d < w && owner[i + d] === 'cape' && r && olive.has(r)) { layers.cape[i] = r; break }
        }
      }
    }
  },
  // 가려진 부분: 단색 사각형 대신 각 파츠의 색·결을 가려진 쪽으로 이어 그린다. 드러난 가장자리는 외곽선으로 마감 (2026-12-07)
  extendHidden: { depth: 5, outline },
  // 회전할 때 실루엣 가장자리 외곽선(활대 등)이 끊기지 않게 지킨다
  protectOutlineEdges: true,
  preserveOutline: false,
  pad: { left: 30, right: 23, top: 9, bottom: 5 },
  // kneeRow: 발을 들 때 끊는 줄. 부츠 윗단 털 장식(y=85~90)이 쪼개지지 않게 장식 바로 아래(91)로 둔다
  legs: { front: 'legFront', back: 'legBack', hipRow: 68, kneeRow: 91, footRow: 104, hipFollow: 0.45 },
  muzzle: { part: 'bowArm', point: [3, 41], attackFrame: 5 },
  windupFrames: 4,
  // 도트 1칸 = 캔버스 1픽셀 (2026-12-07 재복원, 이전 56x94 는 0.57배)
  scale: 0.5,
  animations: [
    {
      name: 'idle',
      label: '대기 (Idle · 6F)',
      frameMs: 185,
      poses: [
        { parts: upper(0) },
        { parts: upper(0, { ponytail: { rot: 1 }, cape: { rot: 1 }, armBack: { rot: -1 } }) },
        { parts: upper(1, { ponytail: { dy: 1, rot: 2 }, cape: { dy: 1, rot: 2 }, armBack: { dy: 1, rot: -2 }, bowArm: { dy: 1 } }) },
        { parts: upper(1, { ponytail: { dy: 1, rot: 3 }, cape: { dy: 1, rot: 3 }, armBack: { dy: 1, rot: -2 }, bowArm: { dy: 1 } }) },
        { parts: upper(1, { ponytail: { dy: 1, rot: 2 }, cape: { dy: 1, rot: 1 }, armBack: { dy: 1, rot: -1 }, bowArm: { dy: 1 } }) },
        { parts: upper(0, { ponytail: { rot: 1 }, cape: { rot: 1 } }) },
      ],
    },
    {
      name: 'walk',
      label: '걷기 (경쾌한 보행 · 6F)',
      frameMs: 100,
      poses: [
        // F0: 왼발 전진 착지, 오른팔 뒤로 (망토는 음수 회전으로 뒤쪽(+x)으로 펄럭임)
        { stride: { front: { foot: -5, lift: 1 }, back: { foot: 5, lift: 0 } }, parts: upper(0, { ponytail: { rot: -4 }, cape: { rot: -3 }, armBack: { rot: 7 }, bowArm: { rot: -2 } }, -1) },
        // F1: 체중 실림 (+1)
        { stride: { front: { foot: -2, lift: 2 }, back: { foot: 2, lift: 0 } }, parts: upper(1, { ponytail: { dy: 1, rot: -5 }, cape: { dy: 1, rot: -4 }, armBack: { dy: 1, rot: 4 }, bowArm: { dy: 1, rot: -1 } }, 0) },
        // F2: 오른발 교차 전진
        { stride: { front: { foot: 2, lift: 0 }, back: { foot: -2, lift: 2 } }, parts: upper(0, { ponytail: { rot: -3 }, cape: { rot: -2 }, armBack: { rot: -4 }, bowArm: { rot: 2 } }, 0) },
        // F3: 오른발 전진 착지, 왼팔/활 뒤로
        { stride: { front: { foot: 5, lift: 0 }, back: { foot: -5, lift: 1 } }, parts: upper(0, { ponytail: { rot: -5 }, cape: { rot: -4 }, armBack: { rot: -7 }, bowArm: { rot: 2 } }, 1) },
        // F4: 체중 실림 (+1)
        { stride: { front: { foot: 2, lift: 1 }, back: { foot: -2, lift: 2 } }, parts: upper(1, { ponytail: { dy: 1, rot: -6 }, cape: { dy: 1, rot: -3 }, armBack: { dy: 1, rot: -4 }, bowArm: { dy: 1, rot: 1 } }, 0) },
        // F5: 왼발 교차 전진
        { stride: { front: { foot: -2, lift: 2 }, back: { foot: 2, lift: 0 } }, parts: upper(0, { ponytail: { rot: -3 }, cape: { rot: -2 }, armBack: { rot: 4 }, bowArm: { rot: -1 } }, 0) },
      ],
    },
    {
      name: 'attack',
      label: '공격 (활 당겨 사격 · 8F)',
      frameMs: 90,
      poses: [
        // F0: 화살통 쪽으로 오른팔을 뻗어 화살을 잡으며 스탠스 열기 시작
        { stride: { front: { foot: -3, lift: 1 }, back: { foot: 2 } }, parts: upper(0, { bowArm: { dx: -2, dy: -3, rot: 12 }, armBack: { dx: 2, dy: -5, rot: -22 }, ponytail: { rot: 2 }, cape: { rot: 2 } }, -1) },
        // F1: 활을 전방으로 들어 올리며 오른팔을 어깨 높이로 당겨 시위 준비 (body 뒤로 숨지 않도록 외곽 유지)
        { stride: { front: { foot: -6 }, back: { foot: 3 } }, parts: upper(1, { bowArm: { dx: -5, dy: -6, rot: 22 }, armBack: { dx: 1, dy: -8, rot: -12 }, ponytail: { rot: 4 }, cape: { rot: 4 } }, -2) },
        // F2: 사격 자세 착지 + 시위 당기기 시작
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, archerAttackKeyRig, {
              parts: {
                drawArm: { dx: -5, dy: 1 },
                arrow: { dx: -5, dy: 0 },
                ponytail: { rot: 1 },
              },
            }, -31, -4),
          },
        },
        // F3: 시위 반쯤 당겨 조준
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, archerAttackKeyRig, {
              parts: {
                drawArm: { dx: -1, dy: 0 },
                arrow: { dx: -1, dy: 0 },
                ponytail: { rot: 3 },
              },
            }, -31, -4),
          },
        },
        // F4: 만작 정점 (업로드 시안 원형)
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, archerAttackKeyRig, { parts: {} }, -31, -4),
          },
        },
        // F5: 화살 발사! (투사체 릴리즈 프레임)
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, archerAttackKeyRig, {
              parts: {
                arrow: { dx: -18, dy: 0 },
                drawArm: { dx: 3, dy: 0, rot: -4 },
                ponytail: { rot: 5 },
                cape: { rot: 6 },
              },
            }, -31, -4),
          },
        },
        // F6: 발사 후 여운 (화살 소멸, 활 반동)
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, archerAttackKeyRig, {
              parts: {
                arrow: { sx: 0, sy: 0 },
                bowArm: { dy: 1 },
                drawArm: { dx: 2, dy: 1 },
                ponytail: { rot: 2 },
              },
            }, -31, -4),
          },
        },
        // F7: 대기 자세로 복귀
        { stride: { front: { foot: -1 }, back: { foot: 1 } }, parts: upper(0, { bowArm: { rot: 4 }, armBack: { rot: 5 }, ponytail: { rot: 1 } }) },
      ],
    },
  ],
}

export const archerRig = new Rig(archerDef)
