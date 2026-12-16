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

// 통상 자세의 어깨(26,31)를 기준으로 위팔과 장갑을 원래 도트 크기로 회전한다.
const upperArm = [
  '..aaaaa.........',
  '.afffffaaaaaa...',
  'affffffffffffa..',
  'afffffffffffffa.',
  'aeeeffffffffeea.',
  '.aaaeeeeeeeeaa..',
  '....aaaaaaaa....',
]
const glove = [
  '..........afja..',
  '.aaaaaaa.affaa..',
  'ahhhhhhaaifaa...',
  'aihhhhhhiiffja..',
  'aiiihhhhiifaa...',
  '.addiiddadaffa..',
  '...aaaaa...aaja.',
]

type StrikeKey = [number, number, number, number, number, number, number]
// 골반 이동, 높이, 상체 기울기, 반대팔, 꼬리, 위팔, 아래팔
const keys: StrikeKey[] = [
  [-1,1,-3,8,5,161,92], [-2,1,-5,14,10,184,195],
  [-2,1,-6,17,13,210,229], [0,0,0,3,6,-85,-43],
  [1,0,4,-8,0,-21,-24], [2,0,6,-15,-9,3,12],
  [2,1,5,-10,-11,38,54], [1,1,3,-5,-8,76,71],
  [0,1,0,1,-4,126,93], [0,0,0,3,0,151,66],
]

const radians = (angle: number) => angle * Math.PI / 180
type StrikePose = Pose<WerecatPart> & { swing: { x: number; y: number; arm: number; forearm: number; frame: number } }

function strikePose([advance, dip, lean, guard, tail, arm, forearm]: StrikeKey, index: number): StrikePose {
  const x = advance + Math.round(15 * Math.sin(radians(lean)))
  const y = dip + Math.round(15 * (1 - Math.cos(radians(lean))))
  return {
    parts: {
      body: { dx: -advance, dy: dip, rot: -lean },
      head: { dx: -x, dy: y },
      armFront: { dx: -x, dy: y, rot: guard },
      tail: { dx: -advance, dy: dip, rot: tail },
    },
    customParts: { armBack() {} }, // 허리 위 손 대신 외곽선 처리 뒤에 공격 팔을 그린다.
    swing: { x: 26 - x, y: 31 + y, arm: radians(arm), forearm: radians(forearm), frame: index + 1 },
  }
}

type Paint = (x: number, y: number, color: string) => void

function stamp(paint: Paint, rows: string[], x: number, y: number, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle)
  for (let j = -16; j <= 16; j++) {
    for (let i = -16; i <= 16; i++) {
      const ch = rows[3 + Math.round(j*c - i*s)]?.[2 + Math.round(i*c + j*s)]
      if (ch && ch !== '.') paint(x - i, y + j, werecatPalette[ch.charCodeAt(0) - 97])
    }
  }
}

function drawTrail(paint: Paint, { x, y, frame }: StrikePose['swing']) {
  if (frame < 5 || frame > 8) return
  const start = [-1.29, -1.15, -0.49, 0.18][frame - 5]
  const end = [-0.26, 0.42, 1.08, 1.29][frame - 5]
  for (let lane = 0; lane < 3; lane++) {
    const color = werecatPalette[lane === 1 || frame === 8 ? 1 : 9]
    for (let j = 0; j <= 96; j++) {
      const t = j / 96, angle = start + (end - start) * t
      const thickness = frame === 8 ? 0 : Math.sin(t * Math.PI) * 1.45
      for (let d = -thickness; d <= thickness; d += 0.4) {
        const r = 31 - 3 * lane + d
        paint(x - Math.round(r * Math.cos(angle)), y + Math.round(r * Math.sin(angle)), color)
      }
    }
  }
}

const rest: Pose<WerecatPart> = { parts: upper(0, { tail: { rot: 1 } }) }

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
  windupFrames: 5,
  scale: 60 / 72, // 기존 40px 웨어캣 슬롯 높이의 1.5배
  animations: [
    {
      name: 'idle', label: '대기', frameMs: 160,
      // 외곽선 보강은 회전이 있는 프레임에만 걸린다. 1프레임도 꼬리를 1도 돌려 네 프레임 모두 보강이 걸리게 한다 (깜빡임 방지)
      poses: [
        rest,
        { parts: upper(0, { tail: { rot: 4 }, armFront: { rot: 2 } }) },
        { parts: upper(1, { tail: { rot: 7 }, armFront: { rot: 4 }, armBack: { rot: -2 }, head: { rot: 1 } }) },
        { parts: upper(1, { tail: { rot: 3 }, armFront: { rot: 2 } }) },
      ],
    },
    { name: 'walk', label: '걷기', frameMs: 140, poses: walkPoses() },
    {
      name: 'attack', label: '공격 (할퀴기)', frameMs: 40,
      poses: [...keys.map(strikePose), rest],
    },
  ],
}

// 공격에서만 드러나는 허리띠를 채운다. 대기·보행 레이어에는 영향을 주지 않는다.
const strikeRig = new Rig(werecatDef)
for (const [y, row] of [[40,'a'], [41,'da'], [42,'ida'], [43,'ihhda'], [44,'ihidd']] as const) {
  for (const [i, ch] of [...row].entries()) {
    strikeRig.layers.body[y * strikeRig.w + 31 + i] = werecatPalette[ch.charCodeAt(0) - 97]
  }
}

class WerecatRig extends Rig<WerecatPart> {
  override render(pose: Pose<WerecatPart>, highlight?: WerecatPart | null) {
    if (!('swing' in pose)) return super.render(pose, highlight)
    const swing = (pose as StrikePose).swing
    const { x, y, arm, forearm } = swing
    const pixels = strikeRig.render(pose, highlight)
    const { left, top } = this.def.pad
    const paint: Paint = (px, py, color) => {
      pixels[(py + top) * this.frameW + px + left] = color
    }
    stamp(paint, upperArm, x, y, arm)
    stamp(paint, glove, x - Math.round(12 * Math.cos(arm)), y + Math.round(12 * Math.sin(arm)), forearm)
    drawTrail(paint, swing)
    return pixels
  }
}

export const werecatRig = new WerecatRig(werecatDef)
