import Phaser from 'phaser'
import { initArt } from './art/library.ts'
import { world } from './game/data.ts'
import { BattleScene } from './scenes/battle-scene.ts'
import { TitleScene } from './scenes/title-scene.ts'
import './style.css'

const stage = document.querySelector<HTMLElement>('#stage')!

/** 도트가 고르게 보이도록 가능하면 정수 배율로 키운다. */
function zoomFor() {
  const fit = Math.min(window.innerWidth / world.width, window.innerHeight / world.height)
  return fit >= 2 ? Math.floor(fit) : Math.max(0.5, fit)
}

async function boot() {
  initArt()

  const zoom = zoomFor()
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: world.width,
    height: world.height,
    backgroundColor: '#140a1c',
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.NONE, zoom },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    scene: [TitleScene, BattleScene],
  })

  const fit = () => {
    const z = zoomFor()
    stage.style.width = `${world.width * z}px`
    stage.style.height = `${world.height * z}px`
    stage.style.setProperty('--u', `${z}px`)
    game.scale.setZoom(z)
  }
  fit()
  window.addEventListener('resize', fit)

  // 개발 모드 전용: 콘솔에서 __legion.game 으로 상태를 살펴볼 수 있다.
  if (import.meta.env.DEV) Object.assign(window, { __legion: { game } })
}

boot()
