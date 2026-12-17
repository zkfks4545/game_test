// 전투 손패의 용병·마법 카드와 오른쪽 카드 정보 칸 (_preview/card-art/card-frame-redesign.html 시안 B안)
import cardFramesUrl from '../assets/cards/card-frames.webp'
import mercPortraitsUrl from '../assets/cards/merc-portraits.webp'
import bloodMistCardUrl from '../assets/cards/blood-mist-card.webp'
import { spellPortraits } from '../art/spell-portraits.ts'
import { unitStats } from '../game/data.ts'
import type { UnitId } from '../game/data.ts'
import { battleCards, spells } from '../game/spell-cards.ts'

type BattleCard = typeof battleCards[number]

// 카드 틀·초상화 시트 주소는 CSS 변수로 넘긴다 (style.css .hand-card)
export function installCardArt(root: HTMLElement) {
  root.style.setProperty('--card-frames', `url("${cardFramesUrl}")`)
  root.style.setProperty('--merc-portraits', `url("${mercPortraitsUrl}")`)
}

// 초상화 시트(원본 1536×1024 기준)에서 눈 중앙과 카드 창에 채울 가로 범위
const faceCrops: Partial<Record<UnitId, { eyeX: number; eyeY: number; width: number }>> = {
  werecat: { eyeX: 201, eyeY: 258, width: 392 },
  vampire: { eyeX: 758, eyeY: 235, width: 440 },
  demonQueen: { eyeX: 1341, eyeY: 239, width: 378 },
  witch: { eyeX: 244, eyeY: 752, width: 450 },
  succubus: { eyeX: 767, eyeY: 760, width: 464 },
  gargoyle: { eyeX: 1321, eyeY: 759, width: 424 },
}

export function cardName(card: BattleCard) {
  return card.kind === 'merc' ? unitStats[card.unit].name : spells[card.spell].name
}

function portrait(card: BattleCard, aspect: number) {
  const box = document.createElement('div')
  box.className = `portrait ${card.kind}`
  box.setAttribute('aria-hidden', 'true')
  if (card.kind === 'merc') {
    const crop = faceCrops[card.unit]
    if (crop) {
      const height = crop.width / aspect
      box.style.backgroundSize = `${1536 / crop.width * 100}% ${1024 / height * 100}%`
      box.style.backgroundPosition = `${(crop.eyeX - crop.width / 2) / (1536 - crop.width) * 100}% ${(crop.eyeY - height / 2) / (1024 - height) * 100}%`
    }
  } else {
    const image = new Image()
    image.src = card.spell === 'bloodMist' ? bloodMistCardUrl : spellPortraits[card.spell]
    image.alt = ''
    box.append(image)
  }
  return box
}

export function cardFace(card: BattleCard, key: string) {
  const face = document.createElement('span')
  face.className = `hand-card ${card.kind}`
  face.innerHTML = `
    <span class="frame" aria-hidden="true"></span>
    <span class="cost" aria-hidden="true">${card.cost}</span>
    <span class="details"><span class="name">${cardName(card)}</span></span>
    <span class="sub">${cardSub(card)}</span>
    <kbd>${key}</kbd>`
  face.querySelector('.frame')!.after(portrait(card, 595 / 531))
  return face
}

const seconds = (ms: number) => `${+(ms / 1000).toFixed(2)}초`

// 카드 아래 칸의 두 줄 요약: 용병은 역할과 체력·공격, 마법은 범위와 지속
function cardSub(card: BattleCard) {
  if (card.kind === 'merc') {
    const u = unitStats[card.unit]
    return `<b>${u.role}</b><span>체력 ${u.maxHealth} · 공격 ${u.damage}</span>`
  }
  const spell = spells[card.spell]
  const reach = spell.radius ? `범위 ${spell.radius * 2}px` : '전장 전체'
  return `<b>${reach}</b><span>${'durationMs' in spell ? `${seconds(spell.durationMs)} 지속` : '즉시 발동'}</span>`
}

function cardFacts(card: BattleCard) {
  if (card.kind === 'spell') {
    const spell = spells[card.spell]
    const facts: [string, string | number][] = [['범위', spell.radius ? `${spell.radius * 2}px` : '전체']]
    if ('durationMs' in spell) facts.push(['지속', seconds(spell.durationMs)])
    return { tag: '마법', facts, desc: spell.description }
  }
  const u = unitStats[card.unit]
  const facts: [string, string | number][] = [
    ['체력', u.maxHealth], ['공격', u.damage], ['사거리', u.range], ['이동', u.speed], ['공격 간격', seconds(u.attackInterval)],
  ]
  const extra: string[] = []
  if (u.splash) extra.push(`반경 ${u.splash} 광역 공격`)
  if (u.dot) extra.push(`맞은 적에게 ${seconds(u.dot.durationMs)}간 초당 피해 ${u.dot.damagePerSecond}`)
  if (u.stunMs) extra.push(u.projectile === 'charm' ? `맞은 적을 ${seconds(u.stunMs)} 매혹(정지)` : `맞은 적을 ${seconds(u.stunMs)} 기절`)
  if (u.aura) extra.push(`주변 ${u.aura.radius}px 아군 공격속도 +${Math.round((u.aura.attackRate - 1) * 100)}%`)
  if (u.chain) extra.push(`적중 시 주변 ${u.chain.range}px 내 최대 ${u.chain.maxJumps}회 연쇄 확산`)
  if (u.ramp) extra.push(`공격할 때마다 공격속도 가속 (최대 ${u.ramp.maxStacks}중첩)`)
  if (u.berserk) extra.push(`잃은 체력에 비례해 공격력 최대 +${Math.round(u.berserk.maxDamageBonus * 100)}%, 공격속도 최대 +${Math.round(u.berserk.maxSpeedBonus * 100)}%`)
  if (u.knockback) extra.push(`적중 시 ${u.knockback}px 넉백`)
  if (u.lifesteal) extra.push(`준 피해의 ${Math.round(u.lifesteal * 100)}% 흡혈`)
  return { tag: `용병 · ${u.role}`, facts, desc: extra.length ? `${extra.join('. ')}.` : '' }
}

export function cardDetail(card: BattleCard) {
  const content = document.createElement('div')
  content.className = 'detail-content'
  const { tag, facts, desc } = cardFacts(card)
  content.innerHTML = `
    <div class="thumb"></div>
    <div class="title"><strong>${cardName(card)}</strong><span class="tag">${tag}</span><span class="price"><i class="gem" aria-hidden="true"></i>${card.cost}</span></div>
    <dl class="stats">${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
    <div class="desc">${desc}</div>`
  content.querySelector('.thumb')!.append(portrait(card, 33 / 30))
  return content
}

// 부채꼴 손패 배치 (게임픽셀). 마력 칸(6~70)과 정보 칸(458~634) 사이 가운데
const fan = { centerX: 264, maxStep: 52, maxSpan: 255, maxTilt: 5, maxFanTilt: 18, arc: 0.65 }

export function layoutFan(slots: HTMLElement[]) {
  const count = slots.length
  const mid = (count - 1) / 2
  const step = count > 1 ? Math.min(fan.maxStep, fan.maxSpan / (count - 1)) : 0
  const tilt = count > 1 ? Math.min(fan.maxTilt, fan.maxFanTilt / mid) : 0
  slots.forEach((slot, i) => {
    const offset = i - mid
    slot.style.setProperty('--x', String(fan.centerX + offset * step))
    slot.style.setProperty('--rot', `${offset * tilt}deg`)
    slot.style.setProperty('--drop', (offset * offset * fan.arc * step / fan.maxStep).toFixed(2))
    slot.style.setProperty('--z', String(i + 1))
  })
}
