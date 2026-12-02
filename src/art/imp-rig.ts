// 임프 리그: 시안(46x38, 왼쪽을 봄)을 8파츠로 분해한다.
import { impPalette, impRows } from './imp-source.ts'
import { Rig, together, walkStrides } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

type ImpPart = 'wingBack' | 'tail' | 'wingFront' | 'legBack' | 'legFront' | 'body' | 'head' | 'staff'

const UPPER: ImpPart[] = ['wingBack', 'tail', 'wingFront', 'body', 'head', 'staff']
const upper = (dy: number, extra: Pose<ImpPart>['parts'] = {}, dx = 0) => together(UPPER, dy, extra, dx)

function walkPoses(): Pose<ImpPart>[] {
  const bob = [1, 0, 1, 0]
  const wing = [-4, -12, -4, -12]
  const tail = [-4, 3, 6, -1]
  const staff = [-2, 0, 2, 0]
  // 원본 발 중심: 앞다리 x20, 뒷다리 x27 → 각각 x22, x24 를 중심으로 흔든다 (2도트 비껴서 서로 넘나든다)
  return walkStrides({ front: 2, back: -3 }).map((stride, t) => ({
    parts: upper(bob[t], {
      wingBack: { rot: wing[t] }, wingFront: { rot: -wing[t] }, tail: { rot: tail[t] }, staff: { rot: staff[t] },
    }),
    stride,
  }))
}

export const impDef: RigDef<ImpPart> = {
  name: 'imp',
  label: '임프',
  palette: impPalette,
  rows: impRows,
  order: ['wingBack', 'tail', 'wingFront', 'legBack', 'legFront', 'body', 'head', 'staff'],
  labels: {
    wingBack: '뒷날개', tail: '꼬리', wingFront: '앞날개', legBack: '뒷다리', legFront: '앞다리',
    body: '몸통', head: '머리', staff: '지팡이·손',
  },
  pivots: {
    wingBack: [34, 22], tail: [31, 30], wingFront: [13, 23], legBack: [26, 30], legFront: [20, 30],
    body: [24, 28], head: [24, 22], staff: [14, 25],
  },
  classify(x, y) {
    // 왼쪽 뿔: 끝이 지팡이 장식 위로 솟아 있지만 머리에 붙어 움직여야 한다.
    if (y <= 4 && x >= 8 && x <= 12) return 'head'
    if (y === 5 && x >= 9 && x <= 12) return 'head'
    if (y >= 6 && y <= 7 && x >= 10 && x <= 12) return 'head'
    if (y >= 8 && y <= 9 && x >= 16 && x <= 17) return 'head'
    // 지팡이: 머리 장식, 위쪽 자루, 쥔 손, 아래쪽 자루
    if (y <= 15 && x <= 14) return 'staff'
    if (y >= 5 && y <= 9 && x <= 17) return 'staff'
    if (y >= 16 && y <= 19 && x <= 12) return 'staff'
    if (y >= 20 && y <= 22 && x >= 12 && x <= 14) return 'staff'
    if (y >= 23 && y <= 27 && x >= 13 && x <= 16) return 'staff'
    if (y >= 28 && x >= 14 && x <= 17) return 'staff'
    if (y >= 20 && x <= 12) return 'wingFront'
    if (y >= 17 && y <= 28 && x >= 34) return 'wingBack'
    if (y >= 29 && x >= 30 && !(y >= 33 && x <= 30)) return 'tail'
    if (y <= 22) return 'head'
    if (y >= 31) return x <= 22 ? 'legFront' : 'legBack'
    return 'body'
  },
  fill(layers, owner, W) {
    // 지팡이에 가려졌던 앞날개 자리를 날개 색으로 메워, 지팡이를 휘둘러도 구멍이 안 보이게 한다.
    const wing = layers.wingFront
    for (let y = 20; y <= 29; y++) {
      for (let x = 6; x <= 14; x++) {
        if (owner[y * W + x] !== 'staff' || wing[y * W + x]) continue
        const left = wing[y * W + x - 1] ?? wing[y * W + x - 2]
        if (left && x <= 13) wing[y * W + x] = left === impPalette[0] ? impPalette[53] : left
      }
    }
    // 지팡이 장식에 가려졌던 왼쪽 뿔 줄기를 이어 그린다.
    const hornFill: [number, number, number][] = [
      [12, 7, 12], [13, 7, 12], [13, 8, 12], [14, 8, 12], [15, 8, 12], [15, 9, 12],
      [13, 6, 0], [14, 7, 0], [15, 7, 0], [12, 8, 0], [13, 9, 0], [14, 9, 0], [14, 10, 0],
    ]
    for (const [x, y, color] of hornFill) if (!layers.head[y * W + x]) layers.head[y * W + x] = impPalette[color]
    // 손이 있던 몸통 자리도 몸통 색으로 메운다.
    for (let y = 23; y <= 27; y++) {
      for (let x = 15; x <= 16; x++) if (!layers.body[y * W + x]) layers.body[y * W + x] = impPalette[26]
    }
  },
  pad: { left: 6, right: 4, top: 6, bottom: 2 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 31, kneeRow: 33, footRow: 35, hipFollow: 0.35 },
  strideHide: { part: 'staff', fromRow: 30 },
  glow: {
    part: 'staff', center: [9, 10],
    colors: ['#b935f6', '#ac29f0', '#9922e3', '#ca43fb', '#dc64fc', '#ec81fc', '#f6a4fc', '#fbcafc'],
  },
  muzzle: { part: 'staff', point: [9, 10], attackFrame: 2 },
  windupFrames: 2,
  animations: [
    {
      name: 'idle', label: '대기', frameMs: 200,
      poses: [
        { parts: upper(0, { wingBack: { rot: 0 }, wingFront: { rot: 0 }, tail: { rot: 0 } }) },
        { parts: upper(0, { wingBack: { rot: -7 }, wingFront: { rot: 7 }, tail: { rot: 6 } }) },
        { parts: upper(1, { wingBack: { rot: -12 }, wingFront: { rot: 12 }, tail: { rot: 10 } }) },
        { parts: upper(1, { wingBack: { rot: -5 }, wingFront: { rot: 5 }, tail: { rot: 4 } }) },
      ],
    },
    { name: 'walk', label: '걷기', frameMs: 170, poses: walkPoses() },
    {
      name: 'attack', label: '공격', frameMs: 110,
      poses: [
        { parts: upper(0, { staff: { rot: 14 }, wingBack: { rot: -6 }, wingFront: { rot: 6 } }, 1), glow: 0.3 },
        { parts: upper(0, { staff: { rot: 26 }, wingBack: { rot: -14 }, wingFront: { rot: 14 }, tail: { rot: 8 } }, 1), glow: 0.6 },
        { parts: upper(1, { staff: { rot: -18 }, wingBack: { rot: 4 }, wingFront: { rot: -4 }, tail: { rot: -6 } }, -1), glow: 1 },
        { parts: upper(1, { staff: { rot: -26 }, wingBack: { rot: 2 }, wingFront: { rot: -2 }, tail: { rot: -8 } }, -1), glow: 1 },
        { parts: upper(0, { staff: { rot: -10 }, wingBack: { rot: -4 }, wingFront: { rot: 4 } }), glow: 0.4 },
      ],
    },
  ],
}

export const impRig = new Rig(impDef)
export const buildImpSheet = () => impRig.buildSheet()
