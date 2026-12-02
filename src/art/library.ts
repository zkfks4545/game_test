// 게임 시작 시 한 번 모든 도트 리소스를 만들고 Phaser 텍스처로 등록한다.
import type * as Phaser from 'phaser'
import { makeCanvas, sheetFrom } from './pixel.ts'
import type { Sheet } from './pixel.ts'
import {
  buildUnitSheets, drawEffects, drawHumanBase, drawMonsterBase,
  paintBattleBackground, paintTitleBackground,
} from './sprites.ts'
import { units, world } from '../game/data.ts'
import type { UnitId } from '../game/data.ts'

export interface Art {
  units: Record<UnitId, Sheet>
  /** HTML 버튼용 상반신 초상 */
  portraits: Record<UnitId, string>
  canvases: Record<string, HTMLCanvasElement>
}

let art: Art | undefined

export function getArt() {
  if (!art) throw new Error('art not initialised')
  return art
}

export const unitKey = (id: UnitId) => `unit-${id}`

/** 프레임 가운데 위쪽(얼굴·상반신)을 28x28로 잘라낸다. */
function portrait(sheet: Sheet, size = 28) {
  const { canvas, ctx } = makeCanvas(size, size)
  const sx = Math.round((sheet.frameW - size) / 2)
  const sy = Math.max(0, sheet.frameH - size - 14)
  ctx.drawImage(sheet.canvas, sx, sy, size, size, 0, 0, size, size)
  return canvas.toDataURL()
}

export function initArt(): Art {
  const unitSheets = buildUnitSheets()
  const portraits = {} as Record<UnitId, string>
  for (const id of Object.keys(units) as UnitId[]) portraits[id] = portrait(unitSheets[id])

  const canvases: Record<string, HTMLCanvasElement> = {
    'bg-battle': paintBattleBackground(world.width, world.height, world.groundY),
    'bg-title': paintTitleBackground(world.width, world.height),
    'base-monster': sheetFrom([drawMonsterBase()]).canvas,
    'base-human': sheetFrom([drawHumanBase()]).canvas,
  }
  for (const [name, pix] of Object.entries(drawEffects())) canvases[`fx-${name}`] = sheetFrom([pix]).canvas
  art = { units: unitSheets, portraits, canvases }
  return art
}

export function registerTextures(textures: Phaser.Textures.TextureManager) {
  const { units: sheets, canvases } = getArt()
  for (const [key, canvas] of Object.entries(canvases)) {
    if (!textures.exists(key)) textures.addCanvas(key, canvas)
  }
  for (const [id, sheet] of Object.entries(sheets) as [UnitId, Sheet][]) {
    const key = unitKey(id)
    if (textures.exists(key)) continue
    const texture = textures.addCanvas(key, sheet.canvas)!
    for (let i = 0; i < sheet.frames; i++) texture.add(i, 0, i * sheet.frameW, 0, sheet.frameW, sheet.frameH)
  }
}
