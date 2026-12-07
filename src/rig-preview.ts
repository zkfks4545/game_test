// 파츠 리그 미리보기 페이지 (rig.html). 임프·고블린·슬라임을 탭으로 오간다.
import impUrl from './assets/imp-mage-placeholder.png'
import goblinUrl from './assets/goblin-concept-new.png'
import slimeUrl from './assets/slime-concept.webp'
import succubusUrl from './assets/succubus-side-concept.webp'
import vampireUrl from './assets/vampire-concept.png'
import humanWarriorUrl from './assets/human-warrior-idle.png'
import werecatUrl from './assets/werecat-stance-source.png'
import witchCodexUrl from './assets/witch-codex-source.png'
import { succubusRig } from './art/succubus-rig.ts'
import { impRig } from './art/imp-rig.ts'
import { goblinRig } from './art/goblin-rig.ts'
import { slimeRig } from './art/slime-rig.ts'
import { vampireRig } from './art/vampire-rig.ts'
import { humanWarriorRig } from './art/human-warrior-rig.ts'
import { werecatRig } from './art/werecat-rig.ts'
import { witchCodexRig } from './art/witch-codex-rig.ts'
import { pixelsToCanvas } from './art/rig.ts'
import type { Rig } from './art/rig.ts'

const characters = [
  { rig: impRig as Rig<string>, concept: impUrl },
  { rig: goblinRig as Rig<string>, concept: goblinUrl },
  { rig: slimeRig as Rig<string>, concept: slimeUrl },
  { rig: succubusRig as Rig<string>, concept: succubusUrl },
  { rig: vampireRig as Rig<string>, concept: vampireUrl },
  { rig: humanWarriorRig as Rig<string>, concept: humanWarriorUrl },
  { rig: werecatRig as Rig<string>, concept: werecatUrl },
  { rig: witchCodexRig as Rig<string>, concept: witchCodexUrl },
]
const PART_COLORS = ['#7a5cff', '#ff8a3a', '#4fb0e0', '#9cc45e', '#5fdf9a', '#e05a4a', '#f2c14e', '#ff5fd0', '#9af0ff', '#ff5f87', '#c7ff5f', '#ffa86a', '#6ad1ff', '#ff82c4']
const SCALE = 6

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

function blit(target: HTMLCanvasElement, source: HTMLCanvasElement, scale: number) {
  target.width = source.width * scale
  target.height = source.height * scale
  const ctx = target.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, target.width, target.height)
  ctx.drawImage(source, 0, 0, target.width, target.height)
}

interface Player {
  frames: HTMLCanvasElement[]
  framesFlip: HTMLCanvasElement[]
  big: HTMLCanvasElement
  game: HTMLCanvasElement
  frameMs: number
  index: number
  elapsed: number
  label: HTMLElement
  name: string
}

let current = 0
let highlight: string | null = null
let players: Player[] = []
let speed = 1
let stepping = false

function drawStatic() {
  const { rig } = characters[current]
  const rest = { parts: {} }
  $<HTMLCanvasElement>('#restored')
  blit($('#restored'), pixelsToCanvas(rig.render(rest), rig.frameW, rig.frameH), SCALE)
  $('#restored-cap').textContent = `복원한 도트 ${rig.w}×${rig.h}`
  const map = pixelsToCanvas(rig.render(rest, highlight), rig.frameW, rig.frameH)
  const ctx = map.getContext('2d')!
  for (let y = 0; y < rig.h; y++) {
    for (let x = 0; x < rig.w; x++) {
      const owner = rig.owner[y * rig.w + x]
      if (!owner || (highlight && owner !== highlight)) continue
      ctx.fillStyle = `${PART_COLORS[rig.def.order.indexOf(owner)]}88`
      ctx.fillRect(x + rig.def.pad.left, y + rig.def.pad.top, 1, 1)
    }
  }
  blit($('#partmap'), map, SCALE)
}

function buildLegend() {
  const { rig } = characters[current]
  const legend = $('#legend')
  legend.replaceChildren()
  rig.def.order.forEach((name, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.innerHTML = `<i style="background:${PART_COLORS[i]}"></i>${rig.def.labels[name]}`
    button.setAttribute('aria-pressed', 'false')
    button.onclick = () => {
      highlight = highlight === name ? null : name
      for (const b of Array.from(legend.querySelectorAll('button'))) b.setAttribute('aria-pressed', String(b === button && highlight === name))
      drawStatic()
    }
    legend.append(button)
  })
}

function buildAnimations() {
  const { rig } = characters[current]
  const animsBox = $('#anims')
  const sheetsBox = $('#sheets')
  animsBox.replaceChildren()
  sheetsBox.replaceChildren()
  players = []
  for (const anim of rig.def.animations) {
    const pixels = anim.poses.map((pose) => rig.render(pose))
    const frames = pixels.map((p) => pixelsToCanvas(p, rig.frameW, rig.frameH))
    const framesFlip = pixels.map((p) => pixelsToCanvas(p, rig.frameW, rig.frameH, true))

    const figure = document.createElement('figure')
    const big = document.createElement('canvas')
    const game = document.createElement('canvas')
    const label = document.createElement('figcaption')
    const wrap = document.createElement('div')
    wrap.className = 'stage checker'
    wrap.style.cssText = 'display:flex;gap:16px;align-items:flex-end'
    wrap.append(big, game)
    figure.append(wrap, label)
    animsBox.append(figure)
    players.push({
      frames, framesFlip, big, game, frameMs: anim.frameMs, index: 0, elapsed: 0, label,
      name: `${anim.label} (${anim.poses.length}프레임, ${anim.frameMs}ms) · 왼쪽 6배 / 오른쪽 게임 크기 2배·오른쪽 보기`,
    })

    const sheet = document.createElement('canvas')
    sheet.width = rig.frameW * frames.length
    sheet.height = rig.frameH
    const sctx = sheet.getContext('2d')!
    framesFlip.forEach((f, i) => sctx.drawImage(f, i * rig.frameW, 0))
    const sheetFig = document.createElement('figure')
    const sheetWrap = document.createElement('div')
    sheetWrap.className = 'stage checker'
    const sheetBig = document.createElement('canvas')
    blit(sheetBig, sheet, 3)
    sheetWrap.append(sheetBig)
    const cap = document.createElement('figcaption')
    cap.textContent = `${anim.label} 시트 ${rig.frameW}×${rig.frameH} × ${frames.length} (3배)`
    sheetFig.append(sheetWrap, cap)
    sheetsBox.append(sheetFig)
  }
  players.forEach(draw)
}

function select(index: number) {
  current = index
  highlight = null
  $<HTMLImageElement>('#concept').src = characters[index].concept
  for (const [i, b] of Array.from($('#tabs').querySelectorAll('button')).entries()) b.setAttribute('aria-pressed', String(i === index))
  buildLegend()
  drawStatic()
  buildAnimations()
  history.replaceState(null, '', `#${characters[index].rig.def.name}`)
}

characters.forEach(({ rig }, i) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = rig.def.label
  button.onclick = () => select(i)
  $('#tabs').append(button)
})

$<HTMLButtonElement>('#slow').onclick = (event) => {
  speed = speed === 1 ? 0.35 : 1
  ;(event.currentTarget as HTMLButtonElement).textContent = `속도: ${speed === 1 ? '보통' : '느리게'}`
}
$<HTMLButtonElement>('#step').onclick = (event) => {
  stepping = !stepping
  ;(event.currentTarget as HTMLButtonElement).textContent = `한 프레임씩: ${stepping ? '켜짐 (클릭으로 진행)' : '꺼짐'}`
}
$('#anims').addEventListener('click', () => {
  if (!stepping) return
  for (const p of players) { p.index = (p.index + 1) % p.frames.length; draw(p) }
})

function draw(p: Player) {
  blit(p.big, p.frames[p.index], SCALE)
  blit(p.game, p.framesFlip[p.index], 2)
  p.label.textContent = `${p.name} · 프레임 ${p.index + 1}/${p.frames.length}`
}

let last = performance.now()
function tick(now: number) {
  const dt = (now - last) * speed
  last = now
  for (const p of players) {
    if (!stepping) {
      p.elapsed += dt
      while (p.elapsed >= p.frameMs) { p.elapsed -= p.frameMs; p.index = (p.index + 1) % p.frames.length }
    }
    draw(p)
  }
  requestAnimationFrame(tick)
}

const initial = Math.max(0, characters.findIndex(({ rig }) => `#${rig.def.name}` === location.hash))
select(initial)
requestAnimationFrame(tick)
