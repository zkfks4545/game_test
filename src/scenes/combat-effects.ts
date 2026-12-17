import Phaser from 'phaser'
import { world } from '../game/data.ts'
import type { Side, UnitId } from '../game/data.ts'

export const REDESIGNED_COMBAT_FX_UNITS = new Set<UnitId>([
  'slime',
  'goblin',
  'mimic',
  'imp',
  'swordsman',
  'shieldbearer',
  'archer',
  'mage',
])

export interface HealTargetPoint {
  x: number
  y: number
  height: number
}

export interface CombatImpactParams {
  attackerType: UnitId
  side: Side
  x: number
  y: number
  hit: boolean
  at: number
  healTargets?: HealTargetPoint[]
}

type Ink = Phaser.GameObjects.Graphics
type Point = { x: number; y: number }

type FxItem =
  | {
    kind: 'slime'
    side: Side
    x: number
    y: number
    hit: boolean
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'goblin'
    side: Side
    x: number
    y: number
    hit: boolean
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'swordsman'
    side: Side
    x: number
    y: number
    hit: boolean
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'shieldbearer'
    side: Side
    x: number
    y: number
    hit: boolean
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'impShot'
    x0: number
    y0: number
    x1: number
    y1: number
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'impBurst'
    x: number
    y: number
    hit: boolean
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'arrowShot'
    x0: number
    y0: number
    x1: number
    y1: number
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'arrowImpact'
    side: Side
    x: number
    y: number
    hit: boolean
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'healShot'
    x0: number
    y0: number
    x1: number
    y1: number
    at: number
    duration: number
    seed: number
  }
  | {
    kind: 'healBlessing'
    x: number
    y: number
    at: number
    duration: number
    targets: HealTargetPoint[]
    seed: number
  }

const MAX_FX_ITEMS = 96
const { sin, cos, atan2, hypot, PI, round, min, max } = Math

const clamp = (v: number, lo = 0, hi = 1) => max(lo, min(hi, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const easeOutCubic = (t: number) => 1 - (1 - clamp(t)) ** 3
const easeOutQuad = (t: number) => 1 - (1 - clamp(t)) ** 2
const hash = (seed: number, i: number) => {
  const s = sin(seed * 12.9898 + i * 78.233) * 43758.5453
  return s - Math.floor(s)
}

function shape(g: Ink, color: number, a: number, xy: number[]) {
  if (a <= 0.01 || xy.length < 6) return
  g.fillStyle(color, a).beginPath().moveTo(round(xy[0]), round(xy[1]))
  for (let i = 2; i < xy.length; i += 2) g.lineTo(round(xy[i]), round(xy[i + 1]))
  g.closePath().fillPath()
}

function fillPoly(g: Ink, points: Point[], color: number, a: number) {
  if (a <= 0.01 || points.length < 3) return
  g.fillStyle(color, a).beginPath().moveTo(round(points[0].x), round(points[0].y))
  for (let i = 1; i < points.length; i++) g.lineTo(round(points[i].x), round(points[i].y))
  g.closePath().fillPath()
}

function ribbon(g: Ink, points: Point[], width: number, color: number, alpha: number) {
  if (alpha <= 0.01 || points.length < 2) return
  g.lineStyle(width, color, alpha).beginPath().moveTo(round(points[0].x), round(points[0].y))
  for (let i = 1; i < points.length; i++) g.lineTo(round(points[i].x), round(points[i].y))
  g.strokePath()
}

function glint(g: Ink, x: number, y: number, r: number, color: number, a: number) {
  if (a <= 0.01 || r < 0.5) return
  const rx = round(x)
  const ry = round(y)
  const rad = round(r)
  g.fillStyle(color, a)
    .fillRect(rx - rad, ry, rad * 2 + 1, 1)
    .fillRect(rx, ry - rad, 1, rad * 2 + 1)
}

function diamondStar(g: Ink, x: number, y: number, rLong: number, rShort: number, rot: number, color: number, a: number) {
  if (a <= 0.01 || rLong < 0.5) return
  const pts: number[] = []
  for (let i = 0; i < 8; i++) {
    const ang = rot + (i * PI) / 4
    const r = i % 2 === 0 ? rLong : rShort
    pts.push(x + cos(ang) * r, y + sin(ang) * r)
  }
  shape(g, color, a, pts)
}

function dotWithOutline(g: Ink, x: number, y: number, r: number, outline: number, fill: number, highlight: number | null, a: number) {
  if (a <= 0.01 || r < 0.4) return
  const rx = round(x)
  const ry = round(y)
  g.fillStyle(outline, a).fillCircle(rx, ry, max(1.5, r + 1))
  g.fillStyle(fill, a).fillCircle(rx, ry, max(0.8, r))
  if (highlight !== null && r >= 1.4) {
    g.fillStyle(highlight, a).fillRect(rx - 1, ry - 1, 1, 1)
  }
}

interface ArcSpec {
  cx: number
  cy: number
  dir: number
  rx: number
  ry: number
  startA: number
  endA: number
  headT: number
  tailT: number
  maxHalfW: number
  outline: number
  body: number
  core: number | null
  alpha: number
  peakAt?: number
  steps?: number
  outlineW?: number
  outlineAlpha?: number
  coreScale?: number
}

/** 호의 선단(headT)이 먼저 그어지고 꼬리(tailT)가 뒤따라 닫히는 가변 두께 테이퍼 아크 */
function progressiveArc(g: Ink, spec: ArcSpec) {
  const {
    cx, cy, dir, rx, ry, startA, endA, headT, tailT, maxHalfW,
    outline, body, core, alpha, peakAt = 0.68, steps = 14,
    outlineW = 1.15, outlineAlpha = 1, coreScale = 0.45,
  } = spec
  const span = headT - tailT
  if (alpha <= 0.01 || span <= 0.02 || maxHalfW <= 0.1) return

  const buildBand = (extraW: number, scaleW: number) => {
    const outer: Point[] = []
    const inner: Point[] = []
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const tGlobal = lerp(tailT, headT, u)
      const angle = lerp(startA, endA, tGlobal)
      const px = cx + dir * cos(angle) * rx
      const py = cy + sin(angle) * ry
      // 끝단은 날카롭게 뾰족하고 선단 쪽에 두께가 실리는 비대칭 프로파일
      const shaped = u < peakAt ? u / peakAt : (1 - u) / (1 - peakAt)
      const profile = Math.sin(clamp(shaped) * PI * 0.5) ** 0.75
      const hw = max(0, maxHalfW * scaleW * profile + (u > 0.03 && u < 0.97 ? extraW : 0))
      const nx = dir * cos(angle)
      const ny = sin(angle)
      const nLen = hypot(nx, ny) || 1
      const ux = nx / nLen
      const uy = ny / nLen
      outer.push({ x: px + ux * hw, y: py + uy * hw })
      inner.push({ x: px - ux * hw, y: py - uy * hw })
    }
    return outer.concat(inner.reverse())
  }

  if (outlineW > 0 && outlineAlpha > 0.01) {
    fillPoly(g, buildBand(outlineW, 1), outline, alpha * outlineAlpha)
  }
  fillPoly(g, buildBand(0, 1), body, alpha)
  if (core !== null && maxHalfW >= 0.8 && coreScale > 0) {
    fillPoly(g, buildBand(0, coreScale), core, alpha)
  }
}

/** 3겹 동심원의 부드러운 방사형 발광 */
function softBloom(g: Ink, x: number, y: number, r: number, color: number, a: number) {
  if (a <= 0.01 || r < 0.8) return
  const rx = round(x)
  const ry = round(y)
  g.fillStyle(color, a * 0.28).fillCircle(rx, ry, r)
  g.fillStyle(color, a * 0.52).fillCircle(rx, ry, r * 0.68)
  g.fillStyle(color, a * 0.85).fillCircle(rx, ry, r * 0.38)
}

export class CombatEffects {
  private back: Ink
  private front: Ink
  private add: Ink
  private items: FxItem[] = []
  private last = -1
  private dirty = false
  private seedCounter = 1

  constructor(scene: Phaser.Scene) {
    this.back = scene.add.graphics().setDepth(world.groundY - world.laneDepth - 1)
    this.front = scene.add.graphics().setDepth(9_120)
    this.add = scene.add.graphics().setDepth(9_125).setBlendMode(Phaser.BlendModes.ADD)
  }

  private push(item: FxItem) {
    if (this.items.length >= MAX_FX_ITEMS) {
      this.items.shift()
    }
    this.items.push(item)
    this.dirty = true
  }

  private nextSeed() {
    this.seedCounter = (this.seedCounter + 1) % 10000
    return this.seedCounter
  }

  fireImpBolt(x0: number, y0: number, x1: number, y1: number, travelMs: number, at: number) {
    this.push({
      kind: 'impShot',
      x0,
      y0,
      x1,
      y1,
      at,
      duration: Math.max(80, travelMs),
      seed: this.nextSeed(),
    })
  }

  fireArrow(x0: number, y0: number, x1: number, y1: number, travelMs: number, at: number) {
    this.push({
      kind: 'arrowShot',
      x0,
      y0,
      x1,
      y1,
      at,
      duration: Math.max(80, travelMs),
      seed: this.nextSeed(),
    })
  }

  fireHealLight(x0: number, y0: number, x1: number, y1: number, travelMs: number, at: number) {
    this.push({
      kind: 'healShot',
      x0,
      y0,
      x1,
      y1,
      at,
      duration: Math.max(80, travelMs),
      seed: this.nextSeed(),
    })
  }

  impact(params: CombatImpactParams) {
    const { attackerType, side, x, y, hit, at } = params
    const seed = this.nextSeed()
    switch (attackerType) {
      case 'slime':
        this.push({ kind: 'slime', side, x, y: y + 4, hit, at, duration: 230, seed })
        break
      case 'goblin':
        this.push({ kind: 'goblin', side, x, y, hit, at, duration: 270, seed })
        break
      case 'swordsman':
        this.push({ kind: 'swordsman', side, x, y, hit, at, duration: 240, seed })
        break
      case 'shieldbearer':
        this.push({ kind: 'shieldbearer', side, x, y, hit, at, duration: 260, seed })
        break
      case 'imp':
        if (hit) this.push({ kind: 'impBurst', x, y, hit, at, duration: 280, seed })
        break
      case 'archer':
        if (hit) this.push({ kind: 'arrowImpact', side, x, y, hit, at, duration: 240, seed })
        break
      case 'mage':
        this.push({
          kind: 'healBlessing',
          x,
          y,
          at,
          duration: 420,
          targets: params.healTargets ?? [],
          seed,
        })
        break
    }
  }

  draw(now: number, reduced: boolean) {
    if (this.last === now && !this.dirty) return
    this.last = now
    this.dirty = false
    this.back.clear()
    this.front.clear()
    this.add.clear()

    this.items = this.items.filter((item) => {
      const age = now - item.at
      if (age < 0) return true
      if (age >= item.duration) return false
      const t = age / item.duration
      switch (item.kind) {
        case 'slime':
          this.renderSlime(item, t, reduced)
          break
        case 'goblin':
          this.renderGoblin(item, t, reduced)
          break
        case 'swordsman':
          this.renderSwordsman(item, t, reduced)
          break
        case 'shieldbearer':
          this.renderShieldbearer(item, t, reduced)
          break
        case 'impShot':
          this.renderImpShot(item, age, t, reduced)
          break
        case 'impBurst':
          this.renderImpBurst(item, t, reduced)
          break
        case 'arrowShot':
          this.renderArrowShot(item, age, t, reduced)
          break
        case 'arrowImpact':
          this.renderArrowImpact(item, t, reduced)
          break
        case 'healShot':
          this.renderHealShot(item, age, t, reduced)
          break
        case 'healBlessing':
          this.renderHealBlessing(item, t, reduced)
          break
      }
      return true
    })
  }

  // ── 4. 슬라임 (기본 물량: 찰싹 퍼지는 점액 아크 + 중력 포물선 물방울) ──
  private renderSlime(item: Extract<FxItem, { kind: 'slime' }>, t: number, reduced: boolean) {
    const dir = item.side === 'monster' ? 1 : -1
    const baseAlpha = item.hit ? 1 : 0.45

    if (reduced) {
      const a = (1 - t * t) * baseAlpha
      progressiveArc(this.front, {
        cx: item.x - dir * 2, cy: item.y, dir, rx: 9, ry: 7,
        startA: -1.1, endA: 0.9, headT: 1, tailT: 0.1,
        maxHalfW: 1.4, outline: 0x16386b, body: 0x4da8ff, core: 0xd6f6ff, alpha: a,
      })
      return
    }

    // 부채꼴 점액 물보라 아크 (0~0.62 = 0~142ms)
    if (t < 0.64) {
      const p = t / 0.64
      const head = easeOutCubic(clamp(p / 0.5))
      const tail = clamp((p - 0.25) / 0.75) ** 1.3
      const rGrow = lerp(4, 11, easeOutCubic(p))
      const arcA = (1 - clamp((p - 0.62) / 0.38)) * baseAlpha
      progressiveArc(this.front, {
        cx: item.x - dir * 2,
        cy: item.y,
        dir,
        rx: rGrow,
        ry: rGrow * 0.78,
        startA: -1.35,
        endA: 0.95,
        headT: head,
        tailT: tail,
        maxHalfW: 1.85 * (1 - p * 0.3),
        outline: 0x16386b,
        body: 0x4da8ff,
        core: 0xd6f6ff,
        alpha: arcA,
        steps: 10,
      })
    }

    if (!item.hit) return

    // 중력 포물선 점액 물방울 5개 (0~1.0)
    const dropA = 1 - clamp((t - 0.58) / 0.42)
    for (let i = 0; i < 5; i++) {
      const vx = dir * (4 + hash(item.seed, i) * 9) + (i % 2 ? 2 : -2)
      const vy = -(8 + hash(item.seed, i + 6) * 8)
      const px = item.x + vx * t
      const py = item.y + vy * t + 18 * t * t
      const rad = (i % 2 === 0 ? 1.7 : 1.3) * (1 - t * 0.45)
      dotWithOutline(this.front, px, py, rad, 0x16386b, 0x4da8ff, 0xe8f9ff, dropA)
    }
  }

  // ── 5. 고블린 (기본 근접: 존재감 있는 연장·수축 쐐기 창기 + 밝은 링 & ADD 발광) ──
  private renderGoblin(item: Extract<FxItem, { kind: 'goblin' }>, t: number, reduced: boolean) {
    const dir = item.side === 'monster' ? 1 : -1
    const baseAlpha = item.hit ? 1 : 0.45

    if (reduced) {
      const a = (1 - t * t) * baseAlpha
      const x0 = item.x - dir * 32
      const x1 = item.x + dir * 20
      const mid = lerp(x0, x1, 0.56)
      shape(this.front, 0x6b3214, a * 0.85, [x0, item.y, mid, item.y - 5.2, x1 + dir * 1.5, item.y, mid, item.y + 5.2])
      shape(this.front, 0xe88b3a, a, [x0 + dir * 2, item.y, mid, item.y - 4.3, x1, item.y, mid, item.y + 4.3])
      shape(this.front, 0xffd97d, a, [x0 + dir * 4, item.y, mid, item.y - 3.0, x1 - dir * 1, item.y, mid, item.y + 3.0])
      shape(this.front, 0xfffbe6, a, [x0 + dir * 8, item.y, mid, item.y - 1.5, x1 - dir * 2, item.y, mid, item.y + 1.5])
      return
    }

    // 고속 연장·수축 쐐기 창기 (~57px, 0~0.78)
    if (t < 0.78) {
      const p = t / 0.78
      const extend = easeOutCubic(clamp(p / 0.32))
      const tail = clamp((p - 0.48) / 0.52) ** 1.35
      const xTail = item.x + dir * lerp(-36, 4, tail)
      const xTip = item.x + dir * lerp(-14, 21, extend)
      const halfW = 5.6 * (1 - tail * 0.42)
      const alpha = (1 - clamp((p - 0.66) / 0.34)) * baseAlpha
      if (dir * (xTip - xTail) > 3) {
        const midX = lerp(xTail, xTip, 0.65)
        shape(this.front, 0x6b3214, alpha * 0.85, [
          xTail, item.y,
          midX, item.y - halfW - 0.9,
          xTip + dir * 1.6, item.y,
          midX, item.y + halfW + 0.9,
        ])
        shape(this.front, 0xe88b3a, alpha, [
          xTail + dir * 1.5, item.y,
          midX, item.y - halfW,
          xTip, item.y,
          midX, item.y + halfW,
        ])
        shape(this.front, 0xffd97d, alpha, [
          lerp(xTail, xTip, 0.16), item.y,
          midX, item.y - halfW * 0.68,
          xTip - dir * 1.0, item.y,
          midX, item.y + halfW * 0.68,
        ])
        shape(this.front, 0xfffbe6, alpha, [
          lerp(xTail, xTip, 0.32), item.y,
          midX, item.y - halfW * 0.34,
          xTip - dir * 2.0, item.y,
          midX, item.y + halfW * 0.34,
        ])
        if (p < 0.72) {
          shape(this.add, 0xffc864, alpha * 0.38, [
            lerp(xTail, xTip, 0.25), item.y,
            midX, item.y - halfW * 0.55,
            xTip, item.y,
            midX, item.y + halfW * 0.55,
          ])
        }
      }
      // 뒤에서 따라오는 두 줄의 바람이 창끝으로 모인다.
      for (const sign of [-1, 1]) {
        const start = item.x + dir * lerp(sign < 0 ? -39 : -33, 4, tail)
        const end = xTip - dir * (sign < 0 ? 8 : 13)
        const y = item.y + sign * (8 + 3 * tail)
        const path = [
          { x: start, y },
          { x: lerp(start, end, 0.7), y: y - sign },
          { x: end, y: item.y + sign * 4 },
        ]
        ribbon(this.front, path, 2.5, 0xc87547, alpha * 0.8)
        ribbon(this.front, path, 1.3, 0xffedbe, alpha)
      }
    }

    if (!item.hit || t < 0.14) return

    // 수직 관통 링 + 따뜻한 ADD 발광 + 전방 불티 4개
    const hp = (t - 0.14) / 0.86
    const ha = 1 - hp * hp
    const rx = lerp(3, 8.5, easeOutCubic(hp))
    const ry = lerp(7, 16, easeOutCubic(hp))
    this.front.lineStyle(2.6, 0x6b3214, ha * 0.9).strokeEllipse(item.x + dir * 2, item.y, rx * 2, ry * 2)
    this.front.lineStyle(1.6, 0xffe48a, ha).strokeEllipse(item.x + dir * 2, item.y, rx * 2, ry * 2)
    if (hp < 0.35) {
      this.front.lineStyle(1, 0xffffff, 1 - hp / 0.35).strokeEllipse(item.x + dir * 2, item.y, rx * 1.6, ry * 1.6)
    }
    softBloom(this.add, item.x + dir * 2, item.y, lerp(5, 12, hp), 0xffd37a, ha * 0.40)

    for (let i = 0; i < 4; i++) {
      const ang = (i - 1.5) * 0.5 + (hash(item.seed, i) - 0.5) * 0.2
      const dist = (14 + hash(item.seed, i + 4) * 13) * easeOutCubic(hp)
      const fx = item.x + dir * cos(ang) * dist
      const fy = item.y + sin(ang) * dist
      ribbon(this.front, [{ x: fx, y: fy }, { x: fx + dir * cos(ang) * 4.5, y: fy + sin(ang) * 4.5 }], 2.2, 0x6b3214, ha)
      ribbon(this.front, [{ x: fx, y: fy }, { x: fx + dir * cos(ang) * 4.5, y: fy + sin(ang) * 4.5 }], 1.2, i % 2 ? 0xffffff : 0xffe68a, ha)
    }
  }

  // ── 6. 검사 (인간 기본 근접: 두껍고 선명한 살구색 초승달 검기 + 섬광) ──
  private renderSwordsman(item: Extract<FxItem, { kind: 'swordsman' }>, t: number, reduced: boolean) {
    const dir = item.side === 'monster' ? 1 : -1
    const baseAlpha = item.hit ? 1 : 0.45

    if (reduced) {
      const a = (1 - t * t) * baseAlpha
      progressiveArc(this.front, {
        cx: item.x - dir * 5, cy: item.y, dir, rx: 15.5, ry: 14.5,
        startA: -1.2, endA: 1.05, headT: 1, tailT: 0.16,
        maxHalfW: 3.4, outline: 0x784636, outlineW: 0.85, outlineAlpha: 0.85,
        body: 0xeec4a1, core: 0xfff4db, coreScale: 0.6, alpha: a,
      })
      return
    }

    // 위(-1.32) → 아래(+1.18) 굵고 선명한 프로그레시브 초승달 검기 (0~0.76)
    if (t < 0.76) {
      const p = t / 0.76
      const head = easeOutCubic(clamp(p / 0.40))
      const tail = clamp((p - 0.28) / 0.72) ** 1.3
      const arcA = (1 - clamp((p - 0.66) / 0.34)) * baseAlpha
      progressiveArc(this.front, {
        cx: item.x - dir * 5,
        cy: item.y,
        dir,
        rx: 16.5,
        ry: 15.5,
        startA: -1.32,
        endA: 1.18,
        headT: head,
        tailT: tail,
        maxHalfW: 3.8,
        outline: 0x784636,
        outlineW: 0.85,
        outlineAlpha: 0.85,
        body: 0xeec4a1,
        core: 0xfff4db,
        coreScale: 0.62,
        alpha: arcA,
      })
      progressiveArc(this.add, {
        cx: item.x - dir * 5,
        cy: item.y,
        dir,
        rx: 16.5,
        ry: 15.5,
        startA: -1.32,
        endA: 1.18,
        headT: head,
        tailT: tail,
        maxHalfW: 2.6,
        outline: 0xeec4a1,
        outlineW: 0,
        outlineAlpha: 0,
        body: 0xfff4db,
        core: 0xfff4db,
        coreScale: 0.5,
        alpha: arcA * 0.34,
      })
    }

    if (!item.hit || t < 0.14) return

    // 선명한 대각선 베기 섬광 + ADD 발광 + 살구색·백색 불티 5개
    const hp = (t - 0.14) / 0.86
    const ha = 1 - easeOutQuad(hp)
    if (hp < 0.48) {
      const la = 1 - hp / 0.48
      const dx = dir * 9
      const dy = 9
      ribbon(this.front, [{ x: item.x - dx, y: item.y - dy }, { x: item.x + dx, y: item.y + dy }], 2.6, 0x784636, la * 0.9)
      ribbon(this.front, [{ x: item.x - dx, y: item.y - dy }, { x: item.x + dx, y: item.y + dy }], 1.8, 0xffffff, la)
      glint(this.front, item.x, item.y, 5.5 * la, 0xffffff, la)
    }
    softBloom(this.add, item.x, item.y, lerp(5, 12, hp), 0xffedcf, ha * 0.42)

    for (let i = 0; i < 5; i++) {
      const ang = (dir > 0 ? 0.55 : PI - 0.55) + (hash(item.seed, i) - 0.5) * 1.0
      const dist = (6 + hash(item.seed, i + 8) * 9) * easeOutCubic(hp)
      const px = item.x + cos(ang) * dist
      const py = item.y + sin(ang) * dist
      this.front.fillStyle(0x784636, ha).fillRect(round(px) - 1, round(py) - 1, 3, 3)
      this.front.fillStyle(i % 2 === 0 ? 0xffffff : 0xeec4a1, ha).fillRect(round(px), round(py), 2, 1)
    }
  }

  // ── 7. 방패병 (인간 탱커: 전진 2중 황금 충격파 아크 + 픽셀 별 + 지면 먼지) ──
  private renderShieldbearer(item: Extract<FxItem, { kind: 'shieldbearer' }>, t: number, reduced: boolean) {
    const dir = item.side === 'monster' ? 1 : -1
    const intensity = 0.62
    const baseAlpha = intensity * (item.hit ? 1 : 0.45)
    const dustY = min(world.groundY - 2, item.y + 19)

    if (reduced) {
      const a = (1 - t * t) * baseAlpha
      progressiveArc(this.front, {
        cx: item.x - dir * 2, cy: item.y, dir, rx: 9, ry: 12,
        startA: -1.1, endA: 1.1, headT: 1, tailT: 0,
        maxHalfW: 1.6, outline: 0x815333, body: 0xe2ac59, core: 0xffe5ad, alpha: a,
      })
      if (item.hit) glint(this.front, item.x + dir * 2, item.y, 5, 0xffe5ad, a)
      return
    }

    // 전진하는 2중 황금 충격파 곡선 아크 (0~0.68 = 0~176ms)
    if (t < 0.7) {
      const p = t / 0.7
      for (let wave = 0; wave < 2; wave++) {
        const wp = clamp((p - wave * 0.16) / (1 - wave * 0.16))
        if (wp <= 0.01) continue
        const push = easeOutCubic(wp) * (wave === 0 ? 11 : 7)
        const alpha = (1 - clamp((wp - 0.52) / 0.48)) * (wave === 0 ? 1 : 0.6) * baseAlpha
        progressiveArc(this.front, {
          cx: item.x - dir * 5 + dir * push,
          cy: item.y,
          dir,
          rx: wave === 0 ? 9 : 6.5,
          ry: lerp(8, wave === 0 ? 14 : 11, easeOutCubic(wp)),
          startA: -1.15,
          endA: 1.15,
          headT: 1,
          tailT: 0,
          maxHalfW: (wave === 0 ? 1.75 : 1.15) * (1 - wp * 0.35),
          outline: 0x815333,
          body: 0xe2ac59,
          core: 0xffe5ad,
          alpha,
          peakAt: 0.5,
          steps: 10,
        })
      }
    }

    if (!item.hit) return

    // 중심 4각 황금 별 섬광 (0.08~0.62)
    if (t >= 0.06 && t < 0.65) {
      const sp = (t - 0.06) / 0.59
      const sa = intensity * (1 - easeOutQuad(sp))
      const rLong = lerp(8, 3, sp)
      diamondStar(this.front, item.x + dir * 2, item.y, rLong + 1.2, 2.2, 0, 0x815333, sa)
      diamondStar(this.front, item.x + dir * 2, item.y, rLong, 1.4, 0, 0xffe5ad, sa)
    }

    // 전방 금빛 파편 4개 + 지면 먼지 타원 3개
    const fragP = clamp((t - 0.08) / 0.92)
    const fragA = intensity * (1 - easeOutQuad(fragP))
    for (let i = 0; i < 4; i++) {
      const ang = (i - 1.5) * 0.38 + (hash(item.seed, i) - 0.5) * 0.2
      const dist = (6 + hash(item.seed, i + 9) * 9) * easeOutCubic(fragP)
      const fx = item.x + dir * cos(ang) * dist
      const fy = item.y + sin(ang) * dist + 5 * fragP * fragP
      this.front.fillStyle(0x815333, fragA).fillRect(round(fx) - 1, round(fy) - 1, 3, 3)
      this.front.fillStyle(i % 2 ? 0xffe5ad : 0xe2ac59, fragA).fillRect(round(fx), round(fy), 1, 1)
    }
    for (let i = 0; i < 3; i++) {
      const dp = clamp((t - i * 0.08) / 0.84)
      const da = sin(dp * PI) * 0.72
      const dx = item.x + dir * (2 + dp * (8 + i * 3))
      const dy = dustY - dp * (2 + i)
      this.back.fillStyle(0xb8a38c, da).fillEllipse(round(dx), round(dy), 6 + dp * 4, 3 + dp * 1.5)
    }
  }

  // ── 8. 임프 (기본 원거리: 구버전 크기의 마력탄·아우라·폭발 + 발사 섬광·꼬리 리본) ──
  private renderImpShot(item: Extract<FxItem, { kind: 'impShot' }>, age: number, t: number, reduced: boolean) {
    const { x0, y0, x1, y1 } = item
    const dx = x1 - x0
    const dy = y1 - y0
    const dist = hypot(dx, dy) || 1
    const nx = -dy / dist
    const ny = dx / dist

    // 발사 섬광 (0~150ms)
    if (!reduced && age < 150) {
      const fp = age / 150
      const fa = 1 - fp
      softBloom(this.add, x0, y0, lerp(5, 14, easeOutCubic(fp)), 0xb054ff, fa * 0.55)
      const r = lerp(4, 10.5, sin(fp * PI))
      diamondStar(this.front, x0, y0, r + 1.2, 2.5, fp * 0.9, 0x2a0a4a, fa)
      diamondStar(this.front, x0, y0, r, 1.5, fp * 0.9, 0xf0c8ff, fa)
    }

    const posAt = (u: number) => {
      const wob = reduced ? 0 : sin(u * PI * 3 + item.seed) * 1.6 * sin(u * PI)
      return {
        x: x0 + dx * u + nx * wob,
        y: y0 + dy * u + ny * wob,
      }
    }

    const cur = posAt(t)

    // 테이퍼 마력 리본 꼬리 + 잔상 점 3개
    if (!reduced && t > 0.04) {
      const tailSpan = min(t, 22 / dist)
      const p0 = posAt(t - tailSpan)
      const p1 = posAt(t - tailSpan * 0.5)
      ribbon(this.add, [p0, p1, cur], 6.5, 0x8c2be0, 0.42)
      ribbon(this.front, [p0, p1, cur], 3.2, 0xc45cff, 0.95)
      ribbon(this.front, [p1, cur], 1.5, 0xffe6ff, 0.95)
      for (let i = 1; i <= 3; i++) {
        const dotPos = posAt(max(0, t - tailSpan * (0.33 * i)))
        const ox = (hash(item.seed, i) - 0.5) * 6
        const oy = (hash(item.seed, i + 4) - 0.5) * 6
        this.front.fillStyle(0xf0c8ff, 0.85).fillRect(round(dotPos.x + ox), round(dotPos.y + oy), 1, 1)
      }
    }

    // 구버전 크기 마력탄 (~14px 오브 + ~20px 맥동 보라 아우라)
    const pulse = reduced ? 1 : 1 + 0.16 * sin(age / 35)
    softBloom(this.add, cur.x, cur.y, 11.5 * pulse, 0x9b2cf0, 0.72)
    const rx = round(cur.x)
    const ry = round(cur.y)
    this.front.fillStyle(0x1f0836, 1).fillCircle(rx, ry, 5.8)
    this.front.fillStyle(0x9b2cf0, 1).fillCircle(rx, ry, 4.8)
    this.front.fillStyle(0xd77bff, 1).fillCircle(rx, ry, 3.4)
    this.front.fillStyle(0xffe6ff, 1).fillCircle(rx, ry, 1.9)
    const spin = reduced ? 0 : t * PI * 2
    diamondStar(this.front, cur.x, cur.y, 3.6, 1.4, spin, 0xffffff, 1)
  }

  private renderImpBurst(item: Extract<FxItem, { kind: 'impBurst' }>, t: number, reduced: boolean) {
    const a = 1 - easeOutQuad(t)
    if (reduced) {
      softBloom(this.add, item.x, item.y, 12, 0xa848ff, a * 0.55)
      this.front.lineStyle(3.0, 0x2a0a4a, a).strokeCircle(item.x, item.y, 12.5)
      this.front.lineStyle(1.6, 0xe8a8ff, a).strokeCircle(item.x, item.y, 12.5)
      diamondStar(this.front, item.x, item.y, 7, 2.2, 0, 0xffffff, a)
      return
    }
    softBloom(this.add, item.x, item.y, lerp(7, 19, easeOutCubic(t)), 0xa848ff, a * 0.75)
    const r = lerp(4, 15.5, easeOutCubic(t))
    this.front.lineStyle(3.0, 0x2a0a4a, a).strokeCircle(item.x, item.y, r)
    this.front.lineStyle(1.8, 0xe8a8ff, a).strokeCircle(item.x, item.y, r)
    if (t < 0.38) {
      const wa = 1 - t / 0.38
      this.front.lineStyle(1.2, 0xffffff, wa).strokeCircle(item.x, item.y, r * 0.72)
      glint(this.add, item.x, item.y, 8.5 * wa, 0xe0a0ff, 0.55 * wa)
    }
    if (t < 0.65) {
      const sp = t / 0.65
      const sa = 1 - sp
      diamondStar(this.front, item.x, item.y, lerp(11.5, 4, sp), 2.8, sp * 0.9, 0x2a0a4a, sa)
      diamondStar(this.front, item.x, item.y, lerp(10.5, 3.5, sp), 1.8, sp * 0.9, 0xfff5ff, sa)
    }
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * PI * 2 + hash(item.seed, i) * 0.45
      const d = (10 + hash(item.seed, i + 9) * 7) * easeOutCubic(t)
      const sx = item.x + cos(ang) * d
      const sy = item.y + sin(ang) * d
      this.front.fillStyle(0x2a0a4a, a).fillRect(round(sx) - 1, round(sy) - 1, 3, 3)
      this.front.fillStyle(i % 2 ? 0xffffff : 0xe8a8ff, a).fillRect(round(sx), round(sy), 2, 2)
    }
  }

  // ── 9. 궁수 (인간 원거리: 시위 방출 + 바람 궤적 화살 + 선명한 관통 파열) ──
  private renderArrowShot(item: Extract<FxItem, { kind: 'arrowShot' }>, age: number, t: number, reduced: boolean) {
    const { x0, y0, x1, y1 } = item
    const dx = x1 - x0
    const dy = y1 - y0
    const dist = hypot(dx, dy) || 1
    const lift = reduced ? 0 : min(7, Math.abs(dx) * 0.06)

    const posAt = (u: number) => ({
      x: x0 + dx * u,
      y: y0 + dy * u - 4 * lift * u * (1 - u),
    })
    const cur = posAt(t)
    const ang = atan2(dy + 4 * lift * (2 * t - 1), dx)
    const fx = cos(ang)
    const fy = sin(ang)
    const nx = -fy
    const ny = fx

    // 활시위 방출 바람 V선 + 수직 링 (0~115ms)
    if (!reduced && age < 115) {
      const fp = age / 115
      const fa = 1 - fp
      const vReach = 4 + 4 * easeOutCubic(fp)
      for (const s of [-1, 1]) {
        const vx = x0 + fx * vReach - nx * s * 3.5 * (1 + fp * 0.5)
        const vy = y0 + fy * vReach - ny * s * 3.5 * (1 + fp * 0.5)
        ribbon(this.front, [{ x: x0, y: y0 }, { x: vx, y: vy }], 2, 0x1b2b44, fa)
        ribbon(this.front, [{ x: x0, y: y0 }, { x: vx, y: vy }], 1, 0xdff4ff, fa)
      }
      this.front.lineStyle(1, 0xffffff, fa * 0.85).strokeEllipse(round(x0 + fx * 2), round(y0 + fy * 2), 3, 7)
    }

    // 뒤로 18px 따라오는 2중 바람 궤적 리본
    if (!reduced && t > 0.03) {
      const tailSpan = min(t, 18 / dist)
      const tail0 = posAt(t - tailSpan)
      const tailMid = posAt(t - tailSpan * 0.45)
      const arrowTail = { x: cur.x - fx * 9, y: cur.y - fy * 9 }
      ribbon(this.front, [tail0, tailMid, arrowTail], 2.2, 0x99d6ff, 0.45)
      ribbon(this.front, [tailMid, arrowTail], 1, 0xffffff, 0.85)
    }

    // 선명한 픽셀 화살 (꼬리 → 촉: 13px)
    const tx = cur.x - fx * 10
    const ty = cur.y - fy * 10
    const hx = cur.x + fx * 3
    const hy = cur.y + fy * 3
    // 외곽선
    ribbon(this.front, [{ x: tx, y: ty }, { x: hx, y: hy }], 3, 0x1b1020, 1)
    // 나무 화살대
    ribbon(this.front, [{ x: tx + fx * 1, y: ty + fy * 1 }, { x: hx - fx * 2, y: hy - fy * 2 }], 1.2, 0xe8b26c, 1)
    // 흰-하늘 깃
    for (const s of [-1, 1]) {
      ribbon(
        this.front,
        [
          { x: tx - fx * 0.5 + nx * s * 1.5, y: ty - fy * 0.5 + ny * s * 1.5 },
          { x: tx + fx * 2.5, y: ty + fy * 2.5 },
        ],
        1.1,
        s > 0 ? 0xffffff : 0x9fd8ff,
        1,
      )
    }
    // 은빛 화살촉
    shape(this.front, 0x1b1020, 1, [
      hx + fx * 2, hy + fy * 2,
      hx - fx * 2 + nx * 2.4, hy - fy * 2 + ny * 2.4,
      hx - fx * 2 - nx * 2.4, hy - fy * 2 - ny * 2.4,
    ])
    shape(this.front, 0xf2fbff, 1, [
      hx + fx * 1.2, hy + fy * 1.2,
      hx - fx * 1.6 + nx * 1.4, hy - fy * 1.6 + ny * 1.4,
      hx - fx * 1.6 - nx * 1.4, hy - fy * 1.6 - ny * 1.4,
    ])
  }

  private renderArrowImpact(item: Extract<FxItem, { kind: 'arrowImpact' }>, t: number, reduced: boolean) {
    const dir = item.side === 'monster' ? 1 : -1
    const a = 1 - easeOutQuad(t)

    if (reduced) {
      this.front.lineStyle(2.6, 0x3b1f0e, a).strokeEllipse(item.x, item.y, 7, 14)
      this.front.lineStyle(1.3, 0xfff5c7, a).strokeEllipse(item.x, item.y, 7, 14)
      glint(this.front, item.x, item.y, 5, 0xffb44c, a)
      return
    }

    // 수직 공기 링 (rx 3→7.5, ry 6→13.5, 피격 섬광 위에서도 어두운 테두리로 윤곽 유지)
    const rp = easeOutCubic(t)
    const rx = lerp(3, 7.5, rp)
    const ry = lerp(6, 13.5, rp)
    this.front.lineStyle(2.8, 0x3b1f0e, a).strokeEllipse(item.x, item.y, rx * 2, ry * 2)
    this.front.lineStyle(1.3, 0xdcf4ff, a).strokeEllipse(item.x, item.y, rx * 2, ry * 2)

    // 관통 각도의 금주황-백열 섬광 (피격 실루엣 밖으로 관통선 돌출)
    if (t < 0.65) {
      const sp = t / 0.65
      const sa = 1 - sp
      const tip = dir * lerp(8, 15, easeOutCubic(sp))
      const tail = -dir * lerp(9, 3, sp)
      shape(this.front, 0x3b1f0e, sa, [
        item.x + tail - dir * 1.5, item.y,
        item.x + dir * 1, item.y - 3.2 * (1 - sp * 0.4),
        item.x + tip + dir * 2, item.y,
        item.x + dir * 1, item.y + 3.2 * (1 - sp * 0.4),
      ])
      shape(this.front, 0xffbe55, sa, [
        item.x + tail, item.y,
        item.x + dir * 1, item.y - 1.9 * (1 - sp * 0.4),
        item.x + tip, item.y,
        item.x + dir * 1, item.y + 1.9 * (1 - sp * 0.4),
      ])
      ribbon(this.front, [{ x: item.x - dir * 5, y: item.y }, { x: item.x + tip * 0.9, y: item.y }], 1.2, 0xffffff, sa)
    }

    // 튕기는 선형 스파크 4개 (실루엣 밖으로 선명하게 뻗음)
    for (let i = 0; i < 4; i++) {
      const ang = (dir > 0 ? PI : 0) + (i - 1.5) * 0.55 + (hash(item.seed, i) - 0.5) * 0.25
      const d = (6 + hash(item.seed, i + 5) * 9) * easeOutCubic(t)
      const sx = item.x + cos(ang) * d
      const sy = item.y + sin(ang) * d
      ribbon(this.front, [{ x: sx, y: sy }, { x: sx + cos(ang) * 3.8, y: sy + sin(ang) * 3.8 }], 2.2, 0x3b1f0e, a)
      ribbon(this.front, [{ x: sx, y: sy }, { x: sx + cos(ang) * 3.8, y: sy + sin(ang) * 3.8 }], 1.1, i % 2 ? 0xffffff : 0xffca6b, a)
    }
  }

  // ── 10. 성직자 (인간 회복: 성광 궤적 + 상승 치유 링 & 십자 축복) ──
  private renderHealShot(item: Extract<FxItem, { kind: 'healShot' }>, age: number, t: number, reduced: boolean) {
    const { x0, y0, x1, y1 } = item
    const dx = x1 - x0
    const dy = y1 - y0
    const dist = hypot(dx, dy) || 1
    const arc = reduced ? 0 : 15

    const posAt = (u: number) => ({
      x: x0 + dx * u,
      y: y0 + dy * u - 4 * arc * u * (1 - u),
    })
    const cur = posAt(t)

    // 지팡이 끝 시전 십자 광휘 (0~150ms)
    if (!reduced && age < 150) {
      const cp = age / 150
      const ca = 1 - cp
      this.front.lineStyle(2, 0x1b4c7a, ca).strokeCircle(x0, y0, 3 + cp * 5)
      this.front.lineStyle(1, 0x9cf4ff, ca).strokeCircle(x0, y0, 3 + cp * 5)
      glint(this.front, x0, y0, 5 * (1 - cp * 0.5), 0xfffce0, ca)
    }

    // 빛 리본 꼬리 + 반짝이는 빛 알갱이
    if (!reduced && t > 0.04) {
      const tailSpan = min(t, 16 / dist)
      const p0 = posAt(t - tailSpan)
      const p1 = posAt(t - tailSpan * 0.5)
      ribbon(this.front, [p0, p1, cur], 3, 0x1b4c7a, 0.75)
      ribbon(this.front, [p0, p1, cur], 1.5, 0x7ceeff, 0.95)
      ribbon(this.front, [p1, cur], 1, 0xfffce0, 0.95)
      for (let i = 1; i <= 2; i++) {
        const sp = posAt(max(0, t - tailSpan * (0.4 * i)))
        const ox = (hash(item.seed, i) - 0.5) * 5
        const oy = (hash(item.seed, i + 3) - 0.5) * 5
        this.front.fillStyle(0xfffce0, 0.85).fillRect(round(sp.x + ox), round(sp.y + oy), 1, 1)
      }
    }

    // 성광 오브 + 흰-금 십자 코어
    dotWithOutline(this.front, cur.x, cur.y, 3, 0x1b4c7a, 0x7ceeff, null, 1)
    glint(this.front, cur.x, cur.y, 2.5, 0xfffce0, 1)
  }

  private renderHealBlessing(item: Extract<FxItem, { kind: 'healBlessing' }>, t: number, reduced: boolean) {
    if (item.targets.length === 0) {
      const a = 1 - easeOutQuad(t)
      const r = reduced ? 7 : lerp(3, 9, easeOutCubic(t))
      this.front.lineStyle(2.4, 0x1c5382, a).strokeEllipse(item.x, item.y, r * 2, r)
      this.front.lineStyle(1.1, 0x7cf0ff, a).strokeEllipse(item.x, item.y, r * 2, r)
      return
    }

    for (const [idx, target] of item.targets.entries()) {
      const tx = round(target.x)
      const feetY = round(target.y)
      const bodyH = max(22, min(38, target.height * 0.72))

      if (reduced) {
        const a = 1 - t * t
        this.back.lineStyle(2.5, 0x1c5382, a * 0.8).strokeEllipse(tx, feetY - 3, 18, 6)
        this.front.lineStyle(1.2, 0x7cf0ff, a).strokeEllipse(tx, feetY - 3, 18, 6)
        this.drawHealCross(tx, feetY - bodyH - 2, 0xfff2a6, a)
        continue
      }

      // 부드러운 연하늘 세로 빛기둥 (저투명도 ADD)
      const colA = sin(t * PI) * 0.24
      if (colA > 0.01) {
        this.add.fillStyle(0x7cf0ff, colA).fillRect(tx - 6, feetY - bodyH - 2, 12, bodyH)
        this.add.fillStyle(0xfff8cc, colA * 0.8).fillRect(tx - 3, feetY - bodyH + 2, 6, bodyH - 4)
      }

      // 발끝에서 머리 위로 감아 올라가는 상승 치유 링 2개
      for (let ringIdx = 0; ringIdx < 2; ringIdx++) {
        const rp = clamp((t - ringIdx * 0.16) / 0.84)
        if (rp <= 0.01) continue
        const ry = feetY - 2 - easeOutCubic(rp) * bodyH
        const rw = lerp(18, 12, rp)
        const ra = sin(rp * PI)
        const color = ringIdx === 0 ? 0x7cf0ff : 0xfff2a6
        this.back.lineStyle(2.5, 0x1c5382, ra * 0.85).strokeEllipse(tx, ry, rw, 5)
        this.front.lineStyle(1.2, color, ra * 0.95).strokeEllipse(tx, ry, rw, 5)
      }

      // 엇박자로 떠오르는 테두리 있는 십자(+) 2개 + 금빛 입자 3개
      for (let c = 0; c < 2; c++) {
        const cp = clamp((t - c * 0.18) / 0.82)
        if (cp <= 0.01) continue
        const ca = 1 - clamp((cp - 0.55) / 0.45)
        const cx = tx + (c === 0 ? -6 : 6)
        const cy = feetY - bodyH * (0.45 + c * 0.22) - easeOutCubic(cp) * 11
        this.drawHealCross(cx, cy, c === 0 ? 0x7cf0ff : 0xfff2a6, ca)
      }
      for (let p = 0; p < 3; p++) {
        const pp = clamp((t - p * 0.1) / 0.9)
        const pa = sin(pp * PI)
        const px = tx + (hash(item.seed + idx * 13, p) - 0.5) * 16
        const py = feetY - 4 - pp * (bodyH + 8)
        this.front.fillStyle(0x1c5382, pa).fillRect(round(px) - 1, round(py) - 1, 3, 3)
        this.front.fillStyle(0xfff8c7, pa).fillRect(round(px), round(py), 1, 1)
      }
    }
  }

  private drawHealCross(x: number, y: number, color: number, a: number) {
    if (a <= 0.01) return
    const rx = round(x)
    const ry = round(y)
    this.front.fillStyle(0x1c5382, a).fillRect(rx - 3, ry - 1, 7, 3).fillRect(rx - 1, ry - 3, 3, 7)
    this.front.fillStyle(color, a).fillRect(rx - 2, ry, 5, 1).fillRect(rx, ry - 2, 1, 5)
    this.front.fillStyle(0xffffff, a).fillRect(rx, ry, 1, 1)
  }
}
