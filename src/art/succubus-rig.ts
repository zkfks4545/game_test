// 서큐버스 리그 (드라큘라와 같은 다중 키포즈 + 파츠리깅 보간 방식)
// - 대기(6F): 반측면 기준 원화(90x133, succubus-side-source)를 12파츠로 나눠 움직인다. Idle F1 = 원화(0 diff).
// - 걷기(8F): 걷기 키포즈 원화(87x134, succubus-walk-source)를 허벅지·정강이 단위로 나누고,
//   골반·무릎 관절을 돌려 접지 → 체중 받기 → 교차 → 반대발 접지 사이클을 만든다.
// - 공격(8F · 매혹 키스): 대기 리그로 손을 입술로 가져가는 준비 2프레임 → 매혹 키스 키포즈(110x134,
//   succubus-attack-source)의 파츠를 이동·회전·스케일 보간해 진입·정점·발사·여운·복귀 → 대기 자세로 안착.
// 세 원화 모두 왼쪽(진행 방향)을 보고, 메인 프레임 좌표는 대기 원화 기준이다. 게임에서는 0.5배로 그린다.
import { succubusPalette, succubusRows } from './succubus-side-source.ts'
import { succubusWalkRows } from './succubus-walk-source.ts'
import { succubusAttackRows } from './succubus-attack-source.ts'
import { succubusIdlePartRows, succubusWalkPartRows, succubusKissPartRows } from './succubus-partmap.ts'
import { Rig, together } from './rig.ts'
import type { Layer, PartPose, Pose, RigDef } from './rig.ts'

type Paint = (x: number, y: number, color: string) => void
type Pt = [number, number]

const outline = succubusPalette[0]
/** 귀걸이·팔찌·하트 장식의 금·빨강. 가려진 자리를 메울 때 늘이지 않는다 (번지면 장신구 줄무늬가 생긴다) */
const accents = ['#f3bb76', '#f9c87d', '#e7c88a', '#e84659', '#f55d66', '#b92a44', '#ffe9b2', '#dca576', '#fdc59d']
const rotate = ([x, y]: Pt, [cx, cy]: Pt, deg: number): Pt => {
  const r = deg * Math.PI / 180
  return [(x - cx) * Math.cos(r) - (y - cy) * Math.sin(r) + cx, (x - cx) * Math.sin(r) + (y - cy) * Math.cos(r) + cy]
}

/** 보조 리그의 포즈를 메인 프레임 좌표(원화 기준 ox, oy 만큼 옮겨) 위에 합성한다 */
function paintRigOn<P extends string>(paint: Paint, subRig: Rig<P>, pose: Pose<P>, ox: number, oy: number) {
  const px = subRig.render(pose)
  const { frameW: kw, frameH: kh } = subRig
  const { left, top } = subRig.def.pad
  for (let y = 0; y < kh; y++) {
    for (let x = 0; x < kw; x++) {
      const c = px[y * kw + x]
      if (c) paint(x - left + ox, y - top + oy, c)
    }
  }
}

// ── 1. 걷기 키포즈 리그 (87x134) ─────────────────────────────────────────────────────────
type WalkPart =
  | 'hairBack' | 'wing' | 'tail' | 'thighBack' | 'shinBack' | 'thighFront' | 'shinFront'
  | 'body' | 'armBack' | 'head' | 'armFront'

const walkJoint = {
  hip: { front: [33, 85] as Pt, back: [38, 87] as Pt },
  knee: { front: [27, 107] as Pt, back: [40, 112] as Pt },
  foot: { front: [14, 131] as Pt, back: [44, 131] as Pt },
}
/** 걷기 키포즈 파트맵 글자 → 파츠 (succubus-partmap.ts) */
const WALK_CODE: Record<string, WalkPart> = { H: 'hairBack', w: 'wing', t: 'tail', a: 'armBack', b: 'thighBack', S: 'shinBack', s: 'shinFront', f: 'thighFront', B: 'body', h: 'head', F: 'armFront' }

/** 메움에 쓸 수 있는 색 (외곽선·장신구 색은 늘이지 않는다) */
const flat = (c: string | null | undefined) => !!c && c !== outline && !accents.includes(c)
/** 줄 y 에서 파츠의 원화 도트 폭 [왼쪽, 오른쪽] */
function partSpan<P extends string>(owner: (P | null)[], w: number, part: P, y: number): [number, number] {
  let lo = w, hi = -1
  for (let x = 0; x < w; x++) if (owner[y * w + x] === part) { lo = Math.min(lo, x); hi = Math.max(hi, x) }
  return [lo, hi]
}
/**
 * 세로 음영 잇기: 기준 줄(from)에서 파츠가 차지한 칸마다, 그 칸의 원화 색을 위쪽 stop 줄까지 이어 칠한다 (covers 파츠에 가려진 자리만).
 * 허벅지·팔처럼 길쭉한 파츠는 음영이 길이 방향으로 흐르므로(왼쪽 그림자·가운데 밝음·오른쪽 음영) 가려진 윗부분도 같은 결로 이어진다.
 */
function continuePartUp<P extends string>(layers: Record<P, Layer>, owner: (P | null)[], w: number, part: P, from: number, stop: number, covers: Set<P | null>) {
  const [lo, hi] = partSpan(owner, w, part, from)
  for (let x = lo; x <= hi; x++) {
    let src: string | null = null
    for (let y = from; y < from + 4 && !src; y++) if (owner[y * w + x] === part && flat(layers[part][y * w + x])) src = layers[part][y * w + x]
    if (!src) continue
    for (let y = from - 1; y >= stop; y--) {
      const i = y * w + x
      if (layers[part][i] || !covers.has(owner[i])) continue
      layers[part][i] = src
    }
  }
}

/** 앞다리 색을 뒷다리 색으로: 두 다리의 실제 색을 밝기 순서로 맞대어 바꾼다 (가려진 뒷허벅지를 앞허벅지 모양으로 메울 때) */
function shadeMap(from: Layer, to: Layer): Map<string, string> {
  const lum = (c: string) => { const n = parseInt(c.slice(1, 7), 16); return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 }
  const ranked = (layer: Layer) => {
    const count = new Map<string, number>()
    for (const c of layer) if (c && c !== outline) count.set(c, (count.get(c) ?? 0) + 1)
    return [...count.keys()].sort((a, b) => lum(a) - lum(b))
  }
  const src = ranked(from)
  const dst = ranked(to)
  return new Map(src.map((c, i) => [c, dst[Math.round(i / Math.max(1, src.length - 1) * (dst.length - 1))]]))
}

export const succubusWalkKeyRig = new Rig<WalkPart>({
  name: 'succubus-walk-key',
  label: '서큐버스 걷기 키포즈',
  palette: succubusPalette,
  rows: succubusWalkRows,
  // 앞팔은 원화에서 어깨가 머리 다발에 덮여 있으므로 머리보다 먼저 그린다
  order: ['hairBack', 'wing', 'tail', 'armBack', 'thighBack', 'shinBack', 'shinFront', 'thighFront', 'body', 'armFront', 'head'],
  labels: {
    hairBack: '뒷머리', wing: '날개', tail: '꼬리', thighBack: '뒷허벅지', shinBack: '뒷정강이·발',
    shinFront: '앞정강이·발', thighFront: '앞허벅지', body: '몸통·비키니', armBack: '뒤로 흔드는 팔',
    head: '머리·뿔', armFront: '앞으로 흔드는 팔',
  },
  pivots: {
    hairBack: [48, 42], wing: [52, 64], tail: [50, 96],
    thighBack: walkJoint.hip.back, shinBack: walkJoint.knee.back,
    thighFront: walkJoint.hip.front, shinFront: walkJoint.knee.front,
    body: [34, 80], armBack: [39, 60], head: [30, 56], armFront: [19, 67],
  },
  // 도트 단위 파트맵 (외곽선 기준 분할, scripts/sprite/succubus/segment-succubus.mjs)
  classify: (x, y) => WALK_CODE[succubusWalkPartRows[y]?.[x]] ?? 'body',
  fill(layers, owner, w) {
    // 메운 픽셀은 키포즈에서 앞 파츠에 가려진 자리에만 둔다 (움직이지 않으면 키포즈 원화 그대로)
    const covers = new Set<WalkPart | null>(['thighFront', 'shinFront', 'body', 'head', 'armFront'])
    const span = (part: WalkPart, y: number) => partSpan(owner, w, part, y)
    const continueUp = (part: WalkPart, from: number, stop: number) => continuePartUp(layers, owner, w, part, from, stop, covers)
    // 앞허벅지 윗면: 골반·비키니 밑으로 들어가는 부분 (91줄 허벅지 폭 그대로 79줄까지)
    continueUp('thighFront', 91, 79)
    // 앞팔 어깨: 머리 다발 밑으로 들어가는 부분 (72줄 팔 폭 그대로 64줄까지)
    continueUp('armFront', 72, 64)
    // 뒷허벅지: 앞허벅지에 가려 100줄 위가 없다. 골반(85줄, 관절 38칸을 가운데로 30~46칸)에서 무릎 위 보이는 뒷허벅지 폭까지
    // 양쪽 가장자리를 곧게 좁히고, 같은 높이 앞허벅지의 음영(가로 위치 비율이 같은 칸)을 뒷다리 색으로 바꿔 칠한다
    const toBack = shadeMap(layers.thighFront, layers.shinBack)
    const yB = walkJoint.knee.back[1] - 1
    const [bL, bR] = span('thighBack', yB)
    const [yT, tL, tR] = [85, 30, 46]
    for (let y = yT; y <= yB; y++) {
      const k = (y - yT) / (yB - yT)
      const lo = Math.round(tL + (bL - tL) * k), hi = Math.round(tR + (bR - tR) * k)
      const [fl, fh] = span('thighFront', Math.min(106, Math.max(91, y)))
      if (hi < lo || fh < fl) continue
      for (let x = lo; x <= hi; x++) {
        const i = y * w + x
        if (layers.thighBack[i] || !covers.has(owner[i])) continue
        const t = hi === lo ? 0.5 : (x - lo) / (hi - lo)
        const fy = Math.min(106, Math.max(91, y))
        let c = layers.thighFront[fy * w + Math.round(fl + t * (fh - fl))]
        if (!flat(c)) c = layers.thighFront[fy * w + Math.round(fl + t * (fh - fl)) + (t < 0.5 ? 1 : -1)]
        if (flat(c)) layers.thighBack[i] = toBack.get(c!) ?? c
      }
    }
    // 무릎: 허벅지와 정강이를 몇 줄씩 겹쳐 굽혀도 틈이 안 보이게 한다. 실루엣 가장자리 픽셀은 겹치지 않고,
    // 겹치는 폭은 받는 파츠의 무릎 줄 폭 안으로만 둔다 (넘치면 무릎을 굽힐 때 앞으로 지느러미처럼 튀어나온다)
    const edge = (i: number) => [i - 1, i + 1, i - w, i + w].some((n) => !owner[n])
    const overlap = (part: WalkPart, from: WalkPart, y0: number, y1: number) => {
      const row = y0 < y1 && y1 < h(part) ? y1 + 1 : y0 - 1
      let lo = w, hi = -1
      for (let x = 0; x < w; x++) if (owner[row * w + x] === part) { lo = Math.min(lo, x); hi = Math.max(hi, x) }
      for (let y = y0; y <= y1; y++) for (let x = Math.max(0, lo); x <= Math.min(w - 1, hi); x++) {
        const i = y * w + x
        if (owner[i] === from && !layers[part][i] && !edge(i)) layers[part][i] = layers[from][i]
      }
    }
    // 받는 파츠가 정강이면 무릎 아래 줄(y1+1), 허벅지면 무릎 위 줄(y0-1)의 폭을 쓴다
    const h = (part: WalkPart) => (part === 'shinFront' || part === 'shinBack' ? Infinity : -Infinity)
    overlap('shinFront', 'thighFront', walkJoint.knee.front[1] - 4, walkJoint.knee.front[1] - 1)
    overlap('thighFront', 'shinFront', walkJoint.knee.front[1], walkJoint.knee.front[1] + 3)
    overlap('shinBack', 'thighBack', walkJoint.knee.back[1] - 4, walkJoint.knee.back[1] - 1)
    overlap('thighBack', 'shinBack', walkJoint.knee.back[1], walkJoint.knee.back[1] + 3)
  },
  // 주변 색 늘이기는 회전 폭만큼(2~3칸)만 쓴다. 깊게 늘이면 마름모꼴 단색 덩어리·줄무늬가 생긴다.
  // 허벅지·팔 윗면과 뒷허벅지는 fill 에서 음영을 이어 칠했으므로 더 번지지 않게 한다
  extendHidden: { depth: 3, outline, partDepth: { thighBack: 0, thighFront: 1, armFront: 0, head: 2 }, keepColors: accents },
  protectOutlineEdges: true,
  pad: { left: 20, right: 20, top: 10, bottom: 6 },
  windupFrames: 0,
  animations: [{ name: 'idle', label: 'walk-key', frameMs: 100, poses: [{ parts: {} }] }],
})

/** 걷기 키포즈 다리 한쪽: 허벅지는 골반 기준 thigh°, 정강이는 돌아간 무릎에 붙여 (thigh + bend)°. +는 발이 앞(왼쪽)으로 */
function walkLeg(side: 'front' | 'back', thigh: number, bend: number) {
  const { hip, knee, foot } = walkJoint
  const k = rotate(knee[side], hip[side], thigh)
  const f = rotate(foot[side], knee[side], thigh + bend)
  return {
    thigh: { rot: thigh } as PartPose,
    shin: { rot: thigh + bend, dx: Math.round(k[0] - knee[side][0]), dy: Math.round(k[1] - knee[side][1]) } as PartPose,
    footY: f[1] - knee[side][1] + k[1],
  }
}

// ── 2. 매혹 키스 키포즈 리그 (110x134) ───────────────────────────────────────────────────
type KissPart =
  | 'wingBack' | 'hairBack' | 'tail' | 'legBack' | 'legFront' | 'body' | 'armBack' | 'head' | 'wingFront' | 'armFront'

/** 매혹 키스 키포즈 파트맵 글자 → 파츠 (succubus-partmap.ts) */
const KISS_CODE: Record<string, KissPart> = { W: 'wingBack', H: 'hairBack', t: 'tail', b: 'legBack', f: 'legFront', B: 'body', a: 'armBack', h: 'head', w: 'wingFront', F: 'armFront' }

export const succubusKissKeyRig = new Rig<KissPart>({
  name: 'succubus-kiss-key',
  label: '서큐버스 매혹 키스 키포즈',
  palette: succubusPalette,
  rows: succubusAttackRows,
  order: ['wingBack', 'hairBack', 'tail', 'legBack', 'legFront', 'body', 'armBack', 'head', 'wingFront', 'armFront'],
  labels: {
    wingBack: '오른쪽 날개', hairBack: '뒷머리', tail: '꼬리', legBack: '오른다리', legFront: '왼다리',
    body: '몸통·비키니', armBack: '허리에 얹은 팔', head: '머리·뿔', wingFront: '왼쪽 날개', armFront: '키스하는 팔',
  },
  pivots: {
    wingBack: [72, 56], hairBack: [63, 44], tail: [70, 93],
    legBack: [60, 87], legFront: [43, 88],
    body: [48, 78], armBack: [60, 58], head: [46, 57], wingFront: [20, 66], armFront: [32, 63],
  },
  // 도트 단위 파트맵 (외곽선 기준 분할, scripts/sprite/succubus/segment-succubus.mjs)
  classify: (x, y) => KISS_CODE[succubusKissPartRows[y]?.[x]] ?? 'body',
  fill(layers, owner, w) {
    // 양다리 윗면: 골반·비키니 밑으로 들어가는 부분을 허벅지 음영 그대로 위로 잇는다 (움직이지 않으면 원화 그대로)
    const covers = new Set<KissPart | null>(['body', 'legFront', 'armBack', 'head', 'wingFront', 'armFront'])
    continuePartUp(layers, owner, w, 'legFront', 89, 80, covers)
    continuePartUp(layers, owner, w, 'legBack', 88, 79, covers)
  },
  // 주변 색 늘이기: 회전 폭만큼(3칸). 키스하는 손이 비켜나며 드러나는 얼굴 옆·왼쪽 날개·가슴은 손이 움직이는 폭(5칸)까지.
  // 다리 윗면은 fill 에서 음영을 이어 칠했으므로 더 번지지 않게 한다
  extendHidden: { depth: 3, outline, partDepth: { legFront: 1, legBack: 1, head: 5, wingFront: 5, body: 4 }, keepColors: accents },
  protectOutlineEdges: true,
  pad: { left: 20, right: 20, top: 10, bottom: 6 },
  windupFrames: 0,
  animations: [{ name: 'idle', label: 'kiss-key', frameMs: 90, poses: [{ parts: {} }] }],
})

// ── 3. 메인 리그 (대기 원화 90x133) ──────────────────────────────────────────────────────
export type SuccubusPart =
  | 'hairBack' | 'wing' | 'tail' | 'thighBack' | 'shinBack' | 'thighFront' | 'shinFront'
  | 'body' | 'armBack' | 'head' | 'upperArm' | 'forearm'

const ALL_PARTS: SuccubusPart[] = ['hairBack', 'wing', 'tail', 'thighBack', 'shinBack', 'thighFront', 'shinFront', 'body', 'armBack', 'head', 'upperArm', 'forearm']
const upperParts: SuccubusPart[] = ['hairBack', 'wing', 'tail', 'body', 'armBack', 'head', 'upperArm', 'forearm']
const hip: Pt = [40, 82]
const shoulder: Pt = [23, 58]
const elbow: Pt = [20, 68]
const upper = (dy: number, extra: Pose<SuccubusPart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

/** 앞팔: 위팔은 어깨 기준 upper°, 아래팔은 돌아간 팔꿈치에 붙여 fore° (+는 손이 위로) */
function arm(upperRot: number, foreRot: number, dx = 0, dy = 0): { upperArm: PartPose; forearm: PartPose } {
  const e = rotate(elbow, shoulder, upperRot)
  return {
    upperArm: { rot: upperRot, dx, dy },
    forearm: { rot: foreRot, dx: Math.round(e[0] - elbow[0]) + dx, dy: Math.round(e[1] - elbow[1]) + dy },
  }
}

/** 보조 리그만 그리는 프레임: 메인 파츠는 모두 숨기고 맨 뒤 파츠 자리에 보조 리그를 합성한다 */
function keyFrame<P extends string>(subRig: Rig<P>, parts: Pose<P>['parts'], ox: number, oy: number, extra: Partial<Pose<SuccubusPart>> = {}): Pose<SuccubusPart> {
  const hide = Object.fromEntries(ALL_PARTS.map((p) => [p, () => {}])) as NonNullable<Pose<SuccubusPart>['customParts']>
  return {
    parts: {},
    ...extra,
    customParts: { ...hide, hairBack: (p) => paintRigOn(p, subRig, { parts }, ox, oy) },
  }
}

/** 걷기 키포즈를 대기 원화 좌표에 맞추는 위치 (발바닥·골반 기준) */
const WALK_AT: Pt = [6, -1]
/** 매혹 키스 키포즈를 대기 원화 좌표에 맞추는 위치 */
const KISS_AT: Pt = [-8, -2]

/**
 * 걷기 8프레임: 키포즈(왼발 앞 접지)에서 시작해 체중 받기 → 교차 → 오른발 앞 접지 → … 로 돈다.
 * 앞·뒷다리 허벅지를 골반 기준으로 서로 반대로 돌려 두 발을 실제로 교대시키고, 앞으로 넘어오는 다리는 무릎을 굽혀 발을 든다.
 * 낮은 쪽 발이 키포즈의 바닥선에 닿도록 몸 높이를 자동으로 맞춘다.
 */
function walkKeyPoseList(): Pose<WalkPart>[] {
  // 키포즈 기준 각도 변화 (0 = 키포즈 그대로)
  const frontThigh = [0, -5, -12, -21, -28, -22, -10, -3]
  const frontBend = [0, 0, 0, 0, 0, -26, -40, -18]
  const backThigh = [0, 6, 15, 22, 28, 21, 10, 3]
  const backBend = [0, -24, -38, -16, 0, 0, 0, 0]
  // 팔: 어깨 관절에서 다리와 반대로 흔든다 (앞팔은 앞→뒤, 뒤팔은 뒤→앞). 10도 안쪽이라 손가락 도트가 흩어지지 않는다
  const armSwing = [0, -2, -5, -8, -10, -7, -4, -1]
  const wing = [0, 4, 7, 4, 0, 4, 7, 4]
  const hair = [0, 1, 2, 1, 0, 1, 2, 1]
  const tail = [0, -3, -5, -2, 2, 4, 2, 0]
  const ground = Math.max(walkJoint.foot.front[1], walkJoint.foot.back[1])
  return frontThigh.map((_, t) => {
    const front = walkLeg('front', frontThigh[t], frontBend[t])
    const back = walkLeg('back', backThigh[t], backBend[t])
    const drop = Math.round(ground - Math.max(front.footY, back.footY))
    const down = (p: PartPose): PartPose => ({ ...p, dy: (p.dy ?? 0) + drop })
    const parts: Pose<WalkPart>['parts'] = {
      ...together(['hairBack', 'wing', 'tail', 'body', 'head', 'armFront', 'armBack'] as WalkPart[], drop, {
        wing: { rot: wing[t] },
        hairBack: { rot: hair[t] },
        tail: { rot: tail[t] },
        // 팔은 어깨 관절을 축으로 돌린다 (옆으로 옮기면 어깨가 몸에서 떨어진다)
        armFront: { rot: armSwing[t] },
        armBack: { rot: -armSwing[t] },
      }),
      thighFront: down(front.thigh), shinFront: down(front.shin),
      thighBack: down(back.thigh), shinBack: down(back.shin),
    }
    return { parts }
  })
}
/** 걷기 8프레임의 걷기 키포즈 리그 포즈 (검수 스크립트에서 파츠별로 볼 수 있게 내보낸다) */
export const walkKeyPoses = walkKeyPoseList()

/**
 * 매혹 키스 키포즈 리그 포즈 (공격 3~7프레임). 0 = 키포즈 원형.
 * 진입·복귀는 날개를 뿌리 쪽으로 접고(회전 + 가로 축소) 두 발을 몸 쪽으로 모아 대기 실루엣에 가깝게 하고,
 * 발사는 키스한 손을 앞으로 내밀며 머리·몸통을 살짝 앞으로, 뒷머리·꼬리는 반대로 젖힌다.
 */
const fold = (amount: number): Pose<KissPart>['parts'] => ({
  wingBack: { rot: 22 * amount, sx: 1 - 0.3 * amount, sy: 1 - 0.12 * amount },
  wingFront: { rot: -18 * amount, sx: 1 - 0.35 * amount, sy: 1 - 0.1 * amount },
  legFront: { rot: -5 * amount, dx: Math.round(2 * amount) },
  legBack: { rot: 5 * amount, dx: -Math.round(2 * amount) },
})
export const kissKeyPoses: Pose<KissPart>['parts'][] = [
  // 진입: 날개를 반쯤 접은 채 몸을 살짝 젖히고, 손끝은 입술에
  { ...fold(0.6), body: { dx: 1 }, head: { dx: 1, rot: 3 }, hairBack: { dx: 1, rot: -2 }, armFront: { dx: 1, dy: 1, rot: 4 }, armBack: { dx: 1 }, tail: { rot: 4 } },
  // 정점: 키포즈 원형 (날개 활짝, 입술에 손)
  {},
  // 발사: 손바닥을 앞으로 내밀어 키스를 날린다
  { body: { dx: -1 }, head: { dx: -1, rot: -3 }, armFront: { dx: -3, dy: 1, rot: -3 }, armBack: { dx: -1 }, hairBack: { rot: 4 }, wingBack: { rot: -5 }, wingFront: { rot: 5 }, tail: { rot: -6 } },
  // 여운: 손이 더 나가며 날개·뒷머리가 반 박자 늦게 따라온다
  { body: { dx: -1 }, head: { dx: -1, rot: -2 }, armFront: { dx: -5, dy: 2, rot: -5 }, armBack: { dx: -1 }, hairBack: { rot: 5 }, wingBack: { rot: -2 }, wingFront: { rot: 2 }, tail: { rot: -3 } },
  // 복귀: 날개를 접고 팔을 내리며 대기 자세 쪽으로
  { ...fold(0.7), head: { rot: 1 }, armFront: { dx: -2, dy: 5, rot: -6 }, hairBack: { rot: 2 }, tail: { rot: 2 } },
]
/** 발사 프레임에서 키스한 손끝(키포즈 원화 좌표)이 메인 프레임 원화 좌표의 어디에 오는지 → 하트 투사체 출발점 */
const KISS_TIP: Pt = [10, 56]
function kissTipAt(parts: Pose<KissPart>['parts']): Pt {
  const [x, y] = succubusKissKeyRig.pointAt('armFront', KISS_TIP, { parts })
  return [x - succubusKissKeyRig.def.pad.left + KISS_AT[0], y - succubusKissKeyRig.def.pad.top + KISS_AT[1]]
}

/** 대기 원화 파트맵 글자 → 파츠 (succubus-partmap.ts) */
const IDLE_CODE: Record<string, SuccubusPart> = { H: 'hairBack', w: 'wing', t: 'tail', b: 'thighBack', S: 'shinBack', s: 'shinFront', f: 'thighFront', B: 'body', a: 'armBack', h: 'head', u: 'upperArm', F: 'forearm' }
const classifyIdle = (x: number, y: number): SuccubusPart => IDLE_CODE[succubusIdlePartRows[y]?.[x]] ?? 'body'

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
    thighBack: hip, shinBack: [47, 100], thighFront: hip, shinFront: [40, 100],
    body: [38, 80], armBack: [47, 60], head: [34, 54],
    upperArm: shoulder, forearm: elbow,
  },
  classify: classifyIdle,
  fill(layers, owner, width) {
    // 뒷허벅지: 앞허벅지에 가려 그림이 없다. 앞허벅지를 복사해 뒤에 둔다
    for (let i = 0; i < owner.length; i++) if (owner[i] === 'thighFront' && !layers.thighBack[i]) layers.thighBack[i] = layers.thighFront[i]
    // 무릎: 허벅지와 정강이를 몇 줄씩 서로 겹친다. 실루엣 가장자리 픽셀은 겹치지 않는다
    // (메운 픽셀이 빈칸에 닿으면 외곽선으로 마감되어, 대기 원화와 달라진다)
    const edge = (i: number) => [i - 1, i + 1, i - width, i + width].some((n) => !owner[n])
    const overlap = (part: SuccubusPart, over: SuccubusPart, y0: number, y1: number) => {
      for (let y = y0; y <= y1; y++) for (let x = 0; x < width; x++) {
        const i = y * width + x
        if (owner[i] === over && !layers[part][i] && !edge(i)) layers[part][i] = layers[over][i]
      }
    }
    overlap('shinFront', 'thighFront', 96, 99)
    overlap('shinBack', 'thighFront', 96, 99)
    overlap('thighFront', 'shinFront', 100, 103)
    overlap('thighBack', 'shinBack', 100, 103)
  },
  extendHidden: { depth: 8, outline, keepColors: accents },
  pad: { left: 26, right: 16, top: 8, bottom: 4 },
  glow: { part: 'forearm', center: [4, 71], colors: [] },
  muzzle: { part: 'forearm', point: [2, 71], attackFrame: 4 },
  // 준비 = 손을 입술로(2) + 키포즈 진입·정점(2). 전투에서 타격(하트 발사)은 타격 첫 프레임 = 발사 프레임(4)에 맞는다
  windupFrames: 4,
  scale: 0.625, // 2026-12-21: 0.5에서 1.25배
  animations: [
    {
      // 숨쉬기: 상체가 1~2도트 내려앉고 날개·꼬리·뒷머리가 반 박자 늦게 따라온다
      name: 'idle', label: '대기 (6F)', frameMs: 185,
      poses: [
        { parts: upper(0) },
        { parts: upper(0, { wing: { rot: 3 }, tail: { rot: 2 }, hairBack: { rot: -1 } }) },
        { parts: upper(1, { wing: { rot: 7 }, tail: { rot: 5 }, hairBack: { rot: -1 }, ...arm(2, 3, 0, 1) }) },
        { parts: upper(2, { wing: { rot: 10 }, tail: { rot: 7 }, hairBack: { rot: -2 }, ...arm(3, 4, 0, 2) }) },
        { parts: upper(1, { wing: { rot: 6 }, tail: { rot: 5 }, hairBack: { rot: -1 }, ...arm(2, 2, 0, 1) }) },
        { parts: upper(0, { wing: { rot: 2 }, tail: { rot: 2 } }) },
      ],
    },
    { name: 'walk', label: '걷기 (8F)', frameMs: 105, poses: walkKeyPoses.map((p) => keyFrame(succubusWalkKeyRig, p.parts, WALK_AT[0], WALK_AT[1])) },
    {
      // 매혹 키스: 손끝을 입술로 가져가며 몸을 젖히고(1~2) → 키스 키포즈로 날개를 펴며 진입(3) → 정점(4)
      // → 손을 앞으로 내던져 하트 발사(5) → 여운(6) → 날개를 접으며 복귀(7) → 대기 자세 안착(8)
      name: 'attack', label: '공격 (매혹 키스 · 8F)', frameMs: 95,
      poses: [
        // 준비 1·2 (대기 리그): 손끝을 입술로 가져가며 몸을 뒤로 젖히고 날개를 모은다
        { parts: upper(1, { ...arm(12, 50, 1, 1), head: { rot: 2 }, wing: { rot: 5 }, tail: { rot: 4 }, hairBack: { rot: -1 } }, 1) },
        { parts: upper(1, { ...arm(24, 105, 2, 1), head: { rot: 3, dx: 1 }, wing: { rot: 9 }, tail: { rot: 6 }, hairBack: { rot: -2 } }, 1) },
        // 키 3~7 (매혹 키스 키포즈 리그): 진입 → 정점 → 발사 → 여운 → 복귀
        ...kissKeyPoses.map((parts, k) => {
          const release = k === 2 || k === 3
          // 메인 리그의 아래팔(손끝 [2,71])을 키스한 손끝 자리로 옮겨 둔다 — 그리지는 않고 투사체·반짝임 위치만 쓴다
          const [tx, ty] = kissTipAt(parts)
          return keyFrame(succubusKissKeyRig, parts, KISS_AT[0], KISS_AT[1], {
            glow: k === 2 ? 1 : k === 3 ? 0.6 : k === 4 ? 0.2 : 0,
            parts: release ? { forearm: { dx: tx - 2, dy: ty - 71 } } : {},
          })
        }),
        // 안착 (대기 리그): 팔을 내리며 대기 자세로
        { parts: upper(0, { ...arm(6, 8, -1, 0), head: { rot: -1 }, wing: { rot: 4 }, tail: { rot: -2 }, hairBack: { rot: 1 } }) },
      ],
    },
  ],
}

export const succubusRig = new Rig(succubusDef)
