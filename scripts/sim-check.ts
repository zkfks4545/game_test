// 브라우저 없이 전투를 돌려 밸런스를 대략 확인한다.
// 실행: node scripts/sim-check.ts [스테이지 1~6]  (Node 22.18+ 의 타입 제거 기능 사용)
//   예: node scripts/sim-check.ts 3   → 3스테이지(어려움). 생략하면 1스테이지(쉬움)
import { Battle } from '../src/game/battle.ts'
import { productionLines, stages } from '../src/game/data.ts'
import { battleCards, spellNeedsTarget } from '../src/game/spell-cards.ts'
import type { UnitId } from '../src/game/data.ts'

const stageArg = Number(process.argv[2] ?? 1)
if (!(stageArg >= 1 && stageArg <= stages.length)) {
  console.error(`사용법: node scripts/sim-check.ts [1~${stages.length}]`)
  process.exit(1)
}
const stage = stages[stageArg - 1]
console.log(`── ${stageArg}/${stages.length} ${stage.name} · ${stage.difficulty} ──`)

type Strategy = (battle: Battle) => void

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

const lineIndex = (unit: UnitId) => productionLines.findIndex((line) => line.unit === unit)

function buildLines(...unitsToBuild: UnitId[]): Strategy {
  return (battle) => {
    for (const unit of unitsToBuild) {
      const line = lineIndex(unit)
      if (battle.isLineBuilt(line)) continue
      battle.buildLine(line)
      return
    }
  }
}

/** 기본 슬라임 라인을 끄고 다른 두 라인을 가동한다 (슬라임을 버리는 운용) */
function withoutSlime(...unitsToBuild: UnitId[]): Strategy {
  const build = buildLines(...unitsToBuild)
  return (battle) => {
    const slime = lineIndex('slime')
    if (battle.isLineBuilt(slime)) battle.cancelLine(slime)
    build(battle)
  }
}

function playCards(reserve = 0): Strategy {
  return (battle) => {
    // 카드를 쓰면 뒤 카드가 앞으로 당겨지므로 뒤에서부터 본다
    for (let slot = battle.hand.length - 1; slot >= 0; slot--) {
      const card = battleCards[battle.hand[slot]]
      if (!card || battle.gold - card.cost < reserve) continue
      if (card.kind === 'merc' || !spellNeedsTarget(card.spell)) {
        battle.playCard(slot)
      } else {
        const target = battle.units.find((unit) => unit.side === 'human' && unit.health > 0)
        if (target) battle.playCard(slot, target.x)
      }
    }
  }
}

function both(lines: Strategy, cards: Strategy): Strategy {
  return (battle) => {
    lines(battle)
    if (battle.lines.length >= 2) cards(battle)
  }
}

const strategies: Record<string, Strategy> = {
  '아무것도 안 함 (슬라임 기본만)': () => {},
  '라인만 (슬라임+고블린)': buildLines('goblin'),
  '라인만 (슬라임+미믹)': buildLines('mimic'),
  '라인만 (슬라임+임프)': buildLines('imp'),
  '라인만 (고블린+임프, 슬라임 정지)': withoutSlime('goblin', 'imp'),
  '라인만 (미믹+임프, 슬라임 정지)': withoutSlime('mimic', 'imp'),
  '라인만 (고블린+미믹, 슬라임 정지)': withoutSlime('goblin', 'mimic'),
  '카드만 (슬라임 기본+용병·마법)': playCards(),
  '라인(슬라임+고블린) → 카드': both(buildLines('goblin'), playCards()),
  '라인(슬라임+미믹) → 카드': both(buildLines('mimic'), playCards()),
  '라인(슬라임+임프) → 카드': both(buildLines('imp'), playCards()),
}

const seeds = [1, 2, 3, 4, 5]
const limitMs = 8 * 60_000

for (const [name, strategy] of Object.entries(strategies)) {
  const results = seeds.map((seed) => {
    const battle = new Battle(stage, seeded(seed))
    while (battle.status === 'fighting' && battle.elapsedMs < limitMs) {
      strategy(battle)
      battle.step()
    }
    return battle
  })
  const summary = results.map((b) => {
    const t = Math.round(b.elapsedMs / 1000)
    const tag = b.status === 'victory' ? '승' : b.status === 'defeat' ? '패' : '시간초과'
    return `${tag} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
  })
  console.log(`${name.padEnd(24)} ${summary.join(' | ')}`)
}
