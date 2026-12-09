// 전 유닛 애니메이션 모음 페이지 (units.html).
// 게임과 같은 initArt() 시트를 불러와 전투와 같은 규칙(대기 frameMs, 걷기 walkMs, 공격 준비→타격 attackMs ?? frameMs)으로 재생한다.
import { initArt } from './art/library.ts'
import { CANVAS_SCALE } from './art/pixel.ts'
import type { Sheet } from './art/pixel.ts'
import { unitStats, units } from './game/data.ts'
import type { UnitId } from './game/data.ts'

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

const TIER_LABEL = { basic: '몬스터 기본 유닛', merc: '몬스터 용병', enemy: '인간 유닛' } as const
/** 공격이 끝난 뒤 다시 시작하기 전 대기 시간 (보기 편하게) */
const ATTACK_REST_MS = 600

const params = new URLSearchParams(location.search)
let zoom = Number(params.get('zoom') ?? CANVAS_SCALE)
let checker = params.get('bg') === 'checker'
let speed = Number(params.get('speed') ?? 1)

interface Player {
  canvas: HTMLCanvasElement
  sheet: Sheet
  flip: boolean
  frameAt: (t: number) => number
}
const players: Player[] = []
let lineup: { sheet: Sheet; flip: boolean; id: UnitId }[] = []

function setParam(key: string, value: string | null) {
  const next = new URLSearchParams(location.search)
  if (value === null) next.delete(key)
  else next.set(key, value)
  history.replaceState(null, '', `${location.pathname}?${next}`)
}

function buttons(id: string, options: [string, string][], current: string, onPick: (v: string) => void) {
  const box = $(`#${id}`)
  for (const [value, label] of options) {
    const b = document.createElement('button')
    b.textContent = label
    b.setAttribute('aria-pressed', String(value === current))
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
      onPick(value)
    })
    box.append(b)
  }
}

/** 화면 픽셀 배율: 시트 1칸 → 게임 좌표(sheet.scale) → 보기 배율 (CANVAS_SCALE 배가 전투 화면과 같은 크기) */
const pxPerDot = (sheet: Sheet) => (sheet.scale ?? 1) * zoom

function sizeCanvas(c: HTMLCanvasElement, sheet: Sheet) {
  const k = pxPerDot(sheet)
  c.width = Math.round(sheet.frameW * k)
  c.height = Math.round(sheet.frameH * k)
}

function drawFrame(ctx: CanvasRenderingContext2D, sheet: Sheet, frame: number, x: number, y: number, k: number, flip: boolean) {
  const w = sheet.frameW * k
  const h = sheet.frameH * k
  ctx.save()
  ctx.imageSmoothingEnabled = false
  if (flip) {
    ctx.translate(x + w, y)
    ctx.scale(-1, 1)
    ctx.drawImage(sheet.canvas, frame * sheet.frameW, 0, sheet.frameW, sheet.frameH, 0, 0, w, h)
  } else {
    ctx.drawImage(sheet.canvas, frame * sheet.frameW, 0, sheet.frameW, sheet.frameH, x, y, w, h)
  }
  ctx.restore()
}

const loop = (frames: number[], ms: number) => (t: number) => frames[Math.floor(t / ms) % frames.length]
function attackLoop(sheet: Sheet) {
  const a = sheet.anims
  const step = a.attackMs ?? a.frameMs
  const seq = [...a.windup, ...a.strike]
  const total = seq.length * step + ATTACK_REST_MS
  return (t: number) => {
    const local = t % total
    const i = Math.floor(local / step)
    return i < seq.length ? seq[i] : a.idle[0]
  }
}

function addPlayer(parent: HTMLElement, sheet: Sheet, flip: boolean, frameAt: (t: number) => number, caption: string) {
  const fig = document.createElement('figure')
  const canvas = document.createElement('canvas')
  canvas.className = 'stage'
  fig.append(canvas)
  const cap = document.createElement('figcaption')
  cap.textContent = caption
  fig.append(cap)
  parent.append(fig)
  players.push({ canvas, sheet, flip, frameAt })
}

function addStrip(parent: HTMLElement, sheet: Sheet, flip: boolean) {
  // 시트 전체 (프레임 번호와 구간 표시)
  const fig = document.createElement('figure')
  fig.className = 'strip'
  const canvas = document.createElement('canvas')
  canvas.className = 'stage'
  canvas.dataset.strip = '1'
  fig.append(canvas)
  const cap = document.createElement('figcaption')
  const a = sheet.anims
  cap.textContent = `시트 ${sheet.frames}프레임 — 대기 ${a.idle.join(',')} · 걷기 ${a.walk.join(',')} · 준비 ${a.windup.join(',')} · 타격 ${a.strike.join(',')}`
  fig.append(cap)
  parent.append(fig)
  ;(canvas as HTMLCanvasElement & { sheetInfo?: unknown }).sheetInfo = { sheet, flip }
}

function drawStrips() {
  document.querySelectorAll<HTMLCanvasElement>('canvas[data-strip]').forEach((canvas) => {
    const { sheet, flip } = (canvas as HTMLCanvasElement & { sheetInfo: { sheet: Sheet; flip: boolean } }).sheetInfo
    const k = Math.max(0.5, pxPerDot(sheet) * 0.5)
    const fw = Math.round(sheet.frameW * k)
    canvas.width = fw * sheet.frames
    canvas.height = Math.round(sheet.frameH * k) + 12
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.font = '10px monospace'
    const a = sheet.anims
    for (let i = 0; i < sheet.frames; i++) {
      const color = a.strike.includes(i) ? '#ff7a9a' : a.windup.includes(i) ? '#e8b64c' : a.walk.includes(i) ? '#7ec8ff' : '#9cc45e'
      ctx.fillStyle = color
      ctx.fillRect(i * fw, 0, fw - 1, 2)
      ctx.fillText(String(i), i * fw + 2, 11)
      drawFrame(ctx, sheet, i, i * fw, 12, k, flip)
    }
  })
}

function drawLineup(t: number) {
  const canvas = $<HTMLCanvasElement>('#lineup')
  const gap = 10 * zoom
  const items = lineup.map(({ sheet, flip }) => ({ sheet, flip, k: pxPerDot(sheet) }))
  const width = items.reduce((s, i) => s + i.sheet.frameW * i.k + gap, gap)
  const height = Math.max(...items.map((i) => i.sheet.frameH * i.k)) + 24 * zoom / 2 + 16
  if (canvas.width !== Math.round(width) || canvas.height !== Math.round(height)) {
    canvas.width = Math.round(width)
    canvas.height = Math.round(height)
  }
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  const ground = canvas.height - 16
  ctx.fillStyle = '#3a2448'
  ctx.fillRect(0, ground, canvas.width, 1)
  ctx.font = '11px "Malgun Gothic", sans-serif'
  ctx.textAlign = 'center'
  let x = gap
  items.forEach(({ sheet, flip, k }, n) => {
    const w = sheet.frameW * k
    const h = sheet.frameH * k
    drawFrame(ctx, sheet, loop(sheet.anims.idle, sheet.anims.frameMs)(t), Math.round(x), Math.round(ground - h), k, flip)
    ctx.fillStyle = '#b9a3b8'
    ctx.fillText(unitStats[lineup[n].id].name, x + w / 2, ground + 13)
    x += w + gap
  })
}

let start = performance.now()
function tick(now: number) {
  const t = (now - start) * speed
  for (const p of players) {
    const ctx = p.canvas.getContext('2d')!
    ctx.clearRect(0, 0, p.canvas.width, p.canvas.height)
    drawFrame(ctx, p.sheet, p.frameAt(t), 0, 0, pxPerDot(p.sheet), p.flip)
  }
  drawLineup(t)
  requestAnimationFrame(tick)
}

function relayout() {
  for (const p of players) sizeCanvas(p.canvas, p.sheet)
  document.querySelectorAll('.stage').forEach((el) => el.classList.toggle('checker', checker))
  drawStrips()
}

async function main() {
  const art = await initArt()
  const root = $('#units')
  let lastTier = ''
  lineup = []
  for (const id of Object.keys(units) as UnitId[]) {
    const stats = unitStats[id]
    const sheet = art.units[id]
    if (!sheet) continue
    const flip = stats.side === 'human'
    lineup.push({ sheet, flip, id })
    if (stats.tier !== lastTier) {
      const h = document.createElement('h2')
      h.textContent = TIER_LABEL[stats.tier]
      h.style.margin = '18px 0 0'
      root.append(h)
      lastTier = stats.tier
    }
    const card = document.createElement('section')
    card.className = 'unit'
    const info = document.createElement('div')
    const a = sheet.anims
    const scale = sheet.scale ?? 1
    info.innerHTML = `<h3>${stats.name} <small style="color:#8a7898">${id}</small></h3>
      <div class="meta">${stats.role}<br>
      칸 ${sheet.frameW}×${sheet.frameH} · 배율 ${+scale.toFixed(3)}<br>
      게임 크기 ${Math.round(sheet.frameW * scale)}×${Math.round(sheet.frameH * scale)}px<br>
      대기 ${a.idle.length}F · ${a.frameMs}ms<br>
      걷기 ${a.walk.length}F · ${a.walkMs ?? a.frameMs}ms<br>
      공격 ${a.windup.length}+${a.strike.length}F · ${a.attackMs ?? a.frameMs}ms</div>`
    const anims = document.createElement('div')
    anims.className = 'anims'
    addPlayer(anims, sheet, flip, loop(a.idle, a.frameMs), '대기')
    addPlayer(anims, sheet, flip, loop(a.walk, a.walkMs ?? a.frameMs), '걷기')
    addPlayer(anims, sheet, flip, attackLoop(sheet), '공격 (준비 → 타격)')
    addStrip(anims, sheet, flip)
    card.append(info, anims)
    root.append(card)
  }
  relayout()
  start = performance.now()
  requestAnimationFrame(tick)
}

buttons('zoom', [['1', '게임 좌표 1배'], [String(CANVAS_SCALE), `전투 화면 (${CANVAS_SCALE}배)`], ['3', '3배'], ['4', '4배']], String(zoom), (v) => {
  zoom = Number(v)
  setParam('zoom', v)
  relayout()
})
buttons('bg', [['plain', '단색'], ['checker', '체크']], checker ? 'checker' : 'plain', (v) => {
  checker = v === 'checker'
  setParam('bg', checker ? 'checker' : null)
  relayout()
})
buttons('speed', [['1', '1배'], ['0.5', '0.5배'], ['0.25', '0.25배']], String(speed), (v) => {
  speed = Number(v)
  setParam('speed', v)
})
buttons('witch', [['default', '기본'], ['codex', 'Codex 버전']], params.get('witch') === 'codex' ? 'codex' : 'default', (v) => {
  setParam('witch', v === 'codex' ? 'codex' : null)
  location.reload()
})

main().catch((err) => {
  $('#error').textContent = `불러오기 실패: ${err instanceof Error ? err.stack ?? err.message : String(err)}`
})
