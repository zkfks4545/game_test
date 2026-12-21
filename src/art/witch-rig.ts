// 마녀(Witch) 리그: 원본 Idle 시안(78x106) + 측면 보행 키포즈(81x106) + 물약 투척 키포즈(100x104)
// 뱀파이어와 동일하게 각 키포즈를 독립 Rig 인스턴스(extendHidden + preserveOutline + 관절 fill)로 구성해
// 파츠 경계 균열 없이 idle(6F) · walk(8F · 75ms) · attack(8F · 95ms)을 굽는다.
import { witchPalette, witchRows } from './witch-source.ts'
import { witchWalkRows } from './witch-walk-source.ts'
import { witchAttackRows } from './witch-attack-source.ts'
import { Rig, together } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

export type WitchPart =
  | 'hairBack'
  | 'legBack'
  | 'legFront'
  | 'body'
  | 'armBack'
  | 'head'
  | 'hat'
  | 'armFront'
  | 'potion'
  | 'fx'

type Paint = (x: number, y: number, color: string) => void

const upperParts: WitchPart[] = ['hairBack', 'body', 'armBack', 'head', 'hat', 'armFront', 'potion']
const upper = (dy: number, extra: Pose<WitchPart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

const outline = witchPalette[0]
const indigoDeep = witchPalette[1]
const indigoMid = witchPalette[2]
const hairMid = witchPalette[8]
const hairShade = witchPalette[9]
const skinLight = witchPalette[11]
const skinMid = witchPalette[12]
const skinShade = witchPalette[13]
const emeraldBright = witchPalette[23]
const emeraldMid = witchPalette[24]
const emeraldDark = witchPalette[25]
const emeraldSpec = witchPalette[26]

const hairChars = new Set(['h', 'i', 'j', 'k', 'w'])
const skirtChars = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
const skinChars = new Set(['l', 'm', 'n', 'r', 's', 't'])

const hatBodyChars = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g'])
const hatBandChars = new Set(['o', 'p', 'r', 's', 't', 'B', 'C', 'D'])

function isHatPixelIn(rows: string[], x: number, y: number, brimLimits: number[], rightBrimX: number, rightBrimY: number): boolean {
  const ch = rows[y]?.[x] ?? '.'
  if (ch === '.') return false
  if (y < brimLimits.length / 2) {
    const minHairX = brimLimits[y * 2]
    const maxHairX = brimLimits[y * 2 + 1]
    if (x < minHairX || x > maxHairX) return true
  }
  if (y >= 24 && y <= rightBrimY && x >= rightBrimX && (hatBodyChars.has(ch) || hatBandChars.has(ch))) return true
  return false
}
const FULL_HAT_ROW = [999, -1]

/** 보조 Rig 인스턴스의 렌더 결과를 메인 캔버스 좌표(ox, oy)에 전사한다 (뱀파이어 paintRigOn 방식). */
function paintRigOn<K extends string>(
  paint: Paint,
  rig: Rig<K>,
  pose: Pose<K>,
  ox: number,
  oy: number,
) {
  const px = rig.render(pose)
  const { frameW, frameH, def } = rig
  for (let y = 0; y < frameH; y++) {
    for (let x = 0; x < frameW; x++) {
      const c = px[y * frameW + x]
      if (c) paint(x - def.pad.left + ox, y - def.pad.top + oy, c)
    }
  }
}

// ── 1. 측면 보행 키포즈 Rig (69x106 · 팔을 허리 옆으로 자연스럽게 내린 포즈) ───────────────
type WalkKeyPart = 'hairBack' | 'armBack' | 'legBack' | 'legFront' | 'body' | 'head' | 'hat' | 'armFront'
const walkKeyDef: RigDef<WalkKeyPart> = {
  name: 'witch-walk-key',
  label: '마녀 측면 보행 키포즈',
  palette: witchPalette,
  rows: witchWalkRows,
  order: ['hairBack', 'armBack', 'legBack', 'legFront', 'body', 'head', 'hat', 'armFront'],
  labels: {
    hairBack: '뒷머리', armBack: '오른팔', legBack: '뒷다리', legFront: '앞다리',
    body: '몸통', head: '머리', hat: '모자', armFront: '앞팔·물약',
  },
  pivots: {
    hairBack: [46, 36], armBack: [45, 48], legBack: [41, 80], legFront: [27, 80],
    body: [34, 58], head: [32, 33], hat: [34, 24], armFront: [23, 48],
  },
  classify(x, y) {
    const ch = witchWalkRows[y]?.[x] ?? '.'
    // 앞팔+물약: 손/물약 + 전완 + 상완 + 왼쪽 어깨캡(x<=25, y=46..61)까지 포함 (머리카락·벨트 물약 제외)
    if (x <= 15 && y >= 48 && y <= 74) return 'armFront'
    if (x >= 16 && x <= 25 && y >= 46 && y <= 61) {
      if (y <= 53 && hairChars.has(ch)) return 'head'
      return 'armFront'
    }
    if (isHatPixelIn(witchWalkRows, x, y, [
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      26, 30, 23, 34, 21, 38, 19, 41, 18, 43,
    ], 44, 30)) return 'hat'
    if (y >= 79) return x <= 34 ? 'legFront' : 'legBack'
    // 뒷팔: 오른쪽 어깨캡(y=45..55, x=42..50) + 상완 + 팔토시 + 손까지 전체 포함
    if (y >= 45 && y <= 55 && x >= 42 && x <= 50) {
      if (hairChars.has(ch)) return 'hairBack'
      return 'armBack'
    }
    if (y >= 56 && y <= 71 && x >= 45 && x <= 57) {
      if (hairChars.has(ch)) return 'hairBack'
      if (y >= 67 && x <= 50 && skirtChars.has(ch)) return 'body'
      return 'armBack'
    }
    if (x >= 46 && y >= 28 && y <= 62) return 'hairBack'
    if (y <= 45) return 'head'
    return 'body'
  },
  fill(layers, owner, w) {
    for (let y = 75; y <= 78; y++) {
      for (let x = 22; x <= 27; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legFront[i]) layers.legFront[i] = skinMid
      }
      for (let x = 36; x <= 42; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legBack[i]) layers.legBack[i] = skinShade
      }
    }
    for (let y = 20; y <= 25; y++) {
      for (let x = 22; x <= 43; x++) {
        const i = y * w + x
        if (owner[i] === 'hat' && !layers.head[i]) layers.head[i] = hairMid
      }
    }
    for (let y = 46; y <= 61; y++) {
      for (let x = 21; x <= 25; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' && !layers.body[i]) layers.body[i] = indigoMid
      }
    }
    for (let y = 46; y <= 64; y++) {
      for (let x = 42; x <= 55; x++) {
        const i = y * w + x
        if (owner[i] === 'armBack' && !layers.body[i] && x <= 46) layers.body[i] = indigoDeep
        if (owner[i] === 'armBack' && !layers.hairBack[i] && x >= 47) layers.hairBack[i] = hairShade
      }
    }
  },
  extendHidden: { depth: 4, outline },
  preserveOutline: true,
  pad: { left: 18, right: 18, top: 10, bottom: 6 },
  windupFrames: 0,
  scale: 0.56,
  animations: [{ name: 'idle', label: 'walk-key', frameMs: 95, poses: [{ parts: {} }] }],
}
export const walkKeyRig = new Rig(walkKeyDef)

// ── 2. 물약 투척 공격 키포즈 Rig (103x104) ───────────────────────────────────────────────
type AttackKeyPart = 'hairBack' | 'armBack' | 'legBack' | 'legFront' | 'body' | 'head' | 'hat' | 'armFront' | 'potion'
const attackKeyDef: RigDef<AttackKeyPart> = {
  name: 'witch-attack-key',
  label: '마녀 물약 투척 키포즈',
  palette: witchPalette,
  rows: witchAttackRows,
  order: ['hairBack', 'armBack', 'legBack', 'legFront', 'body', 'head', 'hat', 'armFront', 'potion'],
  labels: {
    hairBack: '뒷머리', armBack: '뒷팔', legBack: '뒷다리', legFront: '앞다리',
    body: '몸통', head: '머리', hat: '모자', armFront: '투척팔', potion: '독물약',
  },
  pivots: {
    hairBack: [65, 34], armBack: [65, 44], legBack: [74, 80], legFront: [42, 79],
    body: [52, 56], head: [49, 31], hat: [52, 21], armFront: [43, 43], potion: [9, 32],
  },
  classify(x, y) {
    const ch = witchAttackRows[y]?.[x] ?? '.'
    if (x <= 16 && y >= 22 && y <= 43) return 'potion'
    // 투척팔: 손 + 전완 + 상완 + 왼쪽 어깨캡(x<=45, y=40..48)까지 전체 포함
    if (x <= 33 && y >= 27 && y <= 48) return 'armFront'
    if (x <= 45 && y >= 40 && y <= 48) {
      if (y <= 41 && hairChars.has(ch)) return 'head'
      return 'armFront'
    }
    if (y <= 18) return 'hat'
    if (isHatPixelIn(witchAttackRows, x, y, [
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      41, 49, 39, 53, 37, 57, 36, 60, 35, 62,
    ], 61, 29)) return 'hat'
    // 앞무릎(y>=71, x<=44)을 legFront에 포함, 뒤 치맛자락(x>=45)은 body 유지
    if (y >= 71 && y <= 77 && x >= 31 && x <= 44 && (skinChars.has(ch) || ch === 'a' || ch === 'f')) return 'legFront'
    if (y >= 78 && x <= 45) return 'legFront'
    if (y >= 78 && x >= 70) return 'legBack'
    // 뒷팔: 오른쪽 어깨캡(y=40..49, x=62..71) + 상완 + 주먹까지 전체 포함
    if (y >= 40 && y <= 63 && x >= 62 && x <= 84) {
      if (hairChars.has(ch)) return 'hairBack'
      return 'armBack'
    }
    if (x >= 63 && y >= 28 && y <= 58) return 'hairBack'
    if (y <= 42) return 'head'
    return 'body'
  },
  fill(layers, owner, w) {
    for (let y = 70; y <= 75; y++) {
      for (let x = 35; x <= 42; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legFront[i]) layers.legFront[i] = skinMid
      }
    }
    for (let y = 74; y <= 77; y++) {
      for (let x = 69; x <= 76; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legBack[i]) layers.legBack[i] = skinShade
      }
    }
    for (let y = 39; y <= 48; y++) {
      for (let x = 40; x <= 45; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' && !layers.body[i]) layers.body[i] = indigoMid
      }
    }
    for (let y = 40; y <= 60; y++) {
      for (let x = 62; x <= 76; x++) {
        const i = y * w + x
        if (owner[i] === 'armBack' && !layers.body[i] && x <= 66) layers.body[i] = indigoDeep
        if (owner[i] === 'armBack' && !layers.hairBack[i] && x >= 67) layers.hairBack[i] = hairShade
      }
    }
  },
  pad: { left: 16, right: 16, top: 10, bottom: 6 },
  windupFrames: 0,
  scale: 0.56,
  animations: [{ name: 'idle', label: 'attack-key', frameMs: 95, poses: [{ parts: {} }] }],
}
export const attackKeyRig = new Rig(attackKeyDef)

const EMPTY_BODY: Pose<WitchPart>['parts'] = {}
const HIDE_CHAR: Pose<WitchPart>['customParts'] = {
  hairBack: () => {},
  legBack: () => {},
  legFront: () => {},
  body: () => {},
  armBack: () => {},
  head: () => {},
  hat: () => {},
  armFront: () => {},
  potion: () => {},
}

function walkPoses(): Pose<WitchPart>[] {
  const steps: {
    dy: number
    leanX: number
    bodyScale: [number, number]
    lf: { dx: number; dy: number; rot: number }
    lb: { dx: number; dy: number; rot: number }
    ab: { dx: number; dy: number; rot: number }
    af: { dx: number; dy: number; rot: number }
    hairRot: number
  }[] = [
    // F1 [Contact L]: 왼발 전진 착지 · 오른발 뒤 추진 (키포즈 원형)
    { dy: 0, leanX: 0, bodyScale: [1, 1], lf: { dx: 0, dy: 0, rot: 0 }, lb: { dx: 0, dy: 0, rot: 0 }, ab: { dx: 0, dy: 0, rot: 0 }, af: { dx: 0, dy: 0, rot: 0 }, hairRot: 1 },
    // F2 [Down L]: 체중 실림 스쿼시 (+2px 하강)
    { dy: 2, leanX: 1, bodyScale: [1.03, 0.96], lf: { dx: 2, dy: -1, rot: -14 }, lb: { dx: -2, dy: -2, rot: 14 }, ab: { dx: -1, dy: 1, rot: 8 }, af: { dx: 1, dy: 1, rot: -3 }, hairRot: 2 },
    // F3 [Passing L]: 중앙 교차 통과 (-2px 상승)
    { dy: -2, leanX: 0, bodyScale: [0.98, 1.02], lf: { dx: 5, dy: -3, rot: -26 }, lb: { dx: -5, dy: -4, rot: 24 }, ab: { dx: -2, dy: -1, rot: 15 }, af: { dx: 1, dy: -1, rot: -6 }, hairRot: 0 },
    // F4 [Reach R]: 오른발 앞으로 크게 뻗어 착지 직전 정점
    { dy: -1, leanX: -1, bodyScale: [1.02, 1], lf: { dx: 8, dy: -3, rot: -42 }, lb: { dx: -8, dy: -2, rot: 40 }, ab: { dx: -3, dy: -1, rot: 22 }, af: { dx: 2, dy: 0, rot: -8 }, hairRot: -1 },
    // F5 [Contact R]: 오른발 전진 착지 · 왼발 뒤 추진 (명확한 반대 스텝 보폭)
    { dy: 0, leanX: -1, bodyScale: [1.03, 1], lf: { dx: 10, dy: -3, rot: -48 }, lb: { dx: -10, dy: -2, rot: 46 }, ab: { dx: -3, dy: 0, rot: 24 }, af: { dx: 2, dy: 0, rot: -9 }, hairRot: -1 },
    // F6 [Down R]: 오른발 체중 실림 스쿼시 (+2px 하강)
    { dy: 2, leanX: 0, bodyScale: [1.03, 0.96], lf: { dx: 6, dy: -3, rot: -32 }, lb: { dx: -6, dy: -1, rot: 30 }, ab: { dx: -2, dy: 1, rot: 16 }, af: { dx: 1, dy: 1, rot: -6 }, hairRot: 0 },
    // F7 [Passing R]: 중앙 교차 통과 2 (-2px 상승)
    { dy: -2, leanX: 0, bodyScale: [0.98, 1.02], lf: { dx: 3, dy: -2, rot: -16 }, lb: { dx: -3, dy: -2, rot: 16 }, ab: { dx: -1, dy: -1, rot: 9 }, af: { dx: 0, dy: -1, rot: -3 }, hairRot: 2 },
    // F8 [Reach L]: 왼발 착지 직전 높은 스텝
    { dy: -1, leanX: 0, bodyScale: [1, 1], lf: { dx: 1, dy: -1, rot: -6 }, lb: { dx: -1, dy: -1, rot: 6 }, ab: { dx: 0, dy: 0, rot: 4 }, af: { dx: 0, dy: 0, rot: -1 }, hairRot: 1 },
  ]

  return steps.map((s) => ({
    parts: EMPTY_BODY,
    customParts: {
      ...HIDE_CHAR,
      body: (p) => paintRigOn(p, walkKeyRig, {
        parts: {
          body: { dy: s.dy, dx: s.leanX, sx: s.bodyScale[0], sy: s.bodyScale[1] },
          head: { dy: s.dy, dx: s.leanX },
          hat: { dy: s.dy, dx: s.leanX },
          hairBack: { dy: s.dy, dx: s.leanX, rot: s.hairRot },
          armFront: { dx: s.leanX + s.af.dx, dy: s.af.dy, rot: s.af.rot },
          armBack: { dx: s.leanX + s.ab.dx, dy: s.ab.dy, rot: s.ab.rot },
          legFront: { dx: s.lf.dx, dy: s.lf.dy, rot: s.lf.rot },
          legBack: { dx: s.lb.dx, dy: s.lb.dy, rot: s.lb.rot },
        },
      }, -1, 0),
    },
  }))
}

function paintAlchemyAura(p: Paint, x: number, y: number, phase: 'charge1' | 'charge2' | 'release' | 'arc' | 'splash') {
  const dot = (px: number, py: number, c: string) => p(Math.round(px), Math.round(py), c)
  if (phase === 'charge1') {
    dot(x - 6, y - 5, emeraldMid)
    dot(x + 6, y + 4, emeraldBright)
    dot(x - 2, y + 7, emeraldSpec)
  } else if (phase === 'charge2') {
    for (let a = 0; a < 6; a++) {
      const ang = (a / 6) * Math.PI * 2 + 0.4
      dot(x + Math.cos(ang) * 9, y + Math.sin(ang) * 9, a % 2 ? emeraldBright : emeraldSpec)
      dot(x + Math.cos(ang + 0.3) * 11, y + Math.sin(ang + 0.3) * 11, emeraldMid)
    }
  } else if (phase === 'release') {
    for (let i = 0; i < 8; i++) {
      const tx = x + i * 2.2
      const ty = y + i * 1.5
      dot(tx, ty, i < 3 ? emeraldSpec : i < 6 ? emeraldBright : emeraldMid)
      if (i % 2 === 0) dot(tx + 1, ty - 2, emeraldDark)
    }
    dot(x - 3, y - 3, emeraldSpec)
  } else if (phase === 'arc') {
    for (let i = 0; i < 10; i++) {
      const tx = x + i * 2.5
      const ty = y + Math.round(Math.sin(i * 0.45) * 2) + i * 1.1
      dot(tx, ty, i < 4 ? emeraldBright : emeraldMid)
      if (i % 3 === 0) dot(tx, ty + 2, emeraldDark)
    }
  } else if (phase === 'splash') {
    for (let r = -6; r <= 6; r += 3) {
      dot(x - 8 + r, y + 4 + (r % 2), emeraldMid)
      dot(x - 8 + r * 0.7, y + 1 - Math.abs(r) * 0.4, emeraldBright)
    }
    dot(x - 8, y - 2, emeraldSpec)
    dot(x - 12, y + 2, emeraldDark)
    dot(x - 4, y + 3, emeraldDark)
  }
}

export const witchDef: RigDef<WitchPart> = {
  name: 'witch',
  label: '마녀 (원거리 · 독물약 광역)',
  palette: witchPalette,
  rows: witchRows,
  order: ['hairBack', 'legBack', 'legFront', 'body', 'armBack', 'head', 'hat', 'armFront', 'potion', 'fx'],
  labels: {
    hairBack: '뒷머리',
    legBack: '오른쪽 다리',
    legFront: '왼쪽 다리',
    body: '원피스 · 벨트 물약',
    armBack: '오른팔 (허리)',
    head: '얼굴 · 앞머리',
    hat: '마녀 모자',
    armFront: '왼팔 (투척 팔)',
    potion: '에메랄드 독물약',
    fx: '연금술 궤적 · 독안개 FX',
  },
  pivots: {
    hairBack: [54, 36],
    legBack: [45, 78],
    legFront: [33, 78],
    body: [40, 58],
    armBack: [50, 48],
    head: [38, 33],
    hat: [40, 24],
    armFront: [29, 48],
    potion: [10, 33],
    fx: [10, 33],
  },
  classify(x, y) {
    const ch = witchRows[y]?.[x] ?? '.'
    if ((y >= 19 && y <= 39 && x <= 19) || (y === 40 && x <= 11)) return 'potion'
    // 앞팔: 손 + 팔토시 + 상완 + 왼쪽 어깨캡(x<=32, y=45..57)까지 포함
    if (y >= 40 && y <= 57 && x <= 32) {
      if (x >= 22 && y <= 50 && hairChars.has(ch)) return 'head'
      if (x === 32 && y <= 46) return 'head'
      return 'armFront'
    }
    if (isHatPixelIn(witchRows, x, y, [
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW, ...FULL_HAT_ROW,
      30, 32, 27, 36, 25, 39, 23, 42, 21, 44, 20, 45, 19, 46,
    ], 47, 32)) return 'hat'
    if (y >= 79) return x <= 40 ? 'legFront' : 'legBack'
    // 뒷팔: 오른쪽 어깨캡(y=45..56, x=47..58) + 상완 + 손까지 전체 포함
    if (y >= 45 && y <= 63 && x >= 47 && x <= 60) {
      if (hairChars.has(ch)) return 'hairBack'
      return 'armBack'
    }
    if (y >= 32 && y <= 66 && x >= 52) return 'hairBack'
    if (y >= 33 && y <= 46 && x >= 48) return 'hairBack'
    if (y <= 44) return 'head'
    if (y === 45 && x >= 32 && x <= 44) return 'head'
    return 'body'
  },
  fill(layers, owner, w) {
    for (let y = 74; y <= 78; y++) {
      for (let x = 30; x <= 36; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legFront[i]) {
          layers.legFront[i] = x <= 32 ? skinLight : skinMid
        }
      }
      for (let x = 44; x <= 50; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legBack[i]) {
          layers.legBack[i] = x <= 46 ? skinMid : skinShade
        }
      }
    }
    for (let y = 19; y <= 25; y++) {
      for (let x = 26; x <= 47; x++) {
        const i = y * w + x
        if (owner[i] === 'hat' && !layers.head[i]) {
          layers.head[i] = x <= 36 ? hairMid : hairShade
        }
      }
    }
    for (let y = 46; y <= 57; y++) {
      for (let x = 25; x <= 32; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' && !layers.body[i]) layers.body[i] = indigoMid
      }
      for (let x = 49; x <= 57; x++) {
        const i = y * w + x
        if (owner[i] === 'armBack' && !layers.body[i]) layers.body[i] = indigoDeep
      }
    }
    for (let y = 46; y <= 60; y++) {
      for (let x = 52; x <= 60; x++) {
        const i = y * w + x
        if (owner[i] === 'armBack' && !layers.hairBack[i]) layers.hairBack[i] = hairShade
      }
    }
  },
  preserveOutline: false,
  pad: { left: 26, right: 18, top: 10, bottom: 4 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 78, kneeRow: 89, footRow: 103, hipFollow: 0.55 },
  glow: { part: 'potion', colors: [emeraldDark, emeraldMid, emeraldBright, emeraldSpec], center: [10, 33] },
  muzzle: { part: 'armFront', point: [-5, 22], attackFrame: 4 },
  windupFrames: 3,
  scale: 0.86, // 2026-12-21: 0.56 → 0.7 → 0.86 (서큐버스보다 크고 마왕보다 작게)
  animations: [
    {
      name: 'idle',
      label: '대기 (Idle · 6F)',
      frameMs: 185,
      poses: [
        { parts: upper(0) },
        { glow: 0.2, parts: upper(0, { potion: { dy: -1 }, hairBack: { rot: 1 }, hat: { rot: -1 } }) },
        { glow: 0.45, parts: upper(1, { head: { dy: 1 }, hat: { dy: 1, rot: -1 }, hairBack: { dy: 1, rot: 2 }, armFront: { dy: 1, rot: -2 }, potion: { dy: 0 } }) },
        { glow: 0.55, parts: upper(1, { head: { dy: 1 }, hat: { dy: 1, rot: 0 }, hairBack: { dy: 1, rot: 3 }, armFront: { dy: 1, rot: -3 }, potion: { dy: -1 } }) },
        { glow: 0.3, parts: upper(1, { head: { dy: 1 }, hat: { dy: 1, rot: 1 }, hairBack: { dy: 1, rot: 1 }, armFront: { dy: 1, rot: -1 }, potion: { dy: 0 } }) },
        { glow: 0.1, parts: upper(0, { hat: { rot: 1 }, hairBack: { rot: 0 }, potion: { dy: 0 } }) },
      ],
    },
    {
      name: 'walk',
      label: '걷기 (측면 보행 키포즈 · 8F)',
      frameMs: 95,
      poses: walkPoses(),
    },
    {
      name: 'attack',
      label: '공격 (물약 투척 키포즈 · 8F)',
      frameMs: 95,
      poses: [
        // F0: Idle → 와인드업 시작 (화면 왼쪽 왼팔을 어깨 높이로 당겨 올림)
        {
          glow: 0.35,
          stride: { front: { foot: -2, lift: 0 }, back: { foot: 2, lift: 0 } },
          parts: upper(0, { armFront: { rot: 10, dx: 2, dy: -2 }, potion: { dx: 2, dy: -4, rot: 8 } }, 1),
        },
        // F1: 풀 와인드업 (에메랄드 충전)
        {
          glow: 0.7,
          stride: { front: { foot: -3, lift: 0 }, back: { foot: 4, lift: 0 } },
          parts: upper(1, { armFront: { rot: 22, dx: 4, dy: -4 }, potion: { dx: 5, dy: -8, rot: 14 } }, 2),
        },
        // F2: 와인드업 피크
        {
          glow: 1.0,
          stride: { front: { foot: -4, lift: 1 }, back: { foot: 5, lift: 0 } },
          parts: upper(1, { armFront: { rot: 28, dx: 5, dy: -5 }, potion: { dx: 7, dy: -10, rot: 18 } }, 3),
        },
        // F3: 투척 키포즈 전환 (무회전 정수 이동 — 균열 0%)
        {
          glow: 0.85,
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, attackKeyRig, {
              parts: {
                armFront: { dx: 2, dy: -1 },
                potion: { dx: 7, dy: 2 },
              },
            }, -12, 2),
          },
        },
        // F4: 투척 키포즈 정점 (릴리즈 — 물약 투사체 발사 프레임)
        {
          glow: 0.6,
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, attackKeyRig, { parts: {} }, -15, 2),
          },
        },
        // F5: 팔로우스루 (무회전 정수 이동 — 균열 0%)
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, attackKeyRig, {
              parts: {
                potion: { sx: 0, sy: 0 },
                armFront: { dx: -1, dy: 2 },
              },
            }, -16, 2),
          },
        },
        // F6: 자세 회복 (새 물약을 꺼내며 Idle로 복귀)
        {
          stride: { front: { foot: 1, lift: 0 }, back: { foot: -1, lift: 0 } },
          parts: upper(0, { body: { rot: -3 }, hat: { rot: -2 }, armFront: { rot: -10, dx: -2, dy: 1 }, potion: { sx: 0.55, sy: 0.55, dy: 4 } }, -1),
        },
        // F7: 기본 자세 복귀
        {
          glow: 0.15,
          parts: upper(0, { armFront: { rot: -2 } }),
        },
      ],
    },
  ],
}

export const witchRig = new Rig(witchDef)

/** 분리된 마녀 독물약 투척 FX 레이어 (8F · 충전 스파클 + 투척 궤적 + 착탄 독안개 프리뷰) */
export const witchAttackFxPoses: Pose<WitchPart>[] = [
  { parts: EMPTY_BODY, customParts: { ...HIDE_CHAR, fx: (p) => paintAlchemyAura(p, 19, 25, 'charge1') } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_CHAR, fx: (p) => paintAlchemyAura(p, 28, 19, 'charge2') } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_CHAR, fx: (p) => paintAlchemyAura(p, 33, 16, 'charge2') } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_CHAR, fx: (p) => paintAlchemyAura(p, 10, 26, 'release') } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_CHAR, fx: (p) => paintAlchemyAura(p, -2, 18, 'arc') } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_CHAR, fx: (p) => paintAlchemyAura(p, -6, 20, 'splash') } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_CHAR } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_CHAR } },
]
