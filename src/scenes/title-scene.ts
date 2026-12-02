import Phaser from 'phaser'
import { getArt, registerTextures, unitKey } from '../art/library.ts'
import type { UnitId } from '../game/data.ts'
import { showScreen } from '../ui/screens.ts'

// 언덕 위 몬스터 군단 배치 (x, 발 y, 2배 확대)
const crowd: [UnitId, number, number][] = [
  ['succubus', 70, 150],
  ['witch', 132, 176],
  ['werecat', 44, 214],
  ['imp', 112, 238],
  ['dragonewt', 190, 262],
  ['goblin', 52, 318],
  ['slime', 140, 330],
  ['harpy', 226, 330],
]

export class TitleScene extends Phaser.Scene {
  private actors: { sprite: Phaser.GameObjects.Sprite; phase: number; frames: number[]; frameMs: number }[] = []

  constructor() {
    super('title')
  }

  create() {
    registerTextures(this.textures)
    this.actors = []
    this.add.image(0, 0, 'bg-title').setOrigin(0)

    // 멀리서 진군하는 인간 병력
    for (let i = 0; i < 6; i++) {
      const type: UnitId = i % 3 === 0 ? 'shieldbearer' : i % 3 === 1 ? 'swordsman' : 'archer'
      const sprite = this.add.sprite(430 + i * 30, 268 + (i % 2) * 6, unitKey(type), 0)
        .setOrigin(0.5, 1).setFlipX(true).setTint(0x8a6a8e)
      this.actors.push({ sprite, phase: i * 0.7, frames: [0, 1], frameMs: 420 })
    }

    for (const [type, x, y] of crowd) {
      const sprite = this.add.sprite(x, y, unitKey(type), 0).setOrigin(0.5, 1).setScale(2)
      const { anims } = getArt().units[type]
      const frames = anims.idle.length > 1 ? anims.idle : anims.walk
      this.actors.push({ sprite, phase: x * 0.05, frames, frameMs: anims.idle.length > 1 ? anims.frameMs * 1.3 : 420 })
    }

    showScreen('title', {
      onStart: () => this.scene.start('battle'),
    })
  }

  update(time: number) {
    for (const { sprite, phase, frames, frameMs } of this.actors) {
      sprite.setFrame(frames[Math.floor(time / frameMs + phase) % frames.length])
    }
  }
}
