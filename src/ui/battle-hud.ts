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
  /** 손패 카드 버튼. 칸 위치가 아니라 카드마다 하나씩 두고, 쓴 카드가 빠지면 남은 카드가 자리를 옮긴다 */
  private readonly cardViews = new Map<number, HTMLButtonElement>()
  private cardBox!: HTMLElement
  private hand: number[] = []
  private shownOrder = ''
  private dealt = false
  private hoveredCard: number | undefined
  private detailKey = ''
  private readonly cache = new Map<string, string>()

  private playCard: (slot: number) => void = () => {}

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
    this.cardBox = $('#hand-cards')
    this.cardBox.replaceChildren()
    this.cardViews.clear()
    this.hand = []
    this.shownOrder = ''
    this.dealt = false
    this.hoveredCard = undefined
    this.playCard = handlers.playCard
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
    // 마력 아래 게이지: 카드를 쓴 뒤 다음 카드가 손에 들어오기까지 진행도 (다 차 있으면 가득)
    const refilling = battle.pendingDraws > 0
    this.style('goldbar', $('.gold .bar i'), 'width', `${battle.drawProgress * 100}%`)
    root.classList.toggle('refilling', refilling)
    this.text('draw-label', $('#draw-label'), refilling
      ? `다음 카드 ${Math.max(0, (battle.nextDrawAt - battle.elapsedMs) / 1000).toFixed(1)}초`
      : '손패 가득')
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

    this.updateHand(battle, aimingSlot)

    // 정보 칸: 마우스를 올린 카드, 없으면 조준 중인 카드, 없으면 첫 카드
    const detailCard = (this.hoveredCard !== undefined && battle.hand.includes(this.hoveredCard) ? this.hoveredCard : undefined)
      ?? (aimingSlot !== undefined ? battle.hand[aimingSlot] : undefined)
      ?? battle.hand[0]
    const detailKey = detailCard === undefined ? '' : String(detailCard)
    if (detailKey !== this.detailKey) {
      this.detailKey = detailKey
      $('#card-detail').replaceChildren(...(detailCard === undefined ? [] : [cardDetail(battleCards[detailCard])]))
    }
  }

  // 손패: 들고 있는 카드만 부채꼴로 놓는다. 쓴 카드는 빛나며 사라지고 남은 카드가 다시 정렬된다.
  // 새 카드는 끝자리로 날아와 앉는다. 단축키(Q·W·E)는 지금 위치 순서대로 다시 붙인다.
  private updateHand(battle: Battle, aimingSlot: number | undefined) {
    this.hand = battle.hand
    const order = battle.hand.join(',')
    if (order !== this.shownOrder) {
      for (const [cardIndex, button] of this.cardViews) {
        if (battle.hand.includes(cardIndex)) continue
        this.cardViews.delete(cardIndex)
        if (this.hoveredCard === cardIndex) this.hoveredCard = undefined
        button.classList.add('leaving')
        button.disabled = true
        const face = button.querySelector<HTMLElement>('.hand-card')
        if (face) {
          face.classList.add('consumed')
          face.addEventListener('animationend', () => button.remove(), { once: true })
        } else button.remove()
      }
      const buttons = battle.hand.map((cardIndex) => {
        let button = this.cardViews.get(cardIndex)
        if (!button) {
          button = this.cardButton(cardIndex)
          this.cardViews.set(cardIndex, button)
          this.cardBox.append(button)
          if (this.dealt) button.classList.add('fresh')
        }
        return button
      })
      layoutFan(buttons)
      buttons.forEach((button, slot) => {
        button.querySelector('kbd')!.textContent = cardKeys[slot] ?? ''
      })
      this.shownOrder = order
      this.dealt = true
    }
    battle.hand.forEach((cardIndex, slot) => {
      const button = this.cardViews.get(cardIndex)!
      button.setAttribute('aria-pressed', String(aimingSlot === slot))
      this.attr(`card-${cardIndex}`, button, battle.canPlayCard(slot) ? 'ready' : 'poor')
    })
  }

  private cardButton(cardIndex: number) {
    const card = battleCards[cardIndex]
    const name = cardName(card)
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'hand-slot'
    // 시안 B안 카드: 틀, 초상, 이름 띠, 왼쪽 위 비용. 마우스를 올리면 오른쪽 정보 칸에 상세가 나온다
    button.append(cardFace(card, ''))
    button.title = card.kind === 'merc'
      ? `${name} 고용 (마력 ${card.cost}) · ${unitStats[card.unit].role}`
      : `${name} (마력 ${card.cost}) · ${spells[card.spell].description}`
    button.setAttribute('aria-label', button.title)
    button.onclick = () => {
      const slot = this.hand.indexOf(cardIndex)
      if (slot >= 0) this.playCard(slot)
    }
    button.onmouseenter = button.onfocus = () => { this.hoveredCard = cardIndex }
    button.onmouseleave = button.onblur = () => { if (this.hoveredCard === cardIndex) this.hoveredCard = undefined }
    button.addEventListener('animationend', (event) => {
      if (event.animationName === 'card-draw') button.classList.remove('fresh')
    })
    return button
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
