// 전투 시뮬레이션. 렌더링과 분리되어 있어 브라우저 없이도 돌릴 수 있다.
import {
  combat, economy, handRefillMs, handSize, productionLines, unitStats, world,
} from './data.ts'
import type { Projectile, Side, Stage, UnitId, UnitStats } from './data.ts'
import { battleCards, spellModifiers, spellNeedsTarget, spells } from './spell-cards.ts'
import type { MistId, SpellId } from './spell-cards.ts'

export type BattleStatus = 'fighting' | 'victory' | 'defeat'

/** 격퇴의 바람이 이 유닛을 초당 밀어내는 거리: 원래 이동속도 × pushRate */
function windPush(unit: Unit) {
  return unitStats[unit.type].speed * spells.repellingWind.pushRate
}

/** 기본 생산 유닛이 전사할 때 돌려받는 골드: 생산가(총공세 할인 전 기본가) × 비율, 반올림 */
export function basicDeathGold(unit: UnitId) {
  const line = productionLines.find((candidate) => candidate.unit === unit)
  return line ? Math.round(line.cost * economy.basicDeathGoldRate) : 0
}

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
  /** 이 유닛의 최대 체력. 지금은 unitStats 값과 같고, 추후 강화 등으로 유닛마다 달라질 수 있다 */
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
  /** 공격 누적 가속(가고일 등): 현재 중첩 수, 초기화 시각 */
  rampStacks: number
  rampUntil: number
  /** 마왕 등 주변 아군 오라 버프를 받는 중인지 여부 */
  auraBuffed: boolean
  /** 격퇴의 바람 등 이동속도 감속 종료 시각 */
  slowedUntil: number
  /** 미믹 등 킬 관여 추가 골드: 지급량과 유효 시각 */
  bountyGold: number
  bountyUntil: number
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
  | {
    kind: 'impact'; attackerType: UnitId; side: Side; x: number; targetLane: number | null; projectile: Projectile
    splash: number; damage: number; crit: boolean; victims: number[]; hitBase: boolean
    chainPoints?: { id: number; x: number; lane: number; damage: number }[]
  }
  | { kind: 'poisonTick'; unit: Unit }
  | { kind: 'death'; unit: Unit }
  | { kind: 'baseHit'; side: Side }
  | { kind: 'spellCast'; spell: SpellId; x: number }
  | { kind: 'spellHit'; spell: SpellId; victims: number[]; damage: number; echo?: boolean }
  | { kind: 'goldGain'; x: number; lane: number; amount: number; bonus?: boolean }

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
  /** 카드를 써서 아직 채우지 않은 장수. handRefillMs마다 한 장씩 손패 끝에 들어온다 */
  pendingDraws = 0
  nextDrawAt = Infinity
  readonly bases: Record<Side, Base>
  /** 렌더러가 매 프레임 가져가는 이벤트 */
  events: BattleEvent[] = []
  stats = { spawned: 0, mercsHired: 0, killed: 0 }

  /** 저주의 안개처럼 자리에 남는 안개 */
  mistZones: MistZone[] = []
  /** 격퇴의 바람: 5초간 머물며 범위 안 적을 계속 밀어내는 돌풍 */
  windZones: { x: number; until: number; nextTick: number }[] = []
  /** 이번 스텝에 바람에 밀린 유닛. 쫓아가는 쪽이 밀린 거리만큼 사거리 여유를 받는다. */
  private readonly windPushed = new Set<number>()
  /** 피안개: 발동 순간 전장에 있던 유닛 id → 효과 종료 시각과 다음 안개 피해 시각 */
  /** 피안개가 걸린 유닛. since는 걸린 시각(연출 페이드인용) */
  bloodMarks = new Map<number, { since: number; until: number; nextTick: number }>()
  /** 피안개 지속 종료 시각. 이때까지 전장에 있는 모든 유닛(나중에 나온 유닛 포함)이 피안개를 받는다 */
  bloodMistUntil = -Infinity
  assaultUntil = -Infinity
  private readonly slowedUntil = new Map<number, number>()
  private readonly curseMistDamageAt = new Map<number, number>()
  private readonly windDamageAt = new Map<number, number>()
  private echoes: { target: Unit; at: number }[] = []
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

  /** 다음 카드가 들어오기까지 진행도 0~1. 손패가 다 차 있으면 1 */
  get drawProgress() {
    if (this.pendingDraws === 0) return 1
    return Math.max(0, Math.min(1, 1 - (this.nextDrawAt - this.elapsedMs) / handRefillMs))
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
    } else if (!spellNeedsTarget(card.spell)) {
      this.castSpell(card.spell, world.baseX.monster)
    } else {
      if (targetX === undefined || !Number.isFinite(targetX) ||
        targetX < world.baseX.monster || targetX > world.baseX.human) return false
      this.castSpell(card.spell, targetX)
    }
    this.gold -= card.cost
    // 쓴 카드는 손패에서 빠지고 남은 카드가 앞으로 당겨진다. handRefillMs 뒤에 미리 뽑아 둔 다음 카드가 끝에 들어온다 (refillHand).
    this.hand.splice(slot, 1)
    this.pendingDraws++
    if (this.pendingDraws === 1) this.nextDrawAt = this.elapsedMs + handRefillMs
    return true
  }

  get goldRate() {
    return economy.goldPerSecond * (this.elapsedMs < this.assaultUntil ? spellModifiers.assaultGold : 1)
  }

  lineCost(index: number) {
    const base = productionLines[index].cost
    return this.elapsedMs < this.assaultUntil ? Math.round(base * spellModifiers.assaultLineCost) : base
  }

  private castSpell(spell: SpellId, x: number) {
    this.events.push({ kind: 'spellCast', spell, x })
    switch (spell) {
      case 'grandAssault':
        this.assaultUntil = this.elapsedMs + spells[spell].durationMs
        break
      case 'curseMist':
        this.mistZones.push({ spell, x, until: this.elapsedMs + spells[spell].durationMs, nextTick: this.elapsedMs + 1000 })
        break
      case 'bloodMist': {
        // 범위 없이 지속시간 동안 전장에 있는 모든 유닛(양쪽, 나중에 나온 유닛 포함)에 건다.
        // 다시 걸면 지속시간만 갱신하고 피해 주기는 이어 간다.
        this.bloodMistUntil = this.elapsedMs + spells[spell].durationMs
        this.syncBloodMarks()
        break
      }
      case 'arcaneBurst': {
        const card = spells[spell]
        const victims = this.units.filter((unit) => this.inSpellRange(unit, x, card.radius))
        this.spellDamage(spell, victims, card.damage)
        for (const target of victims) {
          if (target.health > 0) this.echoes.push({ target, at: this.elapsedMs + card.echoMs })
        }
        break
      }
      case 'repellingWind':
        this.windZones.push({ x, until: this.elapsedMs + spells[spell].durationMs, nextTick: this.elapsedMs + 1000 })
        break
    }
  }

  private inSpellRange(unit: Unit, x: number, radius: number) {
    return unit.side === 'human' && unit.health > 0 && Math.abs(unit.x - x) <= radius
  }

  private insideMist(unit: Unit, spell: MistId) {
    if (spell === 'bloodMist') return (this.bloodMarks.get(unit.id)?.until ?? -Infinity) > this.elapsedMs
    return this.mistZones.some((zone) => zone.spell === spell && zone.until > this.elapsedMs
      && Math.abs(unit.x - zone.x) <= spells[spell].radius)
  }

  private spellDamage(spell: SpellId, victims: Unit[], damage: number, echo = false) {
    if (victims.length === 0) return
    for (const unit of victims) {
      unit.health = Math.max(0, unit.health - damage)
      unit.hitAt = this.elapsedMs
    }
    this.events.push({ kind: 'spellHit', spell, victims: victims.map((unit) => unit.id), damage, echo })
  }

  private resolveSpells() {
    for (const { target, at } of this.echoes) {
      if (at <= this.elapsedMs + 1e-6 && target.health > 0) {
        this.spellDamage('arcaneBurst', [target], spells.arcaneBurst.echoDamage, true)
      }
    }
    this.echoes = this.echoes.filter(({ at, target }) => at > this.elapsedMs + 1e-6 && target.health > 0)

    // 저주의 안개는 겹쳐도 유닛당 초당 한 번만 피해를 준다.
    const due = this.mistZones.filter((zone) => zone.nextTick <= this.elapsedMs + 1e-6 && zone.nextTick <= zone.until + 1e-6)
    if (due.length > 0) {
      const radius = spells.curseMist.radius
      const victims = this.units.filter((unit) => due.some((zone) => this.inSpellRange(unit, zone.x, radius))
        && (this.curseMistDamageAt.get(unit.id) ?? -Infinity) <= this.elapsedMs - 1000 + 1e-6)
      for (const unit of victims) this.curseMistDamageAt.set(unit.id, this.elapsedMs)
      this.spellDamage('curseMist', victims, spells.curseMist.damage)
      for (const zone of due) zone.nextTick += 1000
    }
    this.mistZones = this.mistZones.filter((zone) => zone.until > this.elapsedMs + 1e-6)

    // 격퇴의 바람: 범위 안 적은 앞으로 나아가지 못하고(이동 단계에서 전진 생략), 원래 이동속도 × pushRate로 밀려난다.
    // 빠른 적일수록 많이 밀리고 방패병이 가장 적게 밀린다. 1초마다 피해 (겹쳐도 유닛당 초당 한 번)
    const wind = spells.repellingWind
    const windActive = this.windZones.filter((zone) => zone.until > this.elapsedMs - world.stepMs + 1e-6)
    this.windPushed.clear()
    if (windActive.length > 0) {
      for (const unit of this.units) {
        if (!windActive.some((zone) => this.inSpellRange(unit, zone.x, wind.radius))) continue
        unit.x = Math.min(world.baseX.human, unit.x + windPush(unit) * world.stepMs / 1000)
        this.slowedUntil.set(unit.id, this.elapsedMs + world.stepMs + 1)
        this.windPushed.add(unit.id)
      }
      const windDue = windActive.filter((zone) => zone.nextTick <= this.elapsedMs + 1e-6 && zone.nextTick <= zone.until + 1e-6)
      if (windDue.length > 0) {
        const victims = this.units.filter((unit) => windDue.some((zone) => this.inSpellRange(unit, zone.x, wind.radius))
          && (this.windDamageAt.get(unit.id) ?? -Infinity) <= this.elapsedMs - 1000 + 1e-6)
        for (const unit of victims) this.windDamageAt.set(unit.id, this.elapsedMs)
        this.spellDamage('repellingWind', victims, wind.damage)
        for (const zone of windDue) zone.nextTick += 1000
      }
    }
    this.windZones = this.windZones.filter((zone) => zone.until > this.elapsedMs + 1e-6)

    // 피안개: 걸린 아군은 천천히 회복, 걸린 적에게는 초당 피해
    this.syncBloodMarks()
    const bloodVictims: Unit[] = []
    for (const unit of this.units) {
      const mark = this.bloodMarks.get(unit.id)
      if (!mark || unit.health <= 0) continue
      if (unit.side === 'monster') {
        if (mark.until > this.elapsedMs - world.stepMs + 1e-6) {
          unit.health = Math.min(unit.maxHealth, unit.health + spellModifiers.bloodRegenPerSecond * world.stepMs / 1000)
        }
        continue
      }
      if (mark.nextTick <= this.elapsedMs + 1e-6 && mark.nextTick <= mark.until + 1e-6) {
        bloodVictims.push(unit)
        mark.nextTick += 1000
      }
    }
    this.spellDamage('bloodMist', bloodVictims, spells.bloodMist.damage)
    for (const [id, mark] of this.bloodMarks) {
      if (mark.until <= this.elapsedMs + 1e-6) this.bloodMarks.delete(id)
    }
  }

  /** 주변 아군 오라 중 가장 높은 공격속도 배율을 반환한다 (본인 제외, 같은 오라 비중첩). */
  private allyAuraAttackRate(unit: Unit): number {
    let best = 1
    for (const other of this.units) {
      if (other.health <= 0 || other.side !== unit.side || other.id === unit.id) continue
      const aura = unitStats[other.type].aura
      if (!aura || aura.attackRate <= best) continue
      if (Math.abs(other.x - unit.x) <= aura.radius) best = aura.attackRate
    }
    return best
  }

  /** 지속 피해: 걸린 뒤 1초마다 한 번씩, 끝나는 시각까지 피해를 준다. */
  private resolveDots() {
    for (const unit of this.units) {
      while (unit.health > 0 && unit.dotNextAt <= this.elapsedMs + 1e-6 && unit.dotNextAt <= unit.dotUntil + 1e-6) {
        unit.health = Math.max(0, unit.health - unit.dotDamage)
        unit.hitAt = this.elapsedMs
        this.events.push({ kind: 'poisonTick', unit })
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
    this.refillHand()
    this.resolveSpells()
    this.resolveDots()

    for (const state of this.lines) {
      state.nextAt -= assaultMs * (spellModifiers.assaultProduction - 1)
      // 생산할 때마다 골드를 낸다. 모자라면 골드가 모일 때까지 그 라인의 생산이 대기한다 (한꺼번에 몰아서 나오지 않는다).
      const line = productionLines[state.line]
      state.waiting = false
      while (state.nextAt <= this.elapsedMs) {
        const cost = this.lineCost(state.line)
        if (this.gold < cost) {
          state.nextAt = this.elapsedMs
          state.waiting = true
          break
        }
        this.gold -= cost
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
      unit.auraBuffed = false
      if (unit.health <= 0) continue
      if (unit.rampStacks > 0 && this.elapsedMs > unit.rampUntil) {
        unit.rampStacks = 0
      }
      const auraRate = this.allyAuraAttackRate(unit)
      unit.auraBuffed = auraRate > 1
      if (unit.nextAttackAt > this.elapsedMs - dt) {
        const mistBonus = unit.side === 'monster' && this.insideMist(unit, 'bloodMist')
          ? spellModifiers.bloodAttackRate - 1
          : 0
        const auraBonus = auraRate - 1
        const berserk = unitStats[unit.type].berserk
        const berserkBonus = berserk
          ? berserk.maxSpeedBonus * Math.max(0, 1 - unit.health / unit.maxHealth)
          : 0
        const speedBonus = mistBonus + auraBonus + berserkBonus
        if (speedBonus > 0) unit.nextAttackAt -= dt * speedBonus
      }
      unit.slowedUntil = this.slowedUntil.get(unit.id) ?? -Infinity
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
        if (this.windPushed.has(unit.id)) continue
        const distance = Math.min(moveSpeed * dt / 1000, safeGap - stats.range)
        if (distance > 0) {
          unit.moving = true
          moves.push({ unit, x: unit.x + dir * distance })
        }
        continue
      }

      // 바람에 밀린 적은 이번 스텝에 밀린 거리만큼 여유를 줘서, 쫓아가기만 하고 공격을 못 하는 일을 막는다.
      const pushSlack = !targetIsBase && this.windPushed.has(enemy!.id) ? windPush(enemy!) * dt / 1000 + 1e-6 : 0
      if (gap <= stats.range + pushSlack) {
        if (this.elapsedMs >= unit.nextAttackAt) this.attack(unit, stats, targetIsBase ? 'base' : enemy!, gap)
        continue
      }
      // 바람 속 적은 제자리에 묶여 밀려나기만 한다
      if (this.windPushed.has(unit.id)) continue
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
        this.curseMistDamageAt.delete(unit.id)
        this.windDamageAt.delete(unit.id)
        this.bloodMarks.delete(unit.id)
        const deathGold = unit.side === 'monster' && unitStats[unit.type].tier === 'basic' ? basicDeathGold(unit.type) : 0
        if (deathGold > 0) {
          this.gold += deathGold
          this.events.push({ kind: 'goldGain', x: unit.x, lane: unit.lane, amount: deathGold, bonus: false })
        } else if (unit.side === 'human') {
          const mimicBonus = unit.bountyGold > 0 && this.elapsedMs <= unit.bountyUntil ? unit.bountyGold : 0
          const totalGain = economy.enemyKillGold + mimicBonus
          if (totalGain > 0) {
            this.gold += totalGain
            this.events.push({ kind: 'goldGain', x: unit.x, lane: unit.lane, amount: totalGain, bonus: mimicBonus > 0 })
          }
        }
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
    let interval = stats.attackInterval
    if (stats.ramp) {
      unit.rampStacks = Math.min(stats.ramp.maxStacks, unit.rampStacks + 1)
      unit.rampUntil = this.elapsedMs + stats.ramp.decayMs
      interval = Math.round(stats.attackInterval * (1 - stats.ramp.perStack * unit.rampStacks))
    }
    unit.nextAttackAt = this.elapsedMs + interval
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
      const berserk = hit.stats.berserk
      const berserkMult = berserk && hit.attacker.health > 0
        ? 1 + berserk.maxDamageBonus * Math.max(0, 1 - hit.attacker.health / hit.attacker.maxHealth)
        : 1
      const bloodBonus = hit.attackerSide === 'monster' && hit.stats.projectile !== 'heal'
        && this.insideMist(hit.attacker, 'bloodMist')
        ? spellModifiers.bloodDamageFlat + hit.stats.damage * spellModifiers.bloodDamageRate
        : 0
      const damage = Math.round((hit.stats.damage + bloodBonus) * berserkMult * (crit ? combat.critMultiplier : 1))
        * (weakened ? spellModifiers.curseDamage : 1)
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
        if (hit.stats.knockback && victim.health > 0) {
          const pushDir = direction[hit.attackerSide]
          victim.x = Math.max(world.baseX.monster, Math.min(world.baseX.human, victim.x + pushDir * hit.stats.knockback))
        }
        if (hit.stats.assistGold) {
          victim.bountyGold = Math.max(victim.bountyGold, hit.stats.assistGold)
          victim.bountyUntil = this.elapsedMs + 4000
        }
        if (hit.stats.dot && victim.health > 0) {
          // 중첩하지 않고 지속시간만 갱신한다. 이미 걸려 있으면 틱 주기는 그대로 둔다.
          if (victim.dotUntil <= this.elapsedMs) victim.dotNextAt = this.elapsedMs + 1000
          victim.dotUntil = this.elapsedMs + hit.stats.dot.durationMs
          victim.dotDamage = hit.stats.dot.damagePerSecond
        }
      }

      // 연쇄 확산(마왕 등): 첫 대상 적중 후 가까운 미적중 적에게 순차 전파
      let chainPoints: { id: number; x: number; lane: number; damage: number }[] | undefined
      if (hit.stats.chain && victims.length > 0) {
        const { maxJumps, range, falloff } = hit.stats.chain
        const hitIds = new Set(victims.map((v) => v.id))
        let last = victims[0]
        let jumpDamage = damage
        chainPoints = [{ id: last.id, x: last.x, lane: last.lane, damage }]
        for (let jump = 0; jump < maxJumps; jump++) {
          jumpDamage = Math.max(1, Math.round(jumpDamage * falloff))
          let next: Unit | undefined
          let bestDist = Infinity
          for (const candidate of this.units) {
            if (candidate.side !== enemySide || candidate.health <= 0 || hitIds.has(candidate.id)) continue
            const dist = Math.abs(candidate.x - last.x)
            if (dist <= range && dist < bestDist) {
              bestDist = dist
              next = candidate
            }
          }
          if (!next) break
          hitIds.add(next.id)
          dealt += Math.min(next.health, jumpDamage)
          next.health -= jumpDamage
          next.hitAt = this.elapsedMs
          victims.push(next)
          chainPoints.push({ id: next.id, x: next.x, lane: next.lane, damage: jumpDamage })
          last = next
        }
      }

      if (dealt > 0 && hit.attacker.health > 0) {
        const lifesteal = hit.stats.lifesteal ?? 0
        if (lifesteal > 0) {
          hit.attacker.health = Math.min(hit.attacker.maxHealth, hit.attacker.health + dealt * lifesteal)
        }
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
        chainPoints,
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
    const maxHealth = stats.maxHealth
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
      rampStacks: 0,
      rampUntil: -Infinity,
      auraBuffed: false,
      slowedUntil: -Infinity,
      bountyGold: 0,
      bountyUntil: -Infinity,
    }
    this.units.push(unit)
    this.stats.spawned++
    this.events.push({ kind: 'spawn', unit })
    return unit
  }

  // 피안개가 지속 중이면 살아 있는 모든 유닛에 표식을 걸고 종료 시각을 맞춘다. 새로 걸린 유닛은 1초 뒤 첫 피해
  private syncBloodMarks() {
    if (this.bloodMistUntil <= this.elapsedMs + 1e-6) return
    for (const unit of this.units) {
      if (unit.health <= 0) continue
      const mark = this.bloodMarks.get(unit.id)
      if (mark && mark.until > this.elapsedMs) mark.until = this.bloodMistUntil
      else this.bloodMarks.set(unit.id, { since: this.elapsedMs, until: this.bloodMistUntil, nextTick: this.elapsedMs + 1000 })
    }
  }

  // 모자란 장수를 한 장씩 손패 끝에 채운다. 새 다음 카드는 손패와 겹치지 않게 무작위로 뽑는다.
  private refillHand() {
    if (this.pendingDraws === 0 || this.elapsedMs < this.nextDrawAt - 1e-6) return
    this.pendingDraws--
    this.hand.push(this.next)
    this.next = this.drawCard(this.hand)
    this.nextDrawAt = this.pendingDraws > 0 ? this.nextDrawAt + handRefillMs : Infinity
  }

  private drawCard(exclude: number[] = this.hand, kind?: (typeof battleCards)[number]['kind']) {
    const candidates = battleCards.flatMap((card, i) => (!kind || card.kind === kind) && !exclude.includes(i) ? [i] : [])
    return candidates[Math.floor(this.random() * candidates.length)]
  }
}
