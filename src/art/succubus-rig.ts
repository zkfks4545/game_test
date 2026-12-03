// 서큐버스 리그: 반측면 시안(90x133, 몸 전체가 왼쪽=진행 방향을 본다)을 12개 파츠로 움직인다.
// 두 다리는 골반 한 점에서 나와 진행 방향 앞뒤로 갈라진다(옆걸음이 아니라 앞으로 걷기).
// 게임에서는 0.5배로 그린다 (도트 1칸 = 캔버스 1픽셀).
import { succubusPalette, succubusRows } from './succubus-side-source.ts'
import { Rig, together } from './rig.ts'
import type { Layer, PartPose, Pose, RigDef } from './rig.ts'

type SuccubusPart =
  | 'hairBack' | 'wing' | 'tail' | 'thighBack' | 'shinBack' | 'thighFront' | 'shinFront'
  | 'body' | 'armBack' | 'head' | 'upperArm' | 'forearm'

const upperParts: SuccubusPart[] = ['hairBack', 'wing', 'tail', 'body', 'armBack', 'head', 'upperArm', 'forearm']
const hip: [number, number] = [40, 82]
const knee = { front: [40, 100] as [number, number], back: [47, 100] as [number, number] }
const foot = { front: [37, 128] as [number, number], back: [46, 127] as [number, number] }
const shoulder: [number, number] = [28, 58]
const elbow: [number, number] = [17, 69]
const backLegShadow = '#4b2338'

const rotate = ([x, y]: [number, number], [cx, cy]: [number, number], deg: number): [number, number] => {
  const r = deg * Math.PI / 180
  return [(x - cx) * Math.cos(r) - (y - cy) * Math.sin(r) + cx, (x - cx) * Math.sin(r) + (y - cy) * Math.cos(r) + cy]
}
const upper = (dy: number, extra: Pose<SuccubusPart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

/**
 * 다리 한쪽: 허벅지를 골반 기준 thigh° 돌리고, 정강이는 돌아간 무릎에 붙여 (thigh + bend)° 로 돌린다.
 * +각도는 다리가 앞(왼쪽, 진행 방향)으로 나가고, bend 의 −는 무릎을 굽혀 발이 뒤로 접힌다.
 */
function leg(side: 'front' | 'back', thigh: number, bend: number) {
  const k = rotate(knee[side], hip, thigh)
  const f = rotate(foot[side], knee[side], thigh + bend)
  return {
    thigh: { rot: thigh } as PartPose,
    shin: { rot: thigh + bend, dx: Math.round(k[0] - knee[side][0]), dy: Math.round(k[1] - knee[side][1]) } as PartPose,
    footY: f[1] - knee[side][1] + k[1],
  }
}

/** 앞팔: 위팔은 어깨 기준 upper°, 아래팔은 돌아간 팔꿈치에 붙여 fore° (화면 기준). +는 손이 위로 올라간다 */
function arm(upperRot: number, foreRot: number, dx = 0, dy = 0): { upperArm: PartPose; forearm: PartPose } {
  const e = rotate(elbow, shoulder, upperRot)
  return {
    upperArm: { rot: upperRot, dx, dy },
    forearm: { rot: foreRot, dx: Math.round(e[0] - elbow[0]) + dx, dy: Math.round(e[1] - elbow[1]) + dy },
  }
}

/**
 * 걷기 8프레임 (진행 방향으로 걷기): 접지(다리 최대로 벌림, 몸 가장 낮음) → 받기 → 지나가기(디딘 다리 곧게, 반대 무릎 앞으로 굽혀
 * 발을 몸 아래로 당김, 몸 가장 높음) → 차오르기 → 반대 발 접지 → … 반복. 디딘 발이 바닥에 닿도록 몸 높이를 자동으로 맞춘다.
 */
function walkPoses(): Pose<SuccubusPart>[] {
  // 앞다리 기준 한 주기 (뒷다리는 4프레임 늦다)
  const thigh = [20, 12, 2, -8, -18, -10, 6, 16]
  const bend = [0, -4, 0, 0, -6, -40, -52, -22]
  const swing = [-8, -5, 0, 4, 8, 5, 0, -4]
  const wing = [3, 6, 9, 6, 3, 6, 9, 6]
  const tail = [-4, -2, 2, 4, 4, 2, -2, -4]
  const hair = [1, 0, -1, -2, -1, 0, 1, 2]
  const ground = Math.max(foot.front[1], foot.back[1])
  return thigh.map((_, t) => {
    const b = (t + 4) % 8
    const front = leg('front', thigh[t], bend[t])
    const back = leg('back', thigh[b], bend[b])
    // 낮은 쪽 발이 원래 바닥에 닿게 몸 전체를 내린다
    const drop = Math.max(0, Math.round(ground - Math.max(front.footY, back.footY)))
    const down = (p: PartPose): PartPose => ({ ...p, dy: (p.dy ?? 0) + drop })
    return {
      parts: {
        ...upper(drop, {
          wing: { rot: wing[t] },
          tail: { rot: tail[t] },
          hairBack: { rot: hair[t] },
          // 팔은 다리와 반대로 흔든다 (앞다리가 앞으로 나가면 앞팔은 뒤로)
          ...arm(swing[t], swing[t] * 1.3, 0, drop),
        }),
        thighFront: down(front.thigh), shinFront: down(front.shin),
        thighBack: { ...down(back.thigh), solidColor: backLegShadow },
        shinBack: { ...down(back.shin), solidColor: backLegShadow },
      },
    }
  })
}

/** 공격처럼 몸 전체가 앞뒤로 움직일 때: 다리도 같은 dx 로 옮겨 골반이 갈라지지 않게 한다 */
const whole = (dy: number, extra: Pose<SuccubusPart>['parts'] = {}, dx = 0) => ({
  ...together(upperParts, dy, extra, dx),
  thighFront: { dx }, shinFront: { dx }, thighBack: { dx }, shinBack: { dx },
})

function classify(x: number, y: number): SuccubusPart {
  // 꼬리: 엉덩이 뒤에서 나와 뒤(오른쪽)로 휘어 올라간 화살촉 끝
  if (y >= 74 && x >= 62) return 'tail'
  if (y >= 88 && y <= 99 && x >= 52) return 'tail'

  // 다리: 골반 아래 허벅지, 무릎(100줄) 아래는 앞·뒤 정강이 (경계는 아래로 갈수록 왼쪽으로 기운다)
  if (y >= 100) return x <= 45 - (y - 100) * 0.2 ? 'shinFront' : 'shinBack'
  if (y >= 78 && x >= 25 && x <= 51) return 'thighFront'

  // 내민 팔: 어깨에서 내려온 위팔과, 팔꿈치부터 앞으로 내민 아래팔·손
  if (y >= 55 && y <= 70 && x >= 20 && x <= 31 && !(y <= 60 && x <= 22)) return 'upperArm'
  if (y >= 63 && y <= 81 && x <= 19) return 'forearm'
  if (y >= 66 && y <= 81 && x <= 24) return 'forearm'

  // 허리에 얹은 뒤쪽 팔
  if (y >= 62 && y <= 78 && x >= 42 && x <= 51) return 'armBack'

  // 머리: 뿔·얼굴·귀·앞머리, 왼쪽 어깨로 내려온 머리 다발
  if (y <= 50) return 'head'
  if (y <= 66 && x <= 21) return 'head'

  // 등 뒤: 날개(어두운 막)와 뒤로 흘러내린 머리
  if (y >= 51 && y <= 97 && x >= 57) return 'wing'
  if (y >= 51 && x >= 46) return 'hairBack'
  return 'body'
}

export const succubusDef: RigDef<SuccubusPart> = {
  name: 'succubus',
  label: '서큐버스',
  palette: succubusPalette,
  rows: succubusRows,
  order: ['hairBack', 'wing', 'tail', 'thighBack', 'shinBack', 'shinFront', 'thighFront', 'body', 'armBack', 'head', 'upperArm', 'forearm'],
  labels: {
    hairBack: '뒷머리', wing: '날개', tail: '꼬리', thighBack: '뒷허벅지', shinBack: '뒷정강이·발',
    shinFront: '앞정강이·발', thighFront: '앞허벅지', body: '몸통', armBack: '허리에 얹은 팔',
    head: '머리·뿔', upperArm: '위팔', forearm: '아래팔·손',
  },
  pivots: {
    hairBack: [48, 40], wing: [56, 64], tail: [54, 88],
    thighBack: hip, shinBack: knee.back, thighFront: hip, shinFront: knee.front,
    body: [38, 80], armBack: [47, 60], head: [34, 54],
    upperArm: shoulder, forearm: elbow,
  },
  classify,
  fill(layers, owner, width) {
    // 뒷허벅지: 앞허벅지에 완전히 가려 그림이 없다. 앞허벅지를 그대로 복사해 뒤에 둔다(평소엔 가려지고, 다리를 벌리면 드러난다).
    for (let i = 0; i < owner.length; i++) if (owner[i] === 'thighFront' && !layers.thighBack[i]) layers.thighBack[i] = layers.thighFront[i]
    // 무릎: 허벅지와 정강이를 몇 줄씩 서로 겹쳐, 무릎을 굽혀도 틈이 안 보이게 한다
    const overlap = (part: SuccubusPart, over: SuccubusPart, y0: number, y1: number) => {
      for (let y = y0; y <= y1; y++) for (let x = 0; x < width; x++) {
        const i = y * width + x
        if (owner[i] === over && !layers[part][i]) layers[part][i] = layers[over][i]
      }
    }
    overlap('shinFront', 'thighFront', 96, 99)
    overlap('shinBack', 'thighFront', 96, 99)
    overlap('thighFront', 'shinFront', 100, 103)
    overlap('thighBack', 'shinBack', 100, 103)
  },
  // 가려진 자리는 파츠별로 이어 그린다 (사양: 서큐버스부터 모든 새 캐릭터에 적용)
  extendHidden: { depth: 6, outline: succubusPalette[0] },
  pad: { left: 24, right: 8, top: 6, bottom: 4 },
  glow: { part: 'forearm', center: [4, 71], colors: [] },
  muzzle: { part: 'forearm', point: [2, 71], attackFrame: 4 },
  windupFrames: 3,
  scale: 0.5,
  animations: [
    {
      name: 'idle', label: '대기', frameMs: 220,
      poses: [
        { parts: upper(0) },
        { parts: upper(1, { wing: { rot: 5 }, tail: { rot: 4 }, hairBack: { rot: -1 } }) },
        { parts: upper(2, { wing: { rot: 10 }, tail: { rot: 7 }, hairBack: { rot: -2 }, ...arm(3, 4, 0, 2) }) },
        { parts: upper(1, { wing: { rot: 5 }, tail: { rot: 3 }, hairBack: { rot: -1 } }) },
      ],
    },
    { name: 'walk', label: '걷기 (진행 방향)', frameMs: 110, poses: walkPoses() },
    {
      // 매혹 키스: 손끝을 입술로 가져가며 몸을 뒤로 젖히고(1~3), 앞으로 내던지듯 팔을 뻗어 하트를 날린 뒤(4~6), 돌아온다(7~8)
      name: 'attack', label: '공격 (매혹 키스)', frameMs: 90,
      poses: [
        { parts: whole(1, { ...arm(20, 50, 1, 1), head: { rot: -2 }, wing: { rot: 4 }, tail: { rot: 3 } }, 1) },
        { parts: whole(1, { ...arm(40, 100, 2, 1), head: { rot: -4 }, wing: { rot: 9 }, tail: { rot: 6 } }, 2) },
        { parts: whole(2, { ...arm(55, 140, 2, 2), head: { rot: -5 }, wing: { rot: 13 }, tail: { rot: 8 } }, 2) },
        { parts: whole(1, { ...arm(25, 40, 0, 1), head: { rot: -1 }, wing: { rot: 5 }, tail: { rot: 2 } }, 0) },
        { parts: whole(0, { ...arm(8, 12, -2), head: { rot: 2 }, wing: { rot: -4 }, tail: { rot: -6 } }, -2), glow: 1 },
        { parts: whole(0, { ...arm(4, 6, -3), head: { rot: 3 }, wing: { rot: -2 }, tail: { rot: -8 } }, -3), glow: 1 },
        { parts: whole(1, { ...arm(2, 2, -2, 1), head: { rot: 2 }, wing: { rot: 0 }, tail: { rot: -5 } }, -2), glow: 0.5 },
        { parts: whole(1, { ...arm(0, 0, -1, 1), head: { rot: 1 }, wing: { rot: 3 }, tail: { rot: -2 } }, -1) },
      ],
    },
  ],
}

export const succubusRig = new Rig(succubusDef)

// 앞다리의 채움 도트에는 복사된 외곽선만 제거한다.
const outlines = new Set([0, 1, 2, 3, 4, 5, 10].map(index => succubusPalette[index]))
const replacements: Partial<Record<SuccubusPart, Layer>> = {}
const { layers, filled, w } = succubusRig
for (const part of ['thighFront', 'shinFront'] as const) {
  const layer = layers[part]
  const tights = layer.flatMap((color, i) =>
    color && !outlines.has(color) ? [{ x: i % w, y: Math.floor(i / w), color }] : [],
  )
  replacements[part] = layer.map((color, i) => {
    if (!filled[part][i] || !color || !outlines.has(color)) return null
    const x = i % w
    const y = Math.floor(i / w)
    let distance = Infinity
    let replacement: string | null = null
    for (const shade of tights) {
      const d = (shade.x - x) ** 2 + (shade.y - y) ** 2
      if (d >= distance) continue
      replacement = shade.color
      distance = d
    }
    return replacement
  })
}
const filledOutline = { colors: outlines, replacements }
for (const pose of succubusRig.animation('walk').poses) pose.filledOutline = filledOutline
