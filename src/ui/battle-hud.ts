// 전투 화면 HTML UI: 기지 체력, 시간, 자원, 생산라인, 용병 손패
import { getArt } from '../art/library.ts'
import { economy, mercCards, productionLines, unitStats } from '../game/data.ts'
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
  togglePause: () => void
  toggleSpeed: () => void
}

export class BattleHud {
  private readonly lineButtons: HTMLButtonElement[] = []
  private readonly cardButtons: HTMLButtonElement[] = []
  private shownHand: number[] = []
  private readonly cache = new Map<string, string>()

  constructor(battle: Battle, handlers: HudHandlers) {
    const { portraits } = getArt()
    $('#stage-name').textContent = battle.stage.name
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
        <span class="cost">${isDefault ? '기본' : line.cost}</span>
        <span class="state"></span>
        <span class="progress"><i></i></span>`
      button.title = (isDefault
        ? `${stats.name} 기본 생산라인 — ${line.intervalMs / 1000}초마다 1기 자동 생산`
        : `${stats.name} 생산라인 구축 (${line.cost}) — ${line.intervalMs / 1000}초마다 1기 자동 생산`)
        + (line.cost > 0 ? `\n가동 중에 다시 누르면 취소하고 ${Math.floor(line.cost * economy.lineRefund)}을 돌려받는다. 다시 구축하면 ${line.cost}이 든다` : '\n가동 중에 다시 누르면 취소 (다시 구축은 무료)')
      button.onclick = () => handlers.buildLine(i)
      lineBox.append(button)
      this.lineButtons.push(button)
    })

    const cardBox = $('#hand-cards')
    cardBox.replaceChildren()
    for (let slot = 0; slot < battle.hand.length; slot++) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'slot card'
      button.onclick = () => handlers.playCard(slot)
      cardBox.append(button)
      this.cardButtons.push(button)
    }
    this.shownHand = []

    $<HTMLButtonElement>('#pause').onclick = handlers.togglePause
    $<HTMLButtonElement>('#speed').onclick = handlers.toggleSpeed

    setKeyHandler((event) => {
      const key = event.key.toUpperCase()
      const line = lineKeys.indexOf(key)
      const card = cardKeys.indexOf(key)
      if (line >= 0) handlers.buildLine(line)
      else if (card >= 0) handlers.playCard(card)
      else if (key === ' ' || key === 'P') { event.preventDefault(); handlers.togglePause() }
      else if (key === 'F') handlers.toggleSpeed()
    })
  }

  update(battle: Battle, paused: boolean, speed: number) {
    for (const side of ['monster', 'human'] as Side[]) {
      const base = battle.bases[side]
      this.style(`hp-${side}`, $(`.hp.${side} i`), 'width', `${base.health / base.maxHealth * 100}%`)
      this.text(`hpn-${side}`, $(`.hp.${side} .num`), `${Math.ceil(base.health)}`)
    }
    this.text('timer', $('#timer'), formatTime(battle.elapsedMs))
    this.text('pause', $('#pause'), paused ? '▶' : '❚❚')
    this.text('speed', $('#speed'), `×${speed}`)
    root.classList.toggle('paused', paused)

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
      const mode = state ? 'built' : full ? 'locked' : battle.gold >= line.cost ? 'ready' : 'poor'
      this.attr(`line-${i}`, button, mode)
      this.text(`line-state-${i}`, button.querySelector('.state')!, state ? (isDefault ? '기본 가동' : '가동 중') : full ? '슬롯 없음' : '')
      button.disabled = mode === 'locked'
      if (state) {
        const progress = 1 - (state.nextAt - battle.elapsedMs) / line.intervalMs
        this.style(`line-p-${i}`, button.querySelector<HTMLElement>('.progress i')!, 'width', `${Math.max(0, Math.min(1, progress)) * 100}%`)
      }
    })

    const { portraits } = getArt()
    battle.hand.forEach((cardIndex, slot) => {
      const button = this.cardButtons[slot]
      const card = mercCards[cardIndex]
      const stats = unitStats[card.unit]
      if (this.shownHand[slot] !== cardIndex) {
        // 클래시 로얄 처럼 세로 카드: 큰 초상, 이름, 아래쪽 비용 방울
        button.innerHTML = `
          <kbd>${cardKeys[slot]}</kbd>
          <img alt="" src="${portraits[card.unit]}">
          <span class="name">${stats.name}</span>
          <span class="cost">${card.cost}</span>`
        button.title = `${stats.name} 고용 (${card.cost}) — ${stats.role}`
        if (this.shownHand[slot] !== undefined) {
          button.classList.remove('fresh')
          void button.offsetWidth
          button.classList.add('fresh')
        }
        this.shownHand[slot] = cardIndex
      }
      this.attr(`card-${slot}`, button, battle.gold >= card.cost ? 'ready' : 'poor')
    })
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
