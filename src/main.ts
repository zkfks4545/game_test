import Phaser from 'phaser'
import { initArt } from './art/library.ts'
import { initSfx } from './audio/sfx.ts'
import { CANVAS_SCALE } from './art/pixel.ts'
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
  initSfx()
  await initArt()

  const zoom = zoomFor()
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    // 캔버스는 게임 좌표의 2배로 그린다. 전투 카메라가 2배 확대해서 좌표·수치는 그대로이고,
    // 고해상도 스프라이트(서큐버스)는 0.5배로 그려 도트 1칸 = 캔버스 1픽셀로 보인다.
    width: world.width * CANVAS_SCALE,
    height: world.height * CANVAS_SCALE,
    backgroundColor: '#140a1c',
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.NONE, zoom: zoom / CANVAS_SCALE },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    // 효과음은 audio/sfx.ts가 Web Audio로 직접 낸다. Phaser 사운드는 쓰지 않는다.
    audio: { noAudio: true },
    scene: [TitleScene, BattleScene],
  })

  const fit = () => {
    const z = zoomFor()
    stage.style.width = `${world.width * z}px`
    stage.style.height = `${world.height * z}px`
    stage.style.setProperty('--u', `${z}px`)
    game.scale.setZoom(z / CANVAS_SCALE)
  }
  fit()
  window.addEventListener('resize', fit)

  // 개발 모드 전용: 콘솔에서 __legion.game 으로 상태를 살펴볼 수 있다.
  if (import.meta.env.DEV) Object.assign(window, { __legion: { game } })
}

boot()
