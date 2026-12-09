// 게임 시작 시 한 번 모든 도트 리소스를 만들고 Phaser 텍스처로 등록한다.
import type * as Phaser from 'phaser'
import { makeCanvas, sheetFrom } from './pixel.ts'
import type { Sheet } from './pixel.ts'
import gargoyleCardUrl from '../assets/gargoyle-card.png'
import gargoyleFlightUrl from '../assets/gargoyle-flight.png'
import {
  buildUnitSheets, drawEffects,
  paintBattleBackground,
} from './sprites.ts'
import { drawHumanBaseArt, drawMonsterBaseArt } from './bases.ts'
import { buildGargoyleSheet } from './gargoyle-rig.ts'
import { vampireRig } from './vampire-rig.ts'
import { witchRig } from './witch-rig.ts'
import { buildWitchCodexSheet } from './witch-codex-sheet.ts'
import { shieldbearerRig } from './shieldbearer-rig.ts'
import { archerRig } from './archer-rig.ts'
import { clericRig } from './cleric-rig.ts'
import { buildDemonQueenSheet, buildMimicSheet } from './frame-sheets.ts'
import { buildMenuButtonUrls } from './title-art.ts'
import { units, world } from '../game/data.ts'
import type { UnitId } from '../game/data.ts'

export interface Art {
  units: Record<UnitId, Sheet>
  /** HTML 버튼용 상반신 초상 */
  portraits: Record<UnitId, string>
  canvases: Record<string, HTMLCanvasElement>
  menuButtons: { primary: string; primaryHover: string; secondary: string }
}

let art: Art | undefined

export function getArt() {
  if (!art) throw new Error('art not initialised')
  return art
}

export const unitKey = (id: UnitId) => `unit-${id}`

/** 프레임 가운데 위쪽(얼굴·상반신)을 28x28로 잘라낸다. */
function portrait(sheet: Sheet, crop?: [x: number, y: number, size: number]) {
  // 고해상도 시트(scale 0.5)는 같은 영역을 2배 촘촘한 도트로 잘라 디테일을 살린다
  const size = crop?.[2] ?? Math.round(28 / (sheet.scale ?? 1))
  const { canvas, ctx } = makeCanvas(size, size)
  const sx = crop?.[0] ?? Math.round((sheet.frameW - size) / 2)
  // 큰 용병(서큐버스 등)은 아래에서 재면 몸통이 잡히니 위쪽 얼굴 높이에서 자른다
  const sy = crop?.[1] ?? (sheet.frameH > 60 ? Math.round(sheet.frameH * 0.22) : Math.max(0, sheet.frameH - size - 14))
  ctx.drawImage(sheet.canvas, sx, sy, size, size, 0, 0, size, size)
  return canvas.toDataURL()
}

const mercPortraitCrops: Partial<Record<UnitId, [x: number, y: number, size: number]>> = {
  vampire: [80, 15, 42],
  witch: [36, 19, 44],
  succubus: [41, 32, 44],
  shieldbearer: [38, 12, 38],
  archer: [38, 13, 43], // 2026-12-07 재복원 격자(64x107)로 환산 (이전 [33, 12, 38])
  mage: [24, 14, 38],
  mimic: [17, 6, 32],
  demonQueen: [52, 6, 50],
}

export async function initArt(): Promise<Art> {
  const flight = new Image()
  flight.src = gargoyleFlightUrl
  await flight.decode()
  const unitSheets = buildUnitSheets()
  unitSheets.vampire = vampireRig.buildSheet()
  unitSheets.witch = witchRig.buildSheet()
  // Codex 마녀(대기·던지기는 Codex 프레임, 걷기는 리그)는 별도 버전. 주소에 ?witch=codex 를 붙였을 때만 쓴다
  const witchCodex = typeof location !== 'undefined' && new URLSearchParams(location.search).get('witch') === 'codex'
  if (witchCodex) unitSheets.witch = await buildWitchCodexSheet()
  unitSheets.shieldbearer = shieldbearerRig.buildSheet()
  unitSheets.archer = archerRig.buildSheet()
  unitSheets.mage = clericRig.buildSheet()
  unitSheets.mimic = await buildMimicSheet()
  unitSheets.demonQueen = await buildDemonQueenSheet()
  unitSheets.gargoyle = buildGargoyleSheet(flight)
  const portraits = {} as Record<UnitId, string>
  for (const id of Object.keys(units) as UnitId[]) portraits[id] = id === 'gargoyle' ? gargoyleCardUrl : portrait(unitSheets[id], id === 'witch' && witchCodex ? [31, 25, 36] : mercPortraitCrops[id])

  const canvases: Record<string, HTMLCanvasElement> = {
    'bg-battle': paintBattleBackground(world.width, world.height, world.groundY),
    'base-monster': sheetFrom([drawMonsterBaseArt()]).canvas,
    'base-human': sheetFrom([drawHumanBaseArt()]).canvas,
  }
  for (const [name, pix] of Object.entries(drawEffects())) canvases[`fx-${name}`] = sheetFrom([pix]).canvas
  const menuButtons = buildMenuButtonUrls()
  art = { units: unitSheets, portraits, canvases, menuButtons }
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
