import monsterUrl from '../assets/base-monster.png'
import humanUrl from '../assets/base-human.png'
import { makeCanvas } from './pixel.ts'

// 218×426 at the same pixel density as the demon queen: 109×213 world units.
export const BASE_DRAW_SCALE = 0.5
export const BASE_GATE_INSET = 48

async function loadBase(url: string) {
  const image = new Image()
  image.src = url
  await image.decode()
  const { canvas, ctx } = makeCanvas(image.naturalWidth, image.naturalHeight)
  ctx.drawImage(image, 0, 0)
  return canvas
}

export async function loadBases() {
  const [monster, human] = await Promise.all([loadBase(monsterUrl), loadBase(humanUrl)])
  return { 'base-monster': monster, 'base-human': human }
}
