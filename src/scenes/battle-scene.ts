import Phaser from 'phaser'
import { getArt, unitKey } from '../art/library.ts'
import { BASE_DRAW_SCALE } from '../art/bases.ts'
import { CANVAS_SCALE } from '../art/pixel.ts'
import type { SheetAnims } from '../art/pixel.ts'
import { Battle } from '../game/battle.ts'
import { battleCards, spells } from '../game/spell-cards.ts'
import type { BattleEvent, Unit } from '../game/battle.ts'
import { defaultDifficulty, difficulties, stages, unitStats, world } from '../game/data.ts'
import type { DifficultyId, Projectile, Side, UnitId } from '../game/data.ts'

/** 전투 씬 시작 정보: 몇 번째 스테이지(0부터)를 어떤 난이도로 하는지 */
export interface BattleStart {
  stage: number
  difficulty: DifficultyId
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
  private reducedMotion = false
  private aim?: { slot: number; x: number }
  private stageIndex = 0
  private difficultyId: DifficultyId = defaultDifficulty

  constructor() {
    super('battle')
  }

  /** 타이틀·결과 화면에서 넘겨받는다. 없으면 1스테이지·기본 난이도 */
  init(data: Partial<BattleStart>) {
    this.stageIndex = Phaser.Math.Clamp(data.stage ?? 0, 0, stages.length - 1)
    this.difficultyId = data.difficulty ?? defaultDifficulty
  }

  create() {
    // 캔버스가 게임 좌표의 2배라서, 왼쪽 위를 기준으로 2배 확대해 게임 좌표 그대로 그린다
    this.cameras.main.setOrigin(0, 0).setZoom(CANVAS_SCALE)
    this.battle = new Battle(stages[this.stageIndex], Math.random, this.difficultyId)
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

    this.add.image(0, 0, 'bg-battle').setOrigin(0)
    // 기지 바닥: 가고일 그림자와 본체 사이(비행 높이 13px)의 30%만큼 띄운다
    const groundY = world.groundY + 4
    const baseY = groundY - Math.round(13 * 0.3)
    this.bases = {
      monster: this.add.image(world.baseX.monster + 12, baseY, 'base-monster')
        .setOrigin(1, 1).setScale(BASE_DRAW_SCALE).setDepth(groundY - 40),
      human: this.add.image(world.baseX.human - 12, baseY, 'base-human')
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
    if (card.kind === 'spell' && card.spell !== 'grandAssault') {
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
    const here: BattleStart = { stage: this.stageIndex, difficulty: this.difficultyId }
    this.time.delayedCall(900, () => {
      showResult({
        victory,
        timeText: formatTime(this.battle.elapsedMs),
        mercsHired: this.battle.stats.mercsHired,
        killed: this.battle.stats.killed,
        stageText: `${this.stageIndex + 1}/${stages.length} ${this.battle.stage.name} · ${difficulties[this.difficultyId].name}`,
        nextStageName: hasNext ? stages[this.stageIndex + 1].name : undefined,
        allCleared: victory && !hasNext,
        // 다시 하기는 같은 스테이지를 처음부터, 다음 스테이지는 같은 난이도로 이어서
        onRetry: () => this.scene.restart(here),
        onNext: hasNext ? () => this.scene.restart({ ...here, stage: this.stageIndex + 1 }) : undefined,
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
        const { color, radius } = spells[event.spell]
        const y = this.contactY(null)
        this.impactRing(event.x, y, color, radius === 0 ? 2.3 : radius / 12)
        if (!this.reducedMotion) this.impactBits(event.x, y, color, 'fx-spark')
        break
      }
      case 'spellHit': {
        for (const id of event.victims) {
          const view = this.views.get(id)
          if (!view) continue
          view.hitAt = this.battle.elapsedMs
          this.damageNumber(view.sprite.x, view.sprite.y - view.height + 4, event.damage)
          if (!this.reducedMotion && event.spell === 'arcaneBurst') {
            this.impactRing(view.sprite.x, view.sprite.y - view.height / 2, spells.arcaneBurst.color, 1.25)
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

      if (heavyFlash || elapsed - unit.hitAt < 80) {
        if (this.reducedMotion) sprite.setTint(0xffe1d2)
        else sprite.setTintFill(0xffffff)
      }
      else if (stunned) sprite.setTint(0xffa8d8)
      else sprite.clearTint()

      const top = sprite.y - view.height + 6
      if (unit.health < unit.maxHealth) {
        const w = 16
        const x = Math.round(unit.x) - w / 2
        this.bars.fillStyle(0x1b1020).fillRect(x - 1, top - 1, w + 2, 4)
        this.bars.fillStyle(unit.side === 'monster' ? 0x7be08a : 0xe05a4a)
          .fillRect(x, top, Math.max(1, Math.round(w * unit.health / unit.maxHealth)), 2)
      }
      if (stunned) {
        const t = Math.floor(elapsed / 120) % 3
        this.bars.fillStyle(0xffe36a).fillRect(Math.round(unit.x) - 4 + t * 3, top - 5, 2, 2)
      }
    }
  }

  private fireShot(projectile: Exclude<Projectile, 'melee'>, texture: string, x: number, y: number, toX: number, toY: number, duration: number) {
    const color = projectileTint[projectile]
    const arrow = projectile === 'arrow'
    const angle = Math.atan2(toY - y, toX - x)
    const shot = this.add.image(x, y, texture).setDepth(9_000).setScale(arrow ? 1.4 : 1.15)
    if (arrow) shot.setRotation(angle)
    if (!this.reducedMotion) {
      const flash = this.add.image(x, y, 'fx-spark').setDepth(9_010).setTint(color).setScale(1.25)
      this.tweens.add({ targets: flash, alpha: 0, scale: 0.5, duration: 125, onComplete: () => flash.destroy() })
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
        if (this.reducedMotion || this.time.now - lastTrail < 36) return
        lastTrail = this.time.now
        const trail = this.add.image(Math.round(shot.x), Math.round(shot.y), arrow ? 'fx-px' : potion ? 'fx-spark' : texture)
          .setDepth(8_980).setTint(color).setAlpha(0.7)
        if (arrow) trail.setScale(5, 1).setRotation(angle)
        this.tweens.add({ targets: trail, alpha: 0, duration: arrow ? 115 : 185, onComplete: () => trail.destroy() })
      },
      onComplete: () => shot.destroy(),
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
      this.damageNumber(view.sprite.x, view.sprite.y - view.height + 4, event.damage, event.crit)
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

    const spark = this.add.image(x, y, 'fx-spark').setDepth(9_190).setScale(1.7)
    this.tweens.add({ targets: spark, alpha: 0, duration: 125, onComplete: () => spark.destroy() })
    if (this.reducedMotion) return
    if (projectile !== 'orb' && projectile !== 'charm') {
      const bits = projectile === 'fire' || projectile === 'curse'
        ? `fx-${projectile}`
        : melee && style.heavy ? 'fx-puff' : 'fx-spark'
      this.impactBits(x, y, color, bits)
    }
    const real = performance.now()
    if (real - this.lastHitStopAt >= 220) {
      this.lastHitStopAt = real
      this.hitStopUntil = real + (event.attackerType === 'vampire' ? 55 : 45)
    }
  }

  private drawSpellAreas() {
    const ground = world.groundY
    for (const zone of this.battle.mistZones) {
      const { radius, color } = spells[zone.spell]
      this.bars.fillStyle(color, 0.23).fillEllipse(zone.x, ground - 9, radius * 2, 23)
      this.bars.lineStyle(1, color, 0.75).strokeEllipse(zone.x, ground - 9, radius * 2, 23)
    }
    if (this.battle.elapsedMs < this.battle.assaultUntil) {
      this.bars.fillStyle(spells.grandAssault.color, 0.8).fillRect(world.baseX.monster, ground + 6, 48, 2)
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

  /** 마녀 독물약 착탄: 에메랄드 스플래시 링 + 잔류 독웅덩이/기포 연출 */
  private curseBurst(x: number, y: number, splash: number) {
    this.impactRing(x, y, projectileTint.curse, Math.max(1, splash * 2 / 17))
    const puddle = this.add.ellipse(x, y + 6, Math.max(18, splash * 1.4), 7, 0x3fbf86, 0.48)
      .setStrokeStyle(1, 0x7ef0b0, 0.75)
      .setDepth(8_900)
    this.tweens.add({
      targets: puddle,
      scaleX: 1.12,
      alpha: 0,
      delay: 320,
      duration: 520,
      onComplete: () => puddle.destroy(),
    })
    for (let i = 0; i < 7; i++) {
      const ox = Phaser.Math.Between(-Math.round(splash * 0.55), Math.round(splash * 0.55))
      const oy = Phaser.Math.Between(-2, 6)
      const bubble = this.add.image(x + ox, y + oy, i % 2 ? 'fx-spark' : 'fx-px')
        .setDepth(9_160)
        .setTint(i % 2 ? 0xc9ffe2 : 0x68eba5)
        .setScale(i % 2 ? 0.9 : 2)
      this.tweens.add({
        targets: bubble,
        y: y + oy - Phaser.Math.Between(8, 16),
        alpha: 0,
        delay: i * 45,
        duration: Phaser.Math.Between(300, 480),
        onComplete: () => bubble.destroy(),
      })
    }
  }

  /** 데미지 숫자. 치명타는 빨간색으로 더 크게 튀어나온다 */
  private damageNumber(x: number, y: number, value: number, crit = false) {
    const text = String(Math.round(value))
    const w = text.length * 4 + 1
    const box = this.add.container(Math.round(x), Math.round(y)).setDepth(crit ? 9_510 : 9_500)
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
    this.tweens.add({
      targets: box, y: this.reducedMotion ? box.y : y - 12, alpha: 0, delay: 180, duration: 420, ease: 'Quad.Out',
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
