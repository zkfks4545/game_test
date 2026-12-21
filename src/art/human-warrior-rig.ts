import { humanWarriorPalette, humanWarriorRows } from './human-warrior-source.ts'
import { Rig, together, walkStrides } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

type WarriorPart = 'legBack' | 'legFront' | 'body' | 'head' | 'swordArm' | 'sword' | 'shield'

const upperParts: WarriorPart[] = ['body', 'head', 'swordArm', 'sword', 'shield']
const shoulder: [number, number] = [19, 21]
const grip: [number, number] = [13, 23]
const shieldGrip: [number, number] = [33, 25]
const [outline] = humanWarriorPalette
const armorShadow = humanWarriorPalette[24]
const armorMid = humanWarriorPalette[20]

// Keep the hand on the same transformed point of the sword arm in every pose.
function stance(
  dy: number,
  armAngle = 0,
  bladeAngle = 0,
  shieldAngle = 0,
  { dx = 0, reach = 1, shieldLift = 0, headAngle = 0 }: {
    dx?: number; reach?: number; shieldLift?: number; headAngle?: number
  } = {},
): Pose<WarriorPart>['parts'] {
  const radians = armAngle * Math.PI / 180
  const armX = (grip[0] - shoulder[0]) * reach
  const armY = grip[1] - shoulder[1]
  const handX = shoulder[0] + armX * Math.cos(radians) - armY * Math.sin(radians)
  const handY = shoulder[1] + armX * Math.sin(radians) + armY * Math.cos(radians)
  return together(upperParts, dy, {
    head: { rot: headAngle },
    swordArm: { rot: armAngle, sx: reach },
    sword: { dx: dx + handX - grip[0], dy: dy + handY - grip[1], rot: bladeAngle },
    shield: { dy: dy + shieldLift, rot: shieldAngle },
  }, dx)
}

const walk: Pose<WarriorPart>[] = walkStrides({ front: 4, back: -4 }, 7).map((stride, frame) => ({
  parts: stance(
    [1, 0, 1, 0][frame],
    [9, 0, -9, -2][frame],
    [-12, -3, 10, 2][frame],
    [5, 1, -5, -1][frame],
  ),
  stride,
}))

const lunge: Pose<WarriorPart>['stride'] = { front: { foot: -3 }, back: { foot: 0 } }
const shieldLeft = [33, 31, 30, 29, 29, 29, 29, 29, 29, 30, 30, 30, 31, 32, 32]

export const humanWarriorDef: RigDef<WarriorPart> = {
  name: 'human-warrior',
  label: '인간 전사',
  palette: humanWarriorPalette,
  rows: humanWarriorRows,
  order: ['legBack', 'legFront', 'body', 'head', 'swordArm', 'sword', 'shield'],
  labels: {
    legBack: '뒷다리', legFront: '앞다리', body: '몸통', head: '투구와 얼굴',
    swordArm: '검을 든 팔', sword: '한손검과 손', shield: '방패',
  },
  pivots: {
    legBack: [28, 28], legFront: [21, 27], body: [24, 26], head: [24, 18],
    swordArm: shoulder, sword: grip, shield: shieldGrip,
  },
  classify(x, y) {
    if ((y <= 19 && x <= 16) || (y >= 20 && y <= 25 && x <= 14) ||
        ((y === 26 || y === 27) && x <= 16)) return 'sword'
    if (y >= 20 && y <= 34 && x >= shieldLeft[y - 20]) return 'shield'
    if (y <= 18 || (y === 19 && x >= 21 && x <= 26)) return 'head'
    if (y >= 19 && y <= 24 && x <= [20, 20, 19, 19, 19, 19][y - 19]) return 'swordArm'
    if (y === 25 && x <= 17) return 'swordArm'
    if ((y >= 27 && x <= 21) || (y >= 31 && x <= 22)) return 'legFront'
    if (y >= 29 && x >= 26) return 'legBack'
    return 'body'
  },
  fill(layers, owner, width) {
    function behind(part: WarriorPart, cover: WarriorPart, x0: number, x1: number, y0: number, y1: number, color: string) {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * width + x
          if (owner[i] === cover) layers[part][i] = color
        }
      }
    }
    behind('body', 'head', 21, 27, 18, 19, outline)
    behind('body', 'swordArm', 18, 20, 19, 23, armorShadow)
    behind('swordArm', 'sword', 13, 14, 21, 24, armorShadow)
    behind('body', 'shield', 29, 33, 20, 29, armorShadow)
    behind('body', 'shield', 29, 31, 22, 24, armorMid)
    behind('legFront', 'body', 19, 22, 25, 29, armorShadow)
    behind('legBack', 'body', 26, 30, 27, 28, armorShadow)
    behind('legBack', 'shield', 29, 32, 27, 34, armorShadow)
  },
  pad: { left: 10, right: 10, top: 4, bottom: 1 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 26, kneeRow: 32, footRow: 36, hipFollow: 0.3 },
  windupFrames: 2,
  // 2026-12-21: 전투에서 작아 보여 1.25배로 키움 (지정 전 기본값 1)
  scale: 1.25,
  animations: [
    {
      name: 'idle', label: '대기', frameMs: 210,
      poses: [
        { parts: stance(0) },
        { parts: stance(0, 0, 3, -2) },
        { parts: stance(1, 2, 6, -3) },
        { parts: stance(1, 0, 1, 1) },
      ],
    },
    { name: 'walk', label: '걷기', frameMs: 155, poses: walk },
    {
      name: 'attack', label: '공격 (한손검 베기)', frameMs: 105,
      poses: [
        { parts: stance(0, 14, 20, 4, { dx: 1, reach: 0.92, shieldLift: -1 }) },
        { parts: stance(0, 26, 42, 8, { dx: 1, reach: 0.84, shieldLift: -2, headAngle: 2 }) },
        { parts: stance(1, 24, -46, -7, { dx: -2, reach: 1.35, headAngle: -4 }), stride: lunge },
        { parts: stance(1, -9, -92, -5, { dx: -2, reach: 1.2, headAngle: -4 }), stride: lunge },
        { parts: stance(1, -4, -24, -2, { reach: 1.06 }) },
      ],
    },
  ],
}

export const humanWarriorRig = new Rig(humanWarriorDef)
