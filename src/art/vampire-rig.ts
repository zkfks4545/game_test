// 뱀파이어 리그 (1단계: 대기 idle 모션)
// 원본 시안(74x98)의 얼굴·눈 흰자·표정·포즈·색조를 1픽셀도 변형하지 않고 그대로 복원해
// 11개 파츠로 분해한 뒤 자연스러운 호흡·날개·망토·긴 머리·오브 부유 애니메이션을 적용한다.
import { vampirePalette, vampireRows } from './vampire-source.ts'
import { Rig, together } from './rig.ts'
import type { Pose, RigDef } from './rig.ts'

type VampirePart =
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

const upperParts: VampirePart[] = ['capeBack', 'wingBack', 'wingFront', 'hairBack', 'body', 'armBack', 'head', 'armFront', 'orb']
const outline = vampirePalette[0]
const darkPlum = '#42223d'
const capeRed = '#8f223d'
const bodyPlum = '#2c1529'
const skinTone = '#e2d5f2'
const skinShade = '#c0add4'

const upper = (dy: number, extra: Pose<VampirePart>['parts'] = {}, dx = 0) => together(upperParts, dy, extra, dx)

const def: RigDef<VampirePart> = {
  name: 'vampire',
  label: '뱀파이어 (원본 74×98 · Idle)',
  palette: vampirePalette,
  rows: vampireRows,
  order: ['capeBack', 'wingBack', 'wingFront', 'hairBack', 'legBack', 'legFront', 'body', 'armBack', 'head', 'armFront', 'orb'],
  labels: {
    capeBack: '망토 뒷면',
    wingBack: '오른쪽 날개',
    wingFront: '왼쪽 날개',
    hairBack: '긴 뒷머리',
    legBack: '오른쪽 다리',
    legFront: '왼쪽 다리',
    body: '몸통 · 스커트',
    armBack: '오른팔',
    head: '머리 · 표정',
    armFront: '왼팔 (오브)',
    orb: '혈마법 오브',
  },
  pivots: {
    capeBack: [37, 62],
    wingBack: [54, 43],
    wingFront: [22, 46],
    hairBack: [56, 30],
    legBack: [44, 74],
    legFront: [30, 74],
    body: [37, 52],
    armBack: [51, 46],
    head: [37, 26],
    armFront: [25, 45],
    orb: [10, 26],
  },
  classify(x, y) {
    // 1. 혈마법 오브 + 주변 반짝임 (x=1..17, y=15..35)
    if ((x <= 17 && y >= 15 && y <= 34) || (x <= 5 && y === 35)) return 'orb'

    // 2. 왼팔 (오브를 받쳐 든 손·레이스 커프·소매, screen-left)
    if (y >= 35 && y <= 43 && x <= 18) {
      if (y >= 36 && y <= 39 && x >= 17) return 'wingFront'
      return 'armFront'
    }
    if (y >= 44 && y <= 51 && x >= 15 && x <= 26) {
      if (y === 44 && x >= 24) return 'body'
      if (y >= 49 && x <= 16) return 'wingFront'
      return 'armFront'
    }
    if ((y === 43 || y === 42) && x <= 21) return 'armFront'
    if (y === 41 && x <= 20) return 'armFront'

    // 3. 오른팔 (허리에 얹은 팔·커프·손, screen-right)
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

    // 6. 두 다리 & 레이스업 부츠 (y=73..96, 몸 중심쪽으로 1px씩 안쪽 배치)
    if (y >= 73) {
      if (x <= 36) {
        if ((y === 73 || y === 74) && x >= 25) return 'legFront'
        if (y === 75 && x >= 26) return 'legFront'
        if (y >= 76 && y <= 87 && x >= 24) return 'legFront'
        if (y >= 88 && x >= 19) return 'legFront'
      } else {
        if (y >= 73 && y <= 76 && x >= 37 && x <= 48) return 'legBack'
        if (y >= 77 && y <= 88 && x >= 38 && x <= 50) return 'legBack'
        if (y >= 89 && x >= 39 && x <= 57) return 'legBack'
      }
      return 'capeBack'
    }

    // 7. 몸통(칼라·브로치·코르셋·플리츠 스커트) vs 뒷망토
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
      const leftEdge = y <= 61 ? 28 : y === 62 ? 27 : y <= 64 ? 26 : y <= 66 ? 25 : y === 67 ? 24 : y === 68 ? 23 : y <= 70 ? 22 : y === 71 ? 21 : 23
      const rightEdge = y === 60 ? 45 : y <= 62 ? 46 : y <= 64 ? 47 : y === 65 ? 48 : y <= 68 ? 49 : y === 71 ? 51 : 50
      if (x >= leftEdge && x <= rightEdge) return 'body'
      return 'capeBack'
    }

    return 'capeBack'
  },
  fill(layers, owner, w) {
    // 앞쪽 파츠가 움직여도 틈이 보이지 않도록 뒤쪽 파츠가 가려진 내부만 자연색으로 채운다
    // 1) 망토 뒷면(y=52..75)을 몸통·치마·허벅지 상단 뒤로 연장
    for (let y = 52; y < 76; y++) {
      for (let x = 18; x < 56; x++) {
        const i = y * w + x
        if (owner[i] && owner[i] !== 'capeBack' && owner[i] !== 'wingFront' && owner[i] !== 'wingBack') {
          if (y <= 73 || (x >= 24 && x <= 34) || (x >= 40 && x <= 50)) {
            layers.capeBack[i] = y < 58 ? darkPlum : capeRed
          }
        }
      }
    }
    // 2) 허벅지 상단을 치마 밑단(y=72..73) 바로 위까지 연장
    for (let y = 72; y <= 73; y++) {
      for (let x = 26; x <= 34; x++) {
        const i = y * w + x
        if (owner[i] === 'body') layers.legFront[i] = x < 29 ? skinShade : skinTone
      }
      for (let x = 39; x <= 47; x++) {
        const i = y * w + x
        if (owner[i] === 'body') layers.legBack[i] = x < 42 ? skinShade : skinTone
      }
    }
    // 3) 몸통 어깨선 뒤쪽을 의상 어두운 자주색으로 메운다
    for (let y = 41; y <= 57; y++) {
      for (let x = 23; x <= 51; x++) {
        const i = y * w + x
        if (owner[i] === 'armFront' || owner[i] === 'armBack') {
          layers.body[i] = bodyPlum
        }
      }
    }
    // 4) 날개 뿌리를 긴 뒷머리·어깨 뒤로 연장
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
  extendHidden: { depth: 4, outline },
  pad: { left: 8, right: 6, top: 4, bottom: 4 },
  legs: { front: 'legFront', back: 'legBack', hipRow: 73, kneeRow: 82, footRow: 95, hipFollow: 0.1 },
  glow: { part: 'orb', colors: ['#400715', '#8f223d', '#b42e4c', '#f49cca', '#fdccf6'], center: [10, 26] },
  windupFrames: 0,
  scale: 0.56,
  animations: [
    {
      name: 'idle',
      label: '대기 (Idle · 6F)',
      frameMs: 185,
      poses: [
        // F1: 원본 시안과 100% 동일한 기준 포즈
        { parts: upper(0, { orb: { dy: 0 } }) },
        // F2: 오브 살짝 부유, 날개 미세하게 펴기
        {
          glow: 0.12,
          parts: upper(0, {
            wingFront: { dy: 0, rot: -2 },
            wingBack: { dy: 0, rot: 2 },
            orb: { dy: -1 },
          }),
        },
        // F3: 상체 1도트 부드럽게 내려앉으며 호흡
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
        // F4: 호흡 최하점 + 오브 발광 정점 + 날개·뒷머리 잔물결
        {
          glow: 0.30,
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
        // F5: 상체 복귀 상승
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
        // F6: 기준 자세로 부드럽게 수렴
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
  ],
}

export const vampireRig = new Rig(def)
