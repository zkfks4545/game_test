import { mercCards } from './data.ts'

export const spells = {
  arcaneBurst: { name: '마력 파열', cost: 140, radius: 24, damage: 80, echoDamage: 30, echoMs: 1000, color: 0xe0a0ff, description: '범위 피해 80. 적중한 적에게 1초 후 추가 피해 30.' },
  repellingWind: { name: '격퇴의 바람', cost: 75, radius: 28, damage: 10, push: 20, slow: 0.4, durationMs: 2000, color: 0x73efdc, description: '범위 피해 10. 적을 20px 밀고 2초간 이동속도를 40% 낮춘다.' },
  curseMist: { name: '저주의 안개', cost: 110, radius: 30, damage: 12, durationMs: 5000, color: 0xb381f4, description: '5초간 적에게 초당 피해 12. 안개 속 적의 공격력 −20%.' },
  grandAssault: { name: '총공세!', cost: 105, radius: 0, durationMs: 8000, color: 0xffcf71, description: '8초간 생산 간격 −20%, 생산비 −50%, 골드 수입 +50%, 아군 이동속도 +25%.' },
  bloodMist: { name: '피안개', cost: 120, radius: 24, damage: 1, durationMs: 5000, color: 0xff6583, description: '5초간 아군 공격속도 +20%, 직접 공격 흡혈 10%. 적에게 초당 피해 1.' },
} as const

export const spellModifiers = {
  curseDamage: 0.8,
  assaultProduction: 1.25,
  assaultLineCost: 0.5,
  assaultGold: 1.5,
  assaultMove: 1.25,
  bloodAttackRate: 1.2,
  bloodLifesteal: 0.1,
} as const

export type SpellId = keyof typeof spells
export type MistId = 'curseMist' | 'bloodMist'

export const battleCards = [
  ...mercCards.map((card) => ({ kind: 'merc' as const, ...card })),
  ...(Object.keys(spells) as SpellId[]).map((spell) => ({ kind: 'spell' as const, spell, cost: spells[spell].cost })),
]
