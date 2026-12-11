// 전투 시뮬레이션. 렌더링과 분리되어 있어 브라우저 없이도 돌릴 수 있다.
import {
  combat, defaultDifficulty, difficulties, economy, handSize, productionLines, unitStats, world,
} from './data.ts'
import type { Difficulty, DifficultyId, Projectile, Side, Stage, UnitId, UnitStats } from './data.ts'
import { battleCards, spellModifiers, spells } from './spell-cards.ts'
import type { MistId, SpellId } from './spell-cards.ts'

export type BattleStatus = 'fighting' | 'victory' | 'defeat'

/** 의사 랜덤 확률의 한 걸음 C: 확률을 C, 2C, 3C … 로 올릴 때 평균 치명타 비율이 p 가 되는 C 를 찾는다 */
function prdStep(p: number) {
  const average = (c: number) => {
    // 첫 치명타까지 걸리는 공격 수의 기댓값 E 를 구하면 평균 비율은 1 / E
    let expected = 0
    let notYet = 1
    for (let n = 1; notYet > 1e-12; n++) {
      const chance = Math.min(1, c * n)
      expected += n * notYet * chance
      notYet *= 1 - chance
    }
    return 1 / expected
  }
  let lo = 0
  let hi = p
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (average(mid) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}
const critStep = prdStep(combat.critChance)

export interface Unit {
  id: number
  type: UnitId
  side: Side
  x: number
  /** 0 = 맨 앞줄. 깊이감용, 전투에는 영향 없음. */
  lane: number
  health: number
  /** 난이도 배율이 반영된 최대 체력 (인간 유닛은 unitStats 값과 다를 수 있다) */
  maxHealth: number
  radius: number
  nextAttackAt: number
  attackAt: number
  hitAt: number
  stunUntil: number
  moving: boolean
  /** 마지막 치명타 이후 치명타가 안 나온 공격 수 (의사 랜덤 확률용) */
  critMisses: number
  /** 지속 피해(마녀 저주 등): 끝나는 시각, 다음 틱 시각, 틱당 피해 */
  dotUntil: number
  dotNextAt: number
  dotDamage: number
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
  /** 생산할 차례인데 골드가 모자라 대기 중 */
  waiting?: boolean
}

export type BattleEvent =
  | { kind: 'spawn'; unit: Unit }
  | { kind: 'attack'; attacker: Unit; target: Unit | 'base'; fromX: number; toX: number; targetLane: number | null; projectile: Projectile; travelMs: number }
  | { kind: 'impact'; attackerType: UnitId; side: Side; x: number; targetLane: number | null; projectile: Projectile; splash: number; damage: number; crit: boolean; victims: number[]; hitBase: boolean }
  | { kind: 'death'; unit: Unit }
  | { kind: 'baseHit'; side: Side }
  | { kind: 'spellCast'; spell: SpellId; x: number }
  | { kind: 'spellHit'; spell: SpellId; victims: number[]; damage: number }

interface MistZone {
  spell: MistId
  x: number
  until: number
  nextTick: number
}

interface PendingHit {
  at: number
  attackerSide: Side
  attackerType: UnitId
  attacker: Unit
  targetId: number | 'base'
  targetLane: number | null
  x: number
  stats: UnitStats
  crit: boolean
  /** 회복: 시전할 때 고른 대상들 */
  healTargetIds?: number[]
}

const direction = { monster: 1, human: -1 } as const

/** 아군 사이 몸 가장자리 거리 (앞뒤 구분 없음) */
function allyGap(unit: Unit, ally: Unit) {
  return Math.max(0, Math.abs(ally.x - unit.x) - unit.radius - ally.radius)
}
const opponent = { monster: 'human', human: 'monster' } as const

function edgeRadius(unit: Unit, toward: number) {
  return toward === direction[unit.side] ? unitStats[unit.type].frontRadius ?? unit.radius : unit.radius
}

function forwardGap(attacker: Unit, targetX: number, target?: Unit) {
  const dir = direction[attacker.side]
  const attackEdge = unitStats[attacker.type].attackFrontRadius ?? edgeRadius(attacker, dir)
  return dir * (targetX - attacker.x) - attackEdge - (target ? edgeRadius(target, -dir) : 0)
}

function engagementGap(attacker: Unit, target: Unit) {
  const gap = forwardGap(attacker, target.x, target)
  if (attacker.type !== 'swordsman' || target.type !== 'gargoyle') return gap

  // A swordsman closes to the gargoyle's claw reach before starting the exchange.
  const clawGap = forwardGap(target, attacker.x, attacker) - unitStats.gargoyle.range
  return Math.max(gap, clawGap + unitStats.swordsman.range)
}

export class Battle {
  status: BattleStatus = 'fighting'
  elapsedMs = 0
  gold = economy.startGold
  units: Unit[] = []
  lines: LineState[] = []
  hand: number[] = []
  /** 다음에 손패로 들어올 카드. 미리 뽑아 두고 카드를 쓰면 빈자리에 넣는다 (화면에는 보여 주지 않는다) */
  next = 0
  readonly bases: Record<Side, Base>
  /** 렌더러가 매 프레임 가져가는 이벤트 */
  events: BattleEvent[] = []
  stats = { spawned: 0, mercsHired: 0, killed: 0 }

  mistZones: MistZone[] = []
  assaultUntil = -Infinity
  private readonly slowedUntil = new Map<number, number>()
  private readonly mistDamageAt: Record<MistId, Map<number, number>> = { curseMist: new Map(), bloodMist: new Map() }
  private echoes: { target: Unit; at: number }[] = []
  private nextId = 1
  private pending: PendingHit[] = []
  private readonly waves
  readonly stage: Stage
  readonly difficultyId: DifficultyId
  private readonly difficulty: Difficulty
  private readonly random: () => number

  constructor(stage: Stage, random: () => number = Math.random, difficultyId: DifficultyId = defaultDifficulty) {
    this.stage = stage
    this.random = random
    this.difficultyId = difficultyId
    this.difficulty = difficulties[difficultyId]
    const humanBase = Math.round(stage.baseHealth.human * this.difficulty.humanBaseHealth)
    this.bases = {
      monster: { side: 'monster', x: world.baseX.monster, health: stage.baseHealth.monster, maxHealth: stage.baseHealth.monster, hitAt: -Infinity },
      human: { side: 'human', x: world.baseX.human, health: humanBase, maxHealth: humanBase, hitAt: -Infinity },
    }
    // 난이도: 인간 유닛 생산 간격에 배율을 건다 (첫 등장 시각은 그대로)
    this.waves = stage.waves.map((wave) => ({
      ...wave,
      intervalMs: wave.intervalMs * this.difficulty.enemySpawnInterval,
      nextAt: wave.startMs,
    }))
    for (const unit of economy.defaultLines) {
      const line = productionLines.findIndex((candidate) => candidate.unit === unit)
      if (line >= 0 && !this.isLineBuilt(line) && this.lines.length < economy.maxLines) {
        this.lines.push({ line, nextAt: 400 })
      }
    }
    this.hand.push(this.drawCard([], 'merc'), this.drawCard([], 'spell'))
    while (this.hand.length < handSize) this.hand.push(this.drawCard())
    this.next = this.drawCard(this.hand)
  }

  // ── 플레이어 행동 ──

  isLineBuilt(line: number) {
    return this.lines.some((state) => state.line === line)
  }

  /** 가동은 무료. 비용은 유닛이 생산될 때마다 낸다. 가동 슬롯(economy.maxLines)만 제한한다. */
  canBuildLine(line: number) {
    return this.status === 'fighting'
      && !this.isLineBuilt(line)
      && this.lines.length < economy.maxLines
  }

  buildLine(line: number) {
    if (!this.canBuildLine(line)) return false
    // 첫 병력은 바로 나와서 가동이 체감되게 한다.
    this.lines.push({ line, nextAt: this.elapsedMs + 400 })
    return true
  }

  /** 가동 중인 생산라인을 멈춰 슬롯을 비운다. 다시 켜면 처음부터 생산 타이머가 돈다. */
  cancelLine(line: number) {
    if (this.status !== 'fighting') return false
    const index = this.lines.findIndex((state) => state.line === line)
    if (index < 0) return false
    this.lines.splice(index, 1)
    return true
  }

  /** 플레이어 입력: 가동 중이면 정지, 아니면 가동 */
  toggleLine(line: number) {
    return this.isLineBuilt(line) ? this.cancelLine(line) : this.buildLine(line)
  }

  canPlayCard(slot: number) {
    const card = battleCards[this.hand[slot]]
    return this.status === 'fighting' && card !== undefined && this.gold >= card.cost
  }

  playCard(slot: number, targetX?: number) {
    if (!this.canPlayCard(slot)) return false
    const card = battleCards[this.hand[slot]]
    if (card.kind === 'merc') {
      this.spawn(card.unit)
      this.stats.mercsHired++
    } else if (card.spell === 'grandAssault') {
      this.castSpell(card.spell, world.baseX.monster)
    } else {
      if (targetX === undefined || !Number.isFinite(targetX) ||
        targetX < world.baseX.monster || targetX > world.baseX.human) return false
      this.castSpell(card.spell, targetX)
    }
    this.gold -= card.cost
    // 미리 뽑아 둔 다음 카드가 빈자리에 들어오고, 새 다음 카드는 손패와 겹치지 않게 무작위로 뽑는다.
    this.hand[slot] = this.next
    this.next = this.drawCard(this.hand)
    return true
  }

  get goldRate() {
    return economy.goldPerSecond * (this.elapsedMs < this.assaultUntil ? spellModifiers.assaultGold : 1)
  }

  private castSpell(spell: SpellId, x: number) {
    this.events.push({ kind: 'spellCast', spell, x })
    switch (spell) {
      case 'grandAssault':
        this.assaultUntil = this.elapsedMs + spells[spell].durationMs
        break
      case 'curseMist':
      case 'bloodMist':
        this.mistZones.push({ spell, x, until: this.elapsedMs + spells[spell].durationMs, nextTick: this.elapsedMs + 1000 })
        break
      case 'arcaneBurst': {
        const card = spells[spell]
        const victims = this.units.filter((unit) => this.inSpellRange(unit, x, card.radius))
        this.spellDamage(spell, victims, card.damage)
        for (const target of victims) {
          if (target.health > 0) this.echoes.push({ target, at: this.elapsedMs + card.echoMs })
        }
        break
      }
      case 'repellingWind': {
        const card = spells[spell]
        const victims = this.units.filter((unit) => this.inSpellRange(unit, x, card.radius))
        this.spellDamage(spell, victims, card.damage)
        for (const unit of victims) {
          if (unit.health <= 0) continue
          unit.x = Math.min(world.baseX.human, unit.x + card.push)
          this.slowedUntil.set(unit.id, this.elapsedMs + card.durationMs)
        }
        break
      }
    }
  }

  private inSpellRange(unit: Unit, x: number, radius: number) {
    return unit.side === 'human' && unit.health > 0 && Math.abs(unit.x - x) <= radius
  }

  private insideMist(unit: Unit, spell: MistId) {
    return this.mistZones.some((zone) => zone.spell === spell && zone.until > this.elapsedMs
      && Math.abs(unit.x - zone.x) <= spells[spell].radius)
  }

  private spellDamage(spell: SpellId, victims: Unit[], damage: number) {
    if (victims.length === 0) return
    for (const unit of victims) {
      unit.health = Math.max(0, unit.health - damage)
      unit.hitAt = this.elapsedMs
    }
    this.events.push({ kind: 'spellHit', spell, victims: victims.map((unit) => unit.id), damage })
  }

  private resolveSpells() {
    for (const { target, at } of this.echoes) {
      if (at <= this.elapsedMs + 1e-6 && target.health > 0) {
        this.spellDamage('arcaneBurst', [target], spells.arcaneBurst.echoDamage)
      }
    }
    this.echoes = this.echoes.filter(({ at, target }) => at > this.elapsedMs + 1e-6 && target.health > 0)

    // 같은 종류의 안개는 겹쳐도 유닛당 초당 한 번만 피해를 준다.
    for (const spell of ['curseMist', 'bloodMist'] as const) {
      const due = this.mistZones.filter((zone) => zone.spell === spell && zone.nextTick <= this.elapsedMs + 1e-6
        && zone.nextTick <= zone.until + 1e-6)
      if (due.length === 0) continue
      const victims = this.units.filter((unit) => due.some((zone) => this.inSpellRange(unit, zone.x, spells[spell].radius))
        && (this.mistDamageAt[spell].get(unit.id) ?? -Infinity) <= this.elapsedMs - 1000 + 1e-6)
      for (const unit of victims) this.mistDamageAt[spell].set(unit.id, this.elapsedMs)
      this.spellDamage(spell, victims, spells[spell].damage)
      for (const zone of due) zone.nextTick += 1000
    }
    this.mistZones = this.mistZones.filter((zone) => zone.until > this.elapsedMs + 1e-6)
  }

  /** 지속 피해: 걸린 뒤 1초마다 한 번씩, 끝나는 시각까지 피해를 준다. */
  private resolveDots() {
    for (const unit of this.units) {
      while (unit.health > 0 && unit.dotNextAt <= this.elapsedMs + 1e-6 && unit.dotNextAt <= unit.dotUntil + 1e-6) {
        unit.health = Math.max(0, unit.health - unit.dotDamage)
        unit.hitAt = this.elapsedMs
        unit.dotNextAt += 1000
      }
    }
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
    const assaultMs = Math.min(dt, Math.max(0, this.assaultUntil - this.elapsedMs))
    this.elapsedMs += dt
    this.gold += economy.goldPerSecond * (dt + assaultMs * (spellModifiers.assaultGold - 1)) / 1000
    this.resolveSpells()
    this.resolveDots()

    for (const state of this.lines) {
      state.nextAt -= assaultMs * (spellModifiers.assaultProduction - 1)
      // 생산할 때마다 골드를 낸다. 모자라면 골드가 모일 때까지 그 라인의 생산이 대기한다 (한꺼번에 몰아서 나오지 않는다).
      const line = productionLines[state.line]
      state.waiting = false
      while (state.nextAt <= this.elapsedMs) {
        if (this.gold < line.cost) {
          state.nextAt = this.elapsedMs
          state.waiting = true
          break
        }
        this.gold -= line.cost
        this.spawn(line.unit)
        state.nextAt += line.intervalMs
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
      if (unit.health <= 0) continue
      if (unit.side === 'monster' && this.insideMist(unit, 'bloodMist') && unit.nextAttackAt > this.elapsedMs - dt) {
        unit.nextAttackAt -= dt * (spellModifiers.bloodAttackRate - 1)
      }
      if (unit.stunUntil > this.elapsedMs) continue
      const stats = unitStats[unit.type]
      const moveSpeed = stats.speed
        * (unit.side === 'monster' && assaultMs > 0 ? spellModifiers.assaultMove : 1)
        * ((this.slowedUntil.get(unit.id) ?? -Infinity) > this.elapsedMs ? 1 - spells.repellingWind.slow : 1)
      const dir = direction[unit.side]
      const enemy = this.findEnemy(unit)
      const base = this.bases[opponent[unit.side]]
      const enemyGap = enemy ? engagementGap(unit, enemy) : Infinity
      const baseGap = forwardGap(unit, base.x)
      const targetIsBase = baseGap <= enemyGap
      const gap = targetIsBase ? baseGap : enemyGap

      if (stats.projectile === 'heal') {
        const healTargets = this.findHealTargets(unit, stats)
        if (healTargets.length > 0) {
          if (this.elapsedMs >= unit.nextAttackAt) {
            const primary = healTargets[0]
            this.attack(unit, stats, primary, allyGap(unit, primary), healTargets.map((t) => t.id))
          }
          continue
        }
        const ally = this.findInjuredAlly(unit)
        const injuredGap = ally ? allyGap(unit, ally) : Infinity
        const safeGap = Math.min(gap, injuredGap)
        if (safeGap <= stats.range) continue
        const distance = Math.min(moveSpeed * dt / 1000, safeGap - stats.range)
        if (distance > 0) {
          unit.moving = true
          moves.push({ unit, x: unit.x + dir * distance })
        }
        continue
      }

      if (gap <= stats.range) {
        if (this.elapsedMs >= unit.nextAttackAt) this.attack(unit, stats, targetIsBase ? 'base' : enemy!, gap)
        continue
      }
      const distance = Math.min(moveSpeed * dt / 1000, gap - stats.range)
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
        this.slowedUntil.delete(unit.id)
        this.mistDamageAt.curseMist.delete(unit.id)
        this.mistDamageAt.bloodMist.delete(unit.id)
        this.events.push({ kind: 'death', unit })
        if (unit.side === 'human') this.stats.killed++
      }
    }
    this.units = alive

    if (this.bases.monster.health <= 0) this.status = 'defeat'
    else if (this.bases.human.health <= 0) this.status = 'victory'
  }

  private attack(unit: Unit, stats: UnitStats, target: Unit | 'base', gap: number, healTargetIds?: number[]) {
    unit.attackAt = this.elapsedMs
    unit.nextAttackAt = this.elapsedMs + stats.attackInterval
    const toX = target === 'base' ? this.bases[opponent[unit.side]].x : target.x
    const targetLane = target === 'base' ? null : target.lane
    const ranged = stats.projectile !== 'melee'
    // 근접 공격은 휘두르는 모션 뒤에 맞는다.
    const crit = this.rollCrit(unit)
    const travelMs = ranged ? Math.max(80, (gap + unit.radius) / world.projectileSpeed * 1000) : unit.type === 'vampire' ? 175 : 150
    this.pending.push({
      at: this.elapsedMs + travelMs,
      attackerSide: unit.side,
      attackerType: unit.type,
      attacker: unit,
      targetId: target === 'base' ? 'base' : target.id,
      targetLane,
      x: toX,
      stats,
      crit,
      healTargetIds,
    })
    this.events.push({ kind: 'attack', attacker: unit, target, fromX: unit.x, toX, targetLane, projectile: stats.projectile, travelMs })
  }

/**
   * 치명타 판정 (의사 랜덤 확률). 유닛마다 "치명타 없이 지나간 공격 수" N 을 세고, 이번 공격의 확률을 C × (N + 1) 로 올린다.
   * 치명타가 나면 N 을 0으로 되돌린다. C 는 장기 평균이 combat.critChance(10%)가 되도록 고른 값이라,
   * 운 나쁘게 오래 안 터지거나 연달아 몰려 터지는 일이 줄어든다.
   */
  private rollCrit(unit: Unit) {
    const chance = Math.min(1, critStep * (unit.critMisses + 1))
    const crit = this.random() < chance
    unit.critMisses = crit ? 0 : unit.critMisses + 1
    return crit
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

      // 치명타는 공격할 때 굴려 둔다 (rollCrit). 범위 공격은 맞은 대상 모두에게 같은 판정
      const crit = hit.crit
      const weakened = hit.attackerSide === 'human' && hit.stats.projectile !== 'heal'
        && this.insideMist(hit.attacker, 'curseMist')
      const damage = hit.stats.damage * (crit ? combat.critMultiplier : 1)
        * (weakened ? spellModifiers.curseDamage : 1)
        * (hit.attackerSide === 'human' && hit.stats.projectile !== 'heal' ? this.difficulty.enemyDamage : 1)
      const victims: Unit[] = []
      if (hit.stats.projectile === 'heal') {
        // 시전할 때 고른 대상(최대 healTargets명)에게 회복량을 똑같이 나눠 준다. 그사이 죽은 대상 몫은 사라진다.
        const ids = hit.healTargetIds ?? []
        const share = damage / Math.max(1, ids.length)
        for (const id of ids) {
          const unit = this.units.find((u) => u.id === id && u.health > 0)
          if (!unit) continue
          const maxHp = unit.maxHealth
          unit.health = Math.min(maxHp, unit.health + share)
          victims.push(unit)
        }
        this.events.push({
          kind: 'impact', attackerType: hit.attackerType, side: hit.attackerSide, x, targetLane: hit.targetLane,
          projectile: hit.stats.projectile, splash,
          damage, crit, victims: victims.map((v) => v.id), hitBase: false,
        })
        continue
      }
      if (splash > 0) {
        for (const unit of this.units) {
          if (unit.side === enemySide && unit.health > 0 && Math.abs(unit.x - x) <= splash + edgeRadius(unit, Math.sign(x - unit.x))) victims.push(unit)
        }
      } else if (hit.targetId !== 'base') {
        const target = this.units.find((unit) => unit.id === hit.targetId && unit.health > 0)
        if (target) {
          const recheck = hit.stats.projectile === 'melee' &&
            (hit.stats.frontRadius !== undefined || unitStats[target.type].frontRadius !== undefined)
          if (!recheck || engagementGap(hit.attacker, target) <= hit.stats.range + 1) {
            victims.push(target)
          }
        }
      }
      let dealt = 0
      for (const victim of victims) {
        dealt += Math.min(victim.health, damage)
        victim.health -= damage
        victim.hitAt = this.elapsedMs
        if (hit.stats.stunMs) victim.stunUntil = Math.max(victim.stunUntil, this.elapsedMs + hit.stats.stunMs)
        if (hit.stats.dot && victim.health > 0) {
          // 중첩하지 않고 지속시간만 갱신한다. 이미 걸려 있으면 틱 주기는 그대로 둔다.
          if (victim.dotUntil <= this.elapsedMs) victim.dotNextAt = this.elapsedMs + 1000
          victim.dotUntil = this.elapsedMs + hit.stats.dot.durationMs
          victim.dotDamage = hit.stats.dot.damagePerSecond
        }
      }

      if (dealt > 0 && hit.attackerSide === 'monster' && hit.attacker.health > 0 && this.insideMist(hit.attacker, 'bloodMist')) {
        hit.attacker.health = Math.min(hit.attacker.maxHealth, hit.attacker.health + dealt * spellModifiers.bloodLifesteal)
      }

      const base = this.bases[enemySide]
      const baseInRange = hit.stats.frontRadius === undefined || forwardGap(hit.attacker, base.x) <= hit.stats.range + 1
      const hitsBase = base.health > 0 && ((hit.targetId === 'base' && baseInRange) || (splash > 0 && Math.abs(base.x - x) <= splash))
      if (hitsBase) {
        base.health = Math.max(0, base.health - damage)
        base.hitAt = this.elapsedMs
        this.events.push({ kind: 'baseHit', side: enemySide })
      }
      if (hit.attackerType === 'gargoyle' && victims.length > 0) {
        const dir = direction[hit.attackerSide]
        x -= dir * edgeRadius(victims[0], -dir)
      }
      this.events.push({
        kind: 'impact', attackerType: hit.attackerType, side: hit.attackerSide, x, targetLane: hit.targetLane,
        projectile: hit.stats.projectile, splash,
        damage, crit, victims: victims.map((v) => v.id), hitBase: hitsBase,
      })
    }
  }

  /** 사거리 안의 부상 아군을 체력 비율이 낮은 순으로 최대 healTargets명 고른다. */
  private findHealTargets(unit: Unit, stats: UnitStats): Unit[] {
    const candidates: { unit: Unit; ratio: number }[] = []
    for (const other of this.units) {
      const maxHp = other.maxHealth
      if (other.side !== unit.side || other.id === unit.id || other.health <= 0 || other.health >= maxHp) continue
      if (allyGap(unit, other) > stats.range) continue
      candidates.push({ unit: other, ratio: other.health / maxHp })
    }
    candidates.sort((a, b) => a.ratio - b.ratio)
    return candidates.slice(0, Math.max(1, stats.healTargets ?? 1)).map((c) => c.unit)
  }

  private findInjuredAlly(unit: Unit): Unit | undefined {
    let best: Unit | undefined
    let bestRatio = 1
    for (const other of this.units) {
      const maxHp = other.maxHealth
      if (other.side !== unit.side || other.id === unit.id || other.health <= 0 || other.health >= maxHp) continue
      const ratio = other.health / maxHp
      if (ratio < bestRatio) {
        bestRatio = ratio
        best = other
      }
    }
    return best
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
    // 난이도: 인간 유닛만 체력에 배율을 건다
    const maxHealth = Math.round(stats.maxHealth * (side === 'human' ? this.difficulty.enemyHealth : 1))
    const unit: Unit = {
      id: this.nextId++,
      type,
      side,
      x: this.bases[side].x + direction[side] * (stats.radius + 2),
      lane: Math.floor(this.random() * world.laneDepth),
      health: maxHealth,
      maxHealth,
      radius: stats.radius,
      nextAttackAt: 0,
      attackAt: -Infinity,
      hitAt: -Infinity,
      stunUntil: -Infinity,
      moving: false,
      critMisses: 0,
      dotUntil: -Infinity,
      dotNextAt: Infinity,
      dotDamage: 0,
    }
    this.units.push(unit)
    this.stats.spawned++
    this.events.push({ kind: 'spawn', unit })
    return unit
  }

  private drawCard(exclude: number[] = this.hand, kind?: (typeof battleCards)[number]['kind']) {
    const candidates = battleCards.flatMap((card, i) => (!kind || card.kind === kind) && !exclude.includes(i) ? [i] : [])
    return candidates[Math.floor(this.random() * candidates.length)]
  }
}
