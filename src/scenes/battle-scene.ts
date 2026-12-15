import Phaser from 'phaser'
import { getArt, unitKey } from '../art/library.ts'
import { BASE_DRAW_SCALE, BASE_GATE_INSET } from '../art/bases.ts'
import { paintRegion } from '../art/regions.ts'
import { CANVAS_SCALE, sheetFrom } from '../art/pixel.ts'
import type { SheetAnims } from '../art/pixel.ts'
import { Battle } from '../game/battle.ts'
import { battleCards, spellNeedsTarget, spells } from '../game/spell-cards.ts'
import type { SpellId } from '../game/spell-cards.ts'
import type { BattleEvent, Unit } from '../game/battle.ts'
import { stages, unitStats, world } from '../game/data.ts'
import type { Projectile, Side, UnitId } from '../game/data.ts'

/** 전투 씬 시작 정보: 몇 번째 스테이지(0부터)인지. 스테이지마다 난이도가 정해져 있다 */
export interface BattleStart {
  stage: number
}
import { BattleHud } from '../ui/battle-hud.ts'
import { formatTime, getGameOptions, hideResult, showResult, showScreen } from '../ui/screens.ts'

const dir = { monster: 1, human: -1 } as const
const projectileTexture: Record<Exclude<Projectile, 'melee'>, string> = {
  orb: 'fx-orb', arrow: 'fx-arrow', fire: 'fx-fire', curse: 'fx-curse', charm: 'fx-charm', heal: 'fx-heal',
}
const projectileTint: Record<Exclude<Projectile, 'melee'>, number> = {
  orb: 0xe0a0ff, arrow: 0xffdfad, fire: 0xff984d, curse: 0x68eba5, charm: 0xff7ab0, heal: 0x7ae8ff,
}

interface MeleeEffect {
  mark: 'slash' | 'thrust' | 'claw' | 'impact' | 'downClaw' | 'vampirePunchImpact'
  color: number
  lunge: number
  heavy?: boolean
}

const swordEffect: MeleeEffect = { mark: 'slash', color: 0xffedcf, lunge: 4 }
const meleeEffect: Partial<Record<UnitId, MeleeEffect>> = {
  slime: { mark: 'impact', color: 0x8abaff, lunge: 3 },
  goblin: { mark: 'thrust', color: 0xffd995, lunge: 3 },
  mimic: { mark: 'impact', color: 0xffd27a, lunge: 3, heavy: true },
  werecat: { mark: 'downClaw', color: 0xffb3e5, lunge: 4, heavy: true },
  gargoyle: { mark: 'downClaw', color: 0xffb3e5, lunge: 2, heavy: true },
  vampire: { mark: 'vampirePunchImpact', color: 0xf0aecb, lunge: 2, heavy: true },
  shieldbearer: { mark: 'impact', color: 0xc6d6f6, lunge: 3, heavy: true },
}
type ImpactEvent = Extract<BattleEvent, { kind: 'impact' }>

interface UnitView {
  sprite: Phaser.GameObjects.Sprite
  /** 시트 그리기 배율 (고해상도 시트는 0.5) */
  scale: number
  height: number
  anims: SheetAnims
  /** 피격·반동 연출 (전투 시계 ms) */
  kickX: number
  kickAt: number
  hitAt: number
  punchTarget?: Unit | 'base'
  charmMark?: Phaser.GameObjects.Image
  curseMark?: Phaser.GameObjects.Image
  rageMark?: Phaser.GameObjects.Image
  auraRing?: Phaser.GameObjects.Image
  prevRampMaxed?: boolean
}

export class BattleScene extends Phaser.Scene {
  private battle!: Battle
  private hud!: BattleHud
  private views = new Map<number, UnitView>()
  private bars!: Phaser.GameObjects.Graphics
  private bases!: Record<Side, Phaser.GameObjects.Image>
  private accumulator = 0
  private speed = 1
  private paused = false
  private ended = false
  /** 히트스톱이 끝나는 실제 시각 (performance.now) */
  private hitStopUntil = 0
  private lastHitStopAt = -Infinity
  private lastCritShakeAt = -Infinity
  private lastMistEmitAt = -Infinity
  private lastAssaultEmitAt = -Infinity
  private reducedMotion = false
  private aim?: { slot: number; x: number }
  private stageIndex = 0

  constructor() {
    super('battle')
  }

  /** 타이틀·결과 화면에서 넘겨받는다. 없으면 1스테이지 */
  init(data: Partial<BattleStart>) {
    this.stageIndex = Phaser.Math.Clamp(data.stage ?? 0, 0, stages.length - 1)
  }

  create() {
    // 캔버스가 게임 좌표의 2배라서, 왼쪽 위를 기준으로 2배 확대해 게임 좌표 그대로 그린다
    this.cameras.main.setOrigin(0, 0).setZoom(CANVAS_SCALE)
    this.battle = new Battle(stages[this.stageIndex])
    this.views = new Map()
    this.accumulator = 0
    const options = getGameOptions()
    this.speed = options.defaultSpeed
    this.reducedMotion = options.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches
    this.hitStopUntil = 0
    this.lastHitStopAt = -Infinity
    this.paused = false
    this.ended = false
    this.aim = undefined
    this.tweens.timeScale = this.speed
    this.time.timeScale = this.speed

    const { region } = this.battle.stage
    const background = `bg-${region}`
    if (!this.textures.exists(background)) {
      this.textures.addCanvas(background, sheetFrom([paintRegion(region)]).canvas)
    }
    this.add.image(0, 0, background).setOrigin(0)
    // 기지 바닥: 가고일 그림자와 본체 사이(비행 높이 13px)의 30%만큼 띄운다
    const groundY = world.groundY + 4
    const baseY = groundY - Math.round(13 * 0.3)
    this.bases = {
      monster: this.add.image(world.baseX.monster + BASE_GATE_INSET, baseY, 'base-monster')
        .setOrigin(1, 1).setScale(BASE_DRAW_SCALE).setDepth(groundY - 40),
      human: this.add.image(world.baseX.human - BASE_GATE_INSET, baseY, 'base-human')
        .setOrigin(0, 1).setScale(BASE_DRAW_SCALE).setDepth(groundY - 40),
    }
    this.bars = this.add.graphics().setDepth(10_000)

    showScreen('battle')
    hideResult()
    this.hud = new BattleHud(this.battle, {
      buildLine: (line) => { if (!this.paused) this.battle.toggleLine(line) },
      playCard: (slot) => this.selectCard(slot),
      aimKey: (key) => this.aimKey(key),
      togglePause: () => this.setPaused(!this.paused),
      toggleSpeed: () => this.setSpeed(this.speed === 1 ? 2 : 1),
    })
    const canvas = this.game.canvas
    canvas.addEventListener('pointermove', this.aimPointer)
    canvas.addEventListener('pointerdown', this.castAtPointer)
    this.events.once('shutdown', () => {
      canvas.removeEventListener('pointermove', this.aimPointer)
      canvas.removeEventListener('pointerdown', this.castAtPointer)
      this.views.clear()
    })
  }

  private selectCard(slot: number) {
    if (this.paused || this.ended || !this.battle.canPlayCard(slot)) return
    const card = battleCards[this.battle.hand[slot]]
    if (card.kind === 'spell' && spellNeedsTarget(card.spell)) {
      this.aim = this.aim?.slot === slot ? undefined : {
        slot,
        x: this.battle.units.find((unit) => unit.side === 'human' && unit.health > 0)?.x
          ?? (world.baseX.monster + world.baseX.human) / 2,
      }
    } else {
      this.aim = undefined
      this.battle.playCard(slot)
    }
  }

  private aimPointer = (pointer: PointerEvent) => {
    if (!this.aim || this.paused || this.ended) return
    const bounds = this.game.canvas.getBoundingClientRect()
    const x = (pointer.clientX - bounds.left) / bounds.width * world.width
    this.aim.x = Phaser.Math.Clamp(Math.round(x), world.baseX.monster, world.baseX.human)
  }

  private castAtPointer = (pointer: PointerEvent) => {
    if (pointer.button !== 0 || !pointer.isPrimary) return
    this.aimPointer(pointer)
    this.confirmAim()
  }

  private aimKey(key: string) {
    if (!this.aim) return false
    if (key === 'Escape') this.aim = undefined
    else if (key === 'Enter') this.confirmAim()
    else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const dx = key === 'ArrowLeft' ? -8 : 8
      this.aim.x = Phaser.Math.Clamp(this.aim.x + dx, world.baseX.monster, world.baseX.human)
    } else return false
    return true
  }

  private confirmAim() {
    if (this.aim && !this.paused && !this.ended && this.battle.playCard(this.aim.slot, this.aim.x)) {
      this.aim = undefined
    }
  }

  private setPaused(paused: boolean) {
    if (this.ended) return
    this.paused = paused
    if (paused) this.aim = undefined
    if (paused) { this.tweens.pauseAll(); this.time.paused = true } else { this.tweens.resumeAll(); this.time.paused = false }
  }

  private setSpeed(speed: number) {
    this.speed = speed
    this.tweens.timeScale = speed
    this.time.timeScale = speed
  }

  update(_time: number, delta: number) {
    if (!this.paused && !this.ended && performance.now() >= this.hitStopUntil) {
      this.accumulator += Math.min(delta, 250) * this.speed
      while (this.accumulator >= world.stepMs) {
        this.battle.step()
        this.accumulator -= world.stepMs
      }
    }
    for (const event of this.battle.drainEvents()) this.handle(event)
    this.syncUnits()
    this.hud.update(this.battle, this.paused, this.speed, this.aim?.slot)

    if (this.battle.status !== 'fighting' && !this.ended) this.finish()
  }

  private finish() {
    this.ended = true
    this.aim = undefined
    const victory = this.battle.status === 'victory'
    const fallen = this.bases[victory ? 'human' : 'monster']
    this.tweens.add({ targets: fallen, alpha: 0.35, y: fallen.y + 6, duration: 700 })
    for (let i = 0; i < 14; i++) this.puff(fallen.x + (victory ? 1 : -1) * Phaser.Math.Between(4, 60), fallen.y - Phaser.Math.Between(0, 80), 0xe8dcef)
    const hasNext = victory && this.stageIndex < stages.length - 1
    const here: BattleStart = { stage: this.stageIndex }
    this.time.delayedCall(900, () => {
      showResult({
        victory,
        timeText: formatTime(this.battle.elapsedMs),
        mercsHired: this.battle.stats.mercsHired,
        killed: this.battle.stats.killed,
        stageText: `${this.stageIndex + 1}/${stages.length} ${this.battle.stage.name} · ${this.battle.stage.difficulty}`,
        nextStageName: hasNext ? stages[this.stageIndex + 1].name : undefined,
        allCleared: victory && !hasNext,
        // 다시 하기는 같은 스테이지를 처음부터, 다음 스테이지는 한 단계 어려운 스테이지로
        onRetry: () => this.scene.restart(here),
        onNext: hasNext ? () => this.scene.restart({ stage: this.stageIndex + 1 }) : undefined,
        onTitle: () => this.scene.start('title'),
      })
    })
  }

  private feetY(unit: Unit) {
    return world.groundY - unit.lane
  }

  private contactY(lane: number | null) {
    return world.groundY - (lane === null ? 30 : lane + 16)
  }

  private handle(event: BattleEvent) {
    switch (event.kind) {
      case 'spawn': {
        const view = this.ensureView(event.unit)
        view.sprite.setScale(view.scale, view.scale * 0.6)
        this.tweens.add({ targets: view.sprite, scaleY: view.scale, duration: 160, ease: 'Back.Out' })
        this.puff(event.unit.x, this.feetY(event.unit), 0xd8c8e0)
        break
      }
      case 'attack': {
        const { projectile } = event
        if (projectile === 'melee') {
          if (event.attacker.type === 'vampire') {
            this.ensureView(event.attacker).punchTarget = event.target
            if (!this.reducedMotion) this.vampireDashGhost(event.attacker)
          }
          break
        }
        const a = event.attacker
        const muzzle = getArt().units[a.type].muzzle ?? [10, -22]
        const x = event.fromX + dir[a.side] * muzzle[0]
        const y = this.feetY(a) + muzzle[1]
        const toY = this.contactY(event.targetLane)
        if (projectile === 'orb' && !this.reducedMotion) {
          this.fireOrb(x, y, event.toX, toY, event.travelMs)
          break
        }
        if (projectile === 'charm' && !this.reducedMotion) {
          this.fireCharm(x, y, event.toX, toY, event.travelMs, a.side)
          break
        }
        this.fireShot(projectile, projectileTexture[projectile], x, y, event.toX, toY, event.travelMs)
        break
      }
      case 'impact': {
        this.showImpact(event)
        break
      }
      case 'death': {
        const view = this.views.get(event.unit.id)
        if (!view) break
        this.views.delete(event.unit.id)
        view.charmMark?.destroy()
        view.curseMark?.destroy()
        view.rageMark?.destroy()
        view.auraRing?.destroy()
        const sprite = view.sprite
        sprite.setFrame(0).setTintFill(0xffffff)
        this.tweens.add({
          targets: sprite, alpha: 0, y: sprite.y + 3, duration: 380, delay: 60,
          onStart: () => sprite.clearTint(),
          onComplete: () => sprite.destroy(),
        })
        for (let i = 0; i < 3; i++) this.puff(event.unit.x + Phaser.Math.Between(-6, 6), this.feetY(event.unit) - Phaser.Math.Between(0, 12), 0xe8dcef)
        break
      }
      case 'spellCast': {
        this.playSpellCastFx(event.spell, event.x)
        break
      }
      case 'spellHit': {
        for (const id of event.victims) {
          const view = this.views.get(id)
          if (!view) continue
          view.hitAt = this.battle.elapsedMs
          this.damageNumber(view.sprite.x, view.sprite.y - view.height + 4, event.damage)
          if (!this.reducedMotion && event.spell === 'arcaneBurst') {
            const hy = view.sprite.y - view.height / 2
            if (event.echo) {
              const nova = this.add.image(view.sprite.x, hy, 'fx-arcaneStar')
                .setDepth(9_220).setBlendMode(Phaser.BlendModes.ADD).setScale(0.35)
              this.tweens.add({ targets: nova, scale: 1.25, angle: 45, alpha: 0, duration: 280, ease: 'Quad.Out', onComplete: () => nova.destroy() })
              this.impactRing(view.sprite.x, hy, 0xffd2ff, 1.55)
              this.impactBits(view.sprite.x, hy, 0xf2b8ff, 'fx-spark')
            } else {
              this.impactRing(view.sprite.x, hy, spells.arcaneBurst.color, 1.2)
            }
          }
        }
        break
      }
      case 'goldGain': {
        const gy = this.contactY(event.lane) - 10
        const bonus = Boolean(event.bonus)
        this.goldNumber(event.x, gy, event.amount, bonus)
        if (bonus && !this.reducedMotion) {
          for (let i = 0; i < 4; i++) {
            const coin = this.add.image(event.x + Phaser.Math.Between(-5, 5), gy + 4, 'fx-star')
              .setDepth(9_490).setTint(i % 2 ? 0xfff2a6 : 0xffcb47).setScale(0.9)
            this.tweens.add({
              targets: coin,
              x: coin.x + Phaser.Math.Between(-10, 10),
              y: gy - Phaser.Math.Between(10, 22),
              alpha: 0,
              duration: 420 + i * 50,
              ease: 'Quad.Out',
              onComplete: () => coin.destroy(),
            })
          }
        }
        break
      }
      case 'baseHit': {
        const base = this.bases[event.side]
        if (this.tweens.isTweening(base)) break
        if (this.reducedMotion) {
          base.setTint(0xffe7d7)
          this.time.delayedCall(90, () => base.clearTint())
          break
        }
        const x = base.x
        base.setTint(0xffd0d0)
        this.tweens.add({
          targets: base, x: x + dir[event.side] * -1, duration: 40, yoyo: true,
          onComplete: () => { base.x = x; base.clearTint() },
        })
        break
      }
    }
  }

  private ensureView(unit: Unit): UnitView {
    let view = this.views.get(unit.id)
    if (!view) {
      const sheet = getArt().units[unit.type]
      const sprite = this.add.sprite(unit.x, this.feetY(unit), unitKey(unit.type), 0)
        .setOrigin(0.5, 1)
        .setFlipX(unit.side === 'human')
      const scale = sheet.scale ?? 1
      sprite.setScale(scale)
      view = { sprite, scale, height: sheet.frameH * scale, anims: sheet.anims, kickX: 0, kickAt: -Infinity, hitAt: -Infinity }
      this.views.set(unit.id, view)
    }
    return view
  }

  private syncUnits() {
    const elapsed = this.battle.elapsedMs
    this.bars.clear()
    this.drawSpellAreas()
    for (const unit of this.battle.units) {
      const view = this.ensureView(unit)
      const { sprite } = view
      const y = this.feetY(unit)
      // 피격·반동: 밀렸다가 돌아온다
      const kickT = (elapsed - view.kickAt) / 140
      const kick = kickT < 1 ? Math.round(view.kickX * (1 - kickT * kickT)) : 0
      const stats = unitStats[unit.type]
      const attackAge = elapsed - unit.attackAt
      const melee = stats.projectile === 'melee'
      const attackMotion = melee
        ? (meleeEffect[unit.type] ?? swordEffect).lunge * Math.sin(Math.PI * Math.min(1, attackAge / 270))
        : -2 * Math.max(0, 1 - attackAge / 140)
      const attackX = this.reducedMotion ? 0 : Math.round(dir[unit.side] * attackMotion)
      const stunned = unit.stunUntil > elapsed
      const frame = this.frameFor(unit, view.anims, stunned)
      let spriteX = Math.round(unit.x) + kick + attackX
      // The opponent can close in during the windup. Keep the extended fist at the near edge of its face.
      if (view.punchTarget && view.punchTarget !== 'base') {
        const reach = [32, 44, 41][view.anims.strike.indexOf(frame)]
        if (reach !== undefined) {
          const direction = dir[unit.side]
          const faceX = view.punchTarget.x - direction * 4
          const reachX = reach * view.scale / 0.56
          spriteX = direction * Math.min(direction * spriteX, Math.round(direction * faceX - reachX))
        }
      }
      const flightLift = unit.type === 'gargoyle' ? 13 : 0
      if (flightLift) this.bars.fillStyle(0x130e21, 0.62).fillEllipse(spriteX, y, 26, 5)
      sprite.setPosition(spriteX, y - flightLift).setDepth(y)

      sprite.setFrame(frame)
      if (unit.type === 'vampire' && !this.reducedMotion) this.drawVampireCharge(unit, view, frame, elapsed)

      // 강한 피격: 납작하게 찌그러졌다가 튀어 돌아온다
      const hitT = (elapsed - view.hitAt) / 160
      const heavyFlash = elapsed - view.hitAt < 90
      if (!this.reducedMotion) {
        if (hitT < 1) {
          const s = 1 - hitT
          sprite.setScale(view.scale * (1 + 0.2 * s), view.scale * (1 - 0.16 * s))
        } else if (view.hitAt > -Infinity) {
          sprite.setScale(view.scale)
          view.hitAt = -Infinity
        }
      }

      const cursed = unit.dotUntil > elapsed
      const slowed = unit.slowedUntil > elapsed
      const missingRatio = Math.max(0, 1 - unit.health / unit.maxHealth)
      const berserkHigh = Boolean(stats.berserk && missingRatio >= 0.55)

      if (heavyFlash || elapsed - unit.hitAt < 80) {
        if (this.reducedMotion) sprite.setTint(0xffe1d2)
        else sprite.setTintFill(0xffffff)
      }
      else if (stunned) sprite.setTint(0xffa8d8)
      else if (cursed) sprite.setTint(0xc7f5d9)
      else if (berserkHigh) sprite.setTint(0xffb4a2)
      else sprite.clearTint()

      const ux = Math.round(unit.x)
      const top = sprite.y - view.height + 6
      if (unit.health < unit.maxHealth) {
        const w = 16
        const x = ux - w / 2
        this.bars.fillStyle(0x1b1020).fillRect(x - 1, top - 1, w + 2, 4)
        this.bars.fillStyle(unit.side === 'monster' ? 0x7be08a : 0xe05a4a)
          .fillRect(x, top, Math.max(1, Math.round(w * unit.health / unit.maxHealth)), 2)
      }

      // 마왕 지휘 마법진 (fx-arcaneRune 스프라이트 + 은은한 범위 경계)
      if (stats.aura) {
        if (!view.auraRing) {
          view.auraRing = this.add.image(ux, y - 4, 'fx-arcaneRune')
            .setDepth(y - 2).setBlendMode(Phaser.BlendModes.ADD)
        }
        const pulse = 0.5 + 0.5 * Math.sin(elapsed / 260)
        view.auraRing.setVisible(true).setPosition(ux, y - 4).setDepth(y - 2)
          .setScale(1.1 + pulse * 0.14, 0.9 + pulse * 0.1).setAlpha(0.65 + pulse * 0.25)
        this.bars.lineStyle(1, 0xd992ff, 0.22 + pulse * 0.15).strokeEllipse(ux, world.groundY - 8, stats.aura.radius * 2, 18)
      } else if (view.auraRing) {
        view.auraRing.setVisible(false)
      }

      // 마왕 오라 수혜 표시 (발밑 보라·금빛 가속 기류)
      if (unit.auraBuffed) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed / 200 + unit.id)
        this.bars.lineStyle(1, 0xe09eff, 0.4 + pulse * 0.3).strokeEllipse(ux, y - 1, 16, 5)
        if (!this.reducedMotion) {
          const rise = ((elapsed / 420) + (unit.id % 5) * 0.2) % 1
          this.bars.fillStyle(0xfbe08a, (1 - rise) * 0.9).fillRect(ux + 6, Math.round(y - 4 - rise * 14), 2, 3)
        }
      }

      // 격퇴의 바람 감속 표시 (발밑 민트 감속 띠)
      if (slowed) {
        this.bars.lineStyle(1, 0x73efdc, 0.8).strokeEllipse(ux, y - 1, 16, 5)
      }

      // 서큐버스 매혹 표식 (머리 위 선명한 픽셀 하트 스프라이트 fx-heartMark)
      if (stunned) {
        if (!view.charmMark) {
          view.charmMark = this.add.image(ux, top - 9, 'fx-heartMark').setDepth(9_260)
        }
        const bob = this.reducedMotion ? 0 : Math.sin(elapsed / 130 + unit.id) * 2
        const beat = this.reducedMotion ? 1 : 0.95 + 0.16 * Math.abs(Math.sin(elapsed / 180 + unit.id))
        view.charmMark.setVisible(true).setPosition(ux, top - 10 + bob).setScale(beat)
      } else if (view.charmMark) {
        view.charmMark.setVisible(false)
      }

      // 마녀 저주 DoT 지속 표식 (머리 위 선명한 픽셀 해골 스프라이트 fx-skullMark)
      if (cursed) {
        if (!view.curseMark) {
          view.curseMark = this.add.image(ux, top - 10, 'fx-skullMark').setDepth(9_255)
        }
        const bob = this.reducedMotion ? 0 : Math.sin(elapsed / 190 + unit.id) * 1.5
        view.curseMark.setVisible(true).setPosition(ux + (stunned ? 11 : 0), top - 10 + bob)
      } else if (view.curseMark) {
        view.curseMark.setVisible(false)
      }

      // 가고일 공격 가속 중첩 및 최대 중첩 달성 표식 (중첩 게이지 + fx-rageFlame 화염)
      let showRageFlame = false
      let rageY = top - 14
      if (stats.ramp && unit.rampStacks > 0) {
        const maxS = stats.ramp.maxStacks
        const maxed = unit.rampStacks >= maxS
        const pipW = 4
        const gap = 2
        const totalW = maxS * pipW + (maxS - 1) * gap
        const startX = ux - Math.floor(totalW / 2)
        const py = top - 7
        for (let i = 0; i < maxS; i++) {
          const filled = i < unit.rampStacks
          this.bars.fillStyle(0x1b1020, 0.95).fillRect(startX + i * (pipW + gap) - 1, py - 1, pipW + 2, 5)
          this.bars.fillStyle(filled ? (maxed ? 0xffe066 : 0xff9f43) : 0x4b3248, 0.95)
            .fillRect(startX + i * (pipW + gap), py, pipW, 3)
        }
        if (maxed) {
          showRageFlame = true
          rageY = py - 9
          if (!view.prevRampMaxed && !this.reducedMotion) {
            this.impactRing(ux, sprite.y - 10, 0xffe066, 1.5)
            this.impactBits(ux, sprite.y - 10, 0xff9f43, 'fx-star')
          }
        }
        view.prevRampMaxed = maxed
      } else {
        view.prevRampMaxed = false
      }

      // 웨어캣 광전사 표시 (저체력 구간 fx-rageFlame 화염 + 붉은 광폭 링)
      if (stats.berserk && missingRatio >= 0.45) {
        showRageFlame = true
        rageY = top - 10
        const pulse = 0.5 + 0.5 * Math.sin(elapsed / 120)
        this.bars.lineStyle(1, 0xff4757, 0.55 + pulse * 0.35).strokeEllipse(ux, y - 1, 18, 6)
      }

      if (showRageFlame) {
        if (!view.rageMark) {
          view.rageMark = this.add.image(ux, rageY, 'fx-rageFlame').setDepth(9_265)
        }
        const flicker = this.reducedMotion ? 1 : 0.9 + 0.2 * Math.sin(elapsed / 90 + unit.id)
        view.rageMark.setVisible(true).setPosition(ux, rageY).setScale(flicker, 1.05 + (flicker - 1) * 1.2)
      } else if (view.rageMark) {
        view.rageMark.setVisible(false)
      }
    }
  }

  private fireShot(projectile: Exclude<Projectile, 'melee'>, texture: string, x: number, y: number, toX: number, toY: number, duration: number) {
    const color = projectileTint[projectile]
    const arrow = projectile === 'arrow'
    const add = Phaser.BlendModes.ADD
    const angle = Math.atan2(toY - y, toX - x)
    const shot = this.add.image(x, y, texture).setDepth(9_000).setScale(arrow ? 1.45 : 1.25)
    if (arrow) shot.setRotation(angle)
    const halo = !this.reducedMotion && !arrow
      ? this.add.image(x, y, 'fx-glow').setDepth(8_990).setBlendMode(add).setTint(color).setAlpha(0.75).setScale(0.7)
      : undefined
    if (!this.reducedMotion) {
      const flash = this.add.image(x, y, 'fx-glow').setDepth(9_010).setBlendMode(add).setTint(color).setScale(0.35)
      this.tweens.add({ targets: flash, alpha: 0, scale: 1.2, duration: 150, onComplete: () => flash.destroy() })
    }
    let lastTrail = -Infinity
    const potion = projectile === 'curse'
    const arcHeight = potion ? 12 : 0
    this.tweens.add({
      targets: shot, x: toX, y: toY, duration,
      onUpdate: (tween) => {
        if (potion) {
          const p = tween.progress
          shot.y = Phaser.Math.Linear(y, toY, p) - Math.sin(p * Math.PI) * arcHeight
          shot.setRotation(p * Math.PI * 2.5)
        }
        halo?.setPosition(Math.round(shot.x), Math.round(shot.y))
        if (this.reducedMotion || this.time.now - lastTrail < 32) return
        lastTrail = this.time.now
        const trail = this.add.image(Math.round(shot.x), Math.round(shot.y), arrow ? 'fx-px' : 'fx-spark')
          .setDepth(8_980).setBlendMode(add).setTint(color).setAlpha(0.85)
        if (arrow) trail.setScale(6, 1.5).setRotation(angle)
        else trail.setScale(0.95)
        this.tweens.add({ targets: trail, alpha: 0, scale: arrow ? 3 : 0.35, duration: arrow ? 130 : 220, onComplete: () => trail.destroy() })
      },
      onComplete: () => { shot.destroy(); halo?.destroy() },
    })
  }

  private showImpact(event: ImpactEvent) {
    const { projectile } = event
    const x = Math.round(event.x)
    const faceHit = event.attackerType === 'vampire' && event.targetLane !== null
    const y = this.contactY(event.targetLane) - (faceHit ? 14 : 0)
    const hit = event.victims.length > 0 || event.hitBase
    const melee = projectile === 'melee'
    const style = meleeEffect[event.attackerType] ?? swordEffect
    const color = melee ? style.color : projectileTint[projectile]

    if (melee) {
      if (event.attackerType === 'vampire' && !this.reducedMotion) {
        this.vampirePunchTrail(x, y, event.side)
        if (hit) this.impactRing(x, y, 0xd589a4, 0.95)
        if (event.victims.length > 0) {
          const d = dir[event.side]
          // 1) 붉은 이빨 깨물기 + 넉백 밀어내기 파동
          this.playBiteFx(x, y, 1.05)
          const shove = this.add.rectangle(x, y, 10, 2, 0xffd0e0, 0.85).setDepth(9_115)
          this.tweens.add({ targets: shove, x: x + d * 14, scaleX: 1.8, alpha: 0, duration: 150, onComplete: () => shove.destroy() })
          // 2) 붉은 흡혈 기운 오브가 드라큘라에게 돌아오는 연출
          for (let i = 0; i < 3; i++) {
            const sx = x + Phaser.Math.Between(-3, 3)
            const sy = y + Phaser.Math.Between(-4, 4)
            const glow = this.add.image(sx, sy, 'fx-pinkGlow')
              .setDepth(9_122).setBlendMode(Phaser.BlendModes.ADD)
              .setTint(0xff2448).setScale(0.45).setAlpha(0.85)
            const orb = this.add.image(sx, sy, 'fx-bloodDrop')
              .setDepth(9_125).setScale(0.75)
            const tx = x - d * (24 + i * 4)
            const ty = y + Phaser.Math.Between(-6, 2)
            const dur = 240 + i * 45
            this.tweens.add({
              targets: [orb, glow],
              x: tx,
              y: ty,
              alpha: 0,
              scale: 0.3,
              duration: dur,
              ease: 'Quad.In',
              onComplete: () => { orb.destroy(); glow.destroy() },
            })
          }
        }
      }
      if (event.attackerType === 'mimic' && hit && !this.reducedMotion) {
        this.playBiteFx(x, y, 0.85)
      }
      if (event.attackerType === 'gargoyle' && !this.reducedMotion) {
        const direction = dir[event.side]
        const trail = this.add.image(x - direction * 6, y - 9, 'fx-downClaw')
          .setTint(0xd673d4).setFlipX(event.side === 'human')
          .setAlpha(0.42).setScale(1.34, 1.02).setDepth(9_095)
        this.tweens.add({
          targets: trail, x: x + direction * 2, y: y + 7, alpha: 0, duration: 120,
          onComplete: () => trail.destroy(),
        })
      }
      const thrust = style.mark === 'thrust'
      const mark = this.add.image(x - dir[event.side] * (thrust ? 16 : 3), y, `fx-${style.mark}`)
        .setTint(thrust || style.mark === 'vampirePunchImpact' ? 0xffffff : color)
        .setFlipX(event.side === 'human').setDepth(9_100)
        .setAlpha(hit ? 1 : 0.45).setScale(thrust ? 1 : style.heavy && !this.reducedMotion ? 1.15 : 0.85)
      this.tweens.add({
        targets: mark, alpha: 0, duration: thrust || style.mark === 'vampirePunchImpact' ? 185 : 145,
        onComplete: () => mark.destroy(),
      })
      if (thrust && hit && !this.reducedMotion) this.impactRing(x, y, color, 0.8)
    } else if (!this.reducedMotion && projectile === 'orb') {
      this.orbBurst(x, y)
      if (event.chainPoints && event.chainPoints.length > 1) {
        this.playChainArcs(event.chainPoints)
      }
    } else if (!this.reducedMotion && projectile === 'charm') {
      this.charmBurst(x, y, event.splash)
    } else if (!this.reducedMotion && projectile === 'curse') {
      this.curseBurst(x, y, event.splash)
    } else if (event.splash > 0) {
      this.impactRing(x, y, color, event.splash * 2 / 17)
    }

    if (melee && style.mark === 'downClaw' && hit) {
      const marks = this.add.image(x, y + 2, 'fx-clawMarks')
        .setFlipX(event.side === 'human').setDepth(9_150)
      this.tweens.add({ targets: marks, alpha: 0, delay: 80, duration: 200, onComplete: () => marks.destroy() })
    }

    // The impact feedback is shared by every hit. The attack's VFX above identifies its source.
    const elapsed = this.battle.elapsedMs
    const chainDamage = event.chainPoints
      ? new Map(event.chainPoints.map((pt) => [pt.id, pt.damage]))
      : undefined
    for (const id of event.victims) {
      const view = this.views.get(id)
      if (!view) continue
      if (projectile === 'heal') {
        if (!this.reducedMotion) {
          const plus = this.add.image(view.sprite.x, view.sprite.y - view.height, 'fx-heal').setDepth(9_200).setScale(0.9)
          this.tweens.add({ targets: plus, y: view.sprite.y - view.height - 10, alpha: 0, duration: 520, onComplete: () => plus.destroy() })
        }
        continue
      }
      view.kickX = this.reducedMotion ? 0 : dir[event.side] * 3
      view.kickAt = elapsed
      view.hitAt = elapsed
      this.damageNumber(view.sprite.x, view.sprite.y - view.height + 4, chainDamage?.get(id) ?? event.damage, event.crit)
      if (projectile === 'charm' && !this.reducedMotion) {
        const top = view.sprite.y - view.height
        const heart = this.add.image(view.sprite.x, top, 'fx-heartMini').setDepth(9_200)
        this.tweens.add({ targets: heart, y: top - 9, alpha: 0, duration: 570, onComplete: () => heart.destroy() })
      }
    }
    if (event.hitBase) {
      const target = event.side === 'monster' ? 'human' : 'monster'
      this.damageNumber(world.baseX[target], world.groundY - 60, event.damage, event.crit)
    }
    // 치명타: 데미지 숫자는 빨갛게(damageNumber), 화면은 어지럽지 않게 짧고 가볍게 흔든다 (0.3초에 한 번까지)
    if (event.crit && (event.victims.length > 0 || event.hitBase) && !this.reducedMotion) {
      const now = performance.now()
      if (now - this.lastCritShakeAt >= 300) {
        this.lastCritShakeAt = now
        this.cameras.main.shake(100, 0.0025)
      }
    }
    if (!hit) return

    const add = Phaser.BlendModes.ADD
    if (!this.reducedMotion) {
      const bloomScale = melee ? (style.heavy ? 1.55 : 1.05) : 1.4
      const bloom = this.add.image(x, y, 'fx-glow').setDepth(9_185).setBlendMode(add).setTint(color).setScale(0.35)
      this.tweens.add({ targets: bloom, scale: bloomScale, alpha: 0, duration: 220, ease: 'Quad.Out', onComplete: () => bloom.destroy() })
    }
    const spark = this.add.image(x, y, 'fx-spark').setDepth(9_190).setBlendMode(add).setScale(melee && style.heavy ? 2.2 : 1.8)
    this.tweens.add({ targets: spark, alpha: 0, scale: 0.6, duration: 150, onComplete: () => spark.destroy() })
    if (this.reducedMotion) return
    if (projectile !== 'orb' && projectile !== 'charm') {
      const bits = projectile === 'fire' || projectile === 'curse'
        ? `fx-${projectile}`
        : 'fx-spark'
      this.impactBits(x, y, color, bits)
    }
    const real = performance.now()
    if (real - this.lastHitStopAt >= 220) {
      this.lastHitStopAt = real
      this.hitStopUntil = real + (event.attackerType === 'vampire' ? 55 : 45)
    }
  }

  /** 붉은 이빨 깨물기 연출 (드라큘라 흡혈 & 미믹 타격 공용 — 진홍 ADD 발광 폭발 포함) */
  private playBiteFx(x: number, y: number, scale = 1) {
    const add = Phaser.BlendModes.ADD
    const gap = Math.round(12 * scale)
    const topJaw = this.add.image(x, y - gap, 'fx-biteTop').setDepth(9_180).setScale(scale * 1.15)
    const botJaw = this.add.image(x, y + gap, 'fx-biteBottom').setDepth(9_180).setScale(scale * 1.15)
    const flash = this.add.image(x, y, 'fx-glow')
      .setDepth(9_175).setBlendMode(add)
      .setTint(0xff2448).setScale(0.45 * scale).setAlpha(0)
    this.tweens.add({
      targets: topJaw,
      y: y - Math.round(2 * scale),
      duration: 85,
      ease: 'Cubic.In',
      onComplete: () => {
        this.impactRing(x, y, 0xff4d6d, 1.35 * scale)
        this.impactBits(x, y, 0xff708d, 'fx-spark')
        this.tweens.add({ targets: topJaw, alpha: 0, duration: 170, delay: 65, onComplete: () => topJaw.destroy() })
      },
    })
    this.tweens.add({
      targets: botJaw,
      y: y + Math.round(2 * scale),
      duration: 85,
      ease: 'Cubic.In',
      onComplete: () => {
        this.tweens.add({ targets: botJaw, alpha: 0, duration: 170, delay: 65, onComplete: () => botJaw.destroy() })
      },
    })
    this.tweens.add({
      targets: flash,
      alpha: 1,
      scale: 1.95 * scale,
      delay: 70,
      duration: 150,
      ease: 'Quad.Out',
      onComplete: () => {
        this.tweens.add({ targets: flash, alpha: 0, duration: 140, onComplete: () => flash.destroy() })
      },
    })
  }

  private playChainArcs(points: { id: number; x: number; lane: number; damage: number }[]) {
    const add = Phaser.BlendModes.ADD
    for (let i = 1; i < points.length; i++) {
      const from = points[i - 1]
      const to = points[i]
      const x1 = Math.round(from.x)
      const y1 = this.contactY(from.lane)
      const x2 = Math.round(to.x)
      const y2 = this.contactY(to.lane)
      const delay = (i - 1) * 45
      this.time.delayedCall(delay, () => {
        const g = this.add.graphics().setDepth(9_195).setBlendMode(add)
        const mx = Math.round((x1 + x2) / 2)
        const my = Math.round((y1 + y2) / 2) + (i % 2 ? -7 : 7)
        g.lineStyle(5, 0xc76dff, 0.6)
        g.beginPath().moveTo(x1, y1).lineTo(mx, my).lineTo(x2, y2).strokePath()
        g.lineStyle(2, 0xfff5c4, 1)
        g.beginPath().moveTo(x1, y1).lineTo(mx, my).lineTo(x2, y2).strokePath()
        this.tweens.add({ targets: g, alpha: 0, duration: 240, onComplete: () => g.destroy() })
        const bloom = this.add.image(x2, y2, 'fx-glow').setDepth(9_190).setBlendMode(add).setTint(0xe09eff).setScale(0.45)
        this.tweens.add({ targets: bloom, scale: 1.8, alpha: 0, duration: 240, onComplete: () => bloom.destroy() })
        this.impactRing(x2, y2, 0xffe9a6, 1.2)
        this.impactBits(x2, y2, 0xfbe294, 'fx-spark')
      })
    }
  }

  private playSpellCastFx(spell: SpellId, x: number) {
    const { color, radius } = spells[spell]
    const y = this.contactY(null)
    const ground = world.groundY
    const add = Phaser.BlendModes.ADD
    if (this.reducedMotion) {
      this.impactRing(x, y, color, radius === 0 ? 2.1 : radius / 12)
      return
    }
    switch (spell) {
      case 'arcaneBurst': {
        // 하늘에서 내리꽂히는 보라-흰색 수직 마력 빔 + 대형 ADD 발광 폭발 + 마법진 + 성운
        const beamOuter = this.add.rectangle(x, ground - 110, 28, 220, 0xc76dff, 0.7).setDepth(9_160).setBlendMode(add)
        const beamCore = this.add.rectangle(x, ground - 110, 10, 220, 0xffffff, 1).setDepth(9_165).setBlendMode(add)
        this.tweens.add({ targets: beamOuter, scaleX: 2.5, alpha: 0, duration: 300, ease: 'Quad.Out', onComplete: () => beamOuter.destroy() })
        this.tweens.add({ targets: beamCore, scaleX: 0.1, alpha: 0, duration: 220, ease: 'Quad.Out', onComplete: () => beamCore.destroy() })
        const bloom = this.add.image(x, y - 4, 'fx-glow').setDepth(9_178).setBlendMode(add).setTint(0xe8a8ff).setScale(0.6)
        this.tweens.add({ targets: bloom, scale: 3.1, alpha: 0, duration: 340, ease: 'Quad.Out', onComplete: () => bloom.destroy() })
        const rune = this.add.image(x, ground - 8, 'fx-arcaneRune').setDepth(9_150).setBlendMode(add).setScale(0.75)
        this.tweens.add({ targets: rune, scale: 1.8, alpha: 0, duration: 480, ease: 'Quad.Out', onComplete: () => rune.destroy() })
        const nova = this.add.image(x, y - 6, 'fx-arcaneStar').setDepth(9_185).setBlendMode(add).setScale(0.45)
        this.tweens.add({ targets: nova, scale: 2.3, angle: 40, alpha: 0, duration: 380, ease: 'Cubic.Out', onComplete: () => nova.destroy() })
        this.impactRing(x, y, 0xffe4ff, radius / 8)
        this.cameras.main.shake(120, 0.0035)
        for (let i = 0; i < 14; i++) {
          const angle = (i / 14) * Math.PI * 2 + Phaser.Math.FloatBetween(-0.15, 0.15)
          const dist = Phaser.Math.Between(18, radius + 18)
          const bit = this.add.image(x, y - 4, 'fx-spark').setDepth(9_190).setBlendMode(add).setTint(i % 2 ? 0xffffff : color).setScale(1.35)
          this.tweens.add({
            targets: bit,
            x: x + Math.cos(angle) * dist,
            y: y - 4 + Math.sin(angle) * dist * 0.72,
            alpha: 0,
            scale: 0.3,
            duration: Phaser.Math.Between(260, 420),
            ease: 'Quad.Out',
            onComplete: () => bit.destroy(),
          })
        }
        break
      }
      case 'repellingWind': {
        // 전장을 휩쓸고 지나가는 대형 발광 돌풍 아크 3겹 + 청록 글로우 웨이크
        const startX = x - radius - 16
        for (let i = 0; i < 3; i++) {
          const gy = y - 10 + (i - 1) * 8
          const wake = this.add.image(startX - i * 10, gy, 'fx-glow')
            .setDepth(9_170).setBlendMode(add).setTint(0x73efdc).setScale(1.1, 0.8).setAlpha(0.7)
          const gust = this.add.image(startX - i * 10, gy, 'fx-windGust')
            .setDepth(9_180 - i).setBlendMode(add).setScale(0.95 + i * 0.14, 1.05).setAlpha(1)
          this.tweens.add({
            targets: [gust, wake],
            x: x + radius + 38,
            scaleX: 1.65,
            scaleY: 1.35,
            alpha: 0,
            duration: 300 + i * 45,
            delay: i * 45,
            ease: 'Cubic.Out',
            onComplete: () => { gust.destroy(); wake.destroy() },
          })
        }
        for (let i = 0; i < 14; i++) {
          const sy = y + Phaser.Math.Between(-26, 10)
          const sx = startX + Phaser.Math.Between(0, radius + 10)
          const streak = this.add.image(sx, sy, 'fx-px').setDepth(9_165).setBlendMode(add).setTint(i % 2 ? 0xffffff : color).setScale(10, 2)
          this.tweens.add({
            targets: streak,
            x: sx + Phaser.Math.Between(42, 80),
            y: sy + Phaser.Math.Between(-6, 4),
            alpha: 0,
            duration: Phaser.Math.Between(240, 380),
            ease: 'Quad.Out',
            onComplete: () => streak.destroy(),
          })
        }
        break
      }
      case 'bloodMist': {
        // 범위가 없으므로 전장 전체를 붉게 한 번 물들이고, 걸린 유닛마다 피 구름과 핏방울을 피운다.
        const flash = this.add.rectangle(world.width / 2, ground - 40, world.width, 120, 0xff2e58, 0.22)
          .setDepth(9_130).setBlendMode(add)
        this.tweens.add({ targets: flash, alpha: 0, duration: 520, ease: 'Quad.Out', onComplete: () => flash.destroy() })
        for (const id of this.battle.bloodMarks.keys()) {
          const view = this.views.get(id)
          if (!view) continue
          const ux = view.sprite.x
          const uy = view.sprite.y
          const cloud = this.add.image(ux, uy - 8, 'fx-mistCloud')
            .setDepth(9_140).setBlendMode(add).setTint(0xff2e58).setAlpha(0.8).setScale(0.55)
          this.tweens.add({
            targets: cloud, y: uy - 18, scaleX: 1.05, scaleY: 0.9, alpha: 0,
            duration: 640, ease: 'Quad.Out', onComplete: () => cloud.destroy(),
          })
          const drop = this.add.image(ux, uy - view.height, 'fx-bloodDrop').setDepth(9_175).setScale(0.9)
          this.tweens.add({
            targets: drop, y: drop.y - 14, alpha: 0,
            duration: 620, delay: Phaser.Math.Between(0, 120), ease: 'Quad.Out', onComplete: () => drop.destroy(),
          })
        }
        break
      }
      case 'curseMist': {
        // 밝게 발광하는 다층 픽셀 안개 구름 + 중앙 ADD 발광 + 해골 상승
        const cloudTint = 0x9b54f5
        const subTint = 0xd3a6ff
        const burstGlow = this.add.image(x, ground - 14, 'fx-glow')
          .setDepth(9_135).setBlendMode(add).setTint(cloudTint).setScale(0.8)
        this.tweens.add({ targets: burstGlow, scale: 2.8, alpha: 0, duration: 420, ease: 'Quad.Out', onComplete: () => burstGlow.destroy() })
        for (let i = 0; i < 6; i++) {
          const ox = ((i - 2.5) / 2.5) * radius * 0.9
          const cloud = this.add.image(x + ox * 0.4, ground - 12 - (i % 2) * 10, 'fx-mistCloud')
            .setDepth(9_140 + i).setBlendMode(i % 2 ? add : Phaser.BlendModes.NORMAL)
            .setTint(i % 2 ? subTint : cloudTint).setAlpha(0.85).setScale(0.65)
          this.tweens.add({
            targets: cloud,
            x: x + ox,
            y: cloud.y - Phaser.Math.Between(6, 14),
            scaleX: 1.35,
            scaleY: 1.15,
            alpha: 0,
            duration: 780 + i * 70,
            ease: 'Quad.Out',
            onComplete: () => cloud.destroy(),
          })
        }
        const iconKey = 'fx-skullMark'
        for (let i = 0; i < 5; i++) {
          const ix = x + Phaser.Math.Between(-radius + 4, radius - 4)
          const icon = this.add.image(ix, ground - 12, iconKey).setDepth(9_175).setScale(1.0)
          this.tweens.add({
            targets: icon,
            y: ground - Phaser.Math.Between(36, 56),
            alpha: 0,
            duration: 660 + i * 80,
            delay: i * 50,
            ease: 'Quad.Out',
            onComplete: () => icon.destroy(),
          })
        }
        break
      }
      case 'grandAssault': {
        // 아군 기지 위 거대 황금 발광 폭발 + 돌격 문양 + 전장 전체 황금 충격파 & 별 스파크
        const bx = world.baseX.monster + 18
        const erupt = this.add.image(bx, ground - 30, 'fx-glow')
          .setDepth(9_180).setBlendMode(add).setTint(0xffdf6e).setScale(0.8)
        this.tweens.add({ targets: erupt, scale: 3.4, alpha: 0, duration: 460, ease: 'Quad.Out', onComplete: () => erupt.destroy() })
        const banner = this.add.image(bx, ground - 34, 'fx-goldBanner')
          .setDepth(9_200).setBlendMode(add).setScale(0.75)
        this.tweens.add({
          targets: banner,
          x: bx + 84,
          scale: 2.1,
          alpha: 0,
          duration: 580,
          ease: 'Cubic.Out',
          onComplete: () => banner.destroy(),
        })
        const sweep = this.add.rectangle(bx, ground - 28, 36, 80, 0xffe484, 0.55).setDepth(9_140).setBlendMode(add)
        this.tweens.add({
          targets: sweep,
          x: world.baseX.human - 10,
          scaleX: 2.8,
          alpha: 0,
          duration: 580,
          ease: 'Cubic.Out',
          onComplete: () => sweep.destroy(),
        })
        for (let i = 0; i < 16; i++) {
          const sy = ground - Phaser.Math.Between(8, 62)
          const spark = this.add.image(bx + Phaser.Math.Between(0, 56), sy, i % 2 ? 'fx-star' : 'fx-spark')
            .setDepth(9_175).setBlendMode(add).setTint(i % 2 ? 0xffffff : color).setScale(1.35)
          this.tweens.add({
            targets: spark,
            x: spark.x + Phaser.Math.Between(110, 260),
            y: sy - Phaser.Math.Between(4, 16),
            alpha: 0,
            duration: Phaser.Math.Between(380, 640),
            ease: 'Quad.Out',
            onComplete: () => spark.destroy(),
          })
        }
        break
      }
    }
  }

  private drawSpellAreas() {
    const ground = world.groundY
    const elapsed = this.battle.elapsedMs
    const pulse = 0.5 + 0.5 * Math.sin(elapsed / 260)

    // 1) 저주의 안개 / 피안개 — 지속 중 실제 픽셀 안개 구름 & 해골/핏방울을 계속 피워올림
    const emitMist = !this.reducedMotion && elapsed - this.lastMistEmitAt >= 260
    if (emitMist && (this.battle.mistZones.length > 0 || this.battle.bloodMarks.size > 0 || this.battle.windZones.length > 0)) {
      this.lastMistEmitAt = elapsed
    }

    // 격퇴의 바람 — 머무는 동안 청록 경계와 적 기지 쪽으로 흐르는 바람 줄기
    for (const zone of this.battle.windZones) {
      const { radius, color } = spells.repellingWind
      this.bars.fillStyle(0x1c5c58, 0.16).fillEllipse(zone.x, ground - 8, radius * 2, 20)
      this.bars.lineStyle(1, color, 0.45 + pulse * 0.25).strokeEllipse(zone.x, ground - 8, radius * 2, 20)
      if (emitMist) {
        for (let i = 0; i < 3; i++) {
          const sx = zone.x + Phaser.Math.Between(-radius, radius - 20)
          const sy = ground - Phaser.Math.Between(6, 40)
          const streak = this.add.image(sx, sy, 'fx-px').setDepth(9_065).setBlendMode(Phaser.BlendModes.ADD)
            .setTint(i % 2 ? 0xffffff : color).setScale(Phaser.Math.Between(7, 12), 1).setAlpha(0.8)
          this.tweens.add({
            targets: streak,
            x: sx + Phaser.Math.Between(26, 44),
            alpha: 0,
            duration: Phaser.Math.Between(320, 480),
            ease: 'Quad.Out',
            onComplete: () => streak.destroy(),
          })
        }
      }
    }

    // 피안개 — 걸린 유닛 발밑에 붉은 그림자를 깔고, 가끔 핏방울을 피워 올린다
    for (const [id, mark] of this.battle.bloodMarks) {
      if (mark.until <= elapsed) continue
      const view = this.views.get(id)
      if (!view) continue
      const ux = view.sprite.x
      const uy = view.sprite.y
      this.bars.fillStyle(0x8a0f2e, 0.28).fillEllipse(ux, uy, 20, 6)
      this.bars.lineStyle(1, spells.bloodMist.color, 0.45 + pulse * 0.25).strokeEllipse(ux, uy, 20, 6)
      if (emitMist && Math.random() < 0.35) {
        const drop = this.add.image(ux + Phaser.Math.Between(-5, 5), uy - 6, 'fx-bloodDrop')
          .setDepth(9_060).setScale(0.7).setAlpha(0.9)
        this.tweens.add({
          targets: drop, y: uy - view.height - Phaser.Math.Between(2, 10), alpha: 0,
          duration: 700, ease: 'Quad.Out', onComplete: () => drop.destroy(),
        })
      }
    }

    for (const zone of this.battle.mistZones) {
      const { radius, color } = spells[zone.spell]
      const isBlood = zone.spell === 'bloodMist'
      // 얇은 범위 경계선만 은은하게 깔고, 주 비주얼은 위에서 일렁이는 픽셀 구름 스프라이트로 표현
      this.bars.fillStyle(isBlood ? 0x8a0f2e : 0x451b70, 0.18).fillEllipse(zone.x, ground - 8, radius * 2, 20)
      this.bars.lineStyle(1, color, 0.5 + pulse * 0.2).strokeEllipse(zone.x, ground - 8, radius * 2, 20)
      if (emitMist) {
        const add = Phaser.BlendModes.ADD
        const cx = zone.x + Phaser.Math.Between(-radius + 6, radius - 6)
        const cy = ground - Phaser.Math.Between(10, 22)
        const cloud = this.add.image(cx, cy, 'fx-mistCloud')
          .setDepth(9_040).setBlendMode(add).setTint(isBlood ? 0xff3b62 : 0xa764ff)
          .setAlpha(0.62).setScale(Phaser.Math.FloatBetween(0.85, 1.25))
        this.tweens.add({
          targets: cloud,
          x: cx + Phaser.Math.Between(-12, 12),
          y: cy - Phaser.Math.Between(8, 16),
          scaleX: cloud.scaleX * 1.25,
          alpha: 0,
          duration: 820,
          ease: 'Sine.Out',
          onComplete: () => cloud.destroy(),
        })
        const icon = this.add.image(
          zone.x + Phaser.Math.Between(-radius + 5, radius - 5),
          ground - 12,
          isBlood ? 'fx-bloodDrop' : 'fx-skullMark',
        ).setDepth(9_060).setScale(isBlood ? 0.85 : 0.9).setAlpha(0.95)
        this.tweens.add({
          targets: icon,
          y: ground - Phaser.Math.Between(34, 52),
          alpha: 0,
          duration: 720,
          ease: 'Quad.Out',
          onComplete: () => icon.destroy(),
        })
      }
    }

    // 2) 총공세! 지속 중 전장 황금 돌격 쉐브론 + 속도선 + 기지 게이지
    if (elapsed < this.battle.assaultUntil) {
      const remainRatio = Math.max(0, Math.min(1, (this.battle.assaultUntil - elapsed) / spells.grandAssault.durationMs))
      this.bars.fillStyle(0x2d1810, 0.75).fillRect(world.baseX.monster - 1, ground + 5, 50, 4)
      this.bars.fillStyle(spells.grandAssault.color, 0.95).fillRect(world.baseX.monster, ground + 6, Math.round(48 * remainRatio), 2)
      if (!this.reducedMotion && elapsed - this.lastAssaultEmitAt >= 320) {
        this.lastAssaultEmitAt = elapsed
        const sy = ground - Phaser.Math.Between(14, 52)
        const chev = this.add.image(world.baseX.monster + 24, sy, 'fx-goldBanner')
          .setDepth(9_050).setBlendMode(Phaser.BlendModes.ADD).setScale(0.45).setAlpha(0.55)
        this.tweens.add({
          targets: chev,
          x: world.baseX.human - 40,
          alpha: 0,
          duration: 720,
          ease: 'Quad.Out',
          onComplete: () => chev.destroy(),
        })
      }
    }

    if (!this.aim) return
    const card = battleCards[this.battle.hand[this.aim.slot]]
    if (card.kind !== 'spell') return
    const { radius, color } = spells[card.spell]
    this.bars.fillStyle(color, 0.15).fillRect(this.aim.x - radius, ground - 66, radius * 2, 68)
    this.bars.lineStyle(1, color, 0.9).strokeRect(this.aim.x - radius, ground - 66, radius * 2, 68)
  }

  private drawVampireCharge(unit: Unit, view: UnitView, frame: number, elapsed: number) {
    const { windup, strike, frameMs } = view.anims
    const charging = windup.includes(frame)
    const strikeStep = strike.indexOf(frame)
    if (!charging && (strikeStep < 0 || strikeStep > 1)) return

    const direction = dir[unit.side]
    const { x, y } = view.sprite
    const hand = charging
      ? windup[0] === frame ? [15, 34] : [7, 29]
      : strikeStep === 0 ? [30, 31] : [43, 31]
    const fistX = Math.round(x + direction * hand[0])
    const fistY = Math.round(y - hand[1])
    if (charging) {
      const shimmer = Math.floor(elapsed / 80) % 2
      this.bars.fillStyle(0xe48bbd, 0.8)
        .fillRect(fistX + direction * 5, fistY - 3 - shimmer, 2, 2)
        .fillRect(fistX - direction * 5, fistY + 3 + shimmer, 1, 1)
    }

    this.bars.fillStyle(0xad477c, 0.76).fillRect(fistX - 3, fistY - 1, 7, 3)
    this.bars.fillStyle(0xf192c6, 0.9).fillRect(fistX - 1, fistY - 3, 3, 7)
    this.bars.fillStyle(0xffe8f4, 0.95).fillRect(fistX - 1, fistY - 1, 3, 3)
  }

  private vampireDashGhost(unit: Unit) {
    const direction = dir[unit.side]
    const y = this.feetY(unit)
    const sheet = getArt().units.vampire
    const ghost = this.add.image(unit.x - direction * 8, y, unitKey('vampire'), sheet.anims.strike[0])
      .setOrigin(0.5, 1).setFlipX(unit.side === 'human').setScale(sheet.scale ?? 1)
      .setTintFill(0xb76587).setAlpha(0.3).setDepth(y - 1)
    this.tweens.add({ targets: ghost, alpha: 0, duration: 230, onComplete: () => ghost.destroy() })
    const wake = this.add.image(unit.x + direction * 7, y - 30, 'fx-vampireWake')
      .setFlipX(unit.side === 'human').setDepth(y - 2).setAlpha(0.95)
    this.tweens.add({
      targets: wake, x: wake.x + direction * 4, alpha: 0, delay: 55, duration: 180,
      onComplete: () => wake.destroy(),
    })
  }

  private vampirePunchTrail(x: number, y: number, side: Side) {
    const direction = dir[side]
    const trail = this.add.image(x - direction * 13, y - 1, 'fx-vampirePunchTrail')
      .setFlipX(side === 'human').setDepth(9_090).setAlpha(0.85)
    this.tweens.add({
      targets: trail, x: x - direction * 8, alpha: 0, duration: 95,
      onComplete: () => trail.destroy(),
    })
  }

  private impactBits(x: number, y: number, color: number, texture: string) {
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5 + Math.random() * 0.5
      const distance = Phaser.Math.Between(7, 13)
      const bit = this.add.image(x, y, texture).setTint(color).setDepth(9_170)
      this.tweens.add({
        targets: bit, x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance - 3,
        alpha: 0, duration: 235, ease: 'Quad.Out', onComplete: () => bit.destroy(),
      })
    }
  }

  private impactRing(x: number, y: number, color: number, scale: number) {
    const ring = this.add.image(x, y, 'fx-ring').setDepth(9_160).setTint(color).setScale(this.reducedMotion ? scale : 0.3)
      .setAlpha(this.reducedMotion ? 0.55 : 0.85)
    this.tweens.add({ targets: ring, scale, alpha: 0, duration: 275, onComplete: () => ring.destroy() })
  }

  /** 임프 마력탄: 발사 섬광 → 빛 번짐을 두른 탄 + 잔상 → 착탄 폭발(orbBurst) */
  private fireOrb(x0: number, y0: number, x1: number, y1: number, travelMs: number) {
    const add = Phaser.BlendModes.ADD
    const flash = this.add.image(x0, y0, 'fx-glow').setDepth(9_010).setBlendMode(add).setScale(0.4)
    this.tweens.add({ targets: flash, scale: 1.3, alpha: 0, duration: 160, onComplete: () => flash.destroy() })

    const glow = this.add.image(x0, y0, 'fx-glow').setDepth(8_990).setBlendMode(add).setAlpha(0.85)
    const orb = this.add.image(x0, y0, 'fx-orb').setDepth(9_000)
    let lastTrail = -Infinity
    this.tweens.add({
      targets: [glow, orb], x: x1, y: y1, duration: travelMs,
      onUpdate: (_tween, target) => {
        if (target !== orb) return
        const now = this.time.now
        glow.setScale(0.85 + 0.2 * Math.sin(now / 35))
        if (now - lastTrail < 28) return
        lastTrail = now
        const trail = this.add.image(Math.round(orb.x), Math.round(orb.y) + Phaser.Math.Between(-2, 2), 'fx-spark')
          .setDepth(8_980).setBlendMode(add)
        this.tweens.add({ targets: trail, alpha: 0, scale: 0.4, duration: 240, onComplete: () => trail.destroy() })
      },
      onComplete: () => { glow.destroy(); orb.destroy() },
    })
  }

  /** 서큐버스 매혹 키스: 손끝 분홍 섬광 → 두근거리며 살짝 출렁이는 큰 하트 + 작은 하트 잔상 → 착탄 */
  private fireCharm(x0: number, y0: number, x1: number, y1: number, travelMs: number, side: Side) {
    const add = Phaser.BlendModes.ADD
    const flash = this.add.image(x0, y0, 'fx-pinkGlow').setDepth(9_010).setBlendMode(add).setScale(0.3)
    this.tweens.add({ targets: flash, scale: 1.1, alpha: 0, duration: 180, onComplete: () => flash.destroy() })
    for (let i = 0; i < 3; i++) {
      const mini = this.add.image(x0, y0, 'fx-heartMini').setDepth(9_020)
      this.tweens.add({
        targets: mini, x: x0 + dir[side] * Phaser.Math.Between(2, 7), y: y0 - Phaser.Math.Between(3, 9), alpha: 0,
        duration: 320, delay: i * 40, ease: 'Quad.Out', onComplete: () => mini.destroy(),
      })
    }

    const glow = this.add.image(x0, y0, 'fx-pinkGlow').setDepth(8_990).setBlendMode(add).setAlpha(0.8).setScale(0.7)
    const heart = this.add.image(x0, y0, 'fx-charmBig').setDepth(9_000).setScale(0.25)
    // 손을 떠날 때 작게 시작해 금방 제 크기로 부푼다
    this.tweens.add({ targets: heart, scale: 0.5, duration: 120, ease: 'Back.Out' })
    let lastTrail = -Infinity
    const progress = { t: 0 }
    this.tweens.add({
      targets: progress, t: 1, duration: travelMs,
      onUpdate: () => {
        const now = this.time.now
        const x = x0 + (x1 - x0) * progress.t
        // 살짝 위로 휘었다 내려오는 궤적 + 위아래 출렁임
        const y = y0 + (y1 - y0) * progress.t - Math.sin(progress.t * Math.PI) * 6 + Math.sin(now / 60) * 1.2
        heart.setPosition(x, y)
        glow.setPosition(x, y).setScale(0.6 + 0.12 * Math.sin(now / 40))
        // 두근두근: 크기가 살짝 커졌다 작아진다
        if (heart.scale >= 0.45) heart.setScale(0.5 + 0.05 * Math.sin(now / 55))
        if (now - lastTrail < 45) return
        lastTrail = now
        const trail = this.add.image(Math.round(x), Math.round(y) + Phaser.Math.Between(-2, 2), 'fx-heartMini').setDepth(8_980).setAlpha(0.9)
        this.tweens.add({ targets: trail, alpha: 0, y: trail.y - 4, scale: 0.5, duration: 300, onComplete: () => trail.destroy() })
      },
      onComplete: () => { glow.destroy(); heart.destroy() },
    })
  }

  /** 매혹의 고유 착탄 연출. 피격 반응은 showImpact에서 처리한다. */
  private charmBurst(x: number, y: number, splash: number) {
    const add = Phaser.BlendModes.ADD
    const glow = this.add.image(x, y, 'fx-pinkGlow').setDepth(9_150).setBlendMode(add).setScale(0.5)
    this.tweens.add({ targets: glow, scale: 1.8, alpha: 0, duration: 300, onComplete: () => glow.destroy() })
    this.impactRing(x, y, projectileTint.charm, splash * 2 / 17)
    const pop = this.add.image(x, y, 'fx-charmBig').setDepth(9_170).setScale(0.5)
    this.tweens.add({ targets: pop, scale: 0.9, alpha: 0, duration: 220, ease: 'Quad.Out', onComplete: () => pop.destroy() })
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + Math.random() * 0.4
      const dist = Phaser.Math.Between(10, 17)
      const bit = this.add.image(x, y, i % 2 ? 'fx-heartMini' : 'fx-spark').setDepth(9_180)
      if (i % 2 === 0) bit.setBlendMode(add).setTint(0xffa0c8)
      this.tweens.add({
        targets: bit, x: x + Math.cos(angle) * dist, y: y + Math.sin(angle) * dist - 3, alpha: 0,
        duration: Phaser.Math.Between(280, 420), ease: 'Quad.Out', onComplete: () => bit.destroy(),
      })
    }
  }

  /** 마녀 독물약 착탄: 임프급 에메랄드 ADD 발광 폭발 + 이중 링 + 잔류 독웅덩이/기포 */
  private curseBurst(x: number, y: number, splash: number) {
    const add = Phaser.BlendModes.ADD
    const glow = this.add.image(x, y, 'fx-glow').setDepth(9_155).setBlendMode(add).setTint(0x4dff9e).setScale(0.55)
    this.tweens.add({ targets: glow, scale: 2.1, alpha: 0, duration: 300, ease: 'Quad.Out', onComplete: () => glow.destroy() })
    this.impactRing(x, y, 0x9bffcb, Math.max(1.2, splash * 2 / 15))
    this.impactRing(x, y, 0xb381f4, Math.max(0.85, splash * 1.4 / 17))
    const puddle = this.add.ellipse(x, y + 6, Math.max(22, splash * 1.5), 8, 0x3fbf86, 0.58)
      .setStrokeStyle(1, 0x9bffcb, 0.9)
      .setDepth(8_900)
    this.tweens.add({
      targets: puddle,
      scaleX: 1.15,
      alpha: 0,
      delay: 360,
      duration: 540,
      onComplete: () => puddle.destroy(),
    })
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2 + Math.random() * 0.35
      const dist = Phaser.Math.Between(10, Math.max(16, Math.round(splash * 0.85)))
      const bit = this.add.image(x, y, 'fx-spark')
        .setDepth(9_170).setBlendMode(add)
        .setTint(i % 2 ? 0xb8ffda : 0xc48dff).setScale(1.1)
      this.tweens.add({
        targets: bit,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist * 0.65 - 4,
        alpha: 0,
        scale: 0.35,
        duration: Phaser.Math.Between(280, 440),
        ease: 'Quad.Out',
        onComplete: () => bit.destroy(),
      })
    }
  }

  /** 골드 획득 숫자 팝업 (bonus=true: 미믹 킬 관여 강조, false: 기본 전사/처치 소형 표시) */
  private goldNumber(x: number, y: number, amount: number, bonus = false) {
    const text = String(Math.round(amount))
    const w = text.length * 4 + 1
    const sx = Math.round(x + Phaser.Math.Between(-7, 7))
    const sy = Math.round(y + Phaser.Math.Between(-3, 3))
    const box = this.add.container(sx, sy).setDepth(bonus ? 9_520 : 9_480)
    if (bonus) {
      const star = this.add.image(-w / 2 - 2, 0, 'fx-star').setScale(0.85)
      box.add(star)
    }
    ;[...text].forEach((ch, i) => {
      const digit = this.add.image(i * 4 - w / 2 + (bonus ? 3.5 : 2.5), 0, `fx-digit${ch}`)
        .setTint(bonus ? 0xffdf66 : 0xf2ca6b)
      box.add(digit)
    })
    box.setScale(bonus ? 1.15 : 0.85).setAlpha(bonus ? 1 : 0.85)
    this.tweens.add({
      targets: box,
      y: this.reducedMotion ? sy : sy - (bonus ? 18 : 12),
      alpha: 0,
      delay: bonus ? 180 : 100,
      duration: bonus ? 500 : 380,
      ease: 'Quad.Out',
      onComplete: () => box.destroy(),
    })
  }

  /** 데미지 숫자. 치명타는 빨간색으로 더 크게 튀어나오고, 겹치지 않게 주변으로 흩뿌려진다 */
  private damageNumber(x: number, y: number, value: number, crit = false) {
    const text = String(Math.round(value))
    const w = text.length * 4 + 1
    const ox = Phaser.Math.Between(-9, 9)
    const oy = Phaser.Math.Between(-5, 4)
    const sx = Math.round(x + ox)
    const sy = Math.round(y + oy)
    const box = this.add.container(sx, sy).setDepth(crit ? 9_510 : 9_500)
    ;[...text].forEach((ch, i) => {
      const digit = this.add.image(i * 4 - w / 2 + 2.5, 0, `fx-digit${ch}`)
      if (crit) digit.setTint(0xff2e3a)
      box.add(digit)
    })
    const rest = crit ? 1.35 : 1
    if (!this.reducedMotion) {
      box.setScale(crit ? 2.4 : 1.6)
      this.tweens.add({ targets: box, scale: rest, duration: crit ? 160 : 120, ease: 'Back.Out' })
    } else {
      box.setScale(rest)
    }
    const driftX = this.reducedMotion ? 0 : Phaser.Math.Between(-6, 6)
    const riseY = this.reducedMotion ? 0 : Phaser.Math.Between(crit ? 16 : 12, crit ? 24 : 20)
    this.tweens.add({
      targets: box,
      x: sx + driftX,
      y: sy - riseY,
      alpha: 0,
      delay: 160,
      duration: 440,
      ease: 'Quad.Out',
      onComplete: () => box.destroy(),
    })
  }

  private orbBurst(x: number, y: number) {
    const add = Phaser.BlendModes.ADD
    const glow = this.add.image(x, y, 'fx-glow').setDepth(9_150).setBlendMode(add).setScale(0.6)
    this.tweens.add({ targets: glow, scale: 1.7, alpha: 0, duration: 280, onComplete: () => glow.destroy() })
    this.impactRing(x, y, projectileTint.orb, 1)
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2 + Math.random() * 0.4
      const dist = Phaser.Math.Between(9, 15)
      const spark = this.add.image(x, y, 'fx-spark').setDepth(9_170).setBlendMode(add)
      this.tweens.add({
        targets: spark, x: x + Math.cos(angle) * dist, y: y + Math.sin(angle) * dist, alpha: 0,
        duration: Phaser.Math.Between(260, 380), ease: 'Quad.Out', onComplete: () => spark.destroy(),
      })
    }
  }

  /** 상태(공격 직후 / 공격 직전 / 이동 / 대기)에 맞는 프레임 */
  private frameFor(unit: Unit, anims: SheetAnims, stunned: boolean) {
    const elapsed = this.battle.elapsedMs
    const step = anims.frameMs
    const attackStep = anims.attackMs ?? step
    const sinceAttack = elapsed - unit.attackAt
    if (sinceAttack < anims.strike.length * attackStep) return anims.strike[Math.floor(sinceAttack / attackStep)]
    const untilAttack = unit.nextAttackAt - elapsed
    const windupMs = anims.windup.length * attackStep
    if (!unit.moving && !stunned && untilAttack > 0 && untilAttack <= windupMs) {
      return anims.windup[anims.windup.length - Math.ceil(untilAttack / attackStep)]
    }
    const loop = unit.moving ? anims.walk : anims.idle
    const loopMs = unit.moving ? anims.walkMs ?? step : step
    return loop[Math.floor(elapsed / loopMs + unit.id * 0.37) % loop.length]
  }

  private puff(x: number, y: number, tint: number) {
    const p = this.add.image(x, y, 'fx-puff').setDepth(9_300).setTint(tint)
    this.tweens.add({
      targets: p, y: y - Phaser.Math.Between(4, 9), x: x + Phaser.Math.Between(-4, 4), alpha: 0, duration: 420,
      onComplete: () => p.destroy(),
    })
  }
}
