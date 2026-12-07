// 웨어캣 원본(55x72, 왼쪽을 봄)을 7개 파츠로 분해한 리그. 고블린 리그와 같은 방식.
import { werecatPalette, werecatRows } from './werecat-source.ts'
import { Rig, together, walkStrides } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

type WerecatPart = 'tail' | 'legBack' | 'legFront' | 'armFront' | 'body' | 'armBack' | 'head'

const upperParts: WerecatPart[] = ['tail', 'armFront', 'body', 'armBack', 'head']
const outline = werecatPalette[0]
const skin = werecatPalette[5]
const skinShade = werecatPalette[4]
const upper = (dy: number, extra: Pose<WerecatPart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

function walkPoses(): Pose<WerecatPart>[] {
  const bob = [1, 0, 1, 0]
  const tail = [-6, 0, 6, 0]
  const armFront = [8, 2, -6, 2]
  const armBack = [-6, 0, 6, 0]
  const head = [0, -2, 0, 2]
  // 원본 발 중심: 앞발 x13, 뒷발 x44 → 넓게 벌린 자세라 중앙 쪽으로 당겨 교차시킨다
  return walkStrides({ front: 6, back: -6 }, 4).map((stride, frame) => ({
    parts: upper(bob[frame], {
      tail: { rot: tail[frame] },
      armFront: { rot: armFront[frame] },
      armBack: { rot: armBack[frame] },
      head: { rot: head[frame] },
    }),
    stride,
  }))
}

/**
 * 할퀴기: 몸 전진량(bodyDx)과 앞팔 각도·전진량을 따로 잡는다.
 * 다리는 골반을 몸통 전진량에 맞추고, 발은 [앞발, 뒷발] 위치(음수 = 앞으로)와 들림으로 디딘다.
 */
function claw(
  dy: number, bodyDx: number, armRot: number, armDx: number,
  feet: [number, number], lift: [number, number], extra: Pose<WerecatPart>['parts'] = {},
): Pose<WerecatPart> {
  return {
    parts: upper(dy, { ...extra, armFront: { rot: armRot, dx: bodyDx + armDx } }, bodyDx),
    stride: {
      front: { foot: feet[0], lift: lift[0], hip: bodyDx },
      back: { foot: feet[1], lift: lift[1], hip: bodyDx },
    },
  }
}

export const werecatDef: RigDef<WerecatPart> = {
  name: 'werecat',
  label: '웨어캣',
  palette: werecatPalette,
  rows: werecatRows,
  order: ['tail', 'legBack', 'legFront', 'armFront', 'body', 'armBack', 'head'],
  labels: {
    tail: '꼬리', legBack: '뒷다리', legFront: '앞다리',
    armFront: '앞팔 (할퀴는 손)', body: '몸통·치마', armBack: '허리에 얹은 팔', head: '머리',
  },
  pivots: {
    tail: [43, 47], legBack: [36, 50], legFront: [17, 50],
    armFront: [16, 36], body: [26, 46], armBack: [26, 30], head: [18, 30],
  },
  classify(x, y) {
    // 머리 (귀·머리카락·얼굴, 어깨 뒤로 늘어진 머리채 포함)
    if (y <= 28) return 'head'
    if (y <= 32 && x <= 13) return 'head'
    if (y <= 29 && x >= 30 && x <= 37) return 'head'

    // 꼬리 (오른쪽 위로 말려 올라가는 부분 + 허리 뒤 뿌리)
    if (y <= 44 && x >= 41) return 'tail'
    if (y >= 45 && y <= 46 && x >= 42) return 'tail'
    if (y >= 47 && y <= 49 && x >= 43) return 'tail'

    // 앞팔: 앞으로 뻗은 손·발톱과 소매
    if (y >= 37 && y <= 40 && x <= 9) return 'armFront'
    if (y >= 41 && y <= 46 && x <= 18) return 'armFront'

    // 허리에 얹은 팔: 위팔(어깨→팔꿈치 사선), 장갑 낀 아래팔, 허리 위 손
    if (y >= 29 && y <= 36 && x >= 25 + Math.floor((y - 29) * 0.6) && x <= 40) return 'armBack'
    if (y >= 37 && y <= 42 && x >= 32 && x <= 40) return 'armBack'
    if (y >= 43 && y <= 44 && x >= 27 && x <= 38) return 'armBack'
    if (y === 45 && x >= 29 && x <= 37) return 'armBack'
    if (y >= 46 && y <= 47 && x >= 30 && x <= 34) return 'armBack'

    // 앞다리·뒷다리 (가운데 치마 자락과 오른쪽 치마 끈은 몸통에 남긴다)
    if (y === 49 && x <= 18) return 'legFront'
    if (y >= 50 && x <= 23) return 'legFront'
    if (y >= 50 && y <= 54 && x >= 31 && x <= 41) return 'legBack'
    if (y >= 55 && x >= 33) return 'legBack'

    return 'body'
  },
  fill(layers, owner, width) {
    const paint = (part: WerecatPart, x0: number, y0: number, x1: number, y1: number, color: string, onlyOver?: WerecatPart[]) => {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = y * width + x
          if (layers[part][i]) continue
          if (onlyOver && (!owner[i] || !onlyOver.includes(owner[i]!))) continue
          layers[part][i] = color
        }
      }
    }
    // 가슴 장식 뒤로 가려진 앞팔 위팔 (어깨 → 팔꿈치). 팔을 들어 올리면 드러난다
    paint('armFront', 14, 34, 18, 40, skin, ['body'])
    paint('armFront', 13, 34, 13, 40, outline, ['body'])
    paint('armFront', 19, 37, 19, 40, skinShade, ['body'])
    // 머리에 가려진 허리 팔 어깨 뿌리
    paint('armBack', 24, 27, 29, 28, skin, ['head'])
    // 치마 뒤 허벅지 윗부분 (걸을 때 치마 밑으로 다리가 떨어지지 않게)
    paint('legFront', 14, 46, 21, 49, skin, ['body'])
    paint('legBack', 31, 46, 39, 49, skin, ['body', 'armBack'])
    // 꼬리 뿌리를 허리 안쪽으로 연장
    paint('tail', 38, 44, 42, 49, werecatPalette[8], ['body', 'armBack'])
  },
  extendHidden: { depth: 3, outline },
  preserveOutline: true,
  pad: { left: 12, right: 6, top: 6, bottom: 2 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 50, kneeRow: 58, footRow: 71, hipFollow: 0.3 },
  windupFrames: 2,
  scale: 60 / 72, // 기존 40px 웨어캣 슬롯 높이의 1.5배
  animations: [
    {
      name: 'idle', label: '대기', frameMs: 160,
      // 외곽선 보강은 회전이 있는 프레임에만 걸린다. 1프레임도 꼬리를 1도 돌려 네 프레임 모두 보강이 걸리게 한다 (깜빡임 방지)
      poses: [
        { parts: upper(0, { tail: { rot: 1 } }) },
        { parts: upper(0, { tail: { rot: 4 }, armFront: { rot: 2 } }) },
        { parts: upper(1, { tail: { rot: 7 }, armFront: { rot: 4 }, armBack: { rot: -2 }, head: { rot: 1 } }) },
        { parts: upper(1, { tail: { rot: 3 }, armFront: { rot: 2 } }) },
      ],
    },
    { name: 'walk', label: '걷기', frameMs: 140, poses: walkPoses() },
    {
      name: 'attack', label: '공격 (할퀴기)', frameMs: 100,
      poses: [
        // 준비: 체중을 뒷발로 옮기며 앞팔을 들고, 앞발을 살짝 끌어당겨 든다
        claw(0, 1, 20, 1, [1, 1], [0, 0], { tail: { rot: 6 }, head: { rot: -2 } }),
        claw(-1, 2, 34, 1, [3, 2], [2, 0], { tail: { rot: 10 }, head: { rot: -3 }, armBack: { rot: 4 } }),
        // 할퀴기: 앞발을 크게 내디디며 뛰어들어 내려긋는다. 뒷발은 밀어내며 뒤꿈치를 든다
        claw(0, -3, -10, -2, [-7, -1], [0, 1], { tail: { rot: -4 }, head: { rot: 3 }, armBack: { rot: -6 } }),
        claw(1, -4, -24, -2, [-8, -2], [0, 1], { tail: { rot: -8 }, head: { rot: 4 }, armBack: { rot: -8 } }),
        // 복귀: 뒷발을 끌어오며 원래 자세로
        claw(0, -1, -8, 0, [-3, -2], [0, 1], { tail: { rot: -3 }, head: { rot: 1 } }),
      ],
    },
  ],
}

export const werecatRig = new Rig(werecatDef)
