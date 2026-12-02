import Phaser from 'phaser'
import { getArt, unitKey } from '../art/library.ts'
import type { SheetAnims } from '../art/pixel.ts'
import { Battle } from '../game/battle.ts'
import type { BattleEvent, Unit } from '../game/battle.ts'
import { stage1, unitStats, world } from '../game/data.ts'
import type { Projectile, Side } from '../game/data.ts'
import { BattleHud } from '../ui/battle-hud.ts'
import { formatTime, hideResult, showResult, showScreen } from '../ui/screens.ts'

const dir = { monster: 1, human: -1 } as const
const projectileTexture: Partial<Record<Projectile, string>> = {
  orb: 'fx-orb', arrow: 'fx-arrow', fire: 'fx-fire', curse: 'fx-curse', charm: 'fx-charm',
}
const impactTint: Partial<Record<Projectile, number>> = {
  fire: 0xff8a3a, curse: 0x5fe0a0, charm: 0xff7ab0,
}

interface UnitView {
  sprite: Phaser.GameObjects.Sprite
  height: number
  anims: SheetAnims
  /** 피격·반동 연출 (씬 시계 ms) */
  kickX: number
  kickAt: number
  hitAt: number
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
  private lastShakeAt = -Infinity

  constructor() {
    super('battle')
  }

  create() {
    this.battle = new Battle(stage1)
    this.views = new Map()
    this.accumulator = 0
    this.paused = false
    this.ended = false
    this.tweens.timeScale = this.speed
    this.time.timeScale = this.speed

    this.add.image(0, 0, 'bg-battle').setOrigin(0)
    const groundY = world.groundY + 4
    this.bases = {
      monster: this.add.image(world.baseX.monster + 12, groundY, 'base-monster').setOrigin(1, 1).setDepth(groundY - 40),
      human: this.add.image(world.baseX.human - 12, groundY, 'base-human').setOrigin(0, 1).setDepth(groundY - 40),
    }
    this.bars = this.add.graphics().setDepth(10_000)

    showScreen('battle')
    hideResult()
    this.hud = new BattleHud(this.battle, {
      buildLine: (line) => { if (!this.paused) this.battle.buildLine(line) },
      playCard: (slot) => { if (!this.paused) this.battle.playCard(slot) },
      togglePause: () => this.setPaused(!this.paused),
      toggleSpeed: () => this.setSpeed(this.speed === 1 ? 2 : 1),
    })
    this.events.once('shutdown', () => this.views.clear())
  }

  private setPaused(paused: boolean) {
    if (this.ended) return
    this.paused = paused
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
    this.hud.update(this.battle, this.paused, this.speed)

    if (this.battle.status !== 'fighting' && !this.ended) this.finish()
  }

  private finish() {
    this.ended = true
    const victory = this.battle.status === 'victory'
    const fallen = this.bases[victory ? 'human' : 'monster']
    this.tweens.add({ targets: fallen, alpha: 0.35, y: fallen.y + 6, duration: 700 })
    for (let i = 0; i < 14; i++) this.puff(fallen.x + (victory ? 1 : -1) * Phaser.Math.Between(4, 60), fallen.y - Phaser.Math.Between(0, 80), 0xe8dcef)
    this.time.delayedCall(900, () => {
      showResult({
        victory,
        timeText: formatTime(this.battle.elapsedMs),
        mercsHired: this.battle.stats.mercsHired,
        killed: this.battle.stats.killed,
        onRetry: () => this.scene.restart(),
        onTitle: () => this.scene.start('title'),
      })
    })
  }

  private feetY(unit: Unit) {
    return world.groundY - unit.lane
  }

  private handle(event: BattleEvent) {
    switch (event.kind) {
      case 'spawn': {
        const view = this.ensureView(event.unit)
        view.sprite.setScale(1, 0.6)
        this.tweens.add({ targets: view.sprite, scaleY: 1, duration: 160, ease: 'Back.Out' })
        this.puff(event.unit.x, this.feetY(event.unit), 0xd8c8e0)
        break
      }
      case 'attack': {
        const texture = projectileTexture[event.projectile]
        if (!texture) break
        const a = event.attacker
        const muzzle = getArt().units[a.type].muzzle ?? [10, -22]
        const y = this.feetY(a) + muzzle[1]
        const target = event.attacker.side === 'monster' ? 'human' : 'monster'
        const toY = Math.abs(event.toX - this.bases[target].x) < 2 ? world.groundY - 30 : world.groundY - 16
        if (event.projectile === 'orb') {
          const shooter = this.views.get(a.id)
          if (shooter) { shooter.kickX = -dir[a.side] * 2; shooter.kickAt = this.time.now }
          this.fireOrb(a.x + dir[a.side] * muzzle[0], y, event.toX, toY, event.travelMs)
          break
        }
        const shot = this.add.image(a.x + dir[a.side] * muzzle[0], y, texture).setDepth(9_000).setFlipX(a.side === 'human')
        this.tweens.add({
          targets: shot, x: event.toX, y: toY, duration: event.travelMs,
          onComplete: () => shot.destroy(),
        })
        break
      }
      case 'impact': {
        const y = world.groundY - 14
        if (event.splash > 0) {
          const ring = this.add.image(event.x, y, 'fx-ring').setDepth(9_100).setTint(impactTint[event.projectile] ?? 0xffffff)
          ring.setScale(0.3)
          this.tweens.add({
            targets: ring, scale: event.splash * 2 / 17, alpha: 0, duration: 320,
            onComplete: () => ring.destroy(),
          })
        } else if (event.projectile === 'melee') {
          const slash = this.add.image(event.x - dir[event.side] * 2, y - 4, 'fx-slash')
            .setDepth(9_100).setFlipX(event.side === 'human')
          this.tweens.add({ targets: slash, alpha: 0, duration: 160, onComplete: () => slash.destroy() })
        }
        if (event.projectile === 'orb') this.orbImpact(event)
        if (event.projectile === 'charm') {
          for (let i = 0; i < 2; i++) {
            const heart = this.add.image(event.x + i * 6 - 3, y - 10, 'fx-charm').setDepth(9_200)
            this.tweens.add({ targets: heart, y: heart.y - 12, alpha: 0, duration: 600, delay: i * 90, onComplete: () => heart.destroy() })
          }
        }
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
      case 'baseHit': {
        const base = this.bases[event.side]
        if (this.tweens.isTweening(base)) break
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
      view = { sprite, height: sheet.frameH, anims: sheet.anims, kickX: 0, kickAt: -Infinity, hitAt: -Infinity }
      this.views.set(unit.id, view)
    }
    return view
  }

  private syncUnits() {
    const elapsed = this.battle.elapsedMs
    this.bars.clear()
    for (const unit of this.battle.units) {
      const view = this.ensureView(unit)
      const { sprite } = view
      const y = this.feetY(unit)
      // 피격·반동: 밀렸다가 돌아온다
      const now = this.time.now
      const kickT = (now - view.kickAt) / 140
      const kick = kickT < 1 ? Math.round(view.kickX * (1 - kickT * kickT)) : 0
      sprite.setPosition(Math.round(unit.x) + kick, y).setDepth(y)

      const stunned = unit.stunUntil > elapsed
      sprite.setFrame(this.frameFor(unit, view.anims, stunned))

      // 강한 피격: 납작하게 찌그러졌다가 튀어 돌아온다
      const hitT = (now - view.hitAt) / 160
      const heavyFlash = now - view.hitAt < 90
      if (hitT < 1) {
        const s = 1 - hitT
        sprite.setScale(1 + 0.2 * s, 1 - 0.16 * s)
      } else if (view.hitAt > -Infinity) {
        sprite.setScale(1)
        view.hitAt = -Infinity
      }

      if (heavyFlash || elapsed - unit.hitAt < 80) sprite.setTintFill(0xffffff)
      else if (stunned) sprite.setTint(0xffa8d8)
      else sprite.clearTint()

      const stats = unitStats[unit.type]
      const top = y - view.height + 6
      if (unit.health < stats.maxHealth) {
        const w = 16
        const x = Math.round(unit.x) - w / 2
        this.bars.fillStyle(0x1b1020).fillRect(x - 1, top - 1, w + 2, 4)
        this.bars.fillStyle(unit.side === 'monster' ? 0x7be08a : 0xe05a4a)
          .fillRect(x, top, Math.max(1, Math.round(w * unit.health / stats.maxHealth)), 2)
      }
      if (stunned) {
        const t = Math.floor(elapsed / 120) % 3
        this.bars.fillStyle(0xffe36a).fillRect(Math.round(unit.x) - 4 + t * 3, top - 5, 2, 2)
      }
    }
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

  /** 마력탄 착탄 손맛: 폭발 + 피격 유닛 밀림·찌그러짐 + 데미지 숫자 + 히트스톱 + 화면 흔들림 */
  private orbImpact(event: Extract<BattleEvent, { kind: 'impact' }>) {
    const now = this.time.now
    let y = world.groundY - 16
    for (const id of event.victims) {
      const view = this.views.get(id)
      if (!view) continue
      view.kickX = dir[event.side] * 3
      view.kickAt = now
      view.hitAt = now
      y = view.sprite.y - view.height * 0.45
      this.damageNumber(view.sprite.x, view.sprite.y - view.height + 4, event.damage)
    }
    if (event.hitBase) this.damageNumber(event.x, world.groundY - 60, event.damage)
    this.orbBurst(event.x, y)

    // 히트스톱과 흔들림은 너무 잦으면 끊겨 보이므로 간격을 둔다.
    const real = performance.now()
    if (real - this.lastShakeAt > 220) {
      this.lastShakeAt = real
      this.hitStopUntil = real + 45
      this.cameras.main.shake(90, 0.0035)
    }
  }

  private damageNumber(x: number, y: number, value: number) {
    const text = String(Math.round(value))
    const w = text.length * 4 + 1
    const box = this.add.container(Math.round(x), Math.round(y)).setDepth(9_500)
    ;[...text].forEach((ch, i) => box.add(this.add.image(i * 4 - w / 2 + 2.5, 0, `fx-digit${ch}`)))
    box.setScale(1.6)
    this.tweens.add({ targets: box, scale: 1, duration: 120, ease: 'Back.Out' })
    this.tweens.add({
      targets: box, y: y - 12, alpha: 0, delay: 180, duration: 420, ease: 'Quad.Out',
      onComplete: () => box.destroy(),
    })
  }

  private orbBurst(x: number, y: number) {
    const add = Phaser.BlendModes.ADD
    const glow = this.add.image(x, y, 'fx-glow').setDepth(9_150).setBlendMode(add).setScale(0.6)
    this.tweens.add({ targets: glow, scale: 1.7, alpha: 0, duration: 280, onComplete: () => glow.destroy() })
    const ring = this.add.image(x, y, 'fx-ring').setDepth(9_160).setTint(0xe0a0ff).setScale(0.3)
    this.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 260, onComplete: () => ring.destroy() })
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
    const sinceAttack = elapsed - unit.attackAt
    if (sinceAttack < anims.strike.length * step) return anims.strike[Math.floor(sinceAttack / step)]
    const untilAttack = unit.nextAttackAt - elapsed
    const windupMs = anims.windup.length * step
    if (!unit.moving && !stunned && untilAttack > 0 && untilAttack <= windupMs) {
      return anims.windup[anims.windup.length - Math.ceil(untilAttack / step)]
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
