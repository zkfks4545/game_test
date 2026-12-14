// 코드로 그리는 임시 도트 스프라이트.
// 모든 유닛은 오른쪽을 보고 그린다. 인간 진영은 렌더링 때 좌우 반전한다.
// 프레임: 0 걷기A/대기, 1 걷기B, 2 공격 준비, 3 공격
import { OUTLINE, Pen, Pix, makeCanvas, sheetFrom } from './pixel.ts'

/** 기준 규격: 사용자 임프 시안(키 약 38도트)에 맞춘 도트 밀도 */
export const UNIT_SCALE = 1.6
const BASE_SCALE = 1.3
import type { Sheet } from './pixel.ts'
import type { UnitId } from '../game/data.ts'
import { buildImpSheet } from './imp-rig.ts'
import { goblinRig } from './goblin-rig.ts'
import { werecatRig } from './werecat-rig.ts'
import { slimeRig } from './slime-rig.ts'
import { succubusRig } from './succubus-rig.ts'
import { humanWarriorRig } from './human-warrior-rig.ts'

type Weapon = 'none' | 'dagger' | 'club' | 'staff' | 'sword' | 'greatsword' | 'bow' | 'claws' | 'axe' | 'shield' | 'charm'

interface ChibiSpec {
  skin: string
  hair: string
  hairDark: string
  eye: string
  cloth: string
  clothDark: string
  accent: string
  boots: string
  hairStyle: 'short' | 'long' | 'pony' | 'twin' | 'helmet' | 'hood'
  bulk?: 0 | 1 | 2
  ears?: 'elf' | 'cat'
  horns?: { color: string; kind: 'curl' | 'bull' | 'dragon' }
  wings?: { color: string; dark: string; kind: 'bat' | 'feather' }
  tail?: { color: string; kind: 'devil' | 'cat' | 'dragon' }
  hat?: { color: string; band: string }
  helmet?: { color: string; dark: string; plume?: string; visor?: boolean }
  tabard?: { color: string; emblem: string }
  weapon: Weapon
  weaponColor?: string
  orb?: string
  /** 진지한 인간: 가는 눈 */
  stern?: boolean
  tusks?: boolean
  birdLegs?: string
}

const STEEL = '#d5d9e3'
const STEEL_DARK = '#8b90a0'
const WOOD = '#8a5a33'

function drawChibi(spec: ChibiSpec, frame: number): Pix {
  const bulk = spec.bulk ?? 0
  const W = bulk ? 30 : 24
  const H = bulk ? 33 : 30
  const g = new Pen(W, H, UNIT_SCALE)
  const cx = bulk ? 13 : 11
  const F = H - 2
  const bob = frame === 1 ? -1 : 0
  const lean = frame === 3 ? 1 : frame === 2 ? -1 : 0
  const u = F + bob // 상체 기준
  const bx = cx + lean
  const hx = bx + 4 + bulk // 앞손
  const hy = u - 6

  // ── 등 뒤 ──
  if (spec.wings) {
    const { color, dark, kind } = spec.wings
    const flap = frame === 1 ? -2 : frame === 3 ? 1 : 0
    const top = u - 17 + flap
    if (kind === 'bat') {
      g.poly([[bx - 2, u - 11], [bx - 9, top], [bx - 11, top + 5], [bx - 10, u - 7], [bx - 7, u - 9], [bx - 5, u - 6]], dark)
      g.poly([[bx - 2, u - 11], [bx - 8, top + 2], [bx - 9, top + 6], [bx - 6, u - 9]], color)
    } else {
      g.poly([[bx - 2, u - 12], [bx - 10, top], [bx - 12, top + 4], [bx - 9, u - 8], [bx - 4, u - 7]], dark)
      g.poly([[bx - 3, u - 12], [bx - 9, top + 2], [bx - 10, top + 5], [bx - 5, u - 9]], color)
    }
  }
  if (spec.tail) {
    const { color, kind } = spec.tail
    const sway = frame === 1 ? 1 : 0
    g.line(bx - 3, u - 5, bx - 6, u - 3 + sway, color)
    g.line(bx - 6, u - 3 + sway, bx - 8, u - 6 + sway, color)
    if (kind === 'devil') g.rect(bx - 9, u - 8 + sway, 2, 2, color)
    if (kind === 'cat') g.set(bx - 8, u - 7 + sway, color)
    if (kind === 'dragon') { g.line(bx - 3, u - 4, bx - 7, u - 2 + sway, color); g.set(bx - 9, u - 7 + sway, color) }
  }
  if (spec.hairStyle === 'long') g.rect(bx - 6, u - 16, 4, 10, spec.hair)
  if (spec.hairStyle === 'pony') g.poly([[bx - 5, u - 20], [bx - 9, u - 17], [bx - 9, u - 11], [bx - 7, u - 9], [bx - 5, u - 14]], spec.hair)
  if (spec.hairStyle === 'twin') {
    g.rect(bx - 8, u - 17, 2, 8, spec.hair)
    g.rect(bx - 9, u - 11, 2, 3, spec.hair)
  }

  // 뒷팔
  g.rect(bx - 4 - bulk, u - 9, 1, 3, spec.cloth)
  g.set(bx - 4 - bulk, u - 6, spec.skin)

  // ── 다리 ──
  const legGap = frame === 1 ? 1 : 2
  const legL = cx - legGap - bulk
  const legR = cx + legGap - 1 + bulk
  for (const lx of [legL, legR]) {
    if (spec.birdLegs) {
      g.rect(lx, F - 3, 1, 3, spec.birdLegs)
      g.rect(lx - 1, F, 3, 1, spec.birdLegs)
    } else {
      g.rect(lx, F - 3, 2, 3, spec.skin)
      g.rect(lx, F - 1, 2, 2, spec.boots)
    }
  }

  // ── 몸통 ──
  const tw = 6 + bulk * 2
  const tx = bx - 3 - bulk
  g.rect(tx, u - 10, tw, 6, spec.cloth)
  g.rect(tx - 1, u - 5, tw + 2, 2, spec.cloth)
  g.rect(tx - 1, u - 4, tw + 2, 1, spec.clothDark)
  g.rect(tx, u - 7, tw, 1, spec.accent)
  if (spec.tabard) {
    g.rect(bx - 1, u - 10, 3, 7, spec.tabard.color)
    g.set(bx, u - 9, spec.tabard.emblem)
    g.rect(bx - 1, u - 8, 3, 1, spec.tabard.emblem)
    g.set(bx, u - 7, spec.tabard.emblem)
  }

  // ── 머리 ──
  const hcx = bx
  const hcy = u - 16
  g.ellipse(hcx, hcy, 6, 5, spec.hair)
  for (let y = hcy - 2; y <= hcy + 5; y++) {
    for (let x = hcx - 2; x <= hcx + 6; x++) {
      const dx = (x - hcx) / 5.6
      const dy = (y - hcy) / 4.8
      if (dx * dx + dy * dy <= 1) g.rect(x, y, 1, 1, spec.skin)
    }
  }
  // 앞머리
  g.rect(hcx - 2, hcy - 2, 8, 1, spec.hair)
  g.set(hcx - 2, hcy - 1, spec.hair)
  g.set(hcx + 2, hcy - 1, spec.hair)
  g.set(hcx + 5, hcy - 1, spec.hair)
  g.set(hcx - 2, hcy, spec.hair)
  // 눈, 입
  if (spec.stern) {
    g.rect(hcx + 1, hcy + 1, 2, 1, OUTLINE)
    g.rect(hcx + 4, hcy + 1, 1, 1, OUTLINE)
    g.set(hcx + 3, hcy + 3, '#8a4a3a')
  } else {
    for (const ex of [hcx + 1, hcx + 4]) {
      g.rect(ex, hcy - 0.4, 1, 2.4, OUTLINE)
      g.rect(ex, hcy + 1, 1, 1, spec.eye)
      g.set(ex, hcy, '#ffffff')
    }
    g.rect(hcx - 0.3, hcy + 2, 1, 0.7, '#f08aa0')
    g.rect(hcx + 5, hcy + 2, 0.7, 0.7, '#f08aa0')
    g.rect(hcx + 2.5, hcy + 3, 1.2, 0.7, '#b0405a')
  }
  if (spec.tusks) { g.set(hcx + 2, hcy + 3, '#fff6d8'); g.set(hcx + 4, hcy + 3, '#fff6d8') }

  // ── 머리 장식 ──
  if (spec.ears === 'elf') {
    g.line(hcx + 6, hcy, hcx + 8, hcy - 2, spec.skin)
    g.set(hcx - 6, hcy - 1, spec.skin)
    g.set(hcx - 7, hcy - 2, spec.skin)
  }
  if (spec.ears === 'cat') {
    g.poly([[hcx - 5, hcy - 3], [hcx - 4, hcy - 8], [hcx - 1, hcy - 4]], spec.hair)
    g.poly([[hcx + 1, hcy - 4], [hcx + 3, hcy - 8], [hcx + 5, hcy - 3]], spec.hair)
    g.set(hcx - 3, hcy - 5, '#f3a6c0')
    g.set(hcx + 3, hcy - 5, '#f3a6c0')
  }
  if (spec.horns) {
    const { color, kind } = spec.horns
    if (kind === 'curl') {
      g.line(hcx - 3, hcy - 4, hcx - 5, hcy - 8, color); g.set(hcx - 4, hcy - 9, color)
      g.line(hcx + 2, hcy - 5, hcx + 4, hcy - 9, color); g.set(hcx + 5, hcy - 9, color)
    } else if (kind === 'bull') {
      g.line(hcx - 5, hcy - 3, hcx - 9, hcy - 4, color); g.line(hcx - 9, hcy - 4, hcx - 10, hcy - 7, color)
      g.line(hcx + 5, hcy - 3, hcx + 9, hcy - 4, color); g.line(hcx + 9, hcy - 4, hcx + 10, hcy - 7, color)
    } else {
      g.line(hcx - 3, hcy - 4, hcx - 6, hcy - 8, color)
      g.line(hcx + 1, hcy - 5, hcx + 2, hcy - 9, color)
    }
  }
  if (spec.hat) {
    g.rect(hcx - 7, hcy - 4, 15, 2, spec.hat.color)
    g.poly([[hcx - 4, hcy - 4], [hcx - 1, hcy - 11], [hcx + 3, hcy - 12], [hcx + 4, hcy - 4]], spec.hat.color)
    g.rect(hcx - 4, hcy - 5, 8, 1, spec.hat.band)
  }
  if (spec.helmet) {
    const { color, dark, plume, visor } = spec.helmet
    g.ellipse(hcx, hcy - 2, 6, 4, color)
    g.rect(hcx - 6, hcy - 2, 13, 2, color)
    g.rect(hcx - 6, hcy, 3, 4, color)
    g.rect(hcx - 6, hcy - 1, 13, 1, dark)
    if (visor) {
      g.rect(hcx - 1, hcy, 7, 3, color)
      g.rect(hcx + 1, hcy + 1, 5, 1, OUTLINE)
    } else {
      g.rect(hcx + 3, hcy, 1, 3, dark)
    }
    if (plume) g.poly([[hcx - 2, hcy - 6], [hcx - 6, hcy - 9], [hcx - 7, hcy - 6], [hcx - 4, hcy - 5]], plume)
  }
  if (spec.hairStyle === 'hood') {
    g.ellipse(hcx - 1, hcy - 1, 6, 5, spec.hair)
    for (let y = hcy - 1; y <= hcy + 4; y++) for (let x = hcx; x <= hcx + 5; x++) {
      const dx = (x - hcx - 1) / 4.5
      const dy = (y - hcy - 1) / 3.6
      if (dx * dx + dy * dy <= 1) g.rect(x, y, 1, 1, spec.skin)
    }
    g.rect(hcx + 1, hcy + 1, 2, 1, OUTLINE)
    g.set(hcx + 4, hcy + 1, OUTLINE)
    g.rect(hcx - 6, hcy + 2, 3, 5, spec.hair)
  }

  // ── 앞팔 + 무기 ──
  if (spec.wings?.kind !== 'feather') {
    g.rect(hx - 1, u - 9, 1, 3, spec.cloth)
    g.set(hx - 1, hy, spec.skin)
  } else {
    // 하피: 팔 대신 앞날개
    const flap = frame === 1 ? -1 : frame >= 2 ? -2 : 0
    g.poly([[hx - 2, u - 10], [hx + 3, u - 12 + flap], [hx + 4, u - 7 + flap], [hx, u - 6]], spec.wings.color)
  }
  drawWeapon(g, spec, frame, hx, hy, bulk, F)

  // 음영
  g.shade(spec.hair, spec.hairDark)
  g.shade(spec.cloth, spec.clothDark)
  if (spec.helmet) g.shade(spec.helmet.color, spec.helmet.dark)
  g.outline()
  return g.pix
}

function drawWeapon(g: Pen, spec: ChibiSpec, frame: number, hx: number, hy: number, bulk: number, F: number) {
  const metal = spec.weaponColor ?? STEEL
  const rest = frame <= 1
  const strike = frame === 3
  switch (spec.weapon) {
    case 'dagger':
      if (rest) g.line(hx, hy - 1, hx + 2, hy - 4, metal)
      else if (strike) g.line(hx, hy, hx + 4, hy, metal)
      else g.line(hx - 1, hy - 1, hx - 3, hy - 5, metal)
      g.set(hx, hy, WOOD)
      break
    case 'club': {
      const [ex, ey] = rest ? [hx + 1, hy - 7] : strike ? [hx + 7, hy + 1] : [hx - 4, hy - 7]
      g.line(hx, hy, ex, ey, WOOD, true)
      g.ellipse(ex, ey, 1.5, 1.5, '#6a4426')
      g.set(ex, ey - 1, '#d9d0b0')
      break
    }
    case 'staff': {
      const [ex, ey] = rest ? [hx, hy - 10] : strike ? [hx + 5, hy - 8] : [hx - 3, hy - 9]
      g.line(hx, hy + 3, ex, ey, '#5a2f4f')
      g.rect(ex - 1, ey - 2, 3, 3, spec.orb ?? '#b066ff')
      g.set(ex, ey - 1, '#ffffff')
      break
    }
    case 'sword':
    case 'greatsword': {
      const len = spec.weapon === 'greatsword' ? 11 : 7
      const [dx, dy] = rest ? [1, -1] : strike ? [1, 0.1] : [-0.55, -0.85]
      const n = Math.hypot(dx, dy)
      g.line(hx, hy, hx + dx / n * len, hy + dy / n * len, metal)
      if (spec.weapon === 'greatsword') g.line(hx + 1, hy, hx + 1 + dx / n * (len - 2), hy + dy / n * (len - 2), metal)
      g.rect(hx - 1, hy, 2, 1, spec.accent)
      break
    }
    case 'axe': {
      const [ex, ey] = rest ? [hx + 1, hy - 9] : strike ? [hx + 9, hy + 1] : [hx - 5, hy - 8]
      g.line(hx, hy + 2, ex, ey, WOOD, true)
      g.ellipse(ex, ey + (strike ? -1 : 1), 2.5, 2, metal)
      g.set(ex, ey, STEEL_DARK)
      break
    }
    case 'bow':
      g.line(hx, hy - 6, hx, hy + 4, '#e8e0d0')
      g.line(hx + 1, hy - 7, hx + 3, hy - 3, WOOD)
      g.line(hx + 3, hy - 3, hx + 3, hy + 1, WOOD)
      g.line(hx + 3, hy + 1, hx + 1, hy + 5, WOOD)
      if (!rest) g.line(hx - 3, hy - 1, hx + 5, hy - 1, '#d9c8a0')
      break
    case 'claws':
      if (strike) { g.set(hx + 1, hy - 1, '#ffffff'); g.set(hx + 2, hy, '#ffffff'); g.set(hx + 1, hy + 1, '#ffffff') }
      else g.set(hx, hy - 1, '#ffffff')
      break
    case 'charm':
      if (!rest) {
        g.set(hx + 1, hy - 2, '#ff6fa8'); g.set(hx + 3, hy - 2, '#ff6fa8')
        g.rect(hx + 1, hy - 1, 3, 1, '#ff6fa8'); g.set(hx + 2, hy, '#ff6fa8')
      }
      break
    case 'shield': {
      const sx = hx + (strike ? 2 : 0)
      g.line(hx - 2, hy, hx - 4, hy - 6, STEEL)
      g.rect(sx, F - 13, 5, 11, '#8e2a2a')
      g.rect(sx, F - 13, 5, 1, '#d9a441')
      g.rect(sx, F - 3, 5, 1, '#d9a441')
      g.rect(sx + 2, F - 11, 1, 7, '#d9a441')
      g.rect(sx + 1, F - 9, 3, 1, '#d9a441')
      break
    }
    case 'none':
      break
  }
  void bulk
}

function drawSlime(frame: number): Pix {
  const g = new Pen(24, 30, UNIT_SCALE)
  const F = 28
  const body = '#5fa8e8'
  const [rx, ry, ox] = frame === 1 ? [8, 4, 0] : frame === 2 ? [6, 6, -1] : frame === 3 ? [8, 5, 2] : [7, 5, 0]
  const cx = 11 + ox
  const cy = F - ry
  g.ellipse(cx, cy, rx, ry, body)
  g.rect(cx - rx, F - 1, rx * 2 + 1, 2, body)
  g.ellipse(cx - 2, cy - 2, 2, 1, '#bfe6ff')
  g.set(cx - 3, cy - 3, '#ffffff')
  // 더듬이
  g.line(cx - 1, cy - ry, cx - 2, cy - ry - 2, body)
  g.rect(cx - 3, cy - ry - 4, 2, 2, '#9fd4ff')
  // 눈 > <
  const ey = cy + 1
  g.set(cx + 1, ey - 1, OUTLINE); g.set(cx + 2, ey, OUTLINE); g.set(cx + 1, ey + 1, OUTLINE)
  g.set(cx + 5, ey - 1, OUTLINE); g.set(cx + 4, ey, OUTLINE); g.set(cx + 5, ey + 1, OUTLINE)
  g.set(cx, ey + 2, '#f08aa0'); g.set(cx + 6, ey + 2, '#f08aa0')
  g.shade(body, '#3a6fb0')
  g.outline()
  return g.pix
}

function drawGolem(frame: number): Pix {
  const g = new Pen(30, 33, UNIT_SCALE)
  const stone = '#777584'
  const light = '#a8a3a5'
  const shade = '#4e4a60'
  const core = '#e6b86c'
  const step = frame === 1 ? 2 : 0
  const lift = frame === 1 ? 1 : 0
  const fistX = frame === 3 ? 23 : frame === 2 ? 17 : 20
  const fistY = frame === 2 ? 12 : 16

  g.rect(7 + step, 21, 7, 10, shade)
  g.rect(6 + step, 28, 9, 3, stone)
  g.rect(16 - step, 21, 7, 10 - lift, stone)
  g.rect(16 - step, 28 - lift, 8, 3, light)

  g.poly([[9, 11], [18, 10], [22, 14], [20, 24], [10, 24], [7, 18]], stone)
  g.poly([[9, 11], [17, 11], [15, 14], [9, 15]], light)
  g.line(11, 22, 13, 19, shade).line(13, 19, 12, 17, shade)
  g.rect(15, 16, 3, 3, shade).rect(16, 17, 1, 1, core)

  g.poly([[11, 5], [18, 4], [21, 7], [21, 12], [12, 13], [9, 10]], stone)
  g.line(12, 6, 17, 5, light)
  g.rect(16, 8, 5, 3, shade).rect(17, 9, 3, 1, core)

  g.rect(fistX, fistY, 5, 6, shade)
  g.rect(fistX + 1, fistY, 4, 4, stone)
  g.line(fistX + 1, fistY, fistX + 3, fistY, light)
  g.outline()
  return g.pix
}

const skin = '#f6d6be'
const humanSkin = '#e0b48e'

const humanHelmet = { color: '#9aa0ae', dark: '#5f6472' }

const chibiSpecs: Partial<Record<UnitId, ChibiSpec>> = {
  goblin: {
    skin: '#9cc45e', hair: '#7a4e2b', hairDark: '#4e3018', eye: '#f0a830',
    cloth: '#a35d3a', clothDark: '#6e3a22', accent: '#e2c46a', boots: '#4e3018',
    hairStyle: 'pony', ears: 'elf', weapon: 'dagger',
  },
  witch: {
    skin, hair: '#dcd6ee', hairDark: '#a49cc4', eye: '#b066ff',
    cloth: '#3e2a62', clothDark: '#24163e', accent: '#e0b050', boots: '#24163e',
    hairStyle: 'long', hat: { color: '#2e2050', band: '#e0b050' }, weapon: 'staff', orb: '#7ef0b0',
  },
  succubus: {
    skin, hair: '#2e223e', hairDark: '#160f22', eye: '#ff5fa0',
    cloth: '#6a1f42', clothDark: '#40102a', accent: '#e0b050', boots: '#2e1020',
    hairStyle: 'long', horns: { color: '#5a2f4f', kind: 'curl' },
    wings: { color: '#a03a6a', dark: '#5a1f42', kind: 'bat' },
    tail: { color: '#6a1f42', kind: 'devil' }, weapon: 'charm',
  },
  shieldbearer: {
    skin: humanSkin, hair: '#4a3a30', hairDark: '#2a1e18', eye: OUTLINE,
    cloth: '#6e7382', clothDark: '#444856', accent: '#d9a441', boots: '#2e2a34',
    hairStyle: 'short', bulk: 1, helmet: { ...humanHelmet, visor: true, plume: '#a83232' },
    weapon: 'shield', stern: true,
  },
  archer: {
    skin: humanSkin, hair: '#4e5a3a', hairDark: '#323b24', eye: OUTLINE,
    cloth: '#6b5040', clothDark: '#45322a', accent: '#8e2a2a', boots: '#3a2a22',
    hairStyle: 'hood', weapon: 'bow', stern: true,
  },
  mage: {
    skin: humanSkin, hair: '#34447a', hairDark: '#1e2a52', eye: OUTLINE,
    cloth: '#34447a', clothDark: '#1e2a52', accent: '#d9a441', boots: '#1e2a52',
    hairStyle: 'hood', weapon: 'staff', orb: '#ff9a40', stern: true,
  },
}


export function buildUnitSheets(): Record<UnitId, Sheet> {
  const sheets = {} as Record<UnitId, Sheet>
  sheets.slime = sheetFrom([0, 1, 2, 3].map(drawSlime))
  // 미믹(골렘 자리)·마왕(하피 자리)은 프레임 시트라 비동기로 불러온다 (frame-sheets.ts, library.ts initArt)
  // 임프: 시안을 파츠로 분해한 리그에서 굽는다 (imp-rig.ts)
  sheets.imp = buildImpSheet()
  for (const [id, spec] of Object.entries(chibiSpecs) as [UnitId, ChibiSpec][]) {
    sheets[id] = sheetFrom([0, 1, 2, 3].map((frame) => drawChibi(spec, frame)))
  }
  // 슬라임·고블린: 시안을 파츠로 분해한 리그에서 굽는다 (slime-rig.ts, goblin-rig.ts)
  sheets.slime = slimeRig.buildSheet()
  sheets.goblin = goblinRig.buildSheet()
  // 서큐버스: 대기 원화(90x133)와 걷기·매혹 키스 키포즈를 리그로 이어 0.5배로 그린다 (succubus-rig.ts)
  const succubus = succubusRig.buildSheet()
  succubus.anims.attackMs = succubusRig.animation('attack').frameMs
  sheets.succubus = succubus
  sheets.swordsman = humanWarriorRig.buildSheet()
  const werecat = werecatRig.buildSheet()
  werecat.anims.attackMs = werecatRig.animation('attack').frameMs
  sheets.werecat = werecat
  return sheets
}

// ── 기지 ──

export function drawMonsterBase(): Pix {
  const g = new Pen(64, 92, BASE_SCALE)
  const F = 90
  const rock = '#4a2f5a'
  const rockDark = '#2e1c3c'
  // 바위 첨탑
  g.poly([[4, F], [10, 40], [18, 30], [24, 12], [30, 28], [38, 22], [46, 44], [54, 60], [60, F]], rock)
  g.poly([[30, 28], [34, 8], [38, 22]], rock)
  // 입구
  g.ellipse(30, F - 12, 9, 12, '#140a1c')
  g.rect(21, F - 10, 19, 10, '#140a1c')
  g.ellipse(30, F - 6, 6, 4, '#7a2fa0')
  // 보라 수정
  g.poly([[16, 52], [19, 40], [22, 52], [19, 58]], '#b066ff')
  g.poly([[44, 62], [47, 50], [50, 62], [47, 68]], '#b066ff')
  g.set(18, 44, '#f0d0ff'); g.set(46, 54, '#f0d0ff')
  // 해골
  g.ellipse(30, 46, 5, 4, '#efe2c8')
  g.rect(28, 50, 5, 2, '#efe2c8')
  g.rect(27, 45, 2, 2, OUTLINE); g.rect(32, 45, 2, 2, OUTLINE)
  g.set(30, 48, OUTLINE)
  // 깃발
  g.rect(52, 4, 1, 40, '#3a2a2a')
  g.poly([[53, 5], [63, 7], [60, 12], [63, 17], [53, 18]], '#8a2a6a')
  g.rect(56, 10, 3, 2, '#efe2c8')
  g.shade(rock, rockDark, 1, 1)
  g.outline()
  return g.pix
}

export function drawHumanBase(): Pix {
  const g = new Pen(64, 104, BASE_SCALE)
  const F = 102
  const stone = '#a89a9a'
  const stoneDark = '#6e6270'
  // 성벽
  g.rect(2, F - 40, 60, 40, stone)
  for (let x = 2; x < 62; x += 6) g.rect(x, F - 44, 4, 4, stone)
  // 탑
  g.rect(30, F - 80, 26, 80, stone)
  for (let x = 30; x < 56; x += 6) g.rect(x, F - 84, 4, 4, stone)
  g.poly([[28, F - 84], [43, F - 100], [58, F - 84]], '#4a3a5e')
  // 벽돌 줄
  for (let y = F - 36; y < F; y += 6) g.rect(2, y, 60, 1, stoneDark)
  for (let y = F - 76; y < F - 40; y += 6) g.rect(30, y, 26, 1, stoneDark)
  // 성문
  g.ellipse(16, F - 14, 7, 8, '#2a1e22')
  g.rect(9, F - 14, 15, 14, '#2a1e22')
  for (let x = 11; x < 23; x += 3) g.rect(x, F - 20, 1, 20, '#5a4a3a')
  // 창문
  g.rect(41, F - 66, 4, 7, '#2a1e22')
  g.rect(42, F - 64, 2, 3, '#f2c14e')
  // 붉은 깃발
  g.rect(36, F - 60, 14, 22, '#8e2a2a')
  g.poly([[36, F - 38], [43, F - 34], [50, F - 38]], '#8e2a2a')
  g.rect(42, F - 56, 2, 14, '#d9a441')
  g.rect(39, F - 51, 8, 2, '#d9a441')
  g.rect(43, F - 112, 1, 14, '#3a2a2a')
  g.poly([[44, F - 111], [52, F - 109], [44, F - 106]], '#c0392b')
  g.shade(stone, stoneDark, -1, 1)
  g.outline()
  return g.pix
}

// ── 이펙트 ──

export function drawEffects() {
  const fx: Record<string, Pix> = {}
  // 임프 마력탄: 테두리 + 보라 몸체 + 분홍 고리 + 흰 핵
  const orb = new Pix(11, 11)
  orb.ellipse(5, 5, 4.2, 4.2, OUTLINE).ellipse(5, 5, 3.4, 3.4, '#9b2cf0').ellipse(5, 5, 2.4, 2.4, '#d77bff')
    .ellipse(5, 5, 1.3, 1.3, '#ffe6ff').set(5, 5, '#ffffff').set(3, 3, '#ffffff')
  fx.orb = orb
  // 번짐 빛 (가산 혼합으로 겹쳐 그림)
  const glow = new Pix(21, 21)
  glow.ellipse(10, 10, 9.6, 9.6, '#3a0a6a').ellipse(10, 10, 7, 7, '#6a1aa8').ellipse(10, 10, 4.4, 4.4, '#a040e0')
  fx.glow = glow
  const spark = new Pix(3, 3)
  spark.set(1, 0, '#f0c8ff').rect(0, 1, 3, 1, '#f0c8ff').set(1, 2, '#f0c8ff').set(1, 1, '#ffffff')
  fx.spark = spark
  // 데미지 숫자 (3x5 도트 글꼴 + 외곽선)
  const digits = [
    '111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
    '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111',
  ]
  digits.forEach((bits, n) => {
    const d = new Pix(5, 7)
    for (let i = 0; i < 15; i++) if (bits[i] === '1') d.set(1 + (i % 3), 1 + Math.floor(i / 3), i < 6 ? '#ffffff' : '#ffd6f4')
    d.outline('#3a0a3a')
    fx[`digit${n}`] = d
  })
  const arrow = new Pix(7, 3)
  arrow.line(0, 1, 5, 1, '#d9c8a0').set(6, 1, STEEL).set(0, 0, '#ffffff').set(0, 2, '#ffffff')
  fx.arrow = arrow
  const fire = new Pix(6, 6)
  fire.ellipse(3, 3, 2.2, 2.2, '#ff7a2a').ellipse(3, 3, 1, 1, '#ffe08a')
  fx.fire = fire
  const curse = new Pix(8, 9)
  curse
    .rect(3, 0, 2, 1, '#6e4634').rect(2, 1, 4, 1, '#1b0e20').set(3, 1, '#a6c8b8').set(4, 1, '#a6c8b8')
    .ellipse(3.5, 5, 3.2, 3.2, '#1b0e20')
    .ellipse(3.5, 5, 2.3, 2.3, '#1f845c')
    .ellipse(3.5, 5.3, 1.8, 1.8, '#3fbf86')
    .set(2, 4, '#7ef0b0').set(3, 4, '#c9ffe2')
  fx.curse = curse
  const heart = new Pix(7, 6)
  heart.rect(1, 1, 2, 2, '#ff6fa8').rect(4, 1, 2, 2, '#ff6fa8').rect(1, 2, 5, 2, '#ff6fa8').rect(2, 4, 3, 1, '#ff6fa8').set(3, 5, '#ff6fa8').set(1, 1, '#ffd0e4')
  fx.charm = heart
  const heal = new Pix(7, 7)
  heal.ellipse(3, 3, 3, 3, '#5294e0').ellipse(3, 3, 2, 2, '#9ce0ff').line(3, 1, 3, 5, '#fff8d0').line(1, 3, 5, 3, '#fff8d0').set(3, 3, '#ffffff')
  fx.heal = heal
  // 서큐버스 매혹 하트 (고해상도로 그려 0.5배로 쓴다): 외곽선 + 진분홍 몸체 + 밝은 안쪽 + 흰 반짝임
  const inHeart = (x: number, y: number, cx: number, cy: number, s: number) => {
    const u = (x - cx) / s
    const v = -(y - cy) / s
    return (u * u + v * v - 1) ** 3 - u * u * v * v * v <= 0
  }
  const bigHeart = new Pix(24, 22)
  for (let y = 0; y < 22; y++) for (let x = 0; x < 24; x++) {
    if (inHeart(x, y, 11.5, 9.5, 10)) bigHeart.set(x, y, OUTLINE)
    if (inHeart(x, y, 11.5, 9.5, 8.6)) bigHeart.set(x, y, '#e8305e')
    if (inHeart(x, y, 11.5, 8.5, 6.4)) bigHeart.set(x, y, '#ff6f9c')
    if (inHeart(x, y, 11.5, 7.5, 3.6)) bigHeart.set(x, y, '#ffb3cc')
  }
  bigHeart.rect(5, 5, 2, 3, '#ffffff').set(8, 4, '#ffffff').set(7, 4, '#ffe0ec')
  fx.charmBig = bigHeart
  // 작은 하트 파편 (잔상·터짐용)
  const mini = new Pix(5, 5)
  mini.set(0, 1, '#ff8fb5').set(1, 0, '#ff8fb5').set(3, 0, '#ff8fb5').set(4, 1, '#ff8fb5')
    .rect(0, 1, 5, 2, '#ff8fb5').rect(1, 3, 3, 1, '#ff8fb5').set(2, 4, '#ff8fb5').set(1, 1, '#ffffff')
  fx.heartMini = mini
  // 분홍 번짐 빛 (가산 혼합)
  const pinkGlow = new Pix(21, 21)
  pinkGlow.ellipse(10, 10, 9.6, 9.6, '#4a0a2a').ellipse(10, 10, 7, 7, '#8a1a4a').ellipse(10, 10, 4.4, 4.4, '#d04080')
  fx.pinkGlow = pinkGlow
  const slash = new Pix(20, 18)
  slash.poly([[2, 1], [11, 2], [16, 5], [18, 9], [16, 13], [10, 16], [4, 17], [10, 13], [13, 9], [11, 6]], '#eec4a1')
    .line(3, 1, 13, 5, '#fff4db').line(13, 5, 16, 9, '#ffffff').line(16, 9, 12, 14, '#ffffff')
  fx.slash = slash
  const thrust = new Pix(34, 13)
  thrust.poly([[1, 5], [20, 2], [28, 3], [33, 6], [28, 9], [17, 10], [4, 8]], '#c87547')
    .poly([[4, 6], [22, 4], [29, 4], [32, 6], [28, 8], [18, 8]], '#ffd396')
    .poly([[11, 6], [27, 5], [31, 6], [27, 7], [18, 7]], '#fff7df')
    .line(2, 2, 13, 1, '#e9a36b').line(6, 11, 18, 11, '#ffd396')
  fx.thrust = thrust
  const claw = new Pix(19, 17)
  for (let i = 0; i < 3; i++) {
    const x = i * 4
    claw.line(x, 2, x + 6, 6, '#fff4db').line(x + 6, 6, x + 8, 11, '#ffffff')
      .line(x + 8, 11, x + 7, 15, '#ebbcab')
  }
  fx.claw = claw
  const downClaw = new Pix(24, 26)
  const clawMarks = new Pix(18, 20)
  for (const offset of [0, 5, 10]) {
    downClaw.poly([[2 + offset, 2], [6 + offset, 4], [9 + offset, 11],
      [10 + offset, 17], [8 + offset, 24], [7 + offset, 16],
      [6 + offset, 10]], '#d972cb')
      .line(4 + offset, 4, 8 + offset, 12, '#ffe6fa')
      .line(8 + offset, 12, 9 + offset, 17, '#fff4ff')
    clawMarks.line(1 + offset, 3, 4 + offset, 10, '#5d224b')
      .line(4 + offset, 10, 5 + offset, 16, '#5d224b')
      .line(2 + offset, 4, 5 + offset, 11, '#e794bf')
      .line(5 + offset, 11, 6 + offset, 15, '#a94d85')
  }
  fx.downClaw = downClaw
  fx.clawMarks = clawMarks
  const impact = new Pix(15, 13)
  impact.poly([[0, 6], [5, 5], [4, 1], [8, 4], [12, 0], [11, 5], [14, 6], [11, 8], [12, 12], [8, 9], [3, 12], [4, 8]], '#ffddae')
    .rect(6, 5, 4, 3, '#ffffff')
  fx.impact = impact
  const vampirePunchTrail = new Pix(24, 13)
  vampirePunchTrail.poly([[1, 6], [12, 4], [23, 5], [19, 7], [9, 8]], '#a34a69')
    .line(7, 6, 20, 5, '#f0bac7')
    .line(12, 2, 19, 1, '#cc7c98')
    .line(4, 10, 14, 9, '#aa648b')
    .set(2, 11, '#cf8a9d')
  fx.vampirePunchTrail = vampirePunchTrail
  const vampireWake = new Pix(88, 66)
  vampireWake.poly([[0, 33], [22, 29], [36, 29], [23, 17], [44, 23], [37, 3],
    [52, 19], [58, 0], [60, 23], [79, 9], [69, 27], [87, 25], [78, 34],
    [87, 44], [65, 41], [75, 61], [56, 49], [48, 65], [45, 49],
    [24, 58], [34, 43], [8, 47], [22, 37]], '#993a70')
    .poly([[2, 33], [37, 30], [49, 29], [33, 20], [53, 26], [53, 12], [58, 28],
      [75, 14], [67, 29], [83, 27], [73, 34], [80, 41], [61, 39],
      [70, 55], [56, 44], [49, 60], [48, 42], [29, 53], [39, 39], [15, 44], [27, 36]], '#e87db6')
    .poly([[9, 33], [47, 31], [58, 29], [70, 21], [64, 31], [79, 29],
      [69, 34], [74, 39], [59, 37], [62, 45], [55, 39], [49, 50],
      [51, 38], [35, 45], [45, 36], [20, 39]], '#ffe2f3')
    .line(2, 24, 26, 23, '#efadd7')
    .line(0, 50, 22, 46, '#c372ac')
    .line(9, 56, 24, 51, '#fff0f8')
    .line(17, 13, 31, 17, '#c372ac')
    .line(72, 3, 67, 10, '#eea3d1')
    .line(77, 58, 69, 50, '#f5a7d1')
  fx.vampireWake = vampireWake
  const punchImpact = new Pix(37, 29)
  punchImpact.poly([[0, 14], [13, 11], [10, 4], [19, 10], [24, 1], [23, 10], [36, 8],
    [29, 14], [35, 22], [25, 19], [27, 28], [20, 20], [12, 26], [15, 18], [4, 19]],
    '#9d3d76')
    .poly([[3, 14], [16, 12], [13, 8], [20, 11], [24, 5], [23, 12], [32, 10],
      [27, 14], [32, 20], [24, 17], [25, 24], [20, 18], [14, 23], [17, 17]], '#e786b6')
    .poly([[8, 14], [17, 13], [20, 10], [22, 12], [30, 13], [25, 15], [28, 19],
      [22, 17], [20, 20], [18, 16]], '#fff1f9')
    .line(2, 9, 8, 10, '#d673a2')
    .line(4, 22, 10, 20, '#d673a2')
  fx.vampirePunchImpact = punchImpact
  const ring = new Pix(17, 17)
  ring.ellipse(8, 8, 8, 8, '#ffffff').ellipse(8, 8, 6, 6, null)
  fx.ring = ring
  const puff = new Pix(5, 5)
  puff.ellipse(2, 2, 2, 2, '#e8dcef')
  fx.puff = puff
  const star = new Pix(5, 5)
  star.set(2, 0, '#ffe36a').rect(0, 2, 5, 1, '#ffe36a').rect(2, 1, 1, 3, '#ffe36a').set(2, 4, '#ffe36a')
  fx.star = star
  const px = new Pix(1, 1)
  px.set(0, 0, '#ffffff')
  fx.px = px

  // ── 마법 & 용병 상태 전용 픽셀 이펙트 스프라이트 ──
  // 1) 마력 파열 거대 성운 폭발 (41x41)
  const arcaneStar = new Pix(41, 41)
  arcaneStar.poly([
    [20, 0], [24, 13], [35, 5], [27, 16], [40, 20], [27, 24], [35, 35], [24, 27],
    [20, 40], [16, 27], [5, 35], [13, 24], [0, 20], [13, 16], [5, 5], [16, 13],
  ], '#8e38d6')
    .poly([
      [20, 5], [23, 15], [31, 9], [25, 17], [35, 20], [25, 23], [31, 31], [23, 25],
      [20, 35], [17, 25], [9, 31], [15, 23], [5, 20], [15, 17], [9, 9], [17, 15],
    ], '#e09eff')
    .ellipse(20, 20, 7, 7, '#fff2ff')
    .ellipse(20, 20, 4, 4, '#ffffff')
  fx.arcaneStar = arcaneStar

  // 2) 원근 마법진 (48x18) — 마력 파열 & 마왕 지휘 오라용
  const arcaneRune = new Pix(48, 18)
  arcaneRune.ellipse(24, 9, 23, 8, '#c978ff').ellipse(24, 9, 20, 6.2, null)
    .ellipse(24, 9, 15, 4.6, '#ffe28a').ellipse(24, 9, 13, 3.4, null)
    .line(6, 9, 42, 9, '#e7b2ff')
    .line(24, 2, 24, 16, '#ffe28a')
    .rect(22, 7, 5, 4, '#ffffff')
  fx.arcaneRune = arcaneRune

  // 3) 격퇴의 바람 대형 돌풍 아크 (44x36)
  const windGust = new Pix(44, 36)
  windGust.poly([
    [10, 1], [26, 4], [38, 12], [43, 18], [38, 25], [26, 33], [10, 35],
    [22, 28], [30, 22], [32, 18], [30, 14], [22, 8],
  ], '#3dbdb2')
    .poly([
      [15, 4], [28, 7], [37, 14], [40, 18], [37, 23], [28, 30], [15, 32],
      [26, 25], [32, 18], [26, 11],
    ], '#9cfff2')
    .line(22, 7, 36, 15, '#ffffff')
    .line(36, 15, 38, 18, '#ffffff')
    .line(38, 18, 35, 23, '#ffffff')
    .line(35, 23, 22, 30, '#e3fffb')
    .line(2, 10, 18, 11, '#73efdc')
    .line(0, 18, 22, 18, '#b8fff6')
    .line(3, 26, 19, 25, '#73efdc')
  fx.windGust = windGust

  // 4) 다층 뭉게안개 구름 (40x24) — tint로 저주(보라)/피안개(진홍) 겸용
  const mistCloud = new Pix(40, 24)
  mistCloud.ellipse(12, 15, 11, 7, '#8e8e9e')
    .ellipse(26, 15, 12, 7.5, '#8e8e9e')
    .ellipse(19, 10, 11, 8, '#b8b8c8')
    .ellipse(11, 13, 8, 5, '#d6d6e4')
    .ellipse(27, 13, 9, 5.5, '#d6d6e4')
    .ellipse(19, 9, 8, 5, '#f2f2fa')
  fx.mistCloud = mistCloud

  // 5) 픽셀 해골 표식 (13x13) — 저주의 안개 & 마녀 저주 DoT
  const skullMark = new Pix(13, 13)
  skullMark.ellipse(6, 5, 5.5, 4.8, '#261036')
    .rect(3, 8, 7, 4, '#261036')
    .ellipse(6, 5, 4.3, 3.6, '#e6d4ff')
    .rect(4, 8, 5, 3, '#d4b8fa')
    .rect(3, 4, 2, 2, '#261036').rect(8, 4, 2, 2, '#261036')
    .set(4, 5, '#68ff9e').set(8, 5, '#68ff9e')
    .set(6, 7, '#261036')
    .set(5, 10, '#261036').set(7, 10, '#261036')
  fx.skullMark = skullMark

  // 6) 픽셀 핏방울 (9x13) — 피안개 & 드라큘라 흡혈
  const bloodDrop = new Pix(9, 13)
  bloodDrop.poly([[4, 0], [8, 7], [7, 11], [4, 12], [1, 11], [0, 7]], '#4a0818')
    .poly([[4, 2], [7, 7], [6, 10], [4, 11], [2, 10], [1, 7]], '#e62246')
    .rect(3, 6, 3, 4, '#ff5c7c')
    .set(3, 5, '#ffd4de').set(3, 6, '#ffffff')
  fx.bloodDrop = bloodDrop

  // 7) 총공세! 황금 돌격 문양 (34x30)
  const goldBanner = new Pix(34, 30)
  goldBanner.poly([[2, 3], [16, 15], [2, 27], [9, 27], [22, 15], [9, 3]], '#b86814')
    .poly([[12, 3], [26, 15], [12, 27], [19, 27], [32, 15], [19, 3]], '#d9881e')
    .poly([[5, 5], [17, 15], [5, 25], [9, 25], [20, 15], [9, 5]], '#ffd966')
    .poly([[15, 5], [27, 15], [15, 25], [19, 25], [30, 15], [19, 5]], '#fff3a8')
    .line(18, 15, 31, 15, '#ffffff')
  fx.goldBanner = goldBanner

  // 8) 타오르는 픽셀 화염 (15x17) — 가고일 최대 중첩 & 웨어캣 광폭
  const rageFlame = new Pix(15, 17)
  rageFlame.poly([[7, 0], [11, 5], [14, 10], [12, 15], [7, 16], [2, 15], [0, 10], [3, 5]], '#8a1414')
    .poly([[7, 2], [10, 6], [12, 10], [10, 14], [7, 15], [4, 14], [2, 10], [4, 6]], '#ff542e')
    .poly([[7, 5], [9, 9], [10, 12], [7, 14], [4, 12], [5, 9]], '#ffcf4d')
    .rect(6, 10, 3, 3, '#fff7cc')
  fx.rageFlame = rageFlame

  // 9) 선명한 픽셀 하트 표식 (13x11) — 서큐버스 매혹
  const heartMark = new Pix(13, 11)
  heartMark.ellipse(3.5, 3.5, 3.5, 3.2, '#4a0d2e')
    .ellipse(9.5, 3.5, 3.5, 3.2, '#4a0d2e')
    .poly([[0, 4], [12, 4], [6, 10]], '#4a0d2e')
    .ellipse(3.5, 3.5, 2.3, 2.1, '#ff5ca4')
    .ellipse(9.5, 3.5, 2.3, 2.1, '#ff5ca4')
    .poly([[2, 4], [10, 4], [6, 9]], '#ff5ca4')
    .rect(3, 2, 2, 2, '#ffd6ea').set(3, 2, '#ffffff')
  fx.heartMark = heartMark

  // 10) 붉은 이빨 깨물기 (상악/하악 2파츠, 26x13) — 드라큘라 흡혈 & 미믹 타격 공용
  const biteTop = new Pix(26, 13)
  biteTop.poly([
    [1, 1], [24, 1], [25, 4], [22, 12], [18, 5], [15, 9], [13, 5], [10, 9], [7, 5], [3, 12], [0, 4],
  ], '#520618')
    .poly([
      [2, 2], [23, 2], [24, 4], [21, 10], [18, 4], [15, 8], [13, 4], [10, 8], [7, 4], [4, 10], [1, 4],
    ], '#e61e45')
    .poly([[3, 3], [6, 3], [4, 9]], '#ffd4df')
    .poly([[19, 3], [22, 3], [21, 9]], '#ffd4df')
    .poly([[9, 3], [11, 3], [10, 7]], '#ff9eb5')
    .poly([[14, 3], [16, 3], [15, 7]], '#ff9eb5')
    .set(4, 8, '#ffffff').set(21, 8, '#ffffff')
  fx.biteTop = biteTop

  const biteBottom = new Pix(26, 13)
  biteBottom.poly([
    [1, 11], [24, 11], [25, 8], [22, 0], [18, 7], [15, 3], [13, 7], [10, 3], [7, 7], [3, 0], [0, 8],
  ], '#520618')
    .poly([
      [2, 10], [23, 10], [24, 8], [21, 2], [18, 8], [15, 4], [13, 8], [10, 4], [7, 8], [4, 2], [1, 8],
    ], '#e61e45')
    .poly([[3, 9], [6, 9], [4, 3]], '#ffd4df')
    .poly([[19, 9], [22, 9], [21, 3]], '#ffd4df')
    .poly([[9, 9], [11, 9], [10, 5]], '#ff9eb5')
    .poly([[14, 9], [16, 9], [15, 5]], '#ff9eb5')
    .set(4, 4, '#ffffff').set(21, 4, '#ffffff')
  fx.biteBottom = biteBottom

  return fx
}

// ── 배경 ──

const sky = ['#22163a', '#2e1c48', '#3d2454', '#542e62', '#6e3868', '#8c446c', '#ac546e', '#c8686c', '#e0846c', '#f0a676']

function paintSky(ctx: Draw, w: number, horizon: number) {
  const band = horizon / sky.length
  for (let y = 0; y < horizon; y++) {
    const t = y / band
    const i = Math.min(sky.length - 1, Math.floor(t))
    const frac = t - i
    for (let x = 0; x < w; x++) {
      // 띠 경계에서 2x2 디더링
      const dither = frac > 0.75 && ((x + y) % 2 === 0)
      ctx.fillStyle = dither && i + 1 < sky.length ? sky[i + 1] : sky[i]
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

function paintCloud(ctx: Draw, x: number, y: number, len: number, color: string) {
  ctx.fillStyle = color
  ctx.fillRect(x, y, len, 2)
  ctx.fillRect(x + 6, y - 2, len * 0.5, 2)
  ctx.fillRect(x + len * 0.3, y + 2, len * 0.5, 1)
}

function paintRidge(ctx: Draw, w: number, base: number, amp: number, seed: number, color: string, bottom: number) {
  ctx.fillStyle = color
  for (let x = 0; x < w; x++) {
    const h = Math.round(
      Math.sin(x * 0.021 + seed) * amp + Math.sin(x * 0.067 + seed * 2.3) * amp * 0.45 + Math.sin(x * 0.17 + seed) * 1.5,
    )
    ctx.fillRect(x, base - h, 1, bottom - base + h)
  }
}

/** 몬스터 기지(고딕 대성당) 뒤쪽으로 이어지는 원경 고딕 성당 날개·첨탑·성벽 */
function paintMonsterHinterland(ctx: Draw, ground: number) {
  const wall = '#44264e'
  const wallLit = '#5c3664'
  const roof = '#2e1a3a'
  const winGlow = '#e8bca6'
  const winDim = '#a87478'

  // 좌측 대성당 본관 뒤에서 이어지는 고딕 회랑·부속 성당 (x: 24..96)
  ctx.fillStyle = wall
  ctx.fillRect(24, ground - 36, 66, 36)
  ctx.fillStyle = roof
  ctx.beginPath()
  ctx.moveTo(22, ground - 36)
  ctx.lineTo(32, ground - 48)
  ctx.lineTo(86, ground - 48)
  ctx.lineTo(92, ground - 36)
  ctx.fill()

  // 중앙 후방 고딕 종탑 & 쌍둥이 피나클 (x: 52..76)
  ctx.fillStyle = wall
  ctx.fillRect(52, ground - 64, 24, 64)
  ctx.fillStyle = wallLit
  ctx.fillRect(70, ground - 64, 6, 64)
  for (const [px, ph] of [[52, 74], [61, 86], [71, 74]] as const) {
    ctx.fillStyle = wall
    ctx.fillRect(px, ground - ph, 5, ph - 58)
    ctx.fillStyle = roof
    ctx.beginPath()
    ctx.moveTo(px - 1, ground - ph)
    ctx.lineTo(px + 2.5, ground - ph - (px === 61 ? 16 : 11))
    ctx.lineTo(px + 6, ground - ph)
    ctx.fill()
  }

  // 오른쪽으로 계단처럼 낮아지며 이어지는 고딕 외벽·작은 첨탑 (x: 84..110)
  ctx.fillStyle = wall
  ctx.fillRect(84, ground - 24, 24, 24)
  for (let bx = 84; bx < 108; bx += 5) ctx.fillRect(bx, ground - 27, 3, 3)
  ctx.fillRect(92, ground - 40, 8, 16)
  ctx.fillStyle = roof
  ctx.beginPath()
  ctx.moveTo(91, ground - 40)
  ctx.lineTo(96, ground - 51)
  ctx.lineTo(101, ground - 40)
  ctx.fill()

  // 은은하게 빛나는 고딕 첨두 아치 창문들
  for (const [wx, wy, ww, wh] of [
    [60, ground - 56, 6, 16],
    [42, ground - 30, 4, 12],
    [54, ground - 30, 4, 12],
    [76, ground - 30, 4, 12],
    [95, ground - 34, 2, 6],
  ] as const) {
    ctx.fillStyle = winDim
    ctx.fillRect(wx, wy, ww, wh)
    ctx.fillStyle = winGlow
    ctx.fillRect(wx + 1, wy + 2, Math.max(1, ww - 2), Math.max(2, wh - 4))
  }
}

/** 인간 기지(성채) 뒤쪽에서 타이틀 화면처럼 이어져 나오는 원경 성벽·망루·첨탑 */
function paintHumanHinterland(ctx: Draw, ground: number) {
  const stone = '#62385c'
  const stoneLit = '#8c5872'
  const stoneDark = '#472646'
  const roof = '#3a345c'
  const banner = '#8e2d44'
  const gold = '#dfa84c'

  // 왼쪽 평원 쪽으로 길게 뻗어나온 원경 성벽 (x: 340..450)
  for (let x = 340; x < 450; x++) {
    const t = (x - 340) / 110
    const wallH = Math.round(18 + t * 14)
    ctx.fillStyle = stone
    ctx.fillRect(x, ground - wallH, 1, wallH)
    ctx.fillStyle = stoneLit
    ctx.fillRect(x, ground - wallH, 1, 2)
    if ((x - 340) % 5 < 3) {
      ctx.fillStyle = stoneLit
      ctx.fillRect(x, ground - wallH - 3, 1, 3)
    }
  }
  // 성벽 뒤쪽 어두운 내성벽/지붕 실루엣
  ctx.fillStyle = stoneDark
  ctx.fillRect(388, ground - 44, 62, 16)

  // 성벽을 따라 이어지는 원경 망루 3기 + 푸른 첨탑 + 붉은 금십자 군기
  const towers: { x: number; w: number; h: number; spire: number; hasBanner: boolean }[] = [
    { x: 348, w: 12, h: 28, spire: 0, hasBanner: false },
    { x: 374, w: 14, h: 38, spire: 12, hasBanner: true },
    { x: 404, w: 16, h: 48, spire: 16, hasBanner: true },
  ]
  for (const t of towers) {
    ctx.fillStyle = stone
    ctx.fillRect(t.x, ground - t.h, t.w, t.h)
    ctx.fillStyle = stoneLit
    ctx.fillRect(t.x, ground - t.h, 4, t.h)
    for (let bx = t.x; bx < t.x + t.w; bx += 4) {
      ctx.fillRect(bx, ground - t.h - 3, 2, 3)
    }
    if (t.spire > 0) {
      const mx = t.x + t.w / 2
      ctx.fillStyle = roof
      ctx.beginPath()
      ctx.moveTo(t.x - 1, ground - t.h - 3)
      ctx.lineTo(mx, ground - t.h - 3 - t.spire)
      ctx.lineTo(t.x + t.w + 1, ground - t.h - 3)
      ctx.fill()
      // 작은 붉은 깃발
      ctx.fillStyle = stoneDark
      ctx.fillRect(mx, ground - t.h - 9 - t.spire, 1, 6)
      ctx.fillStyle = banner
      ctx.fillRect(mx + 1, ground - t.h - 9 - t.spire, 5, 3)
    }
    if (t.hasBanner) {
      const bx = t.x + Math.floor(t.w / 2) - 3
      const by = ground - t.h + 5
      ctx.fillStyle = banner
      ctx.fillRect(bx, by, 6, 12)
      ctx.fillStyle = gold
      ctx.fillRect(bx + 2, by + 2, 2, 7)
      ctx.fillRect(bx + 1, by + 4, 4, 2)
    }
  }
}

export function paintBattleBackground(nativeW: number, nativeH: number, nativeGroundY: number) {
  // 설계 좌표는 480x270 기준, 실제 캔버스는 nativeW x nativeH
  const k = nativeW / 480
  const w = 480
  const h = 270
  const groundY = nativeGroundY / k
  const { canvas, ctx: raw } = makeCanvas(nativeW, nativeH)
  const ctx = scaled(raw, k)
  const horizon = 150
  paintSky(raw, nativeW, Math.round(horizon * k))
  ctx.fillStyle = sky[sky.length - 1]
  ctx.fillRect(0, horizon, w, h - horizon)
  // 해
  ctx.fillStyle = '#ffd9a0'
  ctx.beginPath(); ctx.arc(300, 128, 18, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#fff0c8'
  ctx.beginPath(); ctx.arc(300, 128, 12, 0, Math.PI * 2); ctx.fill()
  for (const [x, y, len] of [[20, 40, 80], [150, 62, 110], [330, 34, 90], [250, 96, 70], [400, 80, 60]] as const) {
    paintCloud(ctx, x, y, len, '#9a5a86')
  }
  paintRidge(ctx, w, 132, 9, 1.2, '#7a3f66', h)
  paintRidge(ctx, w, 150, 6, 3.7, '#5a2f58', h)
  paintRidge(ctx, w, 166, 5, 5.1, '#3e2246', h)
  // 양 진영 기지 뒤로 이어지는 성채·성벽 배경 (지평선 y=174에 닿게 배치)
  paintMonsterHinterland(ctx, 174)
  paintHumanHinterland(ctx, 174)
  // 숲 실루엣
  ctx.fillStyle = '#2e1a38'
  for (let i = 0; i < 40; i++) {
    const x = (i * 53 + 7) % w
    const th = 8 + (i * 7) % 9
    const by = 176
    for (let k = 0; k < th; k++) ctx.fillRect(x - Math.floor(k / 3), by - th + k, Math.floor(k / 3) * 2 + 1, 1)
  }
  // 땅
  ctx.fillStyle = '#3a2434'
  ctx.fillRect(0, 172, w, h - 172)
  ctx.fillStyle = '#5a3a48'
  ctx.fillRect(0, groundY - 14, w, 18)
  ctx.fillStyle = '#6e4a52'
  ctx.fillRect(0, groundY - 14, w, 1)
  ctx.fillStyle = '#2a1826'
  ctx.fillRect(0, groundY + 4, w, h - groundY - 4)
  for (let i = 0; i < 70; i++) {
    const x = (i * 97 + 13) % w
    const y = groundY - 12 + (i * 29) % 15
    ctx.fillStyle = i % 3 ? '#4a2e3e' : '#7a5660'
    ctx.fillRect(x, y, 2 + i % 3, 1)
  }
  for (let i = 0; i < 50; i++) {
    const x = (i * 61 + 31) % w
    const y = groundY + 6 + (i * 17) % (h - groundY - 8)
    ctx.fillStyle = '#382234'
    ctx.fillRect(x, y, 3, 1)
  }
  return canvas
}

function paintCastleSilhouette(ctx: Draw, x: number, ground: number, scale: number, color: string, banner?: string) {
  ctx.fillStyle = color
  const s = scale
  ctx.fillRect(x, ground - 18 * s, 60 * s, 18 * s)
  for (let i = 0; i < 60; i += 5) ctx.fillRect(x + i * s, ground - 21 * s, 3 * s, 3 * s)
  for (const [tx, th] of [[4, 38], [24, 52], [44, 34]] as const) {
    ctx.fillStyle = color
    ctx.fillRect(x + tx * s, ground - th * s, 10 * s, th * s)
    for (let k = 0; k < 10; k += 4) ctx.fillRect(x + (tx + k) * s, ground - (th + 3) * s, 2 * s, 3 * s)
    ctx.beginPath()
    ctx.moveTo(x + (tx - 1) * s, ground - (th + 3) * s)
    ctx.lineTo(x + (tx + 5) * s, ground - (th + 14) * s)
    ctx.lineTo(x + (tx + 11) * s, ground - (th + 3) * s)
    ctx.fill()
    if (banner) {
      ctx.fillStyle = banner
      ctx.fillRect(x + (tx + 3) * s, ground - (th - 4) * s, 4 * s, 10 * s)
      ctx.fillStyle = '#d9a441'
      ctx.fillRect(x + (tx + 4.5) * s, ground - (th - 6) * s, 1 * s, 5 * s)
      ctx.fillStyle = color
    }
  }
}

export function paintTitleBackground(nativeW: number, nativeH: number) {
  const k = nativeW / 480
  const w = 480
  const h = 270
  const { canvas, ctx: raw } = makeCanvas(nativeW, nativeH)
  const ctx = scaled(raw, k)
  const horizon = 180
  paintSky(raw, nativeW, Math.round(horizon * k))
  ctx.fillStyle = sky[sky.length - 1]
  ctx.fillRect(0, horizon, w, h - horizon)
  for (const [x, y, len] of [[180, 30, 120], [300, 52, 140], [40, 70, 90], [380, 96, 80], [220, 110, 100]] as const) {
    paintCloud(ctx, x, y, len, '#a4628e')
  }
  // 멀리 보이는 성채
  paintRidge(ctx, w, 158, 6, 2.2, '#7a3f66', h)
  paintCastleSilhouette(ctx, 330, 166, 2, '#4e2852', '#9a3040')
  paintRidge(ctx, w, 176, 4, 4.4, '#5a2f58', h)
  // 평원과 진군하는 인간 병력 실루엣
  ctx.fillStyle = '#4a2a4e'
  ctx.fillRect(0, 182, w, h - 182)
  for (let row = 0; row < 3; row++) {
    const y = 192 + row * 10
    for (let i = 0; i < 16; i++) {
      const x = 260 + i * 13 + row * 5 + (i % 2) * 2
      if (x > w - 8) continue
      ctx.fillStyle = row === 2 ? '#2e1a34' : '#3a2240'
      ctx.fillRect(x, y - 8, 5, 8)
      ctx.fillRect(x + 1, y - 11, 3, 3)
      ctx.fillRect(x + 5, y - 16, 1, 14)
      ctx.fillStyle = '#7a2a3a'
      if (row < 2) ctx.fillRect(x - 1, y - 7, 3, 5)
    }
  }
  // 왼쪽 언덕 (몬스터 군단 자리)
  ctx.fillStyle = '#2a1830'
  ctx.beginPath()
  ctx.moveTo(0, 120)
  ctx.lineTo(60, 128)
  ctx.lineTo(130, 160)
  ctx.lineTo(190, 210)
  ctx.lineTo(230, h)
  ctx.lineTo(0, h)
  ctx.fill()
  ctx.fillStyle = '#3a2440'
  for (let i = 0; i < 30; i++) ctx.fillRect((i * 37) % 170, 150 + (i * 23) % 110, 4, 1)
  // 부서진 군기
  ctx.fillStyle = '#3a2a2a'
  ctx.fillRect(160, 140, 2, 50)
  ctx.fillStyle = '#8e2a2a'
  ctx.fillRect(162, 142, 18, 24)
  ctx.fillStyle = '#d9a441'
  ctx.fillRect(170, 146, 2, 16)
  ctx.fillRect(166, 151, 10, 2)
  // 테두리
  ctx.strokeStyle = '#d9a441'
  ctx.lineWidth = 1
  ctx.strokeRect(3.5, 3.5, w - 7, h - 7)
  ctx.strokeStyle = '#5a2a3a'
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3)
  for (const [x, y] of [[3, 3], [w - 8, 3], [3, h - 8], [w - 8, h - 8]]) {
    ctx.fillStyle = '#d9a441'
    ctx.fillRect(x, y, 5, 5)
    ctx.fillStyle = '#8e2a2a'
    ctx.fillRect(x + 1, y + 1, 3, 3)
  }
  return canvas
}

// ── 배경용 확대 펜: 480x270 설계 좌표를 실제 해상도 정수 픽셀로 옮긴다 ──

interface Draw {
  fillStyle: string | CanvasGradient | CanvasPattern
  strokeStyle: string | CanvasGradient | CanvasPattern
  lineWidth: number
  fillRect(x: number, y: number, w: number, h: number): void
  strokeRect(x: number, y: number, w: number, h: number): void
  beginPath(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  arc(x: number, y: number, r: number, a0: number, a1: number): void
  fill(): void
}

function scaled(ctx: CanvasRenderingContext2D, k: number): Draw {
  const span = (a: number, len: number) => {
    const p0 = Math.round(a * k)
    return [p0, Math.max(1, Math.round((a + len) * k) - p0)] as const
  }
  return {
    get fillStyle() { return ctx.fillStyle },
    set fillStyle(v) { ctx.fillStyle = v },
    get strokeStyle() { return ctx.strokeStyle },
    set strokeStyle(v) { ctx.strokeStyle = v },
    get lineWidth() { return ctx.lineWidth },
    set lineWidth(v) { ctx.lineWidth = v },
    fillRect(x, y, w, h) {
      const [x0, ww] = span(x, w)
      const [y0, hh] = span(y, h)
      ctx.fillRect(x0, y0, ww, hh)
    },
    strokeRect(x, y, w, h) {
      ctx.strokeRect(Math.round(x * k) + 0.5, Math.round(y * k) + 0.5, Math.round(w * k), Math.round(h * k))
    },
    beginPath: () => ctx.beginPath(),
    moveTo: (x, y) => ctx.moveTo(Math.round(x * k), Math.round(y * k)),
    lineTo: (x, y) => ctx.lineTo(Math.round(x * k), Math.round(y * k)),
    arc: (x, y, r, a0, a1) => ctx.arc(Math.round(x * k), Math.round(y * k), Math.round(r * k), a0, a1),
    fill: () => ctx.fill(),
  }
}
