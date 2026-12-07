// Codex 마녀(82도트 세트)를 게임 시트로 묶는다.
// - 대기·포션 던지기: Codex가 그린 프레임을 그대로 쓴다 (assets/witch-codex-*.png, 오른쪽을 봄, 88x96 칸)
// - 걷기: Codex 대기 원본을 Codex가 나눈 파츠(마스크·피벗·가려진 부분 채우기)로 리그를 세우고,
//   허벅지·정강이를 무릎에서 꺾는 보행으로 새로 만들었다 (2026-12-07).
// Antigravity 마녀(witch-rig.ts)는 그대로 두고, 이 버전은 주소에 ?witch=codex 를 붙였을 때만 쓴다.
import { witchCodexPalette as palette, witchCodexRows as rows } from './witch-codex-source.ts'
import { Rig } from './rig.ts'
import type { Pose, PartPose, RigDef } from './rig.ts'

type Part = 'hair' | 'coat' | 'shinFar' | 'thighFar' | 'shinNear' | 'thighNear' | 'torso' | 'skirt' | 'armFar' | 'head' | 'hat' | 'upperArm' | 'forearm'

export const W = 88
export const H = 96
export const GROUND = 92
export const SCALE = 0.65
const order: Part[] = ['hair', 'coat', 'shinFar', 'thighFar', 'shinNear', 'thighNear', 'torso', 'skirt', 'armFar', 'head', 'hat', 'upperArm', 'forearm']

// ── 파츠 분할: Codex work/witch-isolated-rebuild/split.mjs 의 idle 마스크·피벗을 그대로 옮겼다 ──
const masks: Partial<Record<Part, [number, number][]>> = {
  forearm: [[16, 53], [26, 53], [29, 55], [29, 61], [25, 65], [17, 63]],
  upperArm: [[26, 52], [34, 50], [36, 54], [33, 59], [29, 61], [27, 58]],
  armFar: [[44, 50], [49, 50], [52, 56], [49, 63], [53, 67], [49, 69], [46, 66], [44, 60]],
  hat: [[13, 11], [73, 9], [76, 34], [71, 44], [59, 48], [52, 47], [52, 41], [46, 38], [38, 33], [31, 32], [28, 37], [28, 44], [12, 43]],
  head: [[28, 33], [37, 32], [45, 37], [53, 42], [50, 49], [44, 52], [34, 52], [26, 48], [26, 39]],
  hair: [[45, 41], [53, 42], [51, 46], [61, 50], [64, 56], [62, 64], [54, 65], [50, 61], [49, 55], [43, 51]],
  skirt: [[32, 65], [46, 65], [50, 70], [47, 74], [42, 71], [37, 74], [33, 73]],
  coat: [[30, 63], [34, 67], [31, 72], [29, 78], [23, 80], [20, 74], [24, 69], [42, 63], [48, 64], [54, 68], [58, 73], [53, 81], [49, 79], [47, 73]],
  shinNear: [[30, 80], [36, 80], [37, 85], [36, 92], [25, 93], [25, 89]],
  shinFar: [[42, 80], [48, 80], [49, 87], [52, 91], [50, 94], [42, 93], [42, 86]],
  thighNear: [[31, 71], [39, 72], [38, 77], [36, 83], [30, 83], [30, 78]],
  thighFar: [[40, 71], [47, 71], [48, 78], [48, 83], [42, 83], [40, 79]],
}
const priority: Part[] = ['forearm', 'upperArm', 'armFar', 'hat', 'head', 'hair', 'skirt', 'coat', 'shinNear', 'shinFar', 'thighNear', 'thighFar']
const pivots: Record<Part, [number, number]> = {
  hair: [48, 47], coat: [41, 64], shinFar: [45, 81], thighFar: [43, 71], shinNear: [33, 81], thighNear: [36, 71],
  torso: [39, 69], skirt: [39, 69], armFar: [46, 52], head: [39, 46], hat: [40, 34], upperArm: [32, 53], forearm: [28, 57],
}

const inside = (poly: [number, number][], x: number, y: number) => {
  let value = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i]
    const [c, d] = poly[j]
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) value = !value
  }
  return value
}
const bounds = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H
const adjacent = (i: number) => {
  const out: number[] = []
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if ((dx || dy) && bounds(i % W + dx, Math.floor(i / W) + dy)) out.push(i + dy * W + dx)
  }
  return out
}
// 마스크로 나누고, 몸통에 남은 가장자리 조각은 이웃 파츠로 넘긴다 (Codex 와 같은 4회 보정)
const owners: (Part | null)[] = []
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const dot = rows[y]?.[x]
  owners.push(!dot || dot === '.' ? null : priority.find((p) => inside(masks[p]!, x + 0.5, y + 0.5)) ?? 'torso')
}
for (let pass = 0; pass < 4; pass++) {
  const corrections: [number, Part][] = []
  owners.forEach((part, i) => {
    if (part !== 'torso') return
    const x = i % W
    const y = Math.floor(i / W)
    if (Math.abs(x - pivots.torso[0]) < 12 && y > pivots.head[1] + 3 && y < pivots.torso[1] + 7) return
    const hits = new Map<Part, number>()
    for (const j of adjacent(i)) {
      const c = owners[j]
      if (c && c !== 'torso') hits.set(c, (hits.get(c) ?? 0) + 1)
    }
    const best = [...hits].sort((a, b) => b[1] - a[1])[0]
    if (best) corrections.push([i, best[0]])
  })
  for (const [i, p] of corrections) owners[i] = p
}
const rank = new Map(order.map((p, i) => [p, i]))

// ── 걷기: 허벅지는 골반에서, 정강이는 옮겨진 무릎에서 돈다. 낮은 발이 바닥(y=92)에 닿도록 몸 높이를 맞춘다 ──
const rotate = ([x, y]: [number, number], [px, py]: [number, number], deg: number): [number, number] => {
  const r = deg * Math.PI / 180
  const ox = x - px
  const oy = y - py
  return [ox * Math.cos(r) - oy * Math.sin(r) + px, ox * Math.sin(r) + oy * Math.cos(r) + py]
}
/** 정강이 아래 발바닥 기준점 (원본 좌표) */
const soles: Record<'Near' | 'Far', [number, number]> = { Near: [31, 92], Far: [47, 92] }

interface Step {
  /** 허벅지 각도 (+ = 앞으로 내딛음) */
  thigh: [near: number, far: number]
  /** 무릎 굽힘 (+ = 발이 뒤로 접힘) */
  knee: [near: number, far: number]
  /** 앞팔·뒷팔 흔들기 (+ = 앞으로) */
  arm: [near: number, far: number]
  /** 머리카락·코트 자락 흔들림, 상체 오르내림 */
  sway: number
  bob: number
}

function walkPose(s: Step): Pose<Part> {
  const parts: Partial<Record<Part, PartPose>> = {}
  const legs: { side: 'Near' | 'Far'; k: 0 | 1 }[] = [{ side: 'Near', k: 0 }, { side: 'Far', k: 1 }]
  const legPose: Record<string, { thigh: PartPose; shin: PartPose; foot: [number, number] }> = {}
  for (const { side, k } of legs) {
    const hip = pivots[`thigh${side}`]
    const knee = pivots[`shin${side}`]
    const thighRot = s.thigh[k]
    const shinRot = thighRot - s.knee[k]
    const [kx, ky] = rotate(knee, hip, thighRot)
    const foot = rotate(soles[side], knee, shinRot)
    legPose[side] = {
      thigh: { rot: thighRot },
      shin: { rot: shinRot, dx: kx - knee[0], dy: ky - knee[1] },
      foot: [foot[0] + kx - knee[0], foot[1] + ky - knee[1]],
    }
  }
  // 더 낮은 발을 바닥에 붙인다
  const lift = GROUND - Math.max(legPose.Near.foot[1], legPose.Far.foot[1])
  const dy = (p: PartPose, extra = 0): PartPose => ({ ...p, dx: Math.round(p.dx ?? 0), dy: Math.round((p.dy ?? 0) + lift + extra) })
  parts.thighNear = dy(legPose.Near.thigh)
  parts.shinNear = dy(legPose.Near.shin)
  parts.thighFar = dy(legPose.Far.thigh)
  parts.shinFar = dy(legPose.Far.shin)
  const body = s.bob
  for (const p of ['torso', 'skirt', 'head'] as Part[]) parts[p] = dy({}, body)
  parts.hat = dy({ rot: -s.sway * 0.3 }, body)
  parts.hair = dy({ rot: -s.sway }, body)
  parts.coat = dy({ rot: s.sway * 0.8 }, body)
  parts.armFar = dy({ rot: s.arm[1] }, body)
  // 앞팔: 위팔은 어깨에서, 아래팔은 옮겨진 팔꿈치에서 조금 더 돈다
  const elbow = rotate(pivots.forearm, pivots.upperArm, s.arm[0])
  parts.upperArm = dy({ rot: s.arm[0] }, body)
  parts.forearm = dy({ rot: s.arm[0] * 1.3, dx: elbow[0] - pivots.forearm[0], dy: elbow[1] - pivots.forearm[1] }, body)
  return { parts }
}

// 8프레임: 앞발 접지 → 체중 받기 → 교차 → 밀어내기 → 뒷발 접지 → … (앞뒤 대칭)
const half: Omit<Step, 'arm'>[] = [
  { thigh: [12, -11], knee: [2, 8], sway: 0, bob: 0 },
  { thigh: [8, -7], knee: [5, 20], sway: 2, bob: 1 },
  { thigh: [1, 3], knee: [3, 32], sway: 3, bob: 0 },
  { thigh: [-6, 10], knee: [2, 16], sway: 1, bob: -1 },
]
const steps: Step[] = [
  ...half.map((s) => ({ ...s, arm: [-s.thigh[0] * 0.45, -s.thigh[1] * 0.45] as [number, number] })),
  ...half.map((s) => ({
    thigh: [s.thigh[1], s.thigh[0]] as [number, number],
    knee: [s.knee[1], s.knee[0]] as [number, number],
    arm: [-s.thigh[1] * 0.45, -s.thigh[0] * 0.45] as [number, number],
    sway: -s.sway,
    bob: s.bob,
  })),
]

const width = Math.max(...rows.map((r) => r.length))

export const witchCodexDef: RigDef<Part> = {
  name: 'witch-codex',
  label: '마녀 (Codex)',
  palette,
  rows,
  order,
  labels: {
    hair: '머리카락', coat: '코트 자락', shinFar: '뒷정강이', thighFar: '뒷허벅지', shinNear: '앞정강이', thighNear: '앞허벅지',
    torso: '몸통', skirt: '치마', armFar: '뒷팔', head: '머리', hat: '모자', upperArm: '앞 위팔', forearm: '앞 아래팔·손',
  },
  pivots,
  classify: (x, y) => owners[y * W + x] ?? 'torso',
  fill(layers, owner, w) {
    // Codex 가 칠한 관절 밑칠 (가린 파츠 아래로 타원 모양으로 이어 그림)
    const strokes: [Part, Part, [number, number], number, number, string][] = [
      ['torso', 'upperArm', pivots.upperArm, 4, 5, '#382747'],
      ['upperArm', 'forearm', pivots.forearm, 3, 3, '#483455'],
      ['thighNear', 'torso', pivots.thighNear, 4, 5, '#563945'],
      ['thighNear', 'skirt', [pivots.thighNear[0] - 1, pivots.thighNear[1] - 1], 4, 5, '#563945'],
      ['thighFar', 'torso', pivots.thighFar, 4, 5, '#382747'],
      ['thighFar', 'skirt', [pivots.thighFar[0], pivots.thighFar[1] - 1], 4, 5, '#382747'],
      ['shinNear', 'thighNear', pivots.shinNear, 3, 3, '#483455'],
      ['shinFar', 'thighFar', pivots.shinFar, 3, 3, '#382747'],
      ['hair', 'head', pivots.head, 5, 4, '#75538c'],
      ['coat', 'torso', pivots.coat, 5, 4, '#382747'],
    ]
    for (const [part, cover, [cx, cy], rx, ry, tone] of strokes) {
      for (let y = cy - ry; y <= cy + ry; y++) for (let x = cx - rx; x <= cx + rx; x++) {
        if (!bounds(x, y) || ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1) continue
        const i = y * w + x
        if (owner[i] === cover && rank.get(cover)! > rank.get(part)! && !layers[part][i] && adjacent(i).some((j) => owner[j] === part || layers[part][j])) layers[part][i] = tone
      }
    }
  },
  extendHidden: { depth: 2, outline: palette[0] },
  preserveOutline: true,
  // 다리 사이에 생긴 1칸 구멍은 외곽선으로 막는다 (Codex 보행 마감과 같은 처리)
  postProcess(out, pose, w) {
    if (!Object.keys(pose.parts).length) return
    const gaps: number[] = []
    for (let y = 70; y < 93; y++) for (let x = 18; x < 62; x++) {
      const i = y * w + x
      if (!out[i] && out[i - 1] && out[i + 1] && out[i - w] && out[i + w]) gaps.push(i)
    }
    for (const i of gaps) out[i] = palette[0]
  },
  pad: { left: 0, right: W - width, top: 0, bottom: 0 },
  windupFrames: 0,
  scale: SCALE,
  animations: [
    { name: 'idle', label: '대기 (원본)', frameMs: 150, poses: [{ parts: {} }] },
    { name: 'walk', label: '걷기', frameMs: 125, poses: steps.map(walkPose) },
  ],
}

export const witchCodexRig = new Rig(witchCodexDef)

// 발바닥 기준점 계산은 근사라서, 실제로 구운 프레임의 가장 낮은 도트가 바닥(y=92)에 닿도록 한 번 더 맞춘다
for (const pose of witchCodexRig.animation('walk').poses) {
  const frame = witchCodexRig.render(pose)
  let bottom = 0
  frame.forEach((c, i) => { if (c) bottom = Math.max(bottom, Math.floor(i / witchCodexRig.frameW)) })
  const shift = GROUND - bottom
  if (shift) for (const p of Object.values(pose.parts) as PartPose[]) p.dy = (p.dy ?? 0) + shift
}

