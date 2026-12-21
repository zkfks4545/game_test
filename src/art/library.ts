// 게임 시작 시 한 번 모든 도트 리소스를 만들고 Phaser 텍스처로 등록한다.
import type * as Phaser from 'phaser'
import { makeCanvas, sheetFrom } from './pixel.ts'
import type { Sheet } from './pixel.ts'
import gargoyleCardUrl from '../assets/gargoyle-card.png'
import {
  buildUnitSheets, drawEffects,
} from './sprites.ts'
import { loadBases } from './bases.ts'
import { buildGargoyleRigSheet, gargoyleRigA } from './gargoyle-rig.ts'
import { vampireRig } from './vampire-rig.ts'
import { witchRig } from './witch-rig.ts'
import { buildWitchCodexSheet } from './witch-codex-sheet.ts'
import { shieldbearerRig } from './shieldbearer-rig.ts'
import { archerRig } from './archer-rig.ts'
import { clericRig } from './cleric-rig.ts'
import { buildDemonQueenSheet, buildMimicSheet } from './frame-sheets.ts'
import { buildMenuButtonUrls } from './title-art.ts'
import { units } from '../game/data.ts'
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

// 확대 시 얇은 눈매와 옷 주름이 묻히지 않게 불투명한 도트 사이의 명암만 보강한다.
// 시트 생성 때 한 번만 처리하고 투명 경계와 인접 프레임은 섞지 않는다.
function sharpenBattleSheet({ canvas, frameW }: Sheet) {
  const ctx = canvas.getContext('2d')!
  const { width, height } = canvas
  const image = ctx.getImageData(0, 0, width, height)
  const pixels = image.data
  const light = new Uint8Array(width * height)
  for (let i = 0; i < light.length; i++) {
    const p = i * 4
    light[i] = (pixels[p] + 2 * pixels[p + 1] + pixels[p + 2]) >> 2
  }
  for (let y = 1; y < height - 1; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      const p = i * 4
      if (pixels[p + 3] !== 255 || x % frameW === 0 || x % frameW === frameW - 1) continue
      if (pixels[p - 1] !== 255 || pixels[p + 7] !== 255 ||
          pixels[p - width * 4 + 3] !== 255 || pixels[p + width * 4 + 3] !== 255) continue
      const mean = (light[i - 1] + light[i + 1] + light[i - width] + light[i + width]) / 4
      const boost = Math.max(-18, Math.min(18, (light[i] - mean) * 0.45))
      for (let c = 0; c < 3; c++) pixels[p + c] += boost
    }
  }
  ctx.putImageData(image, 0, 0)
}

export async function initArt(): Promise<Art> {
  const bases = await loadBases()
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
  unitSheets.gargoyle = buildGargoyleRigSheet(gargoyleRigA)
  const portraits = {} as Record<UnitId, string>
  for (const id of Object.keys(units) as UnitId[]) portraits[id] = id === 'gargoyle' ? gargoyleCardUrl : portrait(unitSheets[id], id === 'witch' && witchCodex ? [31, 25, 36] : mercPortraitCrops[id])

  // 카드 초상은 원래 팔레트를 유지한다.
  for (const id of ['demonQueen', 'vampire', 'succubus', 'gargoyle', 'swordsman'] as const) {
    sharpenBattleSheet(unitSheets[id])
  }
  if (!witchCodex) sharpenBattleSheet(unitSheets.witch)

  const canvases: Record<string, HTMLCanvasElement> = {
    ...bases,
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
