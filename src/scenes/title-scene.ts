import Phaser from 'phaser'
import { getArt, registerTextures } from '../art/library.ts'
import { showScreen } from '../ui/screens.ts'

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('title')
  }

  create() {
    // 전투 시작 시 즉시 진입할 수 있도록 텍스처를 미리 등록한다.
    registerTextures(this.textures)
    this.cameras.main.setBackgroundColor('#140a1c')

    showScreen('title', {
      // 새 전투는 항상 1스테이지부터, 고른 난이도로
      onStart: (difficulty) => this.scene.start('battle', { stage: 0, difficulty }),
      menuButtons: getArt().menuButtons,
    })
  }
}
