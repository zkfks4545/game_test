// 전투 화면 HTML UI: 기지 체력, 시간, 자원, 생산라인, 용병 손패
import { getArt } from '../art/library.ts'
import { economy, productionLines, stages, unitStats } from '../game/data.ts'
import { battleCards, spells } from '../game/spell-cards.ts'
import { cardDetail, cardFace, cardName, installCardArt, layoutFan } from './hand-cards.ts'
import type { Battle } from '../game/battle.ts'
import type { Side } from '../game/data.ts'
import { formatTime, setKeyHandler } from './screens.ts'

const root = document.querySelector<HTMLElement>('#battle-ui')!
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!

const lineKeys = ['1', '2', '3', '4']
const cardKeys = ['Q', 'W', 'E']

export interface HudHandlers {
  buildLine: (line: number) => void
  playCard: (slot: number) => void
  aimKey: (key: string) => boolean
  togglePause: () => void
  toggleSpeed: () => void
}

export class BattleHud {
  private readonly lineButtons: HTMLButtonElement[] = []
  private readonly cardButtons: HTMLButtonElement[] = []
  private shownHand: number[] = []
  private hoveredSlot: number | undefined
  private detailKey = ''
  private readonly cache = new Map<string, string>()

  constructor(battle: Battle, handlers: HudHandlers) {
    const { portraits } = getArt()
    const stageNo = stages.indexOf(battle.stage) + 1
    $('#stage-name').textContent = `${stageNo > 0 ? `${stageNo}/${stages.length} ` : ''}${battle.stage.name} · ${battle.stage.difficulty}`
    $('#gold-rate').textContent = `+${economy.goldPerSecond}/초`

    const lineBox = $('#line-slots')
    lineBox.replaceChildren()
    productionLines.forEach((line, i) => {
      const stats = unitStats[line.unit]
      const isDefault = economy.defaultLines.includes(line.unit)
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'slot line'
      // Age of War 처럼 오른쪽 위에 아이콘만 작게 늘어놓는다. 이름·역할·주기는 마우스를 올리면 보인다.
      button.innerHTML = `
        <kbd>${lineKeys[i]}</kbd>
        <img alt="${stats.name}" src="${portraits[line.unit]}">
        <span class="cost">${line.cost}</span>
        <span class="state"></span>
        <span class="progress"><i></i></span>`
      button.title = `${stats.name} 생산라인${isDefault ? ' (기본 가동)' : ''} — ${line.intervalMs / 1000}초마다 1기 생산, 1기당 마력 ${line.cost}`
        + '\n누르면 가동/정지 (무료). 마력이 모자라면 모일 때까지 생산을 기다린다'
      button.onclick = () => handlers.buildLine(i)
      lineBox.append(button)
      this.lineButtons.push(button)
    })

    installCardArt(root)
    const cardBox = $('#hand-cards')
    cardBox.replaceChildren()
    for (let slot = 0; slot < battle.hand.length; slot++) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'hand-slot'
      button.onclick = () => handlers.playCard(slot)
      button.onmouseenter = button.onfocus = () => { this.hoveredSlot = slot }
      button.onmouseleave = button.onblur = () => { if (this.hoveredSlot === slot) this.hoveredSlot = undefined }
      cardBox.append(button)
      this.cardButtons.push(button)
    }
    layoutFan(this.cardButtons)
    this.shownHand = []
    this.hoveredSlot = undefined
    this.detailKey = ''
    $('#card-detail').replaceChildren()

    $<HTMLButtonElement>('#pause').onclick = handlers.togglePause
    $<HTMLButtonElement>('#speed').onclick = handlers.toggleSpeed

    setKeyHandler((event) => {
      if (handlers.aimKey(event.key)) { event.preventDefault(); return }
      const key = event.key.toUpperCase()
      if (event.repeat && cardKeys.includes(key)) return
      const line = lineKeys.indexOf(key)
      const card = cardKeys.indexOf(key)
      if (line >= 0) handlers.buildLine(line)
      else if (card >= 0) handlers.playCard(card)
      else if (key === ' ' || key === 'P') { event.preventDefault(); handlers.togglePause() }
      else if (key === 'F') handlers.toggleSpeed()
    })
  }

  update(battle: Battle, paused: boolean, speed: number, aimingSlot: number | undefined) {
    for (const side of ['monster', 'human'] as Side[]) {
      const base = battle.bases[side]
      this.style(`hp-${side}`, $(`.hp.${side} i`), 'width', `${base.health / base.maxHealth * 100}%`)
      this.text(`hpn-${side}`, $(`.hp.${side} .num`), `${Math.ceil(base.health)}`)
    }
    this.text('timer', $('#timer'), formatTime(battle.elapsedMs))
    this.text('pause', $('#pause'), paused ? '▶' : '❚❚')
    this.text('speed', $('#speed'), `×${speed}`)
    root.classList.toggle('paused', paused)

    this.text('gold-rate', $('#gold-rate'), `+${battle.goldRate}/초`)
    const hint = $('#spell-hint')
    hint.hidden = aimingSlot === undefined

    const gold = Math.floor(battle.gold)
    this.text('gold', $('#gold'), String(gold))
    // 마력 최대치가 없어서, 바는 100 단위로 다음 100까지 차오르는 정도를 보여 준다
    this.style('goldbar', $('.gold .bar i'), 'width', `${(battle.gold % 100)}%`)
    this.text('lines', $('#line-count'), `${battle.lines.length}/${economy.maxLines}`)

    productionLines.forEach((line, i) => {
      const button = this.lineButtons[i]
      const state = battle.lines.find((s) => s.line === i)
      const isDefault = economy.defaultLines.includes(line.unit)
      const full = battle.lines.length >= economy.maxLines
      const mode = state ? 'built' : full ? 'locked' : 'ready'
      this.attr(`line-${i}`, button, mode)
      this.text(`line-cost-${i}`, button.querySelector('.cost')!, String(battle.lineCost(i)))
      this.text(`line-state-${i}`, button.querySelector('.state')!, state ? (state.waiting ? '마력 대기' : isDefault ? '기본 가동' : '가동 중') : full ? '슬롯 없음' : '')
      button.disabled = mode === 'locked'
      if (state) {
        const progress = 1 - (state.nextAt - battle.elapsedMs) / line.intervalMs
        this.style(`line-p-${i}`, button.querySelector<HTMLElement>('.progress i')!, 'width', `${Math.max(0, Math.min(1, progress)) * 100}%`)
      }
    })

    battle.hand.forEach((cardIndex, slot) => {
      const button = this.cardButtons[slot]
      const card = battleCards[cardIndex]
      if (this.shownHand[slot] !== cardIndex) {
        const name = cardName(card)
        // 시안 B안 카드: 틀, 초상, 이름 띠, 왼쪽 위 비용. 마우스를 올리면 오른쪽 정보 칸에 상세가 나온다
        button.replaceChildren(cardFace(card, cardKeys[slot]))
        button.title = card.kind === 'merc'
          ? `${name} 고용 (마력 ${card.cost}) · ${unitStats[card.unit].role}`
          : `${name} (마력 ${card.cost}) · ${spells[card.spell].description}`
        button.setAttribute('aria-label', button.title)
        if (this.shownHand[slot] !== undefined) {
          button.classList.remove('fresh')
          void button.offsetWidth
          button.classList.add('fresh')
        }
        this.shownHand[slot] = cardIndex
      }
      button.setAttribute('aria-pressed', String(aimingSlot === slot))
      this.attr(`card-${slot}`, button, battle.canPlayCard(slot) ? 'ready' : 'poor')
    })

    // 정보 칸: 마우스를 올린 카드, 없으면 조준 중인 카드, 없으면 첫 카드
    const detailSlot = this.hoveredSlot ?? aimingSlot ?? 0
    const detailCard = battle.hand[detailSlot]
    const detailKey = detailCard === undefined ? '' : String(detailCard)
    if (detailKey !== this.detailKey) {
      this.detailKey = detailKey
      $('#card-detail').replaceChildren(...(detailCard === undefined ? [] : [cardDetail(battleCards[detailCard])]))
    }
  }

  private text(key: string, el: Element, value: string) {
    if (this.cache.get(key) === value) return
    this.cache.set(key, value)
    el.textContent = value
  }

  private style(key: string, el: HTMLElement, prop: 'width', value: string) {
    if (this.cache.get(key) === value) return
    this.cache.set(key, value)
    el.style[prop] = value
  }

  private attr(key: string, el: HTMLElement, value: string) {
    if (this.cache.get(key) === value) return
    this.cache.set(key, value)
    el.dataset.mode = value
  }
}
