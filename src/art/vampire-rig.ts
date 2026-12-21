// 뱀파이어 리그: 원본 시안(74x104) + 마파헌치 키포즈 시안(151x92) 이중 시안을 파츠 분할해
// idle(6F) · walk(8F) · attack(키포즈 ↔ 대기 파츠리깅 보간 마파헌치 7F)을 만든다.
import { vampirePalette, vampireRows } from './vampire-source.ts'
import { vampireMappaRows } from './vampire-mappa-source.ts'
import { vampireWalkRows } from './vampire-walk-source.ts'
import { Rig, together } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

type VampirePart =
  | 'afterimage'
  | 'capeBack'
  | 'wingBack'
  | 'wingFront'
  | 'hairBack'
  | 'legBack'
  | 'legFront'
  | 'body'
  | 'armBack'
  | 'head'
  | 'armFront'
  | 'orb'
  | 'fx'

type Paint = (x: number, y: number, color: string) => void

const upperParts: VampirePart[] = ['capeBack', 'wingBack', 'wingFront', 'hairBack', 'body', 'armBack', 'head', 'armFront', 'orb']
const outline = vampirePalette[0]
const darkPlum = '#42223d'
const capeRed = '#8f223d'
const bodyPlum = '#2c1529'
const sleeveHi = '#572f50'
const goldBright = '#ebb85b'
const goldShade = '#b87f35'
const laceWhite = '#f4ebd0'
const laceShade = '#cfc0a0'
const skinTone = '#e2d5f2'
const skinShade = '#c0add4'
const skinDeep = '#9f8ab8'
const bootWine = '#b42e4c'
const bootDeep = '#68182e'

const upper = (dy: number, extra: Pose<VampirePart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

/** 임시 픽셀 버퍼에 색을 채운 뒤, 바깥 테두리에 1px outline(#1c0c14)을 깔끔하게 둘러 출력하는 헬퍼 */
function paintOutlined(paint: Paint, draw: (put: (x: number, y: number, color: string) => void) => void) {
  const buf = new Map<string, { x: number; y: number; c: string }>()
  const put = (x: number, y: number, c: string) => {
    const rx = Math.round(x)
    const ry = Math.round(y)
    buf.set(`${rx},${ry}`, { x: rx, y: ry, c })
  }
  draw(put)
  for (const { x, y } of buf.values()) {
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const key = `${x + ox},${y + oy}`
      if (!buf.has(key)) paint(x + ox, y + oy, outline)
    }
  }
  for (const { x, y, c } of buf.values()) {
    paint(x, y, c)
  }
}

/** 두 점 사이를 굵은 픽셀 캡슐로 채운다 (직선 관절/소매/다리용) */
function drawCapsule(
  put: (x: number, y: number, color: string) => void,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r0: number,
  r1: number,
  colorAt: (t: number, dx: number, dy: number) => string,
) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const cx = x0 + (x1 - x0) * t
    const cy = y0 + (y1 - y0) * t
    const r = r0 + (r1 - r0) * t
    const ri = Math.ceil(r)
    for (let dy = -ri; dy <= ri; dy++) {
      for (let dx = -ri; dx <= ri; dx++) {
        if (dx * dx + dy * dy <= r * r + 0.35) {
          put(cx + dx, cy + dy, colorAt(t, dx, dy))
        }
      }
    }
  }
}

/**
 * 다리 길이 1.25배 (2026-12-04). 원본 시안의 74..90행(허벅지~부츠목)을 23행으로 늘리고
 * 발(91..96행)은 그대로 6행 아래로 내렸다 (vampire-source.ts). 늘어난 행 수.
 */
const LEG_EXTRA = 6
/** 늘린 뒤의 행 → 늘리기 전 시안 행. 다리 파츠 분할을 원래 기준으로 판정할 때 쓴다. */
const legSrcY = (y: number) =>
  y < 74 ? y : y < 74 + 17 + LEG_EXTRA ? 74 + Math.floor((y - 74) * 17 / (17 + LEG_EXTRA)) : y - LEG_EXTRA

/** 2-관절 런지 다리(허벅지 피부 + 금/적 레이스업 롱부츠 + 굽/발)를 포즈에 맞춰 직접 그린다 */
function paintArticulatedLeg(
  paint: Paint,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  ankleX: number,
  ankleY: number,
  toeX: number,
  toeY: number,
  isFront: boolean,
) {
  // 다리 1.25배: 포즈 좌표는 늘리기 전 기준이다. 발목·발끝은 LEG_EXTRA만큼, 무릎은 비례해서 내린다
  const reach = ankleY - hipY
  if (reach > 0) kneeY += Math.round(LEG_EXTRA * (kneeY - hipY) / reach)
  ankleY += LEG_EXTRA
  toeY += LEG_EXTRA
  paintOutlined(paint, (put) => {
    // 1. 허벅지(피부 + 음영) — 무릎 바로 위까지
    const thighEndX = hipX + (kneeX - hipX) * 0.85
    const thighEndY = hipY + (kneeY - hipY) * 0.85
    drawCapsule(put, hipX, hipY, thighEndX, thighEndY, 3.2, 2.7, (_t, dx) => {
      if (isFront) return dx < 0 ? skinTone : skinShade
      return dx < -1 ? skinTone : dx < 1 ? skinShade : skinDeep
    })
    // 2. 무릎 아래 부츠 상단 커프 & 정강이 (원작 고딕 레이스업 롱부츠 디테일)
    const bootTopX = hipX + (kneeX - hipX) * 0.82
    const bootTopY = hipY + (kneeY - hipY) * 0.82
    drawCapsule(put, bootTopX, bootTopY, ankleX, ankleY, 3.0, 2.3, (t, dx) => {
      if (t < 0.14) return goldBright
      if (t < 0.22) return goldShade
      if (Math.abs(dx) <= 0.65 && t < 0.82) return t % 0.24 < 0.12 ? bootWine : '#e2d5f2'
      return dx < 0 ? darkPlum : bodyPlum
    })
    // 3. 발등 · 뒷굽 · 뾰족한 앞코
    drawCapsule(put, ankleX, ankleY, toeX, toeY - 1, 2.5, 1.4, (t, dx, dy) => {
      if (dy > 0.7) return bodyPlum
      if (t > 0.68 && dy < 0) return bootDeep
      return dx < 0 ? darkPlum : bodyPlum
    })
    // 부츠 상단 금색 커프 강조 & 굽 포인트
    put(bootTopX - 1, bootTopY, goldBright)
    put(bootTopX + 1, bootTopY, goldShade)
    put(ankleX, ankleY + 2, bodyPlum)
  })
}

/** 마파헌치 왼팔: 뒤로 당긴 코일링 팔 또는 앞으로 쭉 뻗은 스트레이트 정권 팔 */
function paintPunchArm(
  paint: Paint,
  shoulderX: number,
  shoulderY: number,
  elbowX: number,
  elbowY: number,
  wristX: number,
  wristY: number,
  fistDir: -1 | 1,
) {
  paintOutlined(paint, (put) => {
    // 1. 어깨 퍼프 & 상박 소매
    drawCapsule(put, shoulderX, shoulderY, elbowX, elbowY, 3.1, 2.4, (t, _dx, dy) => {
      if (t < 0.28) return dy < 0 ? capeRed : darkPlum
      return dy < 0 ? darkPlum : bodyPlum
    })
    // 2. 팔꿈치~손목(나팔 소매 + 붉은 안감 + 금색 커프스)
    drawCapsule(put, elbowX, elbowY, wristX, wristY, 2.5, 3.1, (t, _dx, dy) => {
      if (t > 0.84) return dy < 0 ? goldBright : goldShade
      if (t > 0.68) return capeRed
      return dy < 0 ? sleeveHi : darkPlum
    })
    // 3. 손목 흰 레이스 커프스
    const frillX = wristX + fistDir * 1.5
    drawCapsule(put, frillX, wristY - 2, frillX, wristY + 2, 1.5, 1.5, (_t, dx) =>
      dx === fistDir ? laceWhite : laceShade,
    )
    // 4. 꽉 쥔 정권 주먹 (가로 6x세로 5 덩어리 + 마디 하이라이트/음영)
    const fx = wristX + fistDir * 4.5
    const fy = wristY
    drawCapsule(put, wristX + fistDir * 2.5, fy, fx + fistDir * 1.8, fy, 2.7, 2.5, (t, dx, dy) => {
      if (dy > 1 || (dy === 1 && t > 0.35)) return skinDeep
      if (dy < 0 && t > 0.35) return '#ffffff'
      return dx * fistDir >= 0 ? skinTone : skinShade
    })
    put(fx, fy + 1, skinDeep)
    put(fx + fistDir, fy + 1, skinShade)
  })
}

/** 반동 뒷팔(뒤로 반대로 뻗지 않고, 앞가슴/어깨 앞으로 바짝 당겨 붙인 가드/추진 팔) */
function paintBackArm(
  paint: Paint,
  shoulderX: number,
  shoulderY: number,
  elbowX: number,
  elbowY: number,
  handX: number,
  handY: number,
) {
  paintOutlined(paint, (put) => {
    drawCapsule(put, shoulderX, shoulderY, elbowX, elbowY, 2.3, 2.0, (_t, _dx, dy) =>
      dy < 0 ? darkPlum : bodyPlum,
    )
    drawCapsule(put, elbowX, elbowY, handX, handY, 2.0, 2.3, (t, _dx, dy) => {
      if (t > 0.78) return goldShade
      return dy < 0 ? darkPlum : bodyPlum
    })
    drawCapsule(put, handX, handY, handX - 2, handY, 2.1, 1.8, (_t, _dx, dy) =>
      dy > 0 ? skinDeep : skinShade,
    )
  })
}

type KeyPart = 'capeBack' | 'wingBack' | 'hairBack' | 'legBack' | 'legFront' | 'body' | 'armBack' | 'head' | 'armFront'

/** 마파헌치 키포즈 시안(151x92) 전용 파츠 리그 — 파츠별 회전/이동/스쿼시&스트레치 보간용 */
export const keyRig = new Rig<KeyPart>({
  name: 'vampire-mappa-key',
  label: '뱀파이어 마파헌치 키포즈',
  palette: vampirePalette,
  rows: vampireMappaRows,
  order: ['capeBack', 'wingBack', 'hairBack', 'legBack', 'legFront', 'body', 'armBack', 'head', 'armFront'],
  labels: {
    capeBack: '망토',
    wingBack: '날개',
    hairBack: '뒷머리',
    legBack: '뒷다리',
    legFront: '앞다리',
    body: '몸통 · 스커트',
    armBack: '오른팔',
    head: '머리',
    armFront: '왼팔 정권',
  },
  pivots: {
    capeBack: [82, 46],
    wingBack: [80, 33],
    hairBack: [74, 22],
    legBack: [62, 70],
    legFront: [42, 66],
    body: [58, 52],
    armBack: [68, 44],
    head: [55, 24],
    armFront: [36, 40],
  },
  classify(x, y) {
    if (x >= 108 && y >= 31) return 'capeBack'
    if (x >= 96 && y >= 36) return 'capeBack'
    if (y >= 32 && y <= 35 && x <= 34) return 'armFront'
    if (y >= 36 && y <= 38 && x <= 37) return 'armFront'
    if (y >= 39 && y <= 46 && x <= 44) return 'armFront'
    if (y >= 37 && y <= 49 && x >= 55 && x <= 78) return 'armBack'
    if (y <= 24 && x >= 72) return 'hairBack'
    if (y >= 25 && y <= 29 && x >= 94) return 'hairBack'
    if (y >= 22 && y <= 35 && x >= 72 && x <= 107) {
      if (y <= 25 && x >= 72 && x <= 78) return 'hairBack'
      return 'wingBack'
    }
    if (y <= 35 && x <= 71) {
      if (y >= 34 && x >= 35 && x <= 38) return 'body'
      return 'head'
    }
    if (y >= 36 && y <= 37 && x >= 44 && x <= 68) {
      if (y === 37 && x <= 55) return 'body'
      return 'head'
    }
    if (y >= 64) {
      const thighSplit = y <= 65 ? 45 : y <= 67 ? 46 : y <= 69 ? 47 : 49
      if (x <= thighSplit) return 'legFront'
      if (y >= 71 && x >= 50 && x <= 95) return 'legBack'
      if (y === 70 && x >= 56 && x <= 90) return 'legBack'
      if (y >= 71 && x <= 53) return 'legFront'
    }
    if (y >= 36 && x >= 84) return 'capeBack'
    if (y >= 38 && y <= 61 && x >= 79) return 'capeBack'
    if (y >= 62 && x >= 83) return 'capeBack'
    return 'body'
  },
  fill(layers, owner, w) {
    // 몸통 어깨선(왼팔/오른팔 뒤쪽)과 치마 상단(다리 위), 망토 뒤쪽 연결부를 메워 회전 시 단면 노출 방지
    for (let y = 36; y <= 56; y++) {
      for (let x = 34; x <= 92; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' || owner[i] === 'armBack') layers.body[i] = bodyPlum
        if (owner[i] && owner[i] !== 'capeBack' && x >= 68 && y >= 34 && y <= 54) layers.capeBack[i] = y < 44 ? darkPlum : capeRed
      }
    }
    for (let y = 63; y <= 71; y++) {
      for (let x = 34; x <= 66; x++) {
        const i = y * w + x
        if (owner[i] === 'body') {
          if (x <= 48) layers.legFront[i] = skinShade
          else layers.legBack[i] = skinShade
        }
      }
    }
    for (let y = 20; y <= 36; y++) {
      for (let x = 66; x <= 84; x++) {
        const i = y * w + x
        if (owner[i] === 'head') {
          if (y <= 26) layers.hairBack[i] = '#4b132c'
          else layers.wingBack[i] = darkPlum
        }
      }
    }
  },
  extendHidden: { depth: 4, outline },
  preserveOutline: true,
  pad: { left: 16, right: 16, top: 10, bottom: 8 },
  windupFrames: 0,
  animations: [{ name: 'idle', label: 'key', frameMs: 100, poses: [{ parts: {} }] }],
})

/** 키포즈 리그 포즈를 메인 프레임 좌표(ox, oy) 위에 합성(솔리드 잔상 옵션 포함) */
function paintRigOn<P extends string>(
  paint: Paint,
  subRig: Rig<P>,
  pose: Pose<P>,
  ox: number,
  oy: number,
  solidBody?: string,
  solidEdge?: string,
) {
  const px = subRig.render(pose)
  const kw = subRig.frameW
  const kh = subRig.frameH
  const kPadL = subRig.def.pad.left
  const kPadT = subRig.def.pad.top
  for (let y = 0; y < kh; y++) {
    for (let x = 0; x < kw; x++) {
      const c = px[y * kw + x]
      if (!c) continue
      if (solidBody) {
        const edge =
          x === 0 || x === kw - 1 || y === 0 || y === kh - 1 ||
          !px[y * kw + x - 1] || !px[y * kw + x + 1] || !px[(y - 1) * kw + x] || !px[(y + 1) * kw + x]
        if (edge || (x + y) % 2 === 0) {
          paint(x - kPadL + ox, y - kPadT + oy, edge ? (solidEdge ?? solidBody) : solidBody)
        }
      } else {
        paint(x - kPadL + ox, y - kPadT + oy, c)
      }
    }
  }
}

const paintKeyRigPose = (paint: Paint, keyPose: Pose<KeyPart>, ox: number, oy: number, sb?: string, se?: string) =>
  paintRigOn(paint, keyRig, keyPose, ox, oy, sb, se)

type WalkPart = 'capeBack' | 'wingBack' | 'hairBack' | 'legBack' | 'legFront' | 'body' | 'armBack' | 'head' | 'armFront' | 'orb'

/** 보행(Walk Stride) 키포즈 시안(86x100) 전용 파츠 리그 — 다리 교차·팔 스윙·망토 흔들림 보간용 */
export const walkKeyRig = new Rig<WalkPart>({
  name: 'vampire-walk-key',
  label: '뱀파이어 보행 키포즈',
  palette: vampirePalette,
  rows: vampireWalkRows,
  order: ['capeBack', 'wingBack', 'hairBack', 'legBack', 'legFront', 'body', 'armBack', 'head', 'armFront', 'orb'],
  labels: {
    capeBack: '망토',
    wingBack: '날개',
    hairBack: '긴 뒷머리',
    legBack: '뒷다리',
    legFront: '앞다리',
    body: '몸통 · 스커트',
    armBack: '오른팔 스윙',
    head: '머리',
    armFront: '왼팔 (오브)',
    orb: '혈마법 오브',
  },
  pivots: {
    capeBack: [48, 42],
    wingBack: [61, 38],
    hairBack: [58, 28],
    legBack: [48, 71],
    legFront: [40, 71],
    body: [44, 54],
    armBack: [56, 46],
    head: [42, 24],
    armFront: [28, 42],
    orb: [12, 26],
  },
  classify(x, y) {
    if ((x <= 18 && y >= 15 && y <= 34) || (x <= 8 && y === 37)) return 'orb'
    if (y >= 36 && y <= 46 && x <= 27) {
      if (y <= 38 && x >= 25) return 'body'
      return 'armFront'
    }
    if (y >= 47 && y <= 52 && x <= 29) return 'armFront'

    // 오른팔 (어깨~소매~금커프스~손; 아래 망토 주름은 제외)
    if (y >= 45 && y <= 49 && x >= 54 && x <= 68) return 'armBack'
    if (y >= 50 && y <= 51 && x >= 56 && x <= 66) return 'armBack'
    if (y >= 52 && y <= 53 && x >= 56 && x <= 68) return 'armBack'
    if (y >= 54 && y <= 60 && x >= 56 && x <= 70) return 'armBack'
    if (y === 61 && x >= 58 && x <= 65) return 'armBack'
    if (y === 61 && x >= 66) return 'capeBack'

    // 긴 뒷머리 vs 오른쪽 박쥐 날개 (날개 상단 아치~하단 뾰족 끝까지 1덩어리 유지)
    if (y <= 29 && x >= 58) return 'hairBack'
    if (y === 30 && x >= 58) return x >= 64 ? 'wingBack' : 'hairBack'
    if (y >= 31 && y <= 36 && x >= 58) return x >= 63 ? 'wingBack' : 'hairBack'
    if (y >= 37 && y <= 52 && x >= 61) return 'wingBack'

    // 머리 (얼굴·귀·앞머리)
    if (y <= 32 && x <= 57) return 'head'
    if (y >= 33 && y <= 37 && x >= 33 && x <= 57) {
      if (y >= 33 && x >= 47) return 'body'
      if (y >= 35 && x <= 35) return 'body'
      return 'head'
    }

    // 앞다리 · 뒷다리 · 다리 사이/뒤 망토 자락 정밀 분리
    if (y >= 72) {
      const frontRightEdge =
        y <= 73 ? 36 :
        y <= 77 ? 37 :
        y <= 87 ? 36 : 42
      if (x >= 22 && x <= frontRightEdge) return 'legFront'
      if (y >= 88 && x <= 42) return 'legFront'

      if (y <= 73 && x >= 48 && x <= 56) return 'legBack'
      if (y >= 74 && y <= 78 && x >= 47 && x <= 62) return 'legBack'
      if (y >= 79 && y <= 84 && x >= 47 && x <= 66) return 'legBack'
      if (y >= 85 && x >= 44 && x <= 71) return 'legBack'
      return 'capeBack'
    }

    // 왼쪽 스커트 밖 망토 자락 & 오른쪽 뒤 망토
    if (y >= 54 && y <= 63 && x <= 29) return 'capeBack'
    if (y >= 64 && y <= 69 && x <= 32) return 'capeBack'
    if (y >= 70 && y <= 71 && x <= 37) return 'capeBack'
    if (y >= 53 && y <= 61 && x >= 68) return 'capeBack'
    if (y >= 62 && y <= 67 && x >= 61) return 'capeBack'
    if (y === 68 && x >= 59) return 'capeBack'
    if (y === 69 && x >= 58) return 'capeBack'
    if (y >= 70 && y <= 71 && x >= 57) return 'capeBack'
    return 'body'
  },
  fill(layers, owner, w) {
    // 치마·등·다리 뒤쪽 망토 연속면 채움 (허리 위/팔 뒤는 darkPlum 그림자, 치마 뒤쪽은 capeRed)
    for (let y = 46; y <= 76; y++) {
      for (let x = 28; x <= 64; x++) {
        const i = y * w + x
        if (owner[i] && owner[i] !== 'capeBack' && owner[i] !== 'wingBack') {
          if (y <= 73 || (x >= 31 && x <= 58)) layers.capeBack[i] = y < 62 ? darkPlum : capeRed
        }
      }
    }
    // 치마 밑단 바로 위 양 허벅지 연결 채움
    for (let y = 70; y <= 72; y++) {
      for (let x = 30; x <= 56; x++) {
        const i = y * w + x
        if (owner[i] === 'body') {
          if (x <= 37) layers.legFront[i] = y === 70 ? darkPlum : skinShade
          else if (x >= 47) layers.legBack[i] = y === 70 ? darkPlum : skinShade
        }
      }
    }
    // 앞/뒷팔 아래 상체 경계 채움
    for (let y = 36; y <= 53; y++) {
      for (let x = 24; x <= 53; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' || owner[i] === 'armBack') layers.body[i] = bodyPlum
      }
    }
    // 머리·목 뒤쪽 뒷머리 & 날개 뿌리 채움 (상단 29~36행 날개 틈 방지 포함)
    for (let y = 26; y <= 46; y++) {
      for (let x = 52; x <= 68; x++) {
        const i = y * w + x
        if (owner[i] === 'head' || owner[i] === 'body') {
          if (y <= 34) layers.hairBack[i] = '#4b132c'
          else layers.wingBack[i] = darkPlum
        }
        if (owner[i] === 'hairBack' && y >= 29 && y <= 37) {
          layers.wingBack[i] = darkPlum
        }
      }
    }
  },
  extendHidden: { depth: 4, outline },
  preserveOutline: true,
  postProcess: sealWalkKeyOutline, // 다리 교차·다리-망토 경계 외곽선 1px 보강
  pad: { left: 26, right: 26, top: 8, bottom: 8 },
  glow: { part: 'orb', colors: ['#400715', '#8f223d', '#b42e4c', '#f49cca', '#fdccf6'], center: [12, 26] },
  windupFrames: 0,
  animations: [{ name: 'idle', label: 'walk-key', frameMs: 110, poses: [{ parts: {} }] }],
})

/** 마파헌치 레퍼런스 전용 V자 관통 충격파 원뿔 + 뒤로 뻗는 고속 스피드라인 + 지면 파편 */
function paintReferenceAura(
  paint: Paint,
  fx: number,
  fy: number,
  backX: number,
  stage: 'dash' | 'peak' | 'expand',
  forAfterimage: boolean,
) {
  const cWhite = '#ffffff'
  const cGlow = '#fff5fc'
  const cPink = '#f49cca'
  const cBright = '#dc618a'
  const cCrimson = '#b42e4c'
  const cDeep = '#68182e'

  if (forAfterimage) {
    // 1. 망토 끝자락에서 타오르는 진홍/핑크 에너지 불꽃 꼬리
    const flameRows = stage === 'peak' ? [43, 46, 50, 54, 58] : [45, 49, 54]
    flameRows.forEach((y, idx) => {
      const len = stage === 'peak' ? 24 - idx * 2 : 16 - idx * 2
      paintMotionTrail(paint, [y], backX, backX + len, cPink, cCrimson)
      if (idx % 2 === 0) paintMotionTrail(paint, [y + 1], backX + 2, backX + len + 4, cCrimson, cDeep)
    })

    // 2. 화면 뒤쪽으로 방사형으로 치솟는 V-콘 상·하단 고속 스피드라인
    const maxLen = stage === 'peak' ? backX + 18 : backX + 10
    for (let x = 22; x <= maxLen; x++) {
      const t = Math.max(0, (x - fx) / Math.max(1, maxLen - fx))
      const topY = Math.round(fy - 8 - t * 24)
      const botY = Math.round(fy + 10 + t * 25)
      paint(x, topY, t < 0.35 ? cGlow : t < 0.7 ? cPink : cDeep)
      paint(x, topY + 1, t < 0.5 ? cPink : cCrimson)
      paint(x, topY + 2, cDeep)
      paint(x, botY, t < 0.35 ? cGlow : t < 0.7 ? cPink : cDeep)
      paint(x, botY - 1, t < 0.5 ? cPink : cCrimson)
      paint(x, botY - 2, cDeep)
      if (x > 34 && x % 2 === 0) {
        paint(x, Math.round(fy - 2 - t * 14), cCrimson)
        paint(x, Math.round(fy + 3 + t * 14), cDeep)
      }
    }

    // 3. 뒷발(추진 다리) 아래에서 튀어 오르는 묵직한 돌 파편 & 흙먼지 연기
    for (const [cx, cy, r, c] of [
      [34, 96, 2, '#9f8ab8'], [38, 98, 2, '#7d695c'], [43, 95, 2, '#42223d'],
      [48, 98, 2, '#7d695c'], [53, 95, 2, '#5f3d48'], [58, 99, 2, '#42223d'],
      [62, 95, 2, '#9f8ab8'], [31, 92, 1.5, '#6d4d5a'], [46, 91, 1.5, '#42223d'],
      [51, 89, 1.3, '#6d4d5a'], [66, 99, 1.5, '#2c1529'],
    ] as [number, number, number, string][]) {
      const ri = Math.ceil(r)
      for (let dy = -ri; dy <= ri; dy++) {
        for (let dx = -ri; dx <= ri; dx++) {
          if (dx * dx + dy * dy <= r * r) paint(Math.round(cx + dx), Math.round(cy + dy), c)
        }
      }
    }
    return
  }

  // 전방 fx: 주먹 끝을 정점으로 팔 위아래까지 유선형으로 퍼지는 백색/분홍 V-콘 광선
  const nose = stage === 'peak' ? fx - 13 : stage === 'dash' ? fx - 8 : fx - 14
  const spanX = stage === 'peak' ? 30 : stage === 'dash' ? 20 : 24
  for (let x = nose; x <= nose + spanX; x++) {
    const u = (x - nose) / Math.max(1, spanX)
    const halfH = Math.max(1, Math.round(Math.sqrt(u) * (stage === 'peak' ? 14 : 10)))
    for (let dy = -halfH; dy <= halfH; dy++) {
      const r = Math.abs(dy) / Math.max(1, halfH)
      if (x < fx - 2 || (r > 0.62 && x < 18)) {
        const col = r < 0.48 ? cWhite : r < 0.74 ? cGlow : r < 0.9 ? cPink : cBright
        paint(x, fy + dy, col)
      }
    }
  }
  if (stage === 'peak') {
    for (let dy = -13; dy <= 13; dy++) {
      const cx = fx - 11 + Math.round((dy * dy) / 18)
      paint(cx, fy + dy, Math.abs(dy) <= 6 ? cWhite : cPink)
      paint(cx + 1, fy + dy, cBright)
    }
    paintMotionTrail(paint, [fy - 7, fy + 7], fx - 2, fx + 14, cGlow, cPink)
  } else if (stage === 'expand') {
    for (let dy = -16; dy <= 16; dy += 2) {
      const cx = fx - 14 + Math.round((dy * dy) / 22)
      paint(cx, fy + dy, Math.abs(dy) <= 6 ? cPink : cCrimson)
      paint(cx + 1, fy + dy, cDeep)
    }
  }
}

/** 마파헌치 돌진 잔상: 슬레이어 특유의 선명한 적자빛 실루엣 잔상과 흩어지는 박쥐 혈안개 */
function paintAfterimageGhost(
  paint: Paint,
  rows: string[],
  ox: number,
  oy: number,
  colorBody: string,
  colorEdge: string,
) {
  const h = rows.length
  const w = rows[0].length
  for (let y = 6; y < Math.min(75, h - 4); y++) {
    for (let x = 20; x < w - 8; x++) {
      if (rows[y][x] === '.') continue
      // 잔상 실루엣 내부는 1칸 걸러 성기게, 외곽/망토 윤곽은 선명하게 찍어 반투명 잔상 느낌을 낸다
      const edge = x <= 22 || x >= 52 || rows[y][x - 1] === '.' || rows[y][x + 1] === '.'
      if (edge || (x + y) % 2 === 0) {
        paint(Math.round(x + ox), Math.round(y + oy), edge ? colorEdge : colorBody)
      }
    }
  }
  for (const [bx, by] of [
    [ox + 22, oy + 18], [ox + 50, oy + 28], [ox + 18, oy + 52], [ox + 54, oy + 56],
  ]) {
    paint(Math.round(bx), Math.round(by), colorBody)
    paint(Math.round(bx - 1), Math.round(by - 1), colorEdge)
    paint(Math.round(bx + 1), Math.round(by - 1), colorEdge)
  }
}

/** 수평 모션 트레일(스피드 라인) */
function paintMotionTrail(paint: Paint, yList: number[], xStart: number, xEnd: number, colHot: string, colTail: string) {
  const lo = Math.min(xStart, xEnd)
  const hi = Math.max(xStart, xEnd)
  for (let idx = 0; idx < yList.length; idx++) {
    const y = yList[idx]
    for (let x = lo; x <= hi; x++) {
      const t = (x - lo) / Math.max(1, hi - lo)
      paint(x, y, t < 0.35 ? colHot : colTail)
    }
  }
}

/** 마파헌치 정권 & 타격 충격파(전진 주먹 + 초승달 파동 + 중심 섬광 + 모션 트레일) */
function paintMappaImpact(paint: Paint, fx: number, fy: number, stage: 'charge' | 'dash' | 'peak' | 'expand' | 'fade') {
  const cWhite = '#fff5fc'
  const cPink = '#f49cca'
  const cBright = '#dc618a'
  const cCrimson = '#b42e4c'
  const cDeep = '#68182e'

  if (stage === 'charge') {
    for (const [dx, dy, c] of [
      [-4, -2, cCrimson], [-3, -3, cPink], [0, -4, cWhite], [3, -3, cCrimson],
      [-5, 0, cPink], [-3, 0, cWhite], [4, 0, cCrimson],
      [-4, 2, cCrimson], [-2, 4, cPink], [1, 4, cCrimson], [3, 2, cDeep],
    ] as [number, number, string][]) {
      paint(fx + dx, fy + dy, c)
    }
    return
  }

  // 돌진/타격 구간: 커스텀 정권 주먹이 선명히 보이도록 주먹은 덮지 않고 앞쪽 충격파 · 쐐기 · 혈기 스파이크만 그린다
  if (stage === 'dash') {
    paintMotionTrail(paint, [fy - 3, fy + 3], fx - 1, fx + 15, cPink, cCrimson)
    paintMotionTrail(paint, [fy - 5, fy + 5], fx + 2, fx + 13, cCrimson, cDeep)
    for (let dy = -6; dy <= 6; dy++) {
      const cx = fx - 5 + Math.round((dy * dy) / 6)
      paint(cx, fy + dy, Math.abs(dy) <= 2 ? cWhite : cPink)
      paint(cx + 1, fy + dy, cCrimson)
    }
    return
  }

  if (stage === 'peak') {
    paintMotionTrail(paint, [fy - 4, fy + 4], fx + 1, fx + 16, cPink, cCrimson)
    paintMotionTrail(paint, [fy - 7, fy + 7], fx + 4, fx + 14, cCrimson, cDeep)

    for (let dy = -13; dy <= 13; dy++) {
      const curve = Math.round((dy * dy) / 20)
      const frontX = fx - 10 + curve
      paint(frontX, fy + dy, Math.abs(dy) <= 5 ? cWhite : cPink)
      paint(frontX + 1, fy + dy, Math.abs(dy) <= 7 ? cPink : cBright)
      paint(frontX + 2, fy + dy, cCrimson)
      if (Math.abs(dy) <= 8) paint(frontX - 1, fy + dy, cWhite)
    }
    for (const [dx, dy, c] of [
      [-14, -7, cPink], [-16, -2, cWhite], [-17, 1, cWhite], [-14, 7, cPink],
      [-8, -14, cCrimson], [-8, 14, cCrimson], [-2, -16, cDeep], [-2, 16, cDeep],
    ] as [number, number, string][]) {
      paint(fx + dx, fy + dy, c)
      paint(fx + dx - 1, fy + dy, cCrimson)
    }
    return
  }

  if (stage === 'expand') {
    paintMotionTrail(paint, [fy - 4, fy + 4], fx + 3, fx + 14, cCrimson, cDeep)
    for (let dy = -16; dy <= 16; dy++) {
      const curve = Math.round((dy * dy) / 24)
      const frontX = fx - 14 + curve
      if (Math.abs(dy) % 2 === 0 || Math.abs(dy) <= 7) {
        paint(frontX, fy + dy, Math.abs(dy) <= 4 ? cPink : cCrimson)
        paint(frontX + 1, fy + dy, cDeep)
      }
    }
    for (const [dx, dy] of [[-18, -9], [-20, 0], [-18, 9], [-10, -16], [-10, 16]]) {
      paint(fx + dx, fy + dy, cPink)
    }
    return
  }

  for (const [dx, dy] of [[-14, -8], [-17, 2], [-13, 10], [-7, -14]]) {
    paint(fx + dx, fy + dy, cCrimson)
  }
}

const WALK_KEY_HIDE: Pose<VampirePart>['parts'] = {}
const ALL_WALK_PARTS: WalkPart[] = ['capeBack', 'wingBack', 'hairBack', 'body', 'head', 'armFront', 'armBack', 'orb', 'legFront', 'legBack']

/**
 * 이동 프레임 외곽선 보강 (보행 키포즈 리그의 postProcess).
 * 앞에 그려지는 파츠가 뒤 파츠와 외곽선 없이 맞닿은 자리에서, 뒤 파츠 쪽 1px을 외곽선으로 바꾼다.
 *  - 앞다리 → 뒷다리·망토, 뒷다리 → 망토 (다리가 교차할 때 엉겨 보이지 않게)
 *  - 치마(몸통)는 다리 앞에 있으므로 건드리지 않는다 (치마 밑단 이중선 방지)
 *  - 이미 바깥쪽에 어두운 외곽선이 붙어 있으면 그리지 않고, 계단 모서리에 생긴 군더더기 1px은 지워 1px 두께를 유지한다
 */
const walkSealDark = new Set([outline, '#12040b', '#2c1529', '#320c1d', '#400715', '#270805'].map((c) => c.toLowerCase()))
function sealWalkKeyOutline(out: (string | null)[], pose: Pose<WalkPart>, w: number, h: number) {
  const mask = (part: WalkPart) => walkKeyRig.render(pose, part).map((c) => !!c && c.length === 7)
  const front = mask('legFront')
  const back = mask('legBack')
  const cape = mask('capeBack')
  const body = mask('body')
  const dark = (i: number) => { const c = out[i]; return !!c && walkSealDark.has(c.toLowerCase()) }

  // 0) 다리를 돌리면 허벅지 윗면이 치마 밑단에서 떨어져 틈이 생긴다. 열마다 치마 밑단~허벅지 윗면 사이 틈(6px 이하)을
  //    그 열의 허벅지 색으로 이어 그린다. 다리 좌우 가장자리 열은 외곽선 색으로 마감한다.
  for (const leg of [back, front]) {
    for (let x = 1; x < w - 1; x++) {
      let top = -1
      for (let y = 0; y < h; y++) if (leg[y * w + x]) { top = y; break }
      if (top < 0) continue
      let hem = -1
      for (let y = top - 1; y >= Math.max(0, top - 7); y--) if (body[y * w + x]) { hem = y; break }
      if (hem < 0 || top - hem <= 1) continue
      let fill: string | null = null
      for (let y = top; y < Math.min(h, top + 6); y++) { const i = y * w + x; if (leg[i] && out[i] && !dark(i)) { fill = out[i]; break } }
      if (!fill) continue
      const edge = !leg[top * w + x - 1] || !leg[top * w + x + 1]
      for (let y = hem + 1; y <= top; y++) {
        const i = y * w + x
        if (body[i]) continue
        out[i] = edge ? outline : fill
        leg[i] = true
      }
    }
  }
  const added = new Uint8Array(w * h)
  const pairs: [boolean[], boolean[][]][] = [[front, [back, cape]], [back, [cape]]]
  for (const [upper, lowers] of pairs) {
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        if (!upper[i] || !out[i] || dark(i)) continue
        for (const d of [-1, 1, -w, w]) {
          const n = i + d
          if (!out[n] || dark(n) || added[n] || !lowers.some((m) => m[n]) || upper[n]) continue
          if (dark(n + d)) continue // 바로 바깥에 이미 외곽선이 있음
          added[n] = 1
        }
      }
    }
  }
  // 계단 모서리 정리: 가로·세로 양쪽으로 외곽선(기존 또는 추가)에 붙은 추가 픽셀은 군더더기라 지운다
  const line = (i: number) => added[i] === 1 || dark(i)
  const drop: number[] = []
  for (let i = w; i < w * (h - 1); i++) {
    if (!added[i]) continue
    if ((line(i - 1) || line(i + 1)) && (line(i - w) || line(i + w))) drop.push(i)
  }
  for (const i of drop) added[i] = 2
  for (let i = 0; i < w * h; i++) if (added[i] === 1) out[i] = outline
}

/** 보행 키포즈 시안 기반 8프레임 보행 사이클 (실제 전진 보폭 Contact ↔ Passing 교차 ↔ 반대 Contact 파츠리깅 보간) */
function walkPoses(): Pose<VampirePart>[] {
  const steps: {
    dy: number
    leanX: number
    bodyRot?: number
    bodyScale?: [number, number]
    lf: { dx: number; dy: number; rot: number }
    lb: { dx: number; dy: number; rot: number }
    ab: { dx: number; dy: number; rot: number }
    af: { dx: number; dy: number; rot: number }
    capeRot: number
    capeSx: number
    wingRot: number
    hairRot: number
    glow: number
  }[] = [
    // F1 [Contact L]: 왼발 전진 착지 · 오른발 뒤 힐업 지면 추진 (키포즈 원형)
    { dy: 0, leanX: 0, bodyRot: 0, bodyScale: [1, 1], lf: { dx: 0, dy: 0, rot: 0 }, lb: { dx: 0, dy: 0, rot: 0 }, ab: { dx: 0, dy: 0, rot: 0 }, af: { dx: 0, dy: 0, rot: 0 }, capeRot: 2, capeSx: 1.02, wingRot: 2, hairRot: 1, glow: 0.1 },
    // F2 [Down L]: 체중 실림 스쿼시 (+2px 하강) · 망토/날개 지연 부풀음
    { dy: 2, leanX: 1, bodyRot: 1, bodyScale: [1.03, 0.96], lf: { dx: 2, dy: -1, rot: -14 }, lb: { dx: -2, dy: -3, rot: 14 }, ab: { dx: -3, dy: 2, rot: 9 }, af: { dx: 1, dy: 2, rot: -2 }, capeRot: 4, capeSx: 1.04, wingRot: 4, hairRot: 2, glow: 0.2 },
    // F3 [Passing L]: 중앙 교차 통과 (-2px 상승 · 망토/날개 부드럽게 하강 추적)
    { dy: -2, leanX: 0, bodyRot: -1, bodyScale: [0.98, 1.02], lf: { dx: 5, dy: -3, rot: -26 }, lb: { dx: -5, dy: -5, rot: 24 }, ab: { dx: -6, dy: -1, rot: 16 }, af: { dx: 2, dy: -2, rot: -4 }, capeRot: 1, capeSx: 1.01, wingRot: 0, hairRot: 0, glow: 0.3 },
    // F4 [Reach R]: 오른발 앞으로 크게 뻗어 착지 직전 정점
    { dy: -1, leanX: -1, bodyRot: -2, bodyScale: [1.02, 1], lf: { dx: 8, dy: -3, rot: -44 }, lb: { dx: -8, dy: -2, rot: 42 }, ab: { dx: -9, dy: -2, rot: 22 }, af: { dx: 3, dy: -1, rot: -6 }, capeRot: -1, capeSx: 0.99, wingRot: -1, hairRot: -1, glow: 0.2 },
    // F5 [Contact R]: 오른발 전진 착지 · 왼발 뒤 추진 (명확한 반대 스텝 보폭!)
    { dy: 0, leanX: -1, bodyRot: 1, bodyScale: [1.04, 1], lf: { dx: 10, dy: -3, rot: -54 }, lb: { dx: -10, dy: -2, rot: 52 }, ab: { dx: -10, dy: 0, rot: 25 }, af: { dx: 4, dy: 0, rot: -7 }, capeRot: -2, capeSx: 0.98, wingRot: -2, hairRot: -1, glow: 0.1 },
    // F6 [Down R]: 오른발 체중 실림 스쿼시 (+2px 하강 · 망토/날개 두 번째 지연 반동)
    { dy: 2, leanX: 0, bodyRot: 2, bodyScale: [1.03, 0.96], lf: { dx: 6, dy: -3, rot: -34 }, lb: { dx: -6, dy: -1, rot: 32 }, ab: { dx: -7, dy: 2, rot: 17 }, af: { dx: 2, dy: 2, rot: -4 }, capeRot: 1, capeSx: 1.02, wingRot: 1, hairRot: 0, glow: 0.2 },
    // F7 [Passing R]: 중앙 교차 통과 2 (-2px 상승 · 망토/날개 뒤로 부드럽게 퍼짐)
    { dy: -2, leanX: 0, bodyRot: -1, bodyScale: [0.98, 1.02], lf: { dx: 3, dy: -2, rot: -18 }, lb: { dx: -3, dy: -2, rot: 18 }, ab: { dx: -3, dy: -2, rot: 9 }, af: { dx: 1, dy: -2, rot: -2 }, capeRot: 4, capeSx: 1.04, wingRot: 3, hairRot: 2, glow: 0.3 },
    // F8 [Reach L]: 왼발 착지 직전 높은 스텝
    { dy: -1, leanX: 0, bodyRot: -1, bodyScale: [1, 1], lf: { dx: 1, dy: -2, rot: -6 }, lb: { dx: -1, dy: -1, rot: 7 }, ab: { dx: -1, dy: -1, rot: 4 }, af: { dx: 0, dy: -1, rot: -1 }, capeRot: 3, capeSx: 1.03, wingRot: 2, hairRot: 1, glow: 0.2 },
  ]

  return steps.map((s) => {
    const uPose = together(ALL_WALK_PARTS, s.dy, {
      body: { dy: s.dy, dx: s.leanX, sx: s.bodyScale?.[0], sy: s.bodyScale?.[1] },
      head: { dy: s.dy, dx: s.leanX },
      capeBack: { dy: s.dy, dx: s.leanX, rot: s.capeRot, sx: s.capeSx },
      wingBack: { dy: s.dy, dx: s.leanX, rot: s.wingRot },
      hairBack: { dy: s.dy, dx: s.leanX, rot: s.hairRot },
      armFront: { dx: s.leanX + s.af.dx, dy: s.af.dy, rot: s.af.rot },
      armBack: { dx: s.leanX + s.ab.dx, dy: s.ab.dy, rot: s.ab.rot },
      orb: { dx: s.leanX + s.af.dx, dy: s.af.dy - (s.dy < 0 ? 1 : 0) },
      legFront: { dx: s.lf.dx, dy: s.lf.dy, rot: s.lf.rot },
      legBack: { dx: s.lb.dx, dy: s.lb.dy, rot: s.lb.rot },
    }, s.leanX)

    return {
      glow: s.glow,
      parts: WALK_KEY_HIDE,
      customParts: {
        orb: () => {}, hairBack: () => {}, wingFront: () => {}, wingBack: () => {},
        body: () => {}, head: () => {}, armBack: () => {}, armFront: () => {}, legFront: () => {}, legBack: () => {},
        capeBack: (p) => paintRigOn(p, walkKeyRig, { glow: s.glow, parts: uPose }, -6, 3),
      },
    }
  })
}

const def: RigDef<VampirePart> = {
  name: 'vampire',
  label: '뱀파이어 (근접 · 마파헌치)',
  palette: vampirePalette,
  rows: vampireRows,
  order: ['afterimage', 'capeBack', 'wingBack', 'wingFront', 'hairBack', 'legBack', 'legFront', 'body', 'armBack', 'head', 'armFront', 'orb', 'fx'],
  labels: {
    afterimage: '돌진 잔상',
    capeBack: '망토 뒷면',
    wingBack: '오른쪽 날개',
    wingFront: '왼쪽 날개',
    hairBack: '긴 뒷머리',
    legBack: '오른쪽 다리',
    legFront: '왼쪽 다리',
    body: '몸통 · 스커트',
    armBack: '오른팔',
    head: '머리 · 표정',
    armFront: '왼팔 · 정권',
    orb: '혈마법 오브',
    fx: '타격 충격파 · 모션 트레일',
  },
  pivots: {
    afterimage: [37, 50],
    capeBack: [37, 62],
    wingBack: [54, 43],
    wingFront: [22, 46],
    hairBack: [56, 30],
    legBack: [44, 74],
    legFront: [30, 74],
    body: [37, 56],
    armBack: [51, 46],
    head: [37, 26],
    armFront: [25, 45],
    orb: [10, 26],
    fx: [10, 44],
  },
  classify(x, y) {
    // 1. 혈마법 오브 + 주변 반짝임
    if ((x <= 17 && y >= 15 && y <= 34) || (x <= 5 && y === 35)) return 'orb'

    // 2. 왼팔 (오브 받침 / 마파헌치 정권 팔)
    if (y >= 35 && y <= 43 && x <= 19) {
      if (y >= 36 && y <= 39 && x >= 17) return 'wingFront'
      return 'armFront'
    }
    if (y >= 44 && y <= 48 && x >= 13 && x <= 26) {
      if (y === 44 && x >= 24) return 'body'
      return 'armFront'
    }
    if (y >= 49 && y <= 51 && x >= 15 && x <= 26) {
      return 'armFront'
    }
    if (y === 52 && x >= 16 && x <= 23) return 'armFront'
    if (y === 53 && x >= 19 && x <= 22) return 'armFront'
    if ((y === 43 || y === 42) && x <= 22) return 'armFront'
    if (y === 41 && x <= 20) return 'armFront'

    // 3. 오른팔 (허리 손)
    if (y >= 43 && y <= 51 && x >= 47 && x <= 57) return 'armBack'
    if (y === 52 && x >= 44 && x <= 56) return 'armBack'
    if (y >= 53 && y <= 55 && x >= 40 && x <= 55) return 'armBack'
    if (y === 56 && x >= 41 && x <= 52) return 'armBack'
    if (y === 57 && x >= 42 && x <= 51) return 'armBack'
    if (y === 58 && x >= 43 && x <= 50) return 'armBack'

    // 4. 머리 + 뾰족한 귀 + 오른쪽 긴 뒷머리
    if (y >= 32 && y <= 36 && x >= 22 && x <= 30) return 'body'
    if (y >= 32 && y <= 36 && x >= 44 && x <= 53) return 'body'
    if (y <= 34) {
      if ((y >= 29 || (y === 27 && x >= 57) || (y === 28 && x >= 56)) && x >= 54) return 'hairBack'
      return 'head'
    }
    if (y === 35 && x >= 28 && x <= 43) return 'head'
    if (y === 36 && x >= 33 && x <= 40) return 'head'
    if (y >= 35 && y <= 41 && x >= 53) return 'hairBack'
    if (y === 42 && x >= 58) return 'hairBack'
    if (y === 43 && x >= 63) return 'hairBack'

    // 5. 양쪽 날개
    if (x <= 22 && y >= 44 && y <= 52) return 'wingFront'
    if (y === 53 && x <= 19) return 'wingFront'
    if (y >= 54 && y <= 57 && x <= 18) return 'wingFront'

    if (y >= 41 && y <= 52 && x >= 56) return 'wingBack'
    if (y >= 53 && y <= 57 && x >= 61) return 'wingBack'

    // 6. 넓고 부드러운 A라인 플리츠 치마 밑단(y=73..74, x=21..52) 은 몸통/치마와 함께 움직인다
    if (y === 73 && x >= 21 && x <= 52) return 'body'
    if (y === 74 && ((x >= 21 && x <= 31) || (x >= 42 && x <= 52))) return 'body'

    // 7. 두 다리 & 레이스업 부츠 (몸 중심쪽 1px 안쪽 배치, y >= 74)
    if (y >= 74) {
      const ly = legSrcY(y) // 다리를 늘리기 전 시안 행 기준으로 판정
      if (x <= 36) {
        if (ly === 74 && x >= 25) return 'legFront'
        if (ly === 75 && x >= 26) return 'legFront'
        if (ly >= 76 && ly <= 87 && x >= 24) return 'legFront'
        if (ly >= 88 && x >= 19) return 'legFront'
      } else {
        if (ly >= 74 && ly <= 76 && x >= 37 && x <= 48) return 'legBack'
        if (ly >= 77 && ly <= 88 && x >= 38 && x <= 50) return 'legBack'
        if (ly >= 89 && x >= 39 && x <= 57) return 'legBack'
      }
      return 'capeBack'
    }

    // 8. 몸통(칼라·브로치·코르셋·넓어진 A라인 플리츠 스커트) vs 뒷망토
    if (y >= 36 && y <= 59 && x >= 23 && x <= 50) {
      if (y >= 53 && x <= 29) {
        if (y <= 56 && x >= 29) return 'body'
        if (y >= 57 && x >= 28) return 'body'
        return 'capeBack'
      }
      if (y >= 56 && x >= 49) return 'capeBack'
      if (y >= 59 && x >= 45) return 'capeBack'
      return 'body'
    }
    if (y >= 60 && y <= 72) {
      const leftEdge =
        y <= 61 ? 28 : y === 62 ? 27 : y <= 64 ? 26 : y <= 66 ? 25 : y === 67 ? 24 : y === 68 ? 23 : y === 69 ? 21 : y === 70 ? 20 : 19
      const rightEdge =
        y === 60 ? 45 : y <= 62 ? 46 : y <= 64 ? 47 : y === 65 ? 48 : y <= 68 ? 49 : y === 69 ? 52 : y === 70 ? 53 : 54
      if (x >= leftEdge && x <= rightEdge) return 'body'
      return 'capeBack'
    }

    return 'capeBack'
  },
  fill(layers, owner, w) {
    // 1) 망토 뒷면(y=52..75)을 몸통·치마·허벅지 상단 뒤로 연장
    for (let y = 52; y < 76; y++) {
      for (let x = 18; x < 56; x++) {
        const i = y * w + x
        if (owner[i] && owner[i] !== 'capeBack' && owner[i] !== 'wingFront' && owner[i] !== 'wingBack') {
          if (y <= 73 || (x >= 25 && x <= 34) || (x >= 39 && x <= 48)) {
            layers.capeBack[i] = y < 58 ? darkPlum : capeRed
          }
        }
      }
    }
    // 2) 허벅지 상단을 넓어진 치마 밑단(y=72..73) 바로 위까지 연장
    for (let y = 72; y <= 73; y++) {
      for (let x = 26; x <= 34; x++) {
        const i = y * w + x
        if (owner[i] === 'body') layers.legFront[i] = y === 72 ? darkPlum : skinShade
      }
      for (let x = 39; x <= 46; x++) {
        const i = y * w + x
        if (owner[i] === 'body') layers.legBack[i] = y === 72 ? darkPlum : skinShade
      }
    }
    // 3) 몸통 어깨선 뒤쪽을 어두운 자주색으로 메운다
    for (let y = 41; y <= 57; y++) {
      for (let x = 23; x <= 51; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' || owner[i] === 'armBack') {
          layers.body[i] = bodyPlum
        }
      }
    }
    // 4) 날개 뿌리를 긴 뒷머리·어깨 뒤로 연장 (팔 앞쪽에 밝은 소매 색이 번지지 않게 어두운 자주로 선채움)
    for (let y = 41; y <= 53; y++) {
      for (let x = 14; x <= 27; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' || owner[i] === 'body') {
          layers.wingFront[i] = darkPlum
          if (x >= 18) layers.capeBack[i] = y < 53 ? darkPlum : capeRed
        }
      }
      for (let x = 52; x <= 60; x++) {
        const i = y * w + x
        if (owner[i] === 'armBack' || owner[i] === 'hairBack') layers.wingBack[i] = darkPlum
      }
    }
  },
  extendHidden: { depth: 4, outline },
  preserveOutline: true,
  pad: { left: 42, right: 64, top: 6, bottom: 4 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 73, kneeRow: 85, footRow: 101, hipFollow: 0.58 },
  glow: { part: 'orb', colors: ['#400715', '#8f223d', '#b42e4c', '#f49cca', '#fdccf6'], center: [10, 26] },
  windupFrames: 2,
  scale: 0.82, // 대기 시 서큐버스의 뿔 포함 높이에 맞춘다.
  animations: [
    {
      name: 'idle',
      label: '대기 (Idle · 6F)',
      frameMs: 185,
      poses: [
        { parts: upper(0, { orb: { dy: 0 } }) },
        {
          glow: 0.12,
          parts: upper(0, {
            wingFront: { dy: 0, rot: -2 },
            wingBack: { dy: 0, rot: 2 },
            orb: { dy: -1 },
          }),
        },
        {
          glow: 0.22,
          parts: upper(1, {
            head: { dy: 1 },
            hairBack: { dy: 1, rot: 1 },
            wingFront: { dy: 1, rot: 2 },
            wingBack: { dy: 1, rot: -2 },
            capeBack: { dy: 1, rot: 1 },
            armFront: { dy: 1 },
            armBack: { dy: 1 },
            orb: { dy: 0 },
          }),
        },
        {
          glow: 0.3,
          parts: upper(1, {
            head: { dy: 1, rot: 1 },
            hairBack: { dy: 1, rot: 2 },
            wingFront: { dy: 1, rot: 3 },
            wingBack: { dy: 1, rot: -3 },
            capeBack: { dy: 1, rot: 1 },
            armFront: { dy: 1 },
            armBack: { dy: 1 },
            orb: { dy: -1 },
          }),
        },
        {
          glow: 0.18,
          parts: upper(0, {
            hairBack: { dy: 0, rot: 1 },
            wingFront: { dy: 0, rot: 2 },
            wingBack: { dy: 0, rot: -2 },
            capeBack: { dy: 0, rot: 1 },
            orb: { dy: -1 },
          }),
        },
        {
          glow: 0.08,
          parts: upper(0, {
            wingFront: { dy: 0, rot: 1 },
            wingBack: { dy: 0, rot: -1 },
            orb: { dy: 0 },
          }),
        },
      ],
    },
    {
      name: 'walk',
      label: '이동 (Walk · 8F)',
      frameMs: 110,
      poses: walkPoses(),
    },
    {
      name: 'attack',
      label: '공격 (마파헌치 돌진 정권 · 7F · 순수 캐릭터)',
      frameMs: 95,
      poses: [
        // F1 [windup 1]: 오브의 기운을 주먹 쪽으로 모으며 자세를 낮추는 준비동작 (얼굴·몸통·다리 일그러짐 없이 원형 비율 유지)
        {
          glow: 0.7,
          stride: { front: { foot: -2, lift: 1 }, back: { foot: 1, lift: 0 } },
          parts: upper(2, {
            body: { dy: 2, dx: 1 },
            head: { dy: 2, dx: 1 },
            hairBack: { dy: 2, dx: 1 },
            capeBack: { dy: 2, dx: 1 },
            wingFront: { dy: 2, dx: 1, rot: 4 },
            wingBack: { dy: 2, dx: 1, rot: -4 },
            armBack: { dy: 2, dx: 1 },
            armFront: { dy: 4, dx: -1, rot: -10 },
            orb: { dy: 10, dx: 4 },
          }, 1),
        },
        // F2 [windup 2]: 깊은 스쿼시 코일링 크라우치 (전방 주시 + 주먹 허리 뒤로 감춤)
        {
          glow: 0.9,
          parts: upper(6, {
            body: { dy: 6, dx: 5, sx: 1.06, sy: 0.92, rot: -6 },
            head: { dy: 6, dx: 4, rot: -4 },
            hairBack: { dy: 6, dx: 7, rot: -6 },
            capeBack: { dy: 6, dx: 6, rot: -6, sx: 1.05 },
            wingFront: { dy: 6, dx: 5, rot: 11 },
            wingBack: { dy: 6, dx: 5, rot: -11 },
          }, 5),
          customParts: {
            orb: () => {},
            legFront: (p) => paintArticulatedLeg(p, 31, 75, 24, 89, 27, 97, 21, 102, true),
            legBack: (p) => paintArticulatedLeg(p, 44, 75, 49, 90, 53, 98, 60, 102, false),
            armBack: (p) => paintBackArm(p, 45, 48, 37, 50, 33, 47),
            armFront: (p) => paintPunchArm(p, 29, 48, 42, 52, 36, 56, -1),
          },
        },
        // F3 [strike 1]: 마파헌치 키포즈 파츠리깅 보간 1 — 돌진 발사! (이펙트 분리 · 순수 캐릭터 포즈)
        {
          glow: 0.92,
          parts: {},
          customParts: {
            orb: () => {}, hairBack: () => {}, wingFront: () => {}, wingBack: () => {},
            body: () => {}, head: () => {}, armBack: () => {}, armFront: () => {}, legFront: () => {}, legBack: () => {},
            capeBack: (p) => paintKeyRigPose(p, {
              parts: {
                armFront: { dx: 7, dy: 1, sx: 0.85, rot: -5 },
                body: { rot: -3, sx: 0.98, sy: 1.02 },
                capeBack: { dx: -2, dy: 3, rot: -6, sx: 0.94 },
                hairBack: { dy: 2, rot: -5 },
                wingBack: { rot: -5 },
                legFront: { dx: 4, rot: -5 },
                legBack: { dx: 2 },
              },
            }, -22, 11),
          },
        },
        // F4 [strike 2]: 마파헌치 키포즈 시안 정점! (풀 익스텐션 정권 — 외곽선 보존)
        {
          glow: 0.92,
          parts: {},
          customParts: {
            orb: () => {}, hairBack: () => {}, wingFront: () => {}, wingBack: () => {},
            body: () => {}, head: () => {}, armBack: () => {}, armFront: () => {}, legFront: () => {}, legBack: () => {},
            capeBack: (p) => paintKeyRigPose(p, {
              parts: {
                armFront: { dx: -2, sx: 1.04 },
                capeBack: { dx: 2, rot: 2, sx: 1.05 },
                hairBack: { dx: 2, rot: 3 },
                wingBack: { rot: 2 },
              },
            }, -28, 11),
          },
        },
        // F5 [strike 3]: 마파헌치 키포즈 파츠리깅 보간 2 — 관성 팔로우쓰루
        {
          glow: 0.85,
          parts: {},
          customParts: {
            orb: () => {}, hairBack: () => {}, wingFront: () => {}, wingBack: () => {},
            body: () => {}, head: () => {}, armBack: () => {}, armFront: () => {}, legFront: () => {}, legBack: () => {},
            capeBack: (p) => paintKeyRigPose(p, {
              parts: {
                body: { sx: 0.98, sy: 1.02, rot: 2 },
                armFront: { dx: 1 },
                capeBack: { dx: 3, dy: -1, rot: 4, sx: 1.05 },
                hairBack: { dx: 2, rot: 5 },
                wingBack: { rot: 3 },
              },
            }, -27, 11),
          },
        },
        // F6 [strike 4]: 브레이크 착지 (과도한 압축 완화 + 외곽선 뭉개짐/끊김 방지)
        {
          glow: 0.45,
          parts: {},
          customParts: {
            orb: () => {}, hairBack: () => {}, wingFront: () => {}, wingBack: () => {},
            body: () => {}, head: () => {}, armBack: () => {}, armFront: () => {}, legFront: () => {}, legBack: () => {},
            capeBack: (p) => paintKeyRigPose(p, {
              parts: {
                body: { dx: 3, dy: -1, rot: 8, sx: 0.98, sy: 1.02 },
                head: { dx: 2, dy: -2, rot: 4 },
                armFront: { dx: 8, dy: 2, rot: -10, sx: 0.85 },
                armBack: { dx: 2, dy: -1, rot: 6 },
                legFront: { dx: 7, rot: -10 },
                legBack: { dx: -3, rot: 6 },
                capeBack: { dx: -1, dy: 4, rot: -10, sx: 0.92 },
                hairBack: { dy: 3, rot: -8 },
                wingBack: { rot: -8 },
              },
            }, -14, 11),
          },
        },
        // F7 [strike 5]: 기품 있게 정자세로 안착
        {
          glow: 0.15,
          stride: { front: { foot: -1 }, back: { foot: 0 } },
          parts: upper(0, {
            head: { dy: 0, dx: -1, rot: 1 },
            hairBack: { dy: 0, dx: -1, rot: 2 },
            capeBack: { dy: 0, dx: -1, rot: 2 },
            armFront: { dy: 0, dx: -2, rot: 1 },
            orb: { dy: -1, dx: -2 },
          }, -1),
        },
      ],
    },
  ],
}

export const vampireRig = new Rig(def)

const EMPTY_BODY: Pose<VampirePart>['parts'] = {}
const HIDE_ALL_CHAR: Pose<VampirePart>['customParts'] = {
  capeBack: () => {}, wingBack: () => {}, wingFront: () => {}, hairBack: () => {},
  legBack: () => {}, legFront: () => {}, body: () => {}, armBack: () => {}, head: () => {}, armFront: () => {}, orb: () => {},
}

/** 분리된 마파헌치 공격 전용 이펙트 레이어(7F · 잔상 + V-콘 광선 + 스피드라인 + 지면 파편) */
export const vampireAttackFxPoses: Pose<VampirePart>[] = [
  { parts: EMPTY_BODY, customParts: { ...HIDE_ALL_CHAR, fx: (p) => paintMappaImpact(p, 19, 43, 'charge') } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_ALL_CHAR, fx: (p) => paintMappaImpact(p, 31, 56, 'charge') } },
  {
    parts: EMPTY_BODY,
    customParts: {
      ...HIDE_ALL_CHAR,
      afterimage: (p) => {
        paintKeyRigPose(p, { parts: { armFront: { dx: 6, sx: 0.88, rot: -4 }, capeBack: { dx: -2, dy: 3, rot: -6, sx: 0.92 } } }, -6, 11, '#68182e', '#400715')
        paintKeyRigPose(p, { parts: { armFront: { dx: 5, sx: 0.9, rot: -3 } } }, -14, 11, '#b42e4c', '#8f223d')
        paintReferenceAura(p, -10, 48, 114, 'dash', true)
      },
      fx: (p) => paintReferenceAura(p, -10, 48, 114, 'dash', false),
    },
  },
  {
    parts: EMPTY_BODY,
    customParts: {
      ...HIDE_ALL_CHAR,
      afterimage: (p) => {
        paintKeyRigPose(p, { parts: { armFront: { dx: 2 } } }, -10, 11, '#4b132c', '#400715')
        paintKeyRigPose(p, { parts: {} }, -19, 11, '#a42442', '#68182e')
        paintReferenceAura(p, -24, 49, 120, 'peak', true)
      },
      fx: (p) => paintReferenceAura(p, -24, 49, 120, 'peak', false),
    },
  },
  {
    parts: EMPTY_BODY,
    customParts: {
      ...HIDE_ALL_CHAR,
      afterimage: (p) => {
        paintKeyRigPose(p, { parts: { capeBack: { dx: 3, dy: -1, rot: 4 } } }, -16, 11, '#68182e', '#400715')
        paintReferenceAura(p, -23, 49, 118, 'expand', true)
      },
      fx: (p) => paintReferenceAura(p, -23, 49, 118, 'expand', false),
    },
  },
  { parts: EMPTY_BODY, customParts: { ...HIDE_ALL_CHAR, fx: (p) => paintMappaImpact(p, -10, 48, 'fade') } },
  { parts: EMPTY_BODY, customParts: { ...HIDE_ALL_CHAR } },
]
