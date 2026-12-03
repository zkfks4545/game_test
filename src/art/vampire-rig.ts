// 뱀파이어 리그: 원본 시안(74x98)의 형태·색조·포즈를 그대로 유지한 채
// 서큐버스와 동일한 고밀도 렌더링 방식(scale 0.5 + extendHidden + 파츠 분리 fill)으로 애니메이션을 만든다.
// 기본 정면/3/4 자세와 손 위 혈마법 오브를 유지하고, 공격 시 오브에서 픽셀 박쥐 무리가 날아간다.
import { vampirePalette, vampireRows } from './vampire-source.ts'
import { Rig, together } from './rig.ts'
import type { Layer, Pose, RigDef } from './rig.ts'

type VampirePart =
  | 'capeBack'
  | 'hairBack'
  | 'wingBack'
  | 'wingFront'
  | 'legBack'
  | 'legFront'
  | 'body'
  | 'armBack'
  | 'head'
  | 'armFront'
  | 'orb'
  | 'bats'

type Paint = (x: number, y: number, color: string) => void

const upperParts: VampirePart[] = ['capeBack', 'hairBack', 'wingBack', 'wingFront', 'body', 'armBack', 'head', 'armFront', 'orb']
const outline = vampirePalette[0]
const darkPlum = '#42223d'
const capeRed = '#8f223d'
const hairBurgundy = '#581c38'
const skinTone = '#e2d5f2'
const skinShade = '#c0add4'

const upper = (dy: number, extra: Pose<VampirePart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

function paintPixelBat(paint: Paint, cx: number, cy: number, wingPhase: -1 | 0 | 1) {
  const cOut = outline
  const cWing = '#581c38'
  const cMid = '#8f223d'
  const cEye = '#f49cca'
  const dot = (dx: number, dy: number, color: string) => paint(Math.round(cx + dx), Math.round(cy + dy), color)

  // 몸통 & 뾰족한 박쥐 귀
  for (const [dx, dy, col] of [
    [-1, -2, cOut], [1, -2, cOut],
    [-1, -1, cOut], [0, -1, cWing], [1, -1, cOut],
    [-1, 0, cEye], [0, 0, cMid], [1, 0, cEye],
    [-1, 1, cOut], [0, 1, cWing], [1, 1, cOut],
    [0, 2, cOut],
  ] as [number, number, string][]) {
    dot(dx, dy, col)
  }

  // 날개 펄럭임 (13px 폭, scale 0.5에서도 실루엣과 눈이 또렷한 픽셀 박쥐)
  const wingCoords: [number, number, string][] =
    wingPhase < 0
      ? [
          [-2, -1, cOut], [-3, -2, cOut], [-4, -3, cOut], [-5, -3, cOut], [-6, -2, cOut],
          [-2, 0, cMid], [-3, -1, cWing], [-4, -2, cWing], [-5, -2, cMid], [-6, -1, cOut],
          [-2, 1, cOut], [-3, 0, cOut], [-4, -1, cOut], [-5, 0, cOut],
          [2, -1, cOut], [3, -2, cOut], [4, -3, cOut], [5, -3, cOut], [6, -2, cOut],
          [2, 0, cMid], [3, -1, cWing], [4, -2, cWing], [5, -2, cMid], [6, -1, cOut],
          [2, 1, cOut], [3, 0, cOut], [4, -1, cOut], [5, 0, cOut],
        ]
      : wingPhase === 0
        ? [
            [-2, -1, cOut], [-3, -1, cOut], [-4, -1, cOut], [-5, -1, cOut], [-6, 0, cOut],
            [-2, 0, cMid], [-3, 0, cWing], [-4, 0, cWing], [-5, 0, cMid], [-6, 1, cOut],
            [-2, 1, cOut], [-3, 1, cOut], [-4, 1, cOut], [-5, 1, cOut],
            [2, -1, cOut], [3, -1, cOut], [4, -1, cOut], [5, -1, cOut], [6, 0, cOut],
            [2, 0, cMid], [3, 0, cWing], [4, 0, cWing], [5, 0, cMid], [6, 1, cOut],
            [2, 1, cOut], [3, 1, cOut], [4, 1, cOut], [5, 1, cOut],
          ]
        : [
            [-2, 0, cOut], [-3, 0, cOut], [-4, 1, cOut], [-5, 1, cOut], [-6, 2, cOut],
            [-2, 1, cMid], [-3, 1, cWing], [-4, 2, cWing], [-5, 2, cOut],
            [-2, 2, cOut], [-3, 2, cOut],
            [2, 0, cOut], [3, 0, cOut], [4, 1, cOut], [5, 1, cOut], [6, 2, cOut],
            [2, 1, cMid], [3, 1, cWing], [4, 2, cWing], [5, 2, cOut],
            [2, 2, cOut], [3, 2, cOut],
          ]

  for (const [dx, dy, col] of wingCoords) dot(dx, dy, col)
}

function walkPoses(): Pose<VampirePart>[] {
  // 정면/3/4 자세에 맞춘 교차 제자리-전진 스텝: 다리가 좌우로 벌어지지 않고 한쪽씩 번갈아 들린다
  const frontFoot = [-1, 0, 1, 0, 0, 0, 0, 0]
  const frontLift = [0, 3, 4, 2, 0, 0, 0, 0]
  const backFoot = [0, 0, 0, 0, 1, 0, -1, 0]
  const backLift = [0, 0, 0, 0, 0, 3, 4, 2]
  const bob = [0, 1, 2, 1, 0, 1, 2, 1]
  const leanX = [0, 1, 1, 0, 0, -1, -1, 0]
  const sway = [-1, 0, 1, 1, 1, 0, -1, -1]

  return bob.map((dy, i) => ({
    stride: {
      front: { foot: frontFoot[i], lift: frontLift[i] },
      back: { foot: backFoot[i], lift: backLift[i] },
    },
    glow: i % 4 === 2 ? 0.12 : 0,
    parts: upper(dy, {
      head: { dy, dx: leanX[i], rot: sway[i] },
      hairBack: { dy: dy + (i % 2), dx: leanX[i] - sway[i], rot: -sway[i] * 1.5 },
      capeBack: { dy: dy + (i % 2), dx: leanX[i], rot: sway[i] * 2 },
      wingFront: { dy, dx: leanX[i], rot: sway[i] * 3 },
      wingBack: { dy, dx: leanX[i], rot: -sway[i] * 3 },
      armFront: { dy: dy + (i % 2), dx: leanX[i] - sway[i], rot: sway[i] * 2 },
      armBack: { dy, dx: leanX[i], rot: -sway[i] * 2 },
      orb: { dy: dy - (i % 2), dx: leanX[i] - sway[i] },
    }, leanX[i]),
  }))
}

const def: RigDef<VampirePart> = {
  name: 'vampire',
  label: '뱀파이어 (원본 시안 74×98)',
  palette: vampirePalette,
  rows: vampireRows,
  order: ['capeBack', 'hairBack', 'wingBack', 'wingFront', 'legBack', 'legFront', 'body', 'armBack', 'head', 'armFront', 'orb', 'bats'],
  labels: {
    capeBack: '망토 뒷면',
    hairBack: '긴 뒷머리',
    wingBack: '오른쪽 날개',
    wingFront: '왼쪽 날개',
    legBack: '오른쪽 다리',
    legFront: '왼쪽 다리',
    body: '몸통 · 스커트',
    armBack: '오른팔',
    head: '머리 · 표정',
    armFront: '왼팔 (오브)',
    orb: '혈마법 오브',
    bats: '소환 박쥐',
  },
  pivots: {
    capeBack: [37, 45],
    hairBack: [56, 30],
    wingBack: [54, 43],
    wingFront: [22, 46],
    legBack: [45, 74],
    legFront: [29, 74],
    body: [37, 52],
    armBack: [51, 46],
    head: [37, 26],
    armFront: [25, 45],
    orb: [10, 26],
    bats: [10, 26],
  },
  classify(x, y) {
    // 1. 혈마법 오브 + 주변 작은 반짝임 (x=1..17, y=16..34)
    if (x <= 17 && y >= 15 && y <= 34) return 'orb'

    // 2. 왼팔 (오브를 받쳐 든 손·레이스 커프·소매, screen-left)
    if (y >= 35 && y <= 43 && x <= 18) {
      // 손 엄지 뒤로 삐죽 나온 작은 왼쪽 날개 끝 제외
      if (y >= 36 && y <= 39 && x >= 17) return 'wingFront'
      return 'armFront'
    }
    if (y >= 44 && y <= 51 && x >= 15 && x <= 26) {
      if (y === 44 && x >= 24) return 'body'
      if (y >= 49 && x <= 16) return 'wingFront'
      return 'armFront'
    }
    if (y === 43 && x <= 21) return 'armFront'
    if (y === 42 && x <= 21) return 'armFront'
    if (y === 41 && x <= 20) return 'armFront'

    // 3. 오른팔 (허리에 얹은 팔·커프·손, screen-right)
    if (y >= 43 && y <= 51 && x >= 47 && x <= 57) return 'armBack'
    if (y === 52 && x >= 44 && x <= 56) return 'armBack'
    if (y >= 53 && y <= 55 && x >= 40 && x <= 55) return 'armBack'
    if (y === 56 && x >= 41 && x <= 52) return 'armBack'
    if (y === 57 && x >= 42 && x <= 51) return 'armBack'
    if (y === 58 && x >= 43 && x <= 50) return 'armBack'

    // 4. 머리 + 뾰족한 귀 + 오른쪽 긴 뒷머리
    // 칼라(옷깃) 상단이 양옆으로 올라오는 영역은 body로 먼저 분기
    if (y >= 32 && y <= 36 && x >= 22 && x <= 30) return 'body'
    if (y >= 32 && y <= 36 && x >= 44 && x <= 53) return 'body'
    if (y <= 34) {
      if (y >= 27 && x >= 54) return 'hairBack'
      return 'head'
    }
    if (y === 35 && x >= 28 && x <= 43) return 'head'
    if (y === 36 && x >= 33 && x <= 40) return 'head'
    if (y >= 35 && y <= 41 && x >= 53) return 'hairBack'
    if (y === 42 && x >= 58) return 'hairBack'
    if (y === 43 && x >= 63) return 'hairBack'

    // 5. 양쪽 날개 (몸통·머리카락·망토 뒤/바깥)
    if (x <= 22 && y >= 44 && y <= 52) return 'wingFront'
    if (y === 53 && x <= 19) return 'wingFront'
    if (y >= 54 && y <= 57 && x <= 18) return 'wingFront'

    if (y >= 41 && y <= 52 && x >= 56) return 'wingBack'
    if (y >= 53 && y <= 57 && x >= 61) return 'wingBack'

    // 6. 두 다리 & 레이스업 부츠 (y=73..96)
    if (y >= 73) {
      if (x <= 36) {
        if (y === 73 && x >= 24) return 'legFront'
        if (y === 74 && x >= 24) return 'legFront'
        if (y === 75 && x >= 25) return 'legFront'
        if (y === 76 && x >= 23) return 'legFront'
        if (y >= 77 && y <= 87 && x >= 23) return 'legFront'
        if (y >= 88 && x >= 18) return 'legFront'
      } else {
        if (y >= 73 && y <= 76 && x >= 37 && x <= 49) return 'legBack'
        if (y >= 77 && y <= 88 && x >= 39 && x <= 51) return 'legBack'
        if (y >= 89 && x >= 40 && x <= 58) return 'legBack'
      }
      // 양 다리 바깥쪽은 망토
      return 'capeBack'
    }

    // 7. 몸통(칼라·브로치·코르셋·플리츠 스커트) vs 뒷망토
    if (y >= 36 && y <= 59 && x >= 23 && x <= 50) {
      if (y >= 53 && x <= 29) {
        if (y === 53 && x >= 29) return 'body'
        if (y >= 54 && y <= 56 && x >= 29) return 'body'
        if (y >= 57 && y <= 59 && x >= 28) return 'body'
        return 'capeBack'
      }
      if (y >= 56 && x >= 49) return 'capeBack'
      if (y >= 59 && x >= 45) return 'capeBack'
      return 'body'
    }
    if (y >= 60 && y <= 72) {
      const leftEdge = y === 60 || y === 61 ? 28 : y === 62 ? 27 : y <= 64 ? 26 : y <= 66 ? 25 : y === 67 ? 24 : y === 68 ? 23 : y <= 70 ? 22 : y === 71 ? 21 : 23
      const rightEdge = y === 60 ? 45 : y <= 62 ? 46 : y <= 64 ? 47 : y === 65 ? 48 : y <= 68 ? 49 : y === 71 ? 51 : 50
      if (x >= leftEdge && x <= rightEdge) return 'body'
      return 'capeBack'
    }

    return 'capeBack'
  },
  fill(layers, owner, w) {
    // 서큐버스와 동일하게 움직일 때 틈이 벌어지지 않도록 뒤쪽 레이어를 채워 넣는다.
    // 1) 망토 안쪽을 몸통·치마·허벅지 뒤 6px 안쪽까지 채운다
    for (let y = 52; y < 80; y++) {
      for (let x = 18; x < 56; x++) {
        const i = y * w + x
        if (owner[i] && owner[i] !== 'capeBack' && owner[i] !== 'wingFront' && owner[i] !== 'wingBack') {
          if (y <= 73 || (x >= 24 && x <= 34) || (x >= 40 && x <= 50)) {
            layers.capeBack[i] = y < 58 ? darkPlum : capeRed
          }
        }
      }
    }
    // 2) 허벅지 상단을 치마 밑단(y=72..73) 안쪽으로만 살짝 연장 (치마 밖으로 삐져나오지 않게)
    for (let y = 72; y <= 73; y++) {
      for (let x = 25; x <= 33; x++) {
        const i = y * w + x
        if (owner[i] === 'body') layers.legFront[i] = x < 28 ? skinShade : skinTone
      }
      for (let x = 40; x <= 48; x++) {
        const i = y * w + x
        if (owner[i] === 'body') layers.legBack[i] = x < 43 ? skinShade : skinTone
      }
    }
    // 3) 몸통 어깨/가슴선을 팔과 턱 뒤 3px 안쪽까지 메운다
    for (let y = 37; y <= 57; y++) {
      for (let x = 23; x <= 51; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' || owner[i] === 'armBack') {
          layers.body[i] = hairBurgundy
        }
      }
    }
    // 4) 날개 뿌리를 어깨/뒷머리/망토 안쪽으로 4px 연장
    for (let y = 41; y <= 51; y++) {
      for (let x = 21; x <= 27; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' || owner[i] === 'body') layers.wingFront[i] = darkPlum
      }
      for (let x = 52; x <= 60; x++) {
        const i = y * w + x
        if (owner[i] === 'armBack' || owner[i] === 'hairBack') layers.wingBack[i] = darkPlum
      }
    }
  },
  repairOutline: outline,
  extendHidden: { depth: 6, outline },
  pad: { left: 26, right: 6, top: 4, bottom: 4 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 73, kneeRow: 82, footRow: 95, hipFollow: 0.1 },
  glow: { part: 'orb', colors: ['#400715', '#8f223d', '#b42e4c', '#f49cca', '#fdccf6'], center: [10, 26] },
  muzzle: { part: 'orb', point: [4, 25], attackFrame: 2 },
  windupFrames: 2,
  scale: 0.5,
  animations: [
    {
      name: 'idle',
      label: '대기',
      frameMs: 240,
      poses: [
        { parts: upper(0, { orb: { dy: 0 } }) },
        { glow: 0.15, parts: upper(1, { head: { dy: 1 }, wingFront: { dy: 1, rot: 2 }, wingBack: { dy: 1, rot: -2 }, capeBack: { dy: 1 }, orb: { dy: -1 } }) },
        { glow: 0.25, parts: upper(1, { head: { dy: 1 }, hairBack: { dy: 1, rot: 1 }, wingFront: { dy: 1, rot: 3 }, wingBack: { dy: 1, rot: -3 }, capeBack: { dy: 1, rot: 1 }, orb: { dy: -1 } }) },
        { parts: upper(0, { wingFront: { rot: 1 }, wingBack: { rot: -1 }, orb: { dy: 0 } }) },
      ],
    },
    {
      name: 'walk',
      label: '이동',
      frameMs: 110,
      poses: walkPoses(),
    },
    {
      name: 'attack',
      label: '공격 (오브 + 박쥐 소환)',
      frameMs: 130,
      poses: [
        // 1: 기 모으기 시작
        {
          glow: 0.4,
          stride: { front: { foot: 1 }, back: { foot: 0 } },
          parts: upper(1, {
            head: { dy: 1, rot: -3 },
            hairBack: { dy: 1, dx: 1, rot: -3 },
            wingFront: { dy: 1, rot: 5 },
            wingBack: { dy: 1, rot: -5 },
            capeBack: { dy: 1, dx: 1, rot: -2 },
            armFront: { dy: 1, dx: 2, rot: -4 },
            armBack: { dy: 1, dx: 1 },
            orb: { dy: -1, dx: 2 },
          }, 1),
        },
        // 2: 기 최고조 + 오브 바깥쪽에서 첫 박쥐 소환
        {
          glow: 0.85,
          stride: { front: { foot: 1 }, back: { foot: -1 } },
          parts: upper(2, {
            head: { dy: 2, rot: -3 },
            hairBack: { dy: 2, dx: 1, rot: -3 },
            wingFront: { dy: 2, rot: 7 },
            wingBack: { dy: 2, rot: -7 },
            capeBack: { dy: 2, dx: 0, rot: -1 },
            armFront: { dy: 2, dx: 2, rot: -5 },
            armBack: { dy: 2, dx: 1 },
            orb: { dy: -1, dx: 2 },
          }, 1),
          customParts: {
            bats: (paint) => {
              paintPixelBat(paint, -6, 15, -1)
            },
          },
        },
        // 3: 오브를 앞으로 내밀며 박쥐 무리 발사! (치마선 유지로 허벅지 노출 없음)
        {
          glow: 1,
          stride: { front: { foot: -1, lift: 2 }, back: { foot: 1 } },
          parts: upper(0, {
            head: { dy: 0, rot: 3 },
            hairBack: { dy: 0, dx: 1, rot: 4 },
            wingFront: { dy: 0, rot: -5 },
            wingBack: { dy: 0, rot: 5 },
            capeBack: { dy: 0, dx: 0, rot: 2 },
            armFront: { dy: -1, dx: -2, rot: 6 },
            armBack: { dy: 0, dx: 0, rot: 3 },
            orb: { dy: -2, dx: -2 },
          }, -1),
          customParts: {
            bats: (paint) => {
              paintPixelBat(paint, -10, 14, 1)
              paintPixelBat(paint, -6, 29, -1)
            },
          },
        },
        // 4: 박쥐 무리 전진 비행
        {
          glow: 0.65,
          stride: { front: { foot: -1 }, back: { foot: 1 } },
          parts: upper(0, {
            head: { dy: 0, rot: 2 },
            hairBack: { dy: 0, dx: 1, rot: 3 },
            wingFront: { dy: 0, rot: -2 },
            wingBack: { dy: 0, rot: 2 },
            capeBack: { dy: 0, dx: 0, rot: 1 },
            armFront: { dy: -1, dx: -2, rot: 4 },
            orb: { dy: -2, dx: -2 },
          }, -1),
          customParts: {
            bats: (paint) => {
              paintPixelBat(paint, -17, 13, -1)
              paintPixelBat(paint, -12, 26, 1)
              paintPixelBat(paint, -6, 19, 0)
            },
          },
        },
        // 5: 복귀 + 선두 박쥐 비행
        {
          glow: 0.2,
          stride: { front: { foot: 0 }, back: { foot: 0 } },
          parts: upper(0, {
            head: { dy: 0, rot: 1 },
            armFront: { dy: 0, dx: -1, rot: 1 },
            orb: { dy: -1, dx: -1 },
          }, 0),
          customParts: {
            bats: (paint) => {
              paintPixelBat(paint, -20, 14, 0)
              paintPixelBat(paint, -15, 24, -1)
            },
          },
        },
      ],
    },
  ],
}

export const vampireRig = new Rig(def)
