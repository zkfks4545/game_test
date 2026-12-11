// 고블린 시안(47x51, 왼쪽을 봄)을 9개 파츠로 분해한 리그.
import { goblinPalette, goblinRows } from './goblin-source.ts'
import { Rig, together, walkStrides } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

type GoblinPart = 'ponytail' | 'scarf' | 'arm' | 'legBack' | 'legFront' | 'body' | 'head' | 'forearm' | 'spear'

const upperParts: GoblinPart[] = ['ponytail', 'scarf', 'arm', 'body', 'head', 'forearm', 'spear']
const grip: [number, number] = [11, 36]
const shoulder: [number, number] = [18, 32]
const outline = goblinPalette[0]
const hairBase = goblinPalette[1]
const scarfRed = goblinPalette[4]
const leatherDark = goblinPalette[5]
const skinBase = goblinPalette[13]
const upper = (dy: number, extra: Pose<GoblinPart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

function walkPoses(): Pose<GoblinPart>[] {
  const bob = [1, 0, 1, 0]
  const ponytail = [-4, -9, -4, -9]
  const scarf = [4, 10, 4, 10]
  const arm = [-10, 0, 10, 0]
  // 원본 발 중심: 앞다리 x15, 뒷다리 x31 → 몸 중앙(x23) 근처에서 자연스럽게 교차
  return walkStrides({ front: 4, back: -4 }, 3).map((stride, frame) => ({
    parts: upper(bob[frame], {
      ponytail: { rot: ponytail[frame] },
      scarf: { rot: scarf[frame] },
      arm: { rot: arm[frame] },
      spear: { rot: 6 },
    }),
    stride,
  }))
}

function thrust(
  dy: number,
  bodyDx: number,
  spearDx: number,
  spearRot: number,
  extra: Pose<GoblinPart>['parts'],
): Pose<GoblinPart> {
  const reach = shoulder[0] - grip[0]
  return {
    parts: upper(dy, {
      ...extra,
      spear: { dx: spearDx, rot: spearRot },
      forearm: { sx: (reach + bodyDx - spearDx) / reach },
    }, bodyDx),
  }
}

export const goblinDef: RigDef<GoblinPart> = {
  name: 'goblin',
  label: '고블린',
  scale: 0.85,
  palette: goblinPalette,
  rows: goblinRows,
  repairOutline: outline,
  order: ['ponytail', 'scarf', 'legBack', 'arm', 'legFront', 'body', 'head', 'forearm', 'spear'],
  labels: {
    ponytail: '꼬리머리', scarf: '목도리 자락', arm: '자유로운 팔',
    legBack: '뒷다리', legFront: '앞다리', body: '몸통', head: '머리',
    forearm: '창 든 팔뚝', spear: '창·주먹',
  },
  pivots: {
    ponytail: [32, 9], scarf: [33, 31], arm: [31, 32],
    legBack: [30, 42], legFront: [17, 42], body: [23, 36],
    head: [22, 22], forearm: shoulder, spear: grip,
  },
  classify(x, y) {
    // 창·창 쥔 주먹 (왼쪽, 앞머리 끝과 겹치지 않게 창날 사선을 따라 분리)
    if (y >= 18 && y <= 21 && x <= 6) return 'spear'
    if (y >= 22 && y <= 23 && x <= 7) return 'spear'
    if (y >= 24 && y <= 27 && x <= 8) return 'spear'
    if (y >= 28 && y <= 30 && x <= 10) return 'spear'
    if (y >= 31 && y <= 32 && x <= 11) return 'spear'
    if (y >= 33 && y <= 35 && x <= 12) return 'spear'
    if (y >= 36 && y <= 37 && x <= 13) return 'spear'
    if (y >= 38 && y <= 43 && x <= 14) return 'spear'

    // 창 든 팔뚝·가죽 아대
    if (y >= 31 && y <= 32 && x >= 15 && x <= 18) return 'forearm'
    if (y === 33 && x >= 13 && x <= 18) return 'forearm'
    if (y >= 34 && y <= 35 && x >= 13 && x <= 17) return 'forearm'
    if (y === 36 && x >= 14 && x <= 16) return 'forearm'
    if (y === 37 && x >= 14 && x <= 15) return 'forearm'

    // 꼬리머리 + 늘어뜨린 붉은 리본 (오른쪽 귀 뒤)
    if (y <= 6 && x >= 28) return 'ponytail'
    if (y === 7 && x >= 29) return 'ponytail'
    if (y === 8 && x >= 31) return 'ponytail'
    if (y === 9 && x >= 32) return 'ponytail'
    if (y === 10 && x >= 33) return 'ponytail'
    if (y >= 11 && y <= 12 && x >= 34) return 'ponytail'
    if (y >= 13 && y <= 17 && x >= 35) return 'ponytail'
    if (y >= 18 && y <= 27 && x >= 38) return 'ponytail'

    // 머리 (앞머리·귀·귀걸이·머리핀 포함)
    if (y <= 27) return 'head'
    if (y === 28 && (x <= 25 || (x >= 29 && x <= 31))) return 'head'
    if (y === 29 && x >= 12 && x <= 15) return 'head'
    if (y === 30 && x >= 13 && x <= 15) return 'head'

    // 뒤로 나부끼는 목도리 자락
    if (y >= 29 && y <= 30 && x >= 33) return 'scarf'
    if (y === 31 && x >= 34) return 'scarf'
    if (y >= 32 && y <= 33 && x >= 35) return 'scarf'
    if (y === 34 && x >= 36) return 'scarf'
    if (y >= 35 && y <= 37 && x >= 37) return 'scarf'

    // 허리에 얹은 자유로운 팔
    if (y === 32 && x >= 31 && x <= 34) return 'arm'
    if (y === 33 && x >= 30 && x <= 34) return 'arm'
    if (y === 34 && x >= 31 && x <= 35) return 'arm'
    if (y === 35 && x >= 29 && x <= 34) return 'arm'
    if (y === 36 && x >= 28 && x <= 34) return 'arm'
    if (y >= 37 && y <= 38 && x >= 28 && x <= 33) return 'arm'
    if (y === 39 && x >= 29 && x <= 33) return 'arm'

    // 앞다리·뒷다리 (가운데 붉은 허리천은 body 유지)
    if (y >= 42 && x <= 21) return 'legFront'
    if (y >= 42 && x >= 27) return 'legBack'
    if (y >= 45) return x < 24 ? 'legFront' : 'legBack'

    return 'body'
  },
  fill(layers, owner, width) {
    const paint = (part: GoblinPart, x0: number, y0: number, x1: number, y1: number, color: string, onlyOver?: GoblinPart[]) => {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * width + x
          if (layers[part][i]) continue
          if (onlyOver && (!owner[i] || !onlyOver.includes(owner[i]!))) continue
          layers[part][i] = color
        }
      }
    }
    // 꼬리머리 밑동이 흔들려도 머리와 떨어지지 않도록 겹침 보강
    paint('ponytail', 29, 7, 34, 15, hairBase, ['head'])
    // 목도리 자락 뿌리 (어깨 보호대 뒤)
    paint('scarf', 30, 30, 34, 33, scarfRed, ['body', 'arm'])
    // 자유로운 팔 어깨 연결부와 팔 뒤 몸통
    paint('arm', 29, 31, 32, 32, outline, ['body'])
    paint('body', 28, 34, 30, 39, leatherDark, ['arm'])
    // 창 든 팔뚝 뒤 몸통과 어깨 연결부
    paint('body', 17, 32, 19, 35, leatherDark, ['forearm'])
    paint('forearm', 17, 31, 19, 33, skinBase, ['body'])
    // 앞·뒷다리 허벅지 위쪽 (치마 뒤로 이어져 걸을 때 떨어지지 않게)
    paint('legFront', 16, 40, 20, 41, skinBase, ['body'])
    paint('legFront', 15, 40, 15, 41, outline, ['body'])
    paint('legFront', 21, 40, 21, 41, outline, ['body'])
    paint('legBack', 28, 40, 31, 41, skinBase, ['body'])
    paint('legBack', 27, 40, 27, 41, outline, ['body'])
    paint('legBack', 32, 40, 32, 41, outline, ['body'])
  },
  pad: { left: 18, right: 5, top: 4, bottom: 2 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 41, kneeRow: 45, footRow: 49, hipFollow: 0.35 },
  strideHide: { part: 'spear', fromRow: 41 },
  windupFrames: 2,
  animations: [
    {
      name: 'idle', label: '대기', frameMs: 220,
      poses: [
        { parts: upper(0) },
        { parts: upper(0, { ponytail: { rot: -4 }, scarf: { rot: 4 } }) },
        { parts: upper(1, { ponytail: { rot: -7 }, scarf: { rot: 8 }, arm: { rot: 3 } }) },
        { parts: upper(1, { ponytail: { rot: -3 }, scarf: { rot: 4 } }) },
      ],
    },
    { name: 'walk', label: '걷기', frameMs: 160, poses: walkPoses() },
    {
      name: 'attack', label: '공격 (창 찌르기)', frameMs: 100,
      poses: [
        thrust(0, 1, 3, -20, { ponytail: { rot: -4 }, scarf: { rot: 5 } }),
        thrust(1, 2, 5, -34, { ponytail: { rot: -8 }, scarf: { rot: 9 }, arm: { rot: -8 } }),
        thrust(0, -1, -6, -54, { ponytail: { rot: 5 }, scarf: { rot: -6 }, arm: { rot: 8 } }),
        thrust(0, -2, -9, -60, { ponytail: { rot: 7 }, scarf: { rot: -8 }, arm: { rot: 11 } }),
        thrust(0, 0, -3, -24, { ponytail: { rot: 2 }, scarf: { rot: -3 } }),
      ],
    },
  ],
}

export const goblinRig = new Rig(goblinDef)
