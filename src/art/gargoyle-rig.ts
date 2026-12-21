// - 대기(6F)·비행(6F): 기준 원화(90x86, gargoyle-source)를 9파츠로 나눠 날갯짓·꼬리·뒷머리·팔다리를 움직인다. Idle F0 = 원화(0 diff).
// - A안 공격(8F): 준비(3F, 날개 펴며 위로 감아올림) -> 급강하 키포즈(78x72, gargoyle-attack-a-source)로 대각선 내려찍기(3F) -> 날갯짓 복귀(2F).
import type { Sheet } from './pixel.ts'
import { gargoylePalette, gargoyleRows } from './gargoyle-source.ts'
import { gargoyleAttackARows } from './gargoyle-attack-a-source.ts'
import { gargoyleBasePartRows, gargoyleAttackAPartRows } from './gargoyle-partmap.ts'
import { Rig, together } from './rig.ts'
import type { Layer, Pose } from './rig.ts'

export type GargoylePart =
  | 'wingBack' | 'tail' | 'wingFront' | 'armBack' | 'legs' | 'hairBack' | 'body' | 'head' | 'armFront'

const ALL_PARTS: GargoylePart[] = ['wingBack', 'tail', 'wingFront', 'armBack', 'legs', 'hairBack', 'body', 'head', 'armFront']
const PART_LABELS: Record<GargoylePart, string> = {
  wingBack: '뒷날개',
  tail: '꼬리',
  wingFront: '앞날개',
  armBack: '먼 팔(할퀴기)',
  legs: '다리·부츠',
  hairBack: '뒷머리',
  body: '몸통·의상',
  head: '머리·뿔',
  armFront: '가까운 팔',
}
const PART_CODE: Record<string, GargoylePart> = {
  W: 'wingBack',
  t: 'tail',
  w: 'wingFront',
  a: 'armBack',
  L: 'legs',
  H: 'hairBack',
  B: 'body',
  h: 'head',
  F: 'armFront',
}

const outline = gargoylePalette[0]
// 가려진 면 채움 시 늘이지 말아야 할 포인트 색 (금장·눈·송곳니·홍조·뿔)
const accents = [
  '#986a3d', '#cfa050', '#c44950', '#fdfcfc', '#eb9a86',
  '#7e5956', '#c8949f', '#e7c7bb', '#fce2d1',
]
const flat = (c: string | null | undefined) => !!c && c !== outline && !accents.includes(c)

function partSpan(owner: (GargoylePart | null)[], w: number, part: GargoylePart, y: number): [number, number] {
  let lo = w, hi = -1
  for (let x = 0; x < w; x++) if (owner[y * w + x] === part) { lo = Math.min(lo, x); hi = Math.max(hi, x) }
  return [lo, hi]
}

/** 가려진 영역으로 세로/가로 음영을 자연스럽게 잇는다 (원래 앞 파츠가 덮던 자리만). */
function continueUp(
  layers: Record<GargoylePart, Layer>, owner: (GargoylePart | null)[], w: number,
  part: GargoylePart, from: number, stop: number, covers: Set<GargoylePart | null>,
) {
  const [lo, hi] = partSpan(owner, w, part, from)
  for (let x = lo; x <= hi; x++) {
    let src: string | null = null
    for (let y = from; y < from + 4 && !src; y++) {
      if (owner[y * w + x] === part && flat(layers[part][y * w + x])) src = layers[part][y * w + x]
    }
    if (!src) continue
    for (let y = from - 1; y >= stop; y--) {
      const i = y * w + x
      if (layers[part][i] || !covers.has(owner[i])) continue
      layers[part][i] = src
    }
  }
}

function continueLeft(
  layers: Record<GargoylePart, Layer>, owner: (GargoylePart | null)[], w: number, h: number,
  part: GargoylePart, fromX: number, stopX: number, y0: number, y1: number, covers: Set<GargoylePart | null>,
) {
  for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) {
    let src: string | null = null
    for (let x = fromX; x < Math.min(w, fromX + 4) && !src; x++) {
      if (owner[y * w + x] === part && flat(layers[part][y * w + x])) src = layers[part][y * w + x]
    }
    if (!src) continue
    for (let x = fromX - 1; x >= Math.max(0, stopX); x--) {
      const i = y * w + x
      if (layers[part][i] || !covers.has(owner[i])) continue
      layers[part][i] = src
    }
  }
}

function continueRight(
  layers: Record<GargoylePart, Layer>, owner: (GargoylePart | null)[], w: number, h: number,
  part: GargoylePart, fromX: number, stopX: number, y0: number, y1: number, covers: Set<GargoylePart | null>,
) {
  for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) {
    let src: string | null = null
    for (let x = fromX; x >= Math.max(0, fromX - 3) && !src; x--) {
      if (owner[y * w + x] === part && flat(layers[part][y * w + x])) src = layers[part][y * w + x]
    }
    if (!src) continue
    for (let x = fromX + 1; x <= Math.min(w - 1, stopX); x++) {
      const i = y * w + x
      if (layers[part][i] || !covers.has(owner[i])) continue
      layers[part][i] = src
    }
  }
}

/** 사각형 영역 내부의 덮인 픽셀만 음영 색으로 채운다 (움직이지 않으면 0 diff). */
function fillCovered(
  layers: Record<GargoylePart, Layer>, owner: (GargoylePart | null)[], w: number,
  part: GargoylePart, x0: number, y0: number, x1: number, y1: number, color: string,
  covers: Set<GargoylePart | null>,
) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x
      if (layers[part][i] || !covers.has(owner[i])) continue
      layers[part][i] = color
    }
  }
}

const PAD = { left: 22, right: 22, top: 8, bottom: 26 }

// ── 1. 기준 비행 원화 리그 (90x86) ───────────────────────────────────────────────────────
const baseClassify = (x: number, y: number): GargoylePart => PART_CODE[gargoyleBasePartRows[y]?.[x]] ?? 'body'

export const gargoyleBaseRig = new Rig<GargoylePart>({
  name: 'gargoyle-base',
  label: '가고일 기준 비행',
  palette: gargoylePalette,
  rows: gargoyleRows,
  order: ALL_PARTS,
  labels: PART_LABELS,
  pivots: {
    wingBack: [44, 42],
    tail: [51, 57],
    wingFront: [47, 46],
    armBack: [22, 59],
    legs: [47, 63],
    hairBack: [32, 46],
    body: [36, 58],
    head: [22, 52],
    armFront: [32, 59],
  },
  classify: baseClassify,
  fill(layers, owner, w) {
    const bodySkin = gargoylePalette[15] // #f9c3ab
    const bodyShade = gargoylePalette[13] // #c98878
    const darkCloth = gargoylePalette[3] // #56263f
    const sleevePurple = gargoylePalette[5] // #753b57
    const wingDeep = gargoylePalette[6] // #7e3553
    const hairPurple = gargoylePalette[4] // #61314e

    // 앞팔 뒤의 가슴·비키니 영역 채움 (body=6 < armFront=8)
    fillCovered(layers, owner, w, 'body', 27, 57, 36, 63, darkCloth, new Set(['armFront']))
    fillCovered(layers, owner, w, 'body', 28, 55, 34, 59, bodyShade, new Set(['armFront']))
    // 뒷팔 어깨 뿌리를 몸통·머리 뒤로 연장 (armBack=3 < body=6, head=7)
    fillCovered(layers, owner, w, 'armBack', 20, 56, 25, 59, sleevePurple, new Set(['body', 'head']))
    // 다리 허벅지 윗부분을 비키니 아래(y=61..63)까지 연장 (legs=4 < body=6)
    continueUp(layers, owner, w, 'legs', 64, 61, new Set(['body']))
    // 뒷머리·목 뒤쪽에서 날개 뿌리(앞·뒷날개) 연장 (wingBack=0, wingFront=2 < hairBack=5, body=6)
    fillCovered(layers, owner, w, 'wingFront', 43, 44, 48, 49, wingDeep, new Set(['hairBack', 'body']))
    fillCovered(layers, owner, w, 'wingBack', 39, 39, 45, 45, wingDeep, new Set(['hairBack', 'wingFront']))
    // 꼬리 뿌리를 엉덩이 안쪽(x=48..51)으로 연장 (tail=1 < body=6)
    continueLeft(layers, owner, w, 86, 'tail', 53, 48, 55, 59, new Set(['body']))
    // 뒷머리 뿌리를 머리 뒤(x=26..30)로 연장 (hairBack=5 < head=7)
    fillCovered(layers, owner, w, 'hairBack', 26, 36, 31, 55, hairPurple, new Set(['head']))
    // 머리 뒤 목 부근(몸통 목선) 보완 (body=6 < head=7)
    fillCovered(layers, owner, w, 'body', 21, 54, 28, 57, bodySkin, new Set(['head']))
  },
  extendHidden: { depth: 3, outline, partDepth: { legs: 1, armBack: 2, armFront: 0 }, keepColors: accents },
  protectOutlineEdges: true,
  pad: { left: 10, right: 10, top: 8, bottom: 8 },
  windupFrames: 0,
  scale: 0.75,
  animations: [{ name: 'idle', label: 'base', frameMs: 120, poses: [{ parts: {} }] }],
})

// ── 2. A안 공격 키포즈 리그 (급강하 내려찍기, 78x72) ──────────────────────────────────────
export const gargoyleAttackARig = new Rig<GargoylePart>({
  name: 'gargoyle-attack-a',
  label: '가고일 A안 급강하 키포즈',
  palette: gargoylePalette,
  rows: gargoyleAttackARows,
  order: ALL_PARTS,
  labels: PART_LABELS,
  pivots: {
    wingBack: [36, 28],
    tail: [51, 36],
    wingFront: [43, 27],
    armBack: [21, 54],
    legs: [52, 46],
    hairBack: [35, 34],
    body: [38, 46],
    head: [25, 44],
    armFront: [45, 40],
  },
  classify: (x, y) => PART_CODE[gargoyleAttackAPartRows[y]?.[x]] ?? 'body',
  fill(layers, owner, w) {
    const h = gargoyleAttackARows.length
    const skin = gargoylePalette[15]
    const skinShade = gargoylePalette[13]
    const cloth = gargoylePalette[3]
    const sleevePurple = gargoylePalette[5]
    const wingDeep = gargoylePalette[6]
    const hairPurple = gargoylePalette[4]

    // 앞팔(구부린 팔) 뒤 몸통·허리·골반 채움 (body=6 < armFront=8)
    fillCovered(layers, owner, w, 'body', 42, 39, 50, 50, cloth, new Set(['armFront']))
    fillCovered(layers, owner, w, 'body', 40, 42, 46, 48, skinShade, new Set(['armFront']))
    // 먼 팔(뻗은 할퀴기 팔) 어깨 뿌리를 머리·가슴 뒤로 연장 (armBack=3 < body=6, head=7)
    continueRight(layers, owner, w, h, 'armBack', 23, 27, 50, 56, new Set(['head', 'body']))
    fillCovered(layers, owner, w, 'armBack', 21, 50, 26, 54, skin, new Set(['head', 'body']))
    // 다리 골반 뿌리를 몸통·허리 안쪽으로 연장 (legs=4 < body=6, armFront=8)
    continueLeft(layers, owner, w, h, 'legs', 52, 47, 42, 51, new Set(['body', 'armFront']))
    // 꼬리 뿌리를 등·다리 안쪽으로 연장 (tail=1 < legs=4, hairBack=5, body=6)
    continueLeft(layers, owner, w, h, 'tail', 51, 47, 34, 39, new Set(['hairBack', 'body', 'legs']))
    // 날개 뿌리 연장 (wingBack=0, wingFront=2 < hairBack=5, body=6, head=7)
    fillCovered(layers, owner, w, 'wingBack', 29, 15, 36, 28, wingDeep, new Set(['head']))
    fillCovered(layers, owner, w, 'wingBack', 34, 27, 40, 32, wingDeep, new Set(['hairBack', 'head', 'wingFront']))
    fillCovered(layers, owner, w, 'wingFront', 38, 25, 44, 30, wingDeep, new Set(['hairBack', 'body']))
    // 뒷머리 뿌리 연장 (hairBack=5 < head=7)
    continueLeft(layers, owner, w, h, 'hairBack', 35, 31, 28, 39, new Set(['head']))
    fillCovered(layers, owner, w, 'hairBack', 32, 31, 35, 38, hairPurple, new Set(['head']))
  },
  extendHidden: { depth: 3, outline, partDepth: { armBack: 2, legs: 2, armFront: 0 }, keepColors: accents },
  protectOutlineEdges: true,
  pad: { left: 12, right: 12, top: 10, bottom: 10 },
  windupFrames: 0,
  scale: 0.75,
  animations: [{ name: 'idle', label: 'attack-a-key', frameMs: 80, poses: [{ parts: {} }] }],
})

// ── 3. 보조 키포즈 합성 헬퍼 ─────────────────────────────────────────────────────────────
type Paint = (x: number, y: number, color: string) => void

function paintRigOn(paint: Paint, subRig: Rig<GargoylePart>, parts: Pose<GargoylePart>['parts'], ox: number, oy: number) {
  const px = subRig.render({ parts })
  const { frameW: kw, frameH: kh } = subRig
  const { left, top } = subRig.def.pad
  for (let y = 0; y < kh; y++) {
    for (let x = 0; x < kw; x++) {
      const c = px[y * kw + x]
      if (c) paint(x - left + ox, y - top + oy, c)
    }
  }
}

function keyFrame(subRig: Rig<GargoylePart>, parts: Pose<GargoylePart>['parts'], ox: number, oy: number): Pose<GargoylePart> {
  const hide = Object.fromEntries(ALL_PARTS.map((p) => [p, () => {}])) as NonNullable<Pose<GargoylePart>['customParts']>
  return {
    parts: {},
    customParts: { ...hide, wingBack: (p) => paintRigOn(p, subRig, parts, ox, oy) },
  }
}

const body = (dy: number, extra: Pose<GargoylePart>['parts'] = {}, dx = 0) => together(ALL_PARTS, dy, extra, dx)

// 공통 대기(6F) — F0 = 기준 원화 0-diff
const idlePoses: Pose<GargoylePart>[] = [
  { parts: {} },
  { parts: body(-1, { wingFront: { rot: 9 }, wingBack: { rot: 6 }, tail: { rot: -4 }, hairBack: { rot: -2 }, armBack: { rot: 4 }, armFront: { rot: 2 }, legs: { rot: 2 } }) },
  { parts: body(-2, { wingFront: { rot: 16 }, wingBack: { rot: 12 }, tail: { rot: -7 }, hairBack: { rot: -4 }, armBack: { rot: 6 }, armFront: { rot: 4 }, legs: { rot: 4 } }) },
  { parts: body(-1, { wingFront: { rot: 4 }, wingBack: { rot: 3 }, tail: { rot: -2 }, hairBack: { rot: -1 }, armBack: { rot: 2 }, armFront: { rot: 1 }, legs: { rot: 1 } }) },
  { parts: body(1, { wingFront: { rot: -14 }, wingBack: { rot: -10 }, tail: { rot: 5 }, hairBack: { rot: 3 }, armBack: { rot: -4 }, armFront: { rot: -3 }, legs: { rot: -3 } }) },
  { parts: body(1, { wingFront: { rot: -7 }, wingBack: { rot: -5 }, tail: { rot: 3 }, hairBack: { rot: 2 }, armBack: { rot: -2 }, armFront: { rot: -1 }, legs: { rot: -1 } }) },
]

// 공통 비행/전진(6F) — 역동적인 날갯짓 + 꼬리·머리카락 웨이브
const walkPoses: Pose<GargoylePart>[] = [
  { parts: body(-2, { wingFront: { rot: 21 }, wingBack: { rot: 15 }, tail: { rot: -5 }, hairBack: { rot: -4 }, armBack: { rot: 8 }, armFront: { rot: 7 }, legs: { rot: 5 } }) },
  { parts: body(-3, { wingFront: { rot: 8 }, wingBack: { rot: 5 }, tail: { rot: -2 }, hairBack: { rot: -2 }, armBack: { rot: 5 }, armFront: { rot: 4 }, legs: { rot: 3 } }) },
  { parts: body(-1, { wingFront: { rot: -12 }, wingBack: { rot: -9 }, tail: { rot: 3 }, hairBack: { rot: 2 }, armBack: { rot: -2 }, armFront: { rot: -3 }, legs: { rot: -2 } }) },
  { parts: body(1, { wingFront: { rot: -22 }, wingBack: { rot: -17 }, tail: { rot: 6 }, hairBack: { rot: 4 }, armBack: { rot: -7 }, armFront: { rot: -8 }, legs: { rot: -5 } }) },
  { parts: body(1, { wingFront: { rot: -8 }, wingBack: { rot: -5 }, tail: { rot: 3 }, hairBack: { rot: 2 }, armBack: { rot: -4 }, armFront: { rot: -4 }, legs: { rot: -2 } }) },
  { parts: body(-1, { wingFront: { rot: 11 }, wingBack: { rot: 8 }, tail: { rot: -3 }, hairBack: { rot: -2 }, armBack: { rot: 4 }, armFront: { rot: 3 }, legs: { rot: 2 } }) },
]

// ── 4. A안 공격 (8F: 준비 3F + 급강하 타격·복귀 5F) ─────────────────────────────────────
const attackAPoses: Pose<GargoylePart>[] = [
  // W0: 날개를 펴며 위로 솟구치기 시작 (양팔을 뒤·위로 감아올림)
  { parts: body(-2, { wingFront: { rot: 14 }, wingBack: { rot: 11 }, tail: { rot: -5 }, hairBack: { rot: -3 }, armBack: { rot: -16 }, armFront: { rot: -22 }, legs: { rot: 6 } }, 2) },
  // W1: 고공으로 떠오르며 상체를 뒤로 젖히고 할퀴기 팔을 크게 젖힘
  { parts: body(-5, { wingFront: { rot: 25 }, wingBack: { rot: 20 }, tail: { rot: -9 }, hairBack: { rot: -6 }, armBack: { rot: -34, dy: -1 }, armFront: { rot: -52, dy: -1 }, legs: { rot: 11 } }, 4) },
  // W2: 급강하 직전 정점 (날개 활짝·몸 뒤로 감아올림)
  { parts: body(-8, { wingFront: { rot: 32 }, wingBack: { rot: 26 }, tail: { rot: -12 }, hairBack: { rot: -8 }, armBack: { rot: -48, dy: -2 }, armFront: { rot: -74, dy: -2 }, legs: { rot: 15 } }, 5) },
  // S0: 급강하 진입 (A안 키포즈 진입 — 대각선 아래로 파고듦)
  keyFrame(gargoyleAttackARig, {
    wingBack: { rot: 10 }, wingFront: { rot: 12 }, tail: { rot: 6 }, hairBack: { rot: 5 },
    armBack: { rot: 16 }, armFront: { rot: -12 }, legs: { rot: 6 },
  }, -3, 10),
  // S1: 급강하 타격 정점 (발톱 최대 신장, 날개·꼬리 역동)
  keyFrame(gargoyleAttackARig, {
    armBack: { rot: -3 },
  }, -11, 23),
  // S2: 팔로스루 (최대 하강 여운 — 손끝이 아래·앞으로 훑고 지나감)
  keyFrame(gargoyleAttackARig, {
    wingBack: { rot: -10 }, wingFront: { rot: -12 }, tail: { rot: -6 }, hairBack: { rot: -5 },
    armBack: { rot: -16, dy: 1 }, armFront: { rot: 10 }, legs: { rot: -5 },
  }, -12, 25),
  // S3: 강한 하향 날갯짓으로 급상승 복귀
  { parts: body(10, { wingFront: { rot: -26 }, wingBack: { rot: -22 }, tail: { rot: 10 }, hairBack: { rot: 7 }, armBack: { rot: -18 }, armFront: { rot: -16 }, legs: { rot: -8 } }, -3) },
  // S4: 고공 호버 안착
  { parts: body(3, { wingFront: { rot: -10 }, wingBack: { rot: -8 }, tail: { rot: 4 }, hairBack: { rot: 3 }, armBack: { rot: -6 }, armFront: { rot: -6 }, legs: { rot: -3 } }, -1) },
]

export const gargoyleRigA = new Rig<GargoylePart>({
  name: 'gargoyle-a',
  label: '가고일 A안 (급강하 내려찍기)',
  palette: gargoylePalette,
  rows: gargoyleRows,
  order: ALL_PARTS,
  labels: PART_LABELS,
  pivots: gargoyleBaseRig.def.pivots,
  classify: baseClassify,
  fill: gargoyleBaseRig.def.fill,
  extendHidden: gargoyleBaseRig.def.extendHidden,
  protectOutlineEdges: true,
  pad: PAD,
  windupFrames: 3,
  scale: 0.9375, // 2026-12-21: 0.75에서 1.25배
  animations: [
    { name: 'idle', label: '대기 (6F)', frameMs: 120, poses: idlePoses },
    { name: 'walk', label: '비행 (6F)', frameMs: 100, poses: walkPoses },
    {
      name: 'attack',
      label: '공격 A안 · 급강하 (8F)',
      frameMs: 80,
      poses: attackAPoses,
    },
  ],
})

export function buildGargoyleRigSheet(rig: Rig<GargoylePart>): Sheet {
  const sheet = rig.buildSheet()
  sheet.anims.frameMs = 120
  sheet.anims.walkMs = 100
  sheet.anims.attackMs = 80
  return sheet
}
