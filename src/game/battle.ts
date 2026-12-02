// 전투 시뮬레이션. 렌더링과 분리되어 있어 브라우저 없이도 돌릴 수 있다.
import {
  economy, handSize, mercCards, productionLines, unitStats, world,
} from './data.ts'
import type { Projectile, Side, Stage, UnitId, UnitStats } from './data.ts'

export type BattleStatus = 'fighting' | 'victory' | 'defeat'

export interface Unit {
  id: number
  type: UnitId
  side: Side
  x: number
  /** 0 = 맨 앞줄. 깊이감용, 전투에는 영향 없음. */
  lane: number
  health: number
  radius: number
  nextAttackAt: number
  attackAt: number
  hitAt: number
  stunUntil: number
  moving: boolean
}

export interface Base {
  side: Side
  x: number
  health: number
  maxHealth: number
  hitAt: number
}

export interface LineState {
  /** productionLines 인덱스 */
  line: number
  nextAt: number
}

export type BattleEvent =
  | { kind: 'spawn'; unit: Unit }
  | { kind: 'attack'; attacker: Unit; fromX: number; toX: number; projectile: Projectile; travelMs: number }
  | { kind: 'impact'; side: Side; x: number; projectile: Projectile; splash: number; damage: number; victims: number[]; hitBase: boolean }
  | { kind: 'death'; unit: Unit }
  | { kind: 'baseHit'; side: Side }

interface PendingHit {
  at: number
  attackerSide: Side
  targetId: number | 'base'
  x: number
  stats: UnitStats
}

const direction = { monster: 1, human: -1 } as const
const opponent = { monster: 'human', human: 'monster' } as const

export class Battle {
  status: BattleStatus = 'fighting'
  elapsedMs = 0
  gold = economy.startGold
  units: Unit[] = []
  lines: LineState[] = []
  hand: number[] = []
  readonly bases: Record<Side, Base>
  /** 렌더러가 매 프레임 가져가는 이벤트 */
  events: BattleEvent[] = []
  stats = { spawned: 0, mercsHired: 0, killed: 0 }

  private nextId = 1
  private pending: PendingHit[] = []
  private readonly waves
  readonly stage: Stage
  private readonly random: () => number

  constructor(stage: Stage, random: () => number = Math.random) {
    this.stage = stage
    this.random = random
    this.bases = {
      monster: { side: 'monster', x: world.baseX.monster, health: stage.baseHealth.monster, maxHealth: stage.baseHealth.monster, hitAt: -Infinity },
      human: { side: 'human', x: world.baseX.human, health: stage.baseHealth.human, maxHealth: stage.baseHealth.human, hitAt: -Infinity },
    }
    this.waves = stage.waves.map((wave) => ({ ...wave, nextAt: wave.startMs }))
    for (const unit of economy.defaultLines) {
      const line = productionLines.findIndex((candidate) => candidate.unit === unit)
      if (line >= 0 && !this.isLineBuilt(line) && this.lines.length < economy.maxLines) {
        this.lines.push({ line, nextAt: 400 })
      }
    }
    while (this.hand.length < handSize) this.hand.push(this.drawCard())
  }

  // ── 플레이어 행동 ──

  isLineBuilt(line: number) {
    return this.lines.some((state) => state.line === line)
  }

  canBuildLine(line: number) {
    return this.status === 'fighting'
      && !this.isLineBuilt(line)
      && this.lines.length < economy.maxLines
      && this.gold >= productionLines[line].cost
  }

  buildLine(line: number) {
    if (!this.canBuildLine(line)) return false
    this.gold -= productionLines[line].cost
    // 첫 병력은 바로 나와서 구축이 체감되게 한다.
    this.lines.push({ line, nextAt: this.elapsedMs + 400 })
    return true
  }

  canPlayCard(slot: number) {
    const card = mercCards[this.hand[slot]]
    return this.status === 'fighting' && card !== undefined && this.gold >= card.cost
  }

  playCard(slot: number) {
    if (!this.canPlayCard(slot)) return false
    const card = mercCards[this.hand[slot]]
    this.gold -= card.cost
    this.spawn(card.unit)
    this.stats.mercsHired++
    // 남은 손패와 겹치지 않는 카드 중에서 무작위 보충. 방금 쓴 카드도 다시 나올 수 있다.
    const rest = this.hand.filter((_, i) => i !== slot)
    this.hand[slot] = this.drawCard(rest)
    return true
  }

  drainEvents() {
    const events = this.events
    this.events = []
    return events
  }

  // ── 시뮬레이션 ──

  step() {
    if (this.status !== 'fighting') return
    const dt = world.stepMs
    this.elapsedMs += dt
    this.gold = Math.min(economy.maxGold, this.gold + economy.goldPerSecond * dt / 1000)

    for (const state of this.lines) {
      while (state.nextAt <= this.elapsedMs) {
        this.spawn(productionLines[state.line].unit)
        state.nextAt += productionLines[state.line].intervalMs
      }
    }
    for (const wave of this.waves) {
      while (wave.nextAt <= this.elapsedMs && (wave.untilMs === undefined || wave.nextAt <= wave.untilMs)) {
        this.spawn(wave.unit)
        wave.nextAt += wave.intervalMs
      }
    }

    const moves: { unit: Unit; x: number }[] = []
    for (const unit of this.units) {
      unit.moving = false
      if (unit.stunUntil > this.elapsedMs) continue
      const stats = unitStats[unit.type]
      const dir = direction[unit.side]
      const enemy = this.findEnemy(unit)
      const base = this.bases[opponent[unit.side]]
      const enemyGap = enemy ? dir * (enemy.x - unit.x) - unit.radius - enemy.radius : Infinity
      const baseGap = dir * (base.x - unit.x) - unit.radius
      const targetIsBase = baseGap <= enemyGap
      const gap = targetIsBase ? baseGap : enemyGap

      if (gap <= stats.range) {
        if (this.elapsedMs >= unit.nextAttackAt) this.attack(unit, stats, targetIsBase ? 'base' : enemy!, gap)
        continue
      }
      const distance = Math.min(stats.speed * dt / 1000, gap - stats.range)
      if (distance > 0) {
        unit.moving = true
        moves.push({ unit, x: unit.x + dir * distance })
      }
    }
    for (const { unit, x } of moves) unit.x = x

    this.resolveHits()

    const alive: Unit[] = []
    for (const unit of this.units) {
      if (unit.health > 0) alive.push(unit)
      else {
        this.events.push({ kind: 'death', unit })
        if (unit.side === 'human') this.stats.killed++
      }
    }
    this.units = alive

    if (this.bases.monster.health <= 0) this.status = 'defeat'
    else if (this.bases.human.health <= 0) this.status = 'victory'
  }

  private attack(unit: Unit, stats: UnitStats, target: Unit | 'base', gap: number) {
    unit.attackAt = this.elapsedMs
    unit.nextAttackAt = this.elapsedMs + stats.attackInterval
    const toX = target === 'base' ? this.bases[opponent[unit.side]].x : target.x
    const ranged = stats.projectile !== 'melee'
    // 근접 공격은 휘두르는 모션 뒤에 맞는다.
    const travelMs = ranged ? Math.max(80, (gap + unit.radius) / world.projectileSpeed * 1000) : 150
    this.pending.push({
      at: this.elapsedMs + travelMs,
      attackerSide: unit.side,
      targetId: target === 'base' ? 'base' : target.id,
      x: toX,
      stats,
    })
    this.events.push({ kind: 'attack', attacker: unit, fromX: unit.x, toX, projectile: stats.projectile, travelMs })
  }

  private resolveHits() {
    const due = this.pending.filter((hit) => hit.at <= this.elapsedMs)
    if (due.length === 0) return
    this.pending = this.pending.filter((hit) => hit.at > this.elapsedMs)

    for (const hit of due) {
      const enemySide = opponent[hit.attackerSide]
      const splash = hit.stats.splash ?? 0
      let x = hit.x
      if (hit.targetId !== 'base') {
        const target = this.units.find((unit) => unit.id === hit.targetId)
        if (target) x = target.x
      }

      const victims: Unit[] = []
      if (splash > 0) {
        for (const unit of this.units) {
          if (unit.side === enemySide && unit.health > 0 && Math.abs(unit.x - x) <= splash + unit.radius) victims.push(unit)
        }
      } else if (hit.targetId !== 'base') {
        const target = this.units.find((unit) => unit.id === hit.targetId && unit.health > 0)
        if (target) victims.push(target)
      }
      for (const victim of victims) {
        victim.health -= hit.stats.damage
        victim.hitAt = this.elapsedMs
        if (hit.stats.stunMs) victim.stunUntil = Math.max(victim.stunUntil, this.elapsedMs + hit.stats.stunMs)
      }

      const base = this.bases[enemySide]
      const hitsBase = hit.targetId === 'base' || (splash > 0 && Math.abs(base.x - x) <= splash)
      if (hitsBase && base.health > 0) {
        base.health = Math.max(0, base.health - hit.stats.damage)
        base.hitAt = this.elapsedMs
        this.events.push({ kind: 'baseHit', side: enemySide })
      }
      this.events.push({
        kind: 'impact', side: hit.attackerSide, x, projectile: hit.stats.projectile, splash,
        damage: hit.stats.damage, victims: victims.map((v) => v.id), hitBase: hitsBase,
      })
    }
  }

  private findEnemy(unit: Unit): Unit | undefined {
    const dir = direction[unit.side]
    let nearest: Unit | undefined
    let nearestDistance = Infinity
    for (const candidate of this.units) {
      if (candidate.side === unit.side || candidate.health <= 0) continue
      const distance = dir * (candidate.x - unit.x)
      // 이미 겹쳐 있는 적도 앞에 있는 것으로 본다.
      if (distance > -(unit.radius + candidate.radius) && distance < nearestDistance) {
        nearest = candidate
        nearestDistance = distance
      }
    }
    return nearest
  }

  private spawn(type: UnitId) {
    const stats = unitStats[type]
    const side = stats.side
    const unit: Unit = {
      id: this.nextId++,
      type,
      side,
      x: this.bases[side].x + direction[side] * (stats.radius + 2),
      lane: Math.floor(this.random() * world.laneDepth),
      health: stats.maxHealth,
      radius: stats.radius,
      nextAttackAt: 0,
      attackAt: -Infinity,
      hitAt: -Infinity,
      stunUntil: -Infinity,
      moving: false,
    }
    this.units.push(unit)
    this.stats.spawned++
    this.events.push({ kind: 'spawn', unit })
    return unit
  }

  private drawCard(exclude: number[] = this.hand) {
    const candidates = mercCards.map((_, i) => i).filter((i) => !exclude.includes(i))
    return candidates[Math.floor(this.random() * candidates.length)]
  }
}
