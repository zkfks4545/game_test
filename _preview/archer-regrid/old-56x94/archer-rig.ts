// 궁수(Archer) 리그:
// - 대기/걷기: 56x94 시안을 9개 파츠로 픽셀 단위 분할 (Idle 6F · Walk 6F)
// - 공격: 83x90 사격 키포즈를 10개 파츠로 분할해 6F 시위 당김~화살 발사 애니메이션 구성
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
const cloakMid = archerPalette[6]
const cloakDark = archerPalette[7]
const bowMid = archerPalette[19]
const bowDark = archerPalette[20]
const thighDark = archerPalette[21]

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
    cape: [56, 62],
    quiver: [72, 46],
    ponytail: [64, 18],
    legBack: [65, 70],
    legFront: [33, 70],
    body: [46, 52],
    head: [44, 24],
    bowArm: [20, 36],
    drawArm: [54, 37],
    arrow: [24, 36],
  },
  classify(x, y) {
    return ATTACK_PART_BY_CODE[archerAttackPartRows[y]?.[x] ?? 'B'] ?? 'body'
  },
  fill(layers, owner, w) {
    // 1) 화살·당기는 팔·턱 아래 목 뒤쪽을 채워 시위 당김/발사 시 빈틈 방지 (body가 drawArm·arrow보다 먼저 그려지므로 원형 F4에는 영향 없음)
    for (let y = 31; y <= 45; y++) {
      for (let x = 13; x <= 18; x++) {
        const i = y * w + x
        if (owner[i] === 'arrow' && !layers.bowArm[i] && y >= 34 && y <= 38) layers.bowArm[i] = bowMid
      }
      for (let x = 34; x <= 63; x++) {
        const i = y * w + x
        if ((owner[i] === 'arrow' || owner[i] === 'drawArm') && !layers.body[i]) {
          if (y <= 34 && x >= 39 && x <= 48) layers.body[i] = archerPalette[17] // 턱 아래 목 피부
          else if (x <= 60) layers.body[i] = y <= 39 ? cloakMid : cloakDark // 망토·상의
        }
      }
    }
    // 2) 다리 위쪽 연장
    for (let y = 63; y <= 70; y++) {
      for (let x = 28; x <= 38; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legFront[i]) layers.legFront[i] = thighDark
      }
      for (let x = 58; x <= 68; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legBack[i]) layers.legBack[i] = thighDark
      }
    }
  },
  preserveOutline: false,
  pad: { left: 10, right: 10, top: 8, bottom: 4 },
  windupFrames: 0,
  scale: 0.57,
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
//  1) 다리 양옆 외곽선(a·v)이 몸통에 붙어 있어 걸을 때 외곽선만 제자리에 남던 것 → 바로 옆 다리로 옮긴다 (y=59~74)
//  2) 치마 밑 허벅지 맨살(b·r) 중 몸통에 붙은 것 → 왼쪽은 앞다리, 오른쪽은 뒷다리로 옮긴다 (y=59~62)
const LEG_OUTLINE = new Set(['a', 'v'])
const LEG_SKIN = new Set(['b', 'r'])
function basePart(x: number, y: number): ArcherPart {
  return IDLE_PART_BY_CODE[archerPartRows[y]?.[x] ?? 'B'] ?? 'body'
}
function classifyIdle(x: number, y: number): ArcherPart {
  const part = basePart(x, y)
  if (part !== 'body' || y < 59 || y > 74) return part
  const dot = archerRows[y]?.[x]
  if (LEG_OUTLINE.has(dot)) {
    const right = basePart(x + 1, y)
    const left = basePart(x - 1, y)
    if (right === 'legFront' || right === 'legBack') return right
    if (left === 'legFront' || left === 'legBack') return left
  }
  if (y <= 62 && LEG_SKIN.has(dot) && x >= 17 && x <= 32) return x <= 25 ? 'legFront' : 'legBack'
  return part
}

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

// ── 2. 메인 궁수 Rig (56x94) ─────────────────────────────────────────────────────────────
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
    cape: [42, 56],
    quiver: [41, 38],
    ponytail: [42, 16],
    legBack: [33, 66],
    legFront: [20, 66],
    armBack: [34, 48],
    body: [29, 48],
    head: [26, 22],
    bowArm: [12, 46],
  },
  classify: classifyIdle,
  fill(layers, owner, w) {
    // 0) 두 다리 사이 안쪽(망토 안감이 보이는 y=59~69)을 망토로 밑칠: 걸을 때 다리가 벌어져도 빈 구멍이 보이지 않게 (망토는 다리보다 뒤에 그려짐)
    for (let y = 59; y <= 69; y++) {
      for (let x = 22; x <= 28; x++) {
        const i = y * w + x
        if ((owner[i] === 'legFront' || owner[i] === 'legBack' || owner[i] === 'body') && !layers.cape[i]) layers.cape[i] = thighDark
      }
    }
    // 1) 앞다리/뒷다리 맨살 허벅지 상단(y=58..61)을 치마 단 뒤쪽으로 자연스럽게 연장
    const skinShadow = archerPalette[18]
    for (let y = 58; y <= 61; y++) {
      for (let x = 18; x <= 23; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legFront[i]) layers.legFront[i] = skinShadow
      }
      for (let x = 28; x <= 33; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legBack[i]) layers.legBack[i] = skinShadow
      }
    }
    // 2) 활/앞팔 뒤쪽 몸통 경계 보완 (bowArm은 body보다 뒤에 그려짐)
    for (let y = 36; y <= 64; y++) {
      for (let x = 14; x <= 22; x++) {
        const i = y * w + x
        if (owner[i] === 'bowArm' && !layers.body[i]) layers.body[i] = y <= 46 ? cloakDark : bowDark
      }
    }
    // 3) 뒷다리·치마 뒤쪽 망토 채움 (cape가 legBack·body보다 먼저 그려지므로 다리는 항상 망토 앞에 마스킹되고, 이동 시 망토가 끊어지지 않음)
    for (let y = 54; y <= 71; y++) {
      for (let x = 28; x <= 39; x++) {
        const i = y * w + x
        if ((owner[i] === 'legBack' || owner[i] === 'body') && !layers.cape[i]) {
          layers.cape[i] = y <= 67 ? cloakMid : cloakDark
        }
      }
    }
    // 4) 뒷팔을 들어 올리는 공격 준비(F0·F1) 시 겨드랑이/허리 빈틈 방지 (cape가 armBack보다 먼저 그려지므로 Idle F0 diff=0 유지)
    for (let y = 43; y <= 57; y++) {
      for (let x = 30; x <= 37; x++) {
        const i = y * w + x
        if (owner[i] === 'armBack' && !layers.cape[i]) layers.cape[i] = cloakDark
      }
    }
  },
  preserveOutline: false,
  pad: { left: 26, right: 20, top: 8, bottom: 4 },
  // kneeRow: 발을 들 때 끊는 줄. 부츠 윗단 털 장식(y=74~79)이 쪼개지지 않게 장식 바로 아래(80)로 둔다 (원래 77)
  legs: { front: 'legFront', back: 'legBack', hipRow: 60, kneeRow: 80, footRow: 90, hipFollow: 0.45 },
  muzzle: { part: 'bowArm', point: [2, 36], attackFrame: 5 },
  windupFrames: 4,
  scale: 0.57,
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
        { stride: { front: { foot: -4, lift: 1 }, back: { foot: 4, lift: 0 } }, parts: upper(0, { ponytail: { rot: -4 }, cape: { rot: -3 }, armBack: { rot: 7 }, bowArm: { rot: -2 } }, -1) },
        // F1: 체중 실림 (+1)
        { stride: { front: { foot: -2, lift: 2 }, back: { foot: 2, lift: 0 } }, parts: upper(1, { ponytail: { dy: 1, rot: -5 }, cape: { dy: 1, rot: -4 }, armBack: { dy: 1, rot: 4 }, bowArm: { dy: 1, rot: -1 } }, 0) },
        // F2: 오른발 교차 전진
        { stride: { front: { foot: 2, lift: 0 }, back: { foot: -2, lift: 2 } }, parts: upper(0, { ponytail: { rot: -3 }, cape: { rot: -2 }, armBack: { rot: -4 }, bowArm: { rot: 2 } }, 0) },
        // F3: 오른발 전진 착지, 왼팔/활 뒤로
        { stride: { front: { foot: 4, lift: 0 }, back: { foot: -4, lift: 1 } }, parts: upper(0, { ponytail: { rot: -5 }, cape: { rot: -4 }, armBack: { rot: -7 }, bowArm: { rot: 2 } }, 1) },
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
        { stride: { front: { foot: -3, lift: 1 }, back: { foot: 2 } }, parts: upper(0, { bowArm: { dx: -2, dy: -3, rot: 12 }, armBack: { dx: 2, dy: -4, rot: -22 }, ponytail: { rot: 2 }, cape: { rot: 2 } }, -1) },
        // F1: 활을 전방으로 들어 올리며 오른팔을 어깨 높이로 당겨 시위 준비 (body 뒤로 숨지 않도록 외곽 유지)
        { stride: { front: { foot: -5 }, back: { foot: 3 } }, parts: upper(1, { bowArm: { dx: -4, dy: -5, rot: 22 }, armBack: { dx: 1, dy: -7, rot: -12 }, ponytail: { rot: 4 }, cape: { rot: 4 } }, -2) },
        // F2: 사격 자세 착지 + 시위 당기기 시작
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, archerAttackKeyRig, {
              parts: {
                drawArm: { dx: -4, dy: 1 },
                arrow: { dx: -4, dy: 0 },
                ponytail: { rot: 1 },
              },
            }, -28, -4),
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
            }, -28, -4),
          },
        },
        // F4: 만작 정점 (업로드 시안 원형)
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, archerAttackKeyRig, { parts: {} }, -28, -4),
          },
        },
        // F5: 화살 발사! (투사체 릴리즈 프레임)
        {
          parts: EMPTY_BODY,
          customParts: {
            ...HIDE_CHAR,
            body: (p) => paintRigOn(p, archerAttackKeyRig, {
              parts: {
                arrow: { dx: -16, dy: 0 },
                drawArm: { dx: 3, dy: 0, rot: -4 },
                ponytail: { rot: 5 },
                cape: { rot: 6 },
              },
            }, -28, -4),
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
            }, -28, -4),
          },
        },
        // F7: 대기 자세로 복귀
        { stride: { front: { foot: -1 }, back: { foot: 1 } }, parts: upper(0, { bowArm: { rot: 4 }, armBack: { rot: 5 }, ponytail: { rot: 1 } }) },
      ],
    },
  ],
}

export const archerRig = new Rig(archerDef)
