import { mercCards } from './data.ts'

export const spells = {
  arcaneBurst: { name: '마력 파열', cost: 140, radius: 24, damage: 80, echoDamage: 30, echoMs: 1000, color: 0xe0a0ff, description: '범위 피해 80. 적중한 적에게 1초 후 추가 피해 30.' },
  // 2026-12-15: 한 번 밀기 → 머무는 돌풍. damage 는 1초마다, push 는 초당 px. 범위 28 → 72, 지속 10초
  repellingWind: { name: '격퇴의 바람', cost: 75, radius: 72, damage: 2, push: 5, slow: 0.4, durationMs: 10000, color: 0x73efdc, description: '10초간 돌풍. 범위 안 적에게 초당 피해 2, 초당 5px씩 밀어내고 이동속도 −40%.' },
  curseMist: { name: '저주의 안개', cost: 110, radius: 80, damage: 12, durationMs: 5000, color: 0xb381f4, description: '5초간 적에게 초당 피해 12. 안개 속 적의 공격력 −20%.' },
  grandAssault: { name: '총공세!', cost: 105, radius: 0, durationMs: 8000, color: 0xffcf71, description: '8초간 생산 간격 −20%, 생산비 −50%, 골드 수입 +50%, 아군 이동속도 +25%.' },
  // 2026-12-15: 피안개는 범위 없이 발동 순간 전장에 있던 모든 유닛에게 적용한다 (이후 나온 유닛은 제외)
  bloodMist: { name: '피안개', cost: 120, radius: 0, damage: 1, durationMs: 5000, color: 0xff6583, description: '발동 순간 전장의 모든 유닛에게 5초간: 아군 공격속도 +20%, 직접 공격 흡혈 10%. 적은 초당 피해 1.' },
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

/** 전장 위치를 골라 쓰는 마법인지 여부. 범위가 0인 마법(총공세·피안개)은 위치 없이 바로 발동한다. */
export function spellNeedsTarget(spell: SpellId) {
  return spells[spell].radius > 0
}
export type MistId = 'curseMist' | 'bloodMist'

export const battleCards = [
  ...mercCards.map((card) => ({ kind: 'merc' as const, ...card })),
  ...(Object.keys(spells) as SpellId[]).map((spell) => ({ kind: 'spell' as const, spell, cost: spells[spell].cost })),
]
