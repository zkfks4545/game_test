// 브라우저 없이 전투를 돌려 밸런스를 대략 확인한다.
// 실행: node scripts/sim-check.ts [스테이지 1~3] [easy|normal|hard]  (Node 22.18+ 의 타입 제거 기능 사용)
//   예: node scripts/sim-check.ts 2 hard   → 2스테이지를 어려움으로. 생략하면 1스테이지·중간
import { Battle } from '../src/game/battle.ts'
import { difficulties, productionLines, stages } from '../src/game/data.ts'
import { battleCards } from '../src/game/spell-cards.ts'
import type { DifficultyId, UnitId } from '../src/game/data.ts'

const stageArg = Number(process.argv[2] ?? 1)
const difficultyArg = (process.argv[3] ?? 'normal') as DifficultyId
if (!(stageArg >= 1 && stageArg <= stages.length) || !(difficultyArg in difficulties)) {
  console.error(`사용법: node scripts/sim-check.ts [1~${stages.length}] [easy|normal|hard]`)
  process.exit(1)
}
const stage = stages[stageArg - 1]
console.log(`── ${stageArg}/${stages.length} ${stage.name} · ${difficulties[difficultyArg].name} ──`)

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

function playCards(reserve = 0): Strategy {
  return (battle) => {
    for (let slot = 0; slot < battle.hand.length; slot++) {
      const card = battleCards[battle.hand[slot]]
      if (battle.gold - card.cost < reserve) continue
      if (card.kind === 'merc' || card.spell === 'grandAssault') {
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
  '카드만 (슬라임 기본+용병·마법)': playCards(),
  '라인(슬라임+고블린) → 카드': both(buildLines('goblin'), playCards()),
  '라인(슬라임+미믹) → 카드': both(buildLines('mimic'), playCards()),
  '라인(슬라임+임프) → 카드': both(buildLines('imp'), playCards()),
}

const seeds = [1, 2, 3, 4, 5]
const limitMs = 8 * 60_000

for (const [name, strategy] of Object.entries(strategies)) {
  const results = seeds.map((seed) => {
    const battle = new Battle(stage, seeded(seed), difficultyArg)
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
