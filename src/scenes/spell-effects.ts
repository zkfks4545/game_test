import type Phaser from 'phaser'
import { world } from '../game/data.ts'
import type { Battle, Unit } from '../game/battle.ts'
import { spells, type SpellId } from '../game/spell-cards.ts'

type Ink = Phaser.GameObjects.Graphics
type Point = { x: number; y: number }
type Flash = { spell: 'arcaneBurst' | 'repellingWind' | 'echo'; x: number; y: number; at: number; targets?: Unit[] }
const floor = world.groundY
const { sin, cos, PI, round } = Math
const turn = PI * 2
const clamp = (t: number) => Math.max(0, Math.min(1, t))
const out = (t: number) => 1 - (1 - clamp(t)) ** 3

function shape(g: Ink, color: number, a: number, xy: number[]) {
  g.fillStyle(color, a).beginPath().moveTo(round(xy[0]), round(xy[1]))
  for (let i = 2; i < xy.length; i += 2) g.lineTo(round(xy[i]), round(xy[i + 1]))
  g.closePath().fillPath()
}

function glint(g: Ink, x: number, y: number, r: number, color: number, a: number) {
  g.fillStyle(color, a).fillRect(round(x - r), round(y), round(r * 2 + 1), 1)
    .fillRect(round(x), round(y - r), 1, round(r * 2 + 1))
}

function ribbon(g: Ink, points: Point[], width: number, color: number, alpha: number) {
  g.lineStyle(width, color, alpha).beginPath().moveTo(points[0].x, points[0].y)
  for (let i = 1; i < points.length; i++) g.lineTo(points[i].x, points[i].y)
  g.strokePath()
}

// Battle time keeps pauses, hit stops and speed changes in sync with damage and zone expiry.
export class SpellEffects {
  private back: Ink
  private front: Ink
  private flashes: Flash[] = []
  private last = -1

  constructor(scene: Phaser.Scene) {
    this.back = scene.add.graphics().setDepth(floor - world.laneDepth - 2)
    this.front = scene.add.graphics().setDepth(9_030)
  }

  cast(spell: SpellId, x: number, at: number) {
    // 격퇴의 바람은 지속 시간 동안 battle.windZones를 보고 draw()에서 돌풍을 반복 재생한다
    if (spell === 'arcaneBurst') {
      this.flashes.push({ spell, x, y: floor - 26, at })
    }
  }

  // The initial damage event immediately follows its cast. Only its surviving targets get an echo.
  trackBurst(targets: Unit[]) {
    const cast = this.flashes.at(-1)
    if (cast?.spell === 'arcaneBurst') cast.targets = targets
  }

  echo(x: number, y: number, at: number) {
    this.flashes.push({ spell: 'echo', x, y, at })
  }

  draw(battle: Battle, reduced: boolean) {
    const now = battle.elapsedMs
    if (this.last === now) return
    this.last = now
    this.back.clear()
    this.front.clear()
    this.flashes = this.flashes.filter(f => {
      const age = now - f.at
      const duration = f.spell === 'echo' ? 400 : f.spell === 'arcaneBurst' ? spells.arcaneBurst.echoMs : 760
      if (age >= duration) return false
      const t = age / duration
      if (f.spell === 'repellingWind') this.wind(f.x, t, reduced)
      else if (f.spell === 'echo') this.aftershock(f.x, f.y, t, reduced)
      else this.rupture(f, t, reduced)
      return true
    })
    // 격퇴의 바람: 기존 돌풍 연출(760ms)을 지속 시간 내내 반복 재생한다
    for (const zone of battle.windZones) {
      const age = now - (zone.until - spells.repellingWind.durationMs)
      if (age < 0) continue
      this.wind(zone.x, (age % 760) / 760, reduced)
    }
    for (const zone of battle.mistZones) {
      const spec = spells[zone.spell]
      const remaining = zone.until - now
      const age = spec.durationMs - remaining
      const opacity = clamp(remaining / 300)
      const time = reduced ? 0.4 : age / 1000
      const radius = spec.radius * (reduced ? 1 : 0.4 + 0.6 * out(age / 240))
      const blood = zone.spell === 'bloodMist'
      this.fog(zone.x, radius, time, opacity, blood)
      if (blood) this.blood(zone.x, radius, time, opacity)
      else this.curse(zone.x, radius, time, opacity)
    }
    // 피안개: 걸린 아군 몬스터 하나하나에 기존 피안개 요소(안개·피 리본·핏방울)를 작고 은은하게 감는다
    for (const unit of battle.units) {
      if (unit.health <= 0 || unit.side !== 'monster') continue
      const mark = battle.bloodMarks.get(unit.id)
      if (!mark || mark.until <= now) continue
      const age = spells.bloodMist.durationMs - (mark.until - now)
      const opacity = clamp(Math.min(age / 400, (mark.until - now) / 300))
      this.bloodAura(unit.x, floor - unit.lane, reduced ? 0.4 : now / 1000 + unit.id * 0.37, opacity)
    }
    if (battle.assaultUntil > now) this.assault(battle, reduced)
  }

  private crystal(x: number, y: number, angle: number, length: number, alpha: number) {
    const dx = cos(angle) * length, dy = sin(angle) * length
    const left = x - dy * .37, top = y + dx * .37
    const right = x + dy * .37, bottom = y - dx * .37
    shape(this.front, 0x341158, alpha, [x + dx, y + dy, left, top, x - dx, y - dy, right, bottom])
    shape(this.front, 0xa955ff, alpha, [x + dx, y + dy, left, top, x - dx, y - dy])
    shape(this.front, 0xffddff, alpha, [x + dx, y + dy, left, top, x, y])
    shape(this.front, 0x7041cb, alpha, [x, y, right, bottom, x - dx, y - dy])
  }

  private rupture(f: Flash, t: number, reduced: boolean) {
    const { x, y } = f
    const g = this.front
    const p = reduced ? .25 : t
    const flash = 1 - clamp(t / .48)
    const spread = out(p / .43)
    if (flash > 0) {
      // Broken, branching fractures expand before the light at the center collapses.
      const radius = 9 + spread * 36
      const ry = radius * .72
      this.back.fillStyle(0x341158, flash * .8).fillEllipse(x, y, radius * 2, ry * 2)
        .fillStyle(0x52169a, flash * .7).fillEllipse(x, y, radius * 1.45, ry * 1.45)
      this.back.lineStyle(4, 0x341158, flash * .7).strokeEllipse(x, y, radius * 2, ry * 2)
      this.back.lineStyle(2, 0xc465ff, flash * .75).strokeEllipse(x, floor - 4, radius * 2.1, 13)
      g.lineStyle(2, 0xe49dff, flash * .9).strokeEllipse(x, y, radius * 2, ry * 2)
      for (let i = 0; i < 9; i++) {
        const theta = turn * i / 9 + .26
        const dx = cos(theta), dy = sin(theta)
        const ray = (distance: number, bend: number) => ({
          x: round(x + radius * (dx * distance - dy * bend)),
          y: round(y + radius * (dy * distance + dx * bend) * .76),
        })
        const crack = [ray(.06, 0), ray(.43, .09), ray(.55, -.055), ray(.78, .035),
          ray(i % 2 ? 1.34 : 1.03, -.03)]
        ribbon(g, crack, 5, 0x431677, flash)
        ribbon(g, crack, 3, 0xc465ff, flash)
        ribbon(g, crack, 1, 0xfff6ff, flash)
        ribbon(g, [crack[2], ray(.66, -.22), ray(.84, -.24)], 1.5, 0xebbfff, flash)
      }
      const h = 14 + 45 * (reduced ? .35 : flash)
      g.fillStyle(0x52169a, flash).fillCircle(x, y, 19 * flash)
        .fillStyle(0xf0a2ff, flash).fillCircle(x, y, 13 * flash)
      shape(g, 0xfff9ff, flash, [x, y - h, x + 5, y - 5, x + h, y, x + 5, y + 4,
        x, y + h * .6, x - 5, y + 4, x - h, y, x - 5, y - 5])
    }

    // Distribute a fixed number of fragments across the live victims, even in a crowd.
    const targets = f.targets?.filter(unit => unit.health > 0) ?? []
    const pull = clamp((p - .43) / .57) ** 2
    const alpha = targets.length ? 1 : clamp((.76 - t) * 4)
    if (alpha <= 0) return

    const shardPos = (i: number, u: number) => {
      const uSpread = out(u / .43)
      const uPull = clamp((u - .43) / .57) ** 2
      const theta = turn * i / 14 + .33 + u * .9 + uPull * 1.3
      const r = (6 + (i % 2 ? 46 : 32) * uSpread) * (1 - uPull)
      const target = targets.length ? targets[i % targets.length] : undefined
      const cx = x + ((target?.x ?? x) - x) * uPull
      const cy = y + (target ? floor - target.lane - 22 - y : 0) * uPull
      return {
        x: cx + cos(theta) * r,
        y: cy + sin(theta) * r * .62 - sin(PI * u) * 6,
        theta,
      }
    }

    for (let i = 0; i < 14; i++) {
      const pos = shardPos(i, p)
      if (!reduced && pull > 0.04) {
        const prev = shardPos(i, Math.max(0, p - 0.055))
        ribbon(g, [prev, pos], 2, 0x7c35d6, alpha * .8)
        ribbon(g, [prev, pos], 1, 0xf3d4ff, alpha * .95)
      }
      const size = (i % 2 ? 7.5 : 10.5) * (1 - p * .36)
      this.crystal(pos.x, pos.y, pos.theta + p * 4, size, alpha)
      if (i % 2 === 0) glint(g, pos.x, pos.y, 2, 0xfff7ff, alpha)
    }

    if (targets.length > 0 && pull > 0.06) {
      const charge = clamp((p - .45) / .55)
      const ringR = 16 * (1 - charge) + 4
      const hot = clamp((charge - .45) / .55)
      for (const target of targets.slice(0, 8)) {
        const tx = target.x
        const ty = floor - target.lane - 22
        this.back.lineStyle(3, 0x341158, charge * .85).strokeCircle(tx, ty, ringR)
        g.lineStyle(1.5, 0xe8a4ff, charge * .95).strokeCircle(tx, ty, ringR)
        if (charge > 0.45) {
          g.fillStyle(0xb84dff, hot * .75).fillCircle(tx, ty, 3 + hot * 5)
          glint(g, tx, ty, 3 + hot * 6, 0xfff8e6, hot)
        }
      }
    }
  }

  private aftershock(x: number, y: number, t: number, reduced: boolean) {
    const p = reduced ? .3 : t
    const a = 1 - t * t
    const reach = 4 + 19 * out(p)
    this.back.fillStyle(0x3a106e, a * .75).fillCircle(x, y, reach * .72)
    this.back.lineStyle(3, 0x341158, a * .75).strokeCircle(x, y, reach * .92)
    this.front.lineStyle(1.5, 0xffecad, a * .9).strokeCircle(x, y, reach * .92)
    for (let i = 0; i < 6; i++) {
      const angle = i * turn / 6 - PI / 2
      const dx = cos(angle), dy = sin(angle)
      const r = reach * (i % 3 ? .75 : 1.2)
      const inner = r * p
      const cx = x + dx * inner, cy = y + dy * inner
      shape(this.front, 0x341158, a, [cx - dy * 5.5, cy + dx * 5.5, x + dx * (r + 1.5), y + dy * (r + 1.5),
        cx + dy * 5.5, cy - dx * 5.5, x + dx * inner * .42, y + dy * inner * .42])
      shape(this.front, 0xb338e8, a, [cx - dy * 4, cy + dx * 4, x + dx * r, y + dy * r,
        cx + dy * 4, cy - dx * 4, x + dx * inner * .5, y + dy * inner * .5])
      ribbon(this.front, [{ x: cx, y: cy }, { x: x + dx * r, y: y + dy * r }], 2, 0xffecad, a)
      glint(this.front, x + dx * r, y + dy * r, 2, 0xffd6f2, a)
    }
    this.front.fillStyle(0xfff6ff, a).fillCircle(x, y, 5 * (1 - p))
    glint(this.front, x, y, 12 * (1 - p), 0xffffff, a)
  }

  private wind(x: number, t: number, reduced: boolean) {
    const { radius } = spells.repellingWind
    const push = 10 // 돌풍 그림이 앞으로 쏠리는 정도 (밀기 수치와 무관한 연출값)
    const p = reduced ? 0.32 : t
    const fade = 1 - clamp((t - 0.48) / 0.52)
    const lead = x + push + radius * (2 * out(p * 1.3) - 1) + 19 * p
    const y = floor - 26
    // A rolling gust travels with the shove. The front and rear ribbons wrap around the targets.
    for (let i = 0; i < 4; i++) {
      const phase = p * 6 + i * PI / 2
      const reach = (85 + 13 * sin(phase)) * (1 - p ** 3)
      const top: Point[] = [], bottom: Point[] = []
      for (let j = 0; j <= 24; j++) {
        const u = j / 24
        const angle = phase + 2.55 * u
        const height = 9 + 12 * u
        const px = lead - reach * (1 - u) - 7 * cos(angle)
        const py = y + height * sin(angle) - 6 * u
        const width = (2.25 + 3.5 * u) * sin(PI * u) * (1 - 0.6 * p)
        top.push({ x: px, y: py - width })
        bottom.push({ x: px, y: py + width })
      }
      const near = i % 2 === 0
      const layer = near ? this.front : this.back
      const outline = top.concat(bottom.reverse())
      layer.fillStyle(near ? 0x24c9bc : 0x12949e, fade * 0.9).fillPoints(outline, true)
      ribbon(layer, top, 2, 0xd5fff5, fade)
      ribbon(layer, bottom, 1, 0x125467, fade * 0.85)
    }

    // Dust rolls off the ground and breaks up behind the airborne leaves.
    for (let i = 0; i < 9; i++) {
      const age = clamp((p - 0.025 * i) * 1.35)
      const px = x - radius + i * 7 + out(age) * (push + 13)
      const py = floor - 4 - age * (5 + i % 3 * 4)
      this.back.fillStyle(0x91dfd3, sin(age * PI) * fade * 0.46)
        .fillEllipse(px, py, 12 + age * 15, 5 + age * 12)
    }
    for (let i = 0; i < 16; i++) {
      const age = clamp((p - (i % 5) * 0.035) * 1.16)
      const a = sin(age * PI) * fade
      const px = x - radius - 28 + (i * 13 % 41) + (87 + i % 4 * 12) * (1 - (1 - age) ** 2)
      const py = floor - 5 - (i * 7 % 24) - sin(age * PI) * (9 + i % 6 * 5)
      if (i % 3 === 0) {
        const tilt = sin(i + age * 12) * 3
        shape(this.front, 0x14554c, a, [px - 5, py - tilt, px, py - 3, px + 5, py + tilt, px, py + 3])
        shape(this.front, 0xbafb97, a, [px - 5, py - tilt, px, py - 2, px + 5, py + tilt])
      } else {
        this.front.fillStyle(0xe9ffff, a).fillRect(round(px), round(py), 2 + i % 5, 1)
      }
    }
  }

  private fog(x: number, r: number, t: number, a: number, blood: boolean) {
    const base = blood ? 0x850b31 : 0x301451
    const light = blood ? 0xff4561 : 0x9b53e3
    const y = floor - 7
    this.back.fillStyle(base, a * .72).fillEllipse(x, y, r * 2, 15)
    for (let i = 0; i < 11; i++) {
      const u = i / 10
      const px = x + (2 * u - 1) * r * .85
      const h = 12 + sin(u * PI) * 20 + sin(i * 2 + t * 5) * 5
      this.back.fillStyle(base, a * .76).fillEllipse(px, y - h * .39, 17, h)
      this.back.fillStyle(light, a * .32).fillEllipse(px, y - h * .35, 12, h * .84)
      this.front.fillStyle(light, a * .19).fillEllipse(px, y - 2 + sin(i + t * 5) * 2, 13, 9)
    }
    for (const side of [-1, 1]) {
      this.front.fillStyle(light, a).fillRect(round(x + side * r), y - 7, 2, 11)
      glint(this.front, x + side * r, y - 7, 3, 0xffffff, a)
    }
  }

  private curse(x: number, r: number, t: number, a: number) {
    // Dark plumes behind the units, thinner vapor in front of their legs.
    const pulse = 1 - out((t % 1) / 0.38)
    for (let i = 0; i < 14; i++) {
      const phase = (t * 0.62 + i * 0.38197) % 1
      const density = a * sin(phase * PI)
      const offset = (i % 7 - 3) / 3
      const cx = x + offset * r * 0.78 + sin(phase * 5 + i) * 4
      const cy = floor - 5 - phase * (35 + 9 * cos(i * 3)) - pulse * 3
      const width = 12 + phase * 12
      this.back.fillStyle(0x241033, density * 0.75).fillEllipse(cx, cy, width, 17)
      this.back.fillStyle(0x8040be, density * 0.48).fillEllipse(cx + 2, cy - 4, width * 0.8, 11)
      this.front.fillStyle(0x53227d, density * 0.32).fillEllipse(cx, cy + 3, width, 10)
      this.front.fillStyle(0xcc8aff, density * (0.22 + pulse * 0.24))
        .fillEllipse(cx - 2, cy, width * 0.75, 4)
    }
    // A brief violet shimmer follows the one-second damage cadence.
    for (let i = 0; i < 12; i++) {
      const phase = (t * 0.85 + i * 0.61) % 1
      const px = x + ((i * 0.414 % 1) * 2 - 1) * r * 0.9 + sin(i + t * 3) * 3
      const py = floor - 5 - phase * 42
      this.front.fillStyle(i % 3 ? 0xd995ff : 0xffe4ff, a * sin(phase * PI))
        .fillRect(round(px), round(py), 1, 2 + round(pulse * 2))
    }
  }

  private bloodAura(x: number, feet: number, t: number, a: number) {
    // 발밑에 옅은 핏빛 안개
    this.back.fillStyle(0x850b31, a * .32).fillEllipse(x, feet - 1, 20, 5)
    this.back.fillStyle(0xff4561, a * .12).fillEllipse(x, feet - 3, 14, 4)
    // 몸을 천천히 감아 오르는 가는 피 리본 두 가닥
    for (let i = 0; i < 2; i++) {
      let prev: Point | undefined
      for (let j = 0; j <= 18; j++) {
        const u = j / 18, theta = u * turn * .9 - t * 1.6 + i * PI
        const pt = { x: x + cos(theta) * (9 - u * 3), y: feet - 2 - u * 22 + sin(theta) * 2 }
        if (prev) {
          const g = sin(theta) > 0 ? this.front : this.back
          const alpha = a * .38 * sin(u * PI)
          ribbon(g, [prev, pt], 2, 0xa30632, alpha)
          ribbon(g, [prev, pt], 1, 0xff8790, alpha * .8)
        }
        prev = pt
      }
    }
    // 천천히 떠오르는 핏방울
    for (let i = 0; i < 2; i++) {
      const phase = (i * .5 + t * .35) % 1
      const cx = x + sin(i * 3 + t * 1.3) * 7, cy = feet - 6 - phase * 22
      const opacity = a * .55 * sin(phase * PI)
      shape(this.front, 0xff2a50, opacity, [cx, cy - 3, cx + 1.5, cy, cx + 1, cy + 1.5, cx - 1, cy + 1.5, cx - 1.5, cy])
    }
  }

  private blood(x: number, r: number, t: number, a: number) {
    // Alternate the front and rear halves of the helix to wrap around the formation.
    for (let i = 0; i < 2; i++) {
      let prev: Point | undefined
      for (let j = 0; j <= 36; j++) {
        const u = j / 36, theta = u * turn * 1.15 - t * 5 + i * PI
        const pt = { x: x + cos(theta) * r * (1 - u * .35), y: floor - 6 - u * 47 + sin(theta) * 4 }
        if (prev) {
          const g = sin(theta) > 0 && u < 0.54 ? this.front : this.back
          const alpha = a * (1 - u * .65)
          ribbon(g, [prev, pt], 4, 0xa30632, alpha)
          ribbon(g, [prev, pt], 1.5, 0xff8790, alpha)
        }
        prev = pt
      }
    }
    for (let i = 0; i < 8; i++) {
      const phase = (i * .37 + t * .83) % 1
      const cx = x + sin(i * 4 + t * 3) * r * (1 - phase * .7), cy = floor - 9 - phase * 55
      const opacity = a * sin(phase * PI)
      shape(this.front, 0xff2a50, opacity, [cx, cy - 6, cx + 3, cy, cx + 2, cy + 3, cx - 2, cy + 3, cx - 3, cy])
      glint(this.front, cx - 1, cy, 1, 0xffeee3, opacity)
    }
  }

  private assault(battle: Battle, reduced: boolean) {
    const remaining = battle.assaultUntil - battle.elapsedMs
    const g = this.front
    const t = reduced ? 1 : (spells.grandAssault.durationMs - remaining) / 1000
    const a = clamp(remaining / 350)
    const x = world.baseX.monster + 32
    const y = round(floor - 83 + 24 * (1 - out(t * 4)))
    // A royal standard unfurls above the gate, then sends the charge down the lane.
    g.fillStyle(0x54202b, a).fillRect(x - 2, y, 4, floor - y).fillStyle(0xffd77c, a).fillRect(x - 1, y, 2, floor - y)
    const w = 49 * out(t * 4 + .15)
    for (let i = 0; i < w; i++) {
      const top = round(y + sin(i * .15 - t * 5) * 3)
      const h = round(29 - Math.max(0, i - 31) * .6)
      const px = x + i
      g.fillStyle(0xffc14a, a).fillRect(px, top, 1, h)
      g.fillStyle(sin(i * .14 - t * 5) > 0 ? 0xc1243f : 0x891334, a).fillRect(px, top + 2, 1, h - 4)
    }
    const crest = a * clamp((w - 37) / 12)
    const cy = round(y + 14 + sin(3 - t * 5) * 2)
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const dx = sign * (17 - j * 3)
        shape(g, j % 2 ? 0xffbe31 : 0xffeb8d, crest,
          [x + 20, cy + j * 3, x + 20 + dx, cy - 9 + j * 5, x + 20 + dx * .72, cy - 3 + j * 4, x + 20, cy + 4 + j * 2])
      }
    }
    shape(g, 0x9a3817, crest, [x + 20, cy - 10, x + 26, cy, x + 20, cy + 11, x + 14, cy])
    shape(g, 0xfff8ce, crest, [x + 20, cy - 8, x + 24, cy, x + 20, cy + 9, x + 16, cy])
    glint(g, x, y - 2, 6, 0xffea8b, a)
    g.fillStyle(0xffc747, a).fillRect(x - 4, floor + 3, 52 * remaining / spells.grandAssault.durationMs, 2)
    if (!reduced && t < .85) this.chargeWave(x, t / .85)
    for (const unit of battle.units) {
      if (unit.side !== 'monster' || unit.health <= 0) continue
      const ux = round(unit.x)
      const uy = floor - unit.lane - (unit.type === 'gargoyle' ? 36 : 0)
      this.goldenAura(unit, ux, uy, t, a, reduced)
      if (!reduced && t < .45) {
        const pulse = t / .45
        glint(g, ux, uy-12-24*out(pulse), 7*(1-pulse), 0xfff6ba, 1-pulse)
      }
    }
  }

  private chargeWave(x: number, progress: number) {
    const g = this.back
    const a = clamp(progress * 12) * clamp((1 - progress) * 6)
    const tip = x + (world.baseX.human - x) * progress
    const y = floor - 36
    // Swept wings with a hot leading edge, behind the formation.
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const h = y + sign * i * 9
        const px = tip - i * i * 2
        const tail = Math.max(x - 12, px - 152 + 17 * i)
        shape(g, 0xd31839, .68*a, [tail,h+sign*15, px,h, px-7,h+sign*11])
        shape(g, 0xff8022, a, [tail+18,h+sign*13, px,h, px-4,h+sign*6])
      }
      for (const offset of [0, -21]) {
        const px = tip + offset
        shape(g, 0xffca38, a, [px,y, px-15,y, px-45,y+sign*43, px-18,y+sign*24])
        shape(g, 0xfffee1, a, [px,y, px-5,y, px-18,y+sign*24])
      }
    }
    glint(g, tip, y, 11, 0xfff6bd, a)
    for (let i = 0; i < 32; i++) {
      const dx = (i * 47 + progress * 240) % 160
      const py = floor - 3 - (i * 31 % 78)
      if (tip - dx > x) glint(g, tip-dx, py, i%3, 0xffde65, a*(1-dx/160))
    }
  }

  private goldenAura(unit: Unit, x: number, y: number, t: number, a: number, reduced: boolean) {
    const g = this.back
    const short = unit.type === 'slime' || unit.type === 'mimic'
    const flying = unit.type === 'gargoyle'
    const height = short ? 21 : flying ? 34 : unit.type === 'imp' ? 28 : 46
    const radius = flying ? 22 : unit.radius + 7
    const phase = t + unit.id * .37
    const pulse = reduced ? 0 : sin(phase * 5)
    const cy = y - round(height * .46)
    // Keep the halo behind the sprite so it never washes out faces or attacks.
    for (let i = 3; i >= 0; i--) {
      const spread = i * 4 + pulse * 2
      g.fillStyle(i < 2 ? 0xffec72 : 0xffc400, a * (.23 - i * .05))
        .fillEllipse(x, cy, radius * 2 + spread, height + spread, 20)
    }
    g.fillStyle(0xffcc22, .36 * a).fillEllipse(x, y, radius * 2, 6)
    g.lineStyle(1, 0xffec81, .94 * a).strokeEllipse(x, y, radius * 2, 6, 24)
    if (reduced) return

    // Motes drift up both edges of the aura, independent of movement direction.
    for (let i = 0; i < 8; i++) {
      const u = (phase * .84 + i / 8) % 1
      const side = i % 2 ? 1 : -1
      const px = round(x + side * (radius + 2 * sin(u * turn + i)))
      const py = round(y - height * u)
      const opacity = a * sin(u * PI)
      if (i % 3 === 0) glint(g, px, py, 2, 0xfff9b0, opacity)
      else g.fillStyle(0xffdc38, opacity).fillRect(px, py, 1, 3)
    }
  }
}
