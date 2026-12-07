// Codex 마녀 게임 시트 조립 (witch-codex-rig.ts 참고). 대기·던지기는 Codex 프레임, 걷기는 리그.
import idleUrl from '../assets/witch-codex-idle.png'
import attackUrl from '../assets/witch-codex-attack.png'
import attackFxUrl from '../assets/witch-codex-attack-fx.png'
import { pixelsToCanvas } from './rig.ts'
import type { Sheet } from './pixel.ts'
import { witchCodexDef, witchCodexRig, W, H, GROUND, SCALE } from './witch-codex-rig.ts'

// ── 게임 시트: [대기 6 (Codex)] [걷기 8 (리그)] [포션 던지기 12 (Codex, 6번째에서 놓음)] ──
const loadStrip = async (url: string) => {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

/** Codex 던지기에서 병을 놓는 프레임 (0부터) */
const RELEASE = 6

export async function buildWitchCodexSheet(): Promise<Sheet> {
  const [idle, attack, fx] = await Promise.all([loadStrip(idleUrl), loadStrip(attackUrl), loadStrip(attackFxUrl)])
  const idleCount = idle.width / W
  const attackCount = attack.width / W
  const walk = witchCodexRig.animation('walk').poses
  const frames = idleCount + walk.length + attackCount
  const canvas = document.createElement('canvas')
  canvas.width = W * frames
  // 바닥(y=92) 아래 빈 줄은 잘라 발이 시트 맨 아래에 오게 한다
  const outH = GROUND + 1
  canvas.height = outH
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(idle, 0, 0)
  walk.forEach((pose, i) => ctx.drawImage(pixelsToCanvas(witchCodexRig.render(pose), W, H, true), (idleCount + i) * W, 0))
  const attackX = (idleCount + walk.length) * W
  ctx.drawImage(attack, attackX, 0)
  ctx.drawImage(fx, attackX, 0)
  // 투사체 출발점: 놓는 프레임에서 병(FX)의 가운데
  const fxCtx = document.createElement('canvas').getContext('2d')!
  fxCtx.canvas.width = W
  fxCtx.canvas.height = H
  fxCtx.drawImage(fx, RELEASE * W, 0, W, H, 0, 0, W, H)
  const data = fxCtx.getImageData(0, 0, W, H).data
  let sx = 0
  let sy = 0
  let n = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 128) { sx += x; sy += y; n++ }
  const [mx, my] = n ? [sx / n, sy / n] : [W * 0.7, H * 0.55]
  const range = (start: number, count: number) => Array.from({ length: count }, (_, i) => start + i)
  return {
    canvas,
    frameW: W,
    frameH: outH,
    frames,
    anims: {
      idle: range(0, idleCount),
      walk: range(idleCount, walk.length),
      windup: range(idleCount + walk.length, RELEASE),
      strike: range(idleCount + walk.length + RELEASE, attackCount - RELEASE),
      frameMs: 110,
      walkMs: witchCodexDef.animations[1].frameMs,
    },
    muzzle: [(mx - W / 2) * SCALE, (my - outH) * SCALE],
    scale: SCALE,
  }
}
