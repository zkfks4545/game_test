// 성직자(Cleric, 내부 ID: mage) 리그: 63x94 시안을 8개 파츠로 픽셀 단위 분할해
// Idle(6F) · Walk(6F) · Heal/Cast(6F · 성광 치유)를 생성한다.
import { clericPalette, clericRows } from './cleric-source.ts'
import { clericPartRows } from './cleric-partmap.ts'
import { Rig, together } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

export type ClericPart =
  | 'braid'
  | 'legBack'
  | 'legFront'
  | 'armBack'
  | 'body'
  | 'head'
  | 'hat'
  | 'staffArm'

const PART_BY_CODE: Record<string, ClericPart> = {
  H: 'braid',
  b: 'legBack',
  f: 'legFront',
  a: 'armBack',
  B: 'body',
  h: 'head',
  t: 'hat',
  s: 'staffArm',
}

const upperParts: ClericPart[] = ['braid', 'armBack', 'body', 'head', 'hat', 'staffArm']
const upper = (dy: number, extra: Pose<ClericPart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

const outline = clericPalette[0]
const vestmentShadow = clericPalette[3]
const navyShadow = clericPalette[6]
const bootDark = clericPalette[17]
const crystalSpec = clericPalette[21]
const crystalBright = clericPalette[18]
const crystalMid = clericPalette[19]
const crystalDeep = clericPalette[20]

export const clericDef: RigDef<ClericPart> = {
  name: 'mage',
  label: '성직자 (지원가 · 아군 치유)',
  palette: clericPalette,
  rows: clericRows,
  order: ['braid', 'legBack', 'legFront', 'armBack', 'body', 'head', 'hat', 'staffArm'],
  labels: {
    braid: '땋은 머리 · 리본',
    legBack: '오른쪽 다리',
    legFront: '왼쪽 다리',
    armBack: '오른팔',
    body: '성직자 로브 · 케이프 · 성서',
    head: '머리 · 얼굴',
    hat: '성직자 베레모',
    staffArm: '수정 지팡이 · 왼팔',
  },
  pivots: {
    braid: [48, 28],
    legBack: [44, 76],
    legFront: [33, 76],
    armBack: [48, 46],
    body: [37, 54],
    head: [34, 24],
    hat: [40, 12],
    staffArm: [19, 44],
  },
  classify(x, y) {
    return PART_BY_CODE[clericPartRows[y]?.[x] ?? 'B'] ?? 'body'
  },
  fill(layers, owner, w) {
    // 1) 치마 아래 다리 상단 연장 (실제 다리 폭에 맞춰 6~7px만 연장해 옆으로 삐져나오지 않게)
    for (let y = 73; y <= 78; y++) {
      for (let x = 30; x <= 36; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legFront[i]) layers.legFront[i] = bootDark
      }
      for (let x = 41; x <= 47; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legBack[i]) layers.legBack[i] = bootDark
      }
    }
    // 2) 지팡이·앞팔 뒤쪽 로브/케이프 보완 (armBack은 body보다 먼저 그려지므로 덮지 않음)
    for (let y = 40; y <= 76; y++) {
      for (let x = 20; x <= 28; x++) {
        const i = y * w + x
        if (owner[i] === 'staffArm' && !layers.body[i]) layers.body[i] = y <= 48 ? vestmentShadow : navyShadow
      }
    }
  },
  extendHidden: { depth: 2, outline },
  preserveOutline: false,
  pad: { left: 18, right: 16, top: 10, bottom: 4 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 73, kneeRow: 82, footRow: 91, hipFollow: 0.5 },
  muzzle: { part: 'staffArm', point: [8, 16], attackFrame: 2 },
  windupFrames: 2,
  scale: 0.57,
  animations: [
    {
      name: 'idle',
      label: '대기 (Idle · 6F)',
      frameMs: 195,
      poses: [
        { parts: upper(0) },
        { parts: upper(0, { braid: { rot: 1 }, staffArm: { dy: 0 } }) },
        { parts: upper(1, { braid: { dy: 1, rot: 2 }, staffArm: { dy: 0 }, armBack: { dy: 1, rot: 1 } }) },
        { parts: upper(1, { braid: { dy: 1, rot: 3 }, staffArm: { dy: 0 }, armBack: { dy: 1, rot: 2 } }) },
        { parts: upper(1, { braid: { dy: 1, rot: 1 }, staffArm: { dy: 0 } }) },
        { parts: upper(0, { braid: { rot: 1 } }) },
      ],
    },
    {
      name: 'walk',
      label: '걷기 (보행 · 6F)',
      frameMs: 110,
      poses: [
        { stride: { front: { foot: -4, lift: 1 }, back: { foot: 4, lift: 0 } }, parts: upper(0, { braid: { rot: 4 }, staffArm: { dx: -1, dy: -1 }, armBack: { rot: 4 } }, -1) },
        { stride: { front: { foot: -2, lift: 2 }, back: { foot: 2, lift: 0 } }, parts: upper(1, { braid: { dy: 1, rot: 6 }, staffArm: { dy: 1 }, armBack: { dy: 1, rot: 2 } }, 0) },
        { stride: { front: { foot: 2, lift: 0 }, back: { foot: -2, lift: 2 } }, parts: upper(-1, { braid: { dy: -1, rot: 4 }, staffArm: { dy: -1 }, armBack: { dy: -1, rot: -2 } }, 0) },
        { stride: { front: { foot: 4, lift: 0 }, back: { foot: -4, lift: 1 } }, parts: upper(0, { braid: { rot: 5 }, staffArm: { dx: 1, dy: -1 }, armBack: { rot: -4 } }, 1) },
        { stride: { front: { foot: 2, lift: 1 }, back: { foot: -2, lift: 2 } }, parts: upper(1, { braid: { dy: 1, rot: 6 }, staffArm: { dy: 1 }, armBack: { dy: 1, rot: -2 } }, 0) },
        { stride: { front: { foot: -2, lift: 2 }, back: { foot: 2, lift: 0 } }, parts: upper(-1, { braid: { dy: -1, rot: 4 }, staffArm: { dy: -1 }, armBack: { dy: -1, rot: 2 } }, 0) },
      ],
    },
    {
      name: 'attack',
      label: '치유 (성광 시전 · 6F)',
      frameMs: 105,
      poses: [
        // F0: 성서를 쥐고 지팡이를 들어 올리며 기도 시작
        { parts: upper(0, { staffArm: { dx: -1, dy: -2 }, armBack: { rot: -2 }, braid: { rot: 2 } }) },
        // F1: 수정 지팡이를 높이 들어 성광 충전
        { parts: upper(-1, { staffArm: { dx: -2, dy: -5 }, armBack: { dy: -1, rot: -4 }, braid: { rot: 4 } }) },
        // F2: 치유 시전 정점 (성광 방출 프레임)
        { parts: upper(-1, { staffArm: { dx: -2, dy: -7 }, armBack: { dy: -1, rot: -5 }, braid: { rot: 5 } }) },
        // F3: 성광 유지
        { parts: upper(0, { staffArm: { dx: -2, dy: -4 }, armBack: { rot: -3 }, braid: { rot: 3 } }) },
        // F4: 여운
        { parts: upper(0, { staffArm: { dx: -1, dy: -2 }, braid: { rot: 1 } }) },
        // F5: 대기 자세 복귀
        { parts: upper(0) },
      ],
    },
  ],
}

export const clericRig = new Rig(clericDef)
