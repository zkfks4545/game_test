// 방패병(Shieldbearer) 리그: 87x90 시안을 7개 파츠로 분할해
// idle(4F) · walk(6F · 중갑 행군) · attack(6F · 방패 강타 + 단검 찌르기)를 생성한다.
import { shieldbearerPalette, shieldbearerRows } from './shieldbearer-source.ts'
import { shieldbearerPartRows } from './shieldbearer-partmap.ts'
import { Rig, together } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

const PART_BY_CODE: Record<string, ShieldbearerPart> = {
  c: 'cape',
  b: 'legBack',
  f: 'legFront',
  B: 'body',
  a: 'swordArm',
  h: 'head',
  s: 'shield',
}

export type ShieldbearerPart =
  | 'cape'
  | 'legBack'
  | 'legFront'
  | 'body'
  | 'swordArm'
  | 'head'
  | 'shield'

const upperParts: ShieldbearerPart[] = ['cape', 'body', 'swordArm', 'head', 'shield']
const upper = (dy: number, extra: Pose<ShieldbearerPart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

const outline = shieldbearerPalette[0]
const armorMid = shieldbearerPalette[3]
const armorShadow = shieldbearerPalette[4]
const crimsonMid = shieldbearerPalette[7]
const crimsonDark = shieldbearerPalette[8]
const crimsonChars = new Set(['g', 'h', 'i', 'j'])

export const shieldbearerDef: RigDef<ShieldbearerPart> = {
  name: 'shieldbearer',
  label: '방패병 (전위 탱커 · 방패 강타)',
  palette: shieldbearerPalette,
  rows: shieldbearerRows,
  order: ['cape', 'legBack', 'legFront', 'body', 'swordArm', 'head', 'shield'],
  labels: {
    cape: '진홍 망토',
    legBack: '오른쪽 다리',
    legFront: '왼쪽 다리',
    body: '흉갑 · 스카프 · 타바드',
    swordArm: '오른팔 · 어깨갑 · 단검',
    head: '살렛 투구 · 얼굴',
    shield: '타워 실드',
  },
  pivots: {
    cape: [56, 52],
    legBack: [59, 68],
    legFront: [31, 70],
    body: [49, 52],
    swordArm: [56, 44],
    head: [46, 26],
    shield: [24, 54],
  },
  classify(x, y) {
    return PART_BY_CODE[shieldbearerPartRows[y]?.[x] ?? 'B'] ?? 'body'
  },
  fill(layers, owner, w) {
    // 1) 앞다리/뒷다리 위쪽 허벅지를 몸통·방패 뒤까지 충분히 연장해 보행·돌진 시 이음새가 벌어지지 않게 한다
    for (let y = 63; y <= 73; y++) {
      for (let x = 28; x <= 38; x++) {
        const i = y * w + x
        if ((owner[i] === 'body' || owner[i] === 'shield') && !layers.legFront[i]) {
          layers.legFront[i] = armorShadow
        }
      }
    }
    for (let y = 63; y <= 69; y++) {
      for (let x = 52; x <= 62; x++) {
        const i = y * w + x
        if (owner[i] === 'body' && !layers.legBack[i]) layers.legBack[i] = armorShadow
      }
    }
    // 2) 방패 뒤쪽 몸통 경계 연장
    for (let y = 34; y <= 67; y++) {
      for (let x = 31; x <= 36; x++) {
        const i = y * w + x
        if (owner[i] === 'shield' && !layers.body[i]) layers.body[i] = y <= 46 ? crimsonDark : armorMid
      }
    }
    // 3) 검 팔 어깨견장 뒤쪽 몸통·망토 연장
    for (let y = 40; y <= 56; y++) {
      for (let x = 50; x <= 66; x++) {
        const i = y * w + x
        if (owner[i] === 'swordArm' && !layers.body[i] && x <= 57) layers.body[i] = armorShadow
        if (owner[i] === 'swordArm' && !layers.cape[i] && x >= 58) layers.cape[i] = crimsonMid
      }
    }
  },
  extendHidden: { depth: 2, outline },
  preserveOutline: false,
  pad: { left: 14, right: 16, top: 8, bottom: 4 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 65, kneeRow: 77, footRow: 87, hipFollow: 0.55 },
  windupFrames: 2,
  scale: 0.58,
  animations: [
    {
      name: 'idle',
      label: '대기 (Idle · 6F)',
      frameMs: 195,
      poses: [
        { parts: upper(0) },
        { parts: upper(0, { cape: { rot: 1 }, shield: { dy: 0 }, swordArm: { rot: -1 } }) },
        { parts: upper(1, { cape: { dy: 1, rot: 2 }, shield: { dy: 1 }, swordArm: { dy: 1, rot: -2 } }) },
        { parts: upper(1, { cape: { dy: 1, rot: 3 }, shield: { dy: 1 }, swordArm: { dy: 1, rot: -3 } }) },
        { parts: upper(1, { cape: { dy: 1, rot: 2 }, shield: { dy: 1 }, swordArm: { dy: 1, rot: -1 } }) },
        { parts: upper(0, { cape: { rot: 1 } }) },
      ],
    },
    {
      name: 'walk',
      label: '걷기 (중갑 행군 · 6F)',
      frameMs: 115,
      poses: [
        { stride: { front: { foot: -3, lift: 1 }, back: { foot: 3, lift: 0 } }, parts: upper(0, { cape: { rot: 3 }, swordArm: { rot: 6 } }) },
        { stride: { front: { foot: -1, lift: 2 }, back: { foot: 2, lift: 0 } }, parts: upper(1, { cape: { dy: 1, rot: 4 }, swordArm: { dy: 1, rot: 3 } }) },
        { stride: { front: { foot: 2, lift: 0 }, back: { foot: -2, lift: 2 } }, parts: upper(0, { cape: { rot: 5 }, swordArm: { rot: -4 } }) },
        { stride: { front: { foot: 3, lift: 0 }, back: { foot: -3, lift: 1 } }, parts: upper(0, { cape: { rot: 6 }, swordArm: { rot: -7 } }) },
        { stride: { front: { foot: 1, lift: 1 }, back: { foot: -2, lift: 2 } }, parts: upper(1, { cape: { dy: 1, rot: 4 }, swordArm: { dy: 1, rot: -3 } }) },
        { stride: { front: { foot: -2, lift: 2 }, back: { foot: 2, lift: 0 } }, parts: upper(0, { cape: { rot: 2 }, swordArm: { rot: 3 } }) },
      ],
    },
    {
      name: 'attack',
      label: '공격 (방패 밀기 · 6F)',
      frameMs: 90,
      poses: [
        // F0: 방패 뒤에 몸을 낮추며 힘 모으기
        { stride: { front: { foot: 1 }, back: { foot: 1 } }, parts: upper(1, { shield: { dx: 2, dy: 1, rot: 2 }, swordArm: { dx: 2, dy: 1, rot: 8 }, cape: { rot: -3 } }, 1) },
        // F1: 체중을 뒤로 모으며 방패 당김
        { stride: { front: { foot: 2 }, back: { foot: 2 } }, parts: upper(1, { shield: { dx: 3, dy: 1, rot: 3 }, swordArm: { dx: 3, dy: 1, rot: 12 }, cape: { rot: -5 } }, 2) },
        // F2: 전방(좌측)으로 방패 밀치기 정점!
        { stride: { front: { foot: -4 }, back: { foot: 1 } }, parts: upper(0, { shield: { dx: -8, dy: -1, rot: -5 }, swordArm: { dx: -2, dy: 1, rot: -10 }, cape: { rot: 10 } }, -4) },
        // F3: 방패 밀기 유지
        { stride: { front: { foot: -3 }, back: { foot: 1 } }, parts: upper(1, { shield: { dx: -6, dy: 0, rot: -3 }, swordArm: { dx: -1, dy: 1, rot: -6 }, cape: { rot: 7 } }, -3) },
        // F4: 가드 복귀
        { stride: { front: { foot: -1 }, back: { foot: 0 } }, parts: upper(0, { shield: { dx: -2, rot: -1 }, swordArm: { rot: -2 }, cape: { rot: 3 } }, -1) },
        // F5: 대기 자세
        { parts: upper(0) },
      ],
    },
  ],
}

export const shieldbearerRig = new Rig(shieldbearerDef)
