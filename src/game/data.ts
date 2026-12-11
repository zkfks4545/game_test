// 모든 밸런스 수치는 이 파일에서 조정한다.
// 거리 단위는 게임 픽셀(내부 해상도 640x360), 시간 단위는 ms.

export type Side = 'monster' | 'human'
export type Tier = 'basic' | 'merc' | 'enemy'
export type Projectile = 'melee' | 'orb' | 'arrow' | 'fire' | 'curse' | 'charm' | 'heal'

export interface UnitStats {
  name: string
  side: Side
  tier: Tier
  role: string
  maxHealth: number
  damage: number
  /** 몸 가장자리 사이 거리 기준 공격 사거리 */
  range: number
  attackInterval: number
  /** 초당 이동 픽셀 */
  speed: number
  radius: number
  /** 전방의 피격 경계. 생략하면 앞뒤 모두 radius를 사용한다. */
  frontRadius?: number
  /** 공격 거리 계산에 사용하는 전방 경계. 생략하면 피격 경계와 같다. */
  attackFrontRadius?: number
  projectile: Projectile
  /** 0보다 크면 착탄 지점 반경 안의 적 모두에게 피해 */
  splash?: number
  /** 맞은 적이 이 시간 동안 멈춘다 */
  stunMs?: number
  /** 맞은 적에게 거는 지속 피해. 같은 대상에 중첩하지 않고 재적중 시 지속시간을 갱신한다. */
  dot?: { damagePerSecond: number; durationMs: number }
  /** 회복 유닛: 한 번에 회복하는 최대 대상 수. 회복량(damage)은 대상 수로 나눠 분산된다. */
  healTargets?: number
}

export const world = {
  width: 640,
  height: 360,
  /** 유닛 발이 닿는 가장 앞쪽 줄 */
  groundY: 262,
  /** 유닛이 서는 줄의 깊이(픽셀). 겹쳐 보이지 않게 흩어 놓는다. */
  laneDepth: 12,
  /** 기지 정면 x 좌표 */
  baseX: { monster: 62, human: 578 },
  stepMs: 1000 / 30,
  /** 투사체 속도(px/s). 피해는 착탄 시점에 들어간다. */
  projectileSpeed: 300,
}

export const units = {
  // ── 몬스터 기본 유닛 (생산라인) ──
  slime: {
    name: '슬라임', side: 'monster', tier: 'basic', role: '물량',
    maxHealth: 40, damage: 6, range: 3, attackInterval: 1000, speed: 23, radius: 7,
    projectile: 'melee',
  },
  goblin: {
    name: '고블린', side: 'monster', tier: 'basic', role: '근접',
    maxHealth: 75, damage: 9, range: 4, attackInterval: 1200, speed: 21, radius: 7,
    projectile: 'melee',
  },
  // 2026-12-09: 골렘 → 미믹으로 교체. 수치는 골렘 것을 그대로 쓴 임시값
  mimic: {
    name: '미믹', side: 'monster', tier: 'basic', role: '탱커',
    maxHealth: 210, damage: 13, range: 4, attackInterval: 1500, speed: 13, radius: 9,
    projectile: 'melee',
  },
  imp: {
    name: '임프', side: 'monster', tier: 'basic', role: '원거리',
    maxHealth: 60, damage: 10, range: 77, attackInterval: 1250, speed: 17, radius: 7,
    projectile: 'orb',
  },

  // ── 몬스터 용병 (손패) ──
  werecat: {
    name: '웨어캣', side: 'monster', tier: 'merc', role: '근접 화력',
    maxHealth: 240, damage: 26, range: 4, attackInterval: 650, speed: 27, radius: 7,
    projectile: 'melee',
  },
  vampire: {
    name: '드라큘라', side: 'monster', tier: 'merc', role: '근접 돌격',
    maxHealth: 800, damage: 65, range: 33, attackInterval: 1350, speed: 22, radius: 10,
    projectile: 'melee',
  },
  // 2026-12-09: 하피 → 마왕으로 교체. 2026-12-11: 장거리 단일 화력 고비용 용병으로 조정 (설계 문서 2.7)
  demonQueen: {
    name: '마왕', side: 'monster', tier: 'merc', role: '원거리 마력',
    maxHealth: 280, damage: 65, range: 90, attackInterval: 1600, speed: 20, radius: 8,
    projectile: 'orb',
  },
  witch: {
    name: '마녀', side: 'monster', tier: 'merc', role: '광역',
    maxHealth: 140, damage: 24, range: 88, attackInterval: 2000, speed: 16, radius: 7,
    // 2026-12-11: 맞은 적에게 3초간 초당 3의 지속 피해 (중첩 없이 재적중 시 갱신)
    projectile: 'curse', splash: 27, dot: { damagePerSecond: 3, durationMs: 3000 },
  },
  succubus: {
    name: '서큐버스', side: 'monster', tier: 'merc', role: '제어',
    maxHealth: 160, damage: 9, range: 61, attackInterval: 1600, speed: 19, radius: 7,
    // 2026-12-07: 광역 매혹 유지, 매혹 시간 1400 → 400ms (너무 강해서). 로그라이트 강화로 점진적으로 늘린다
    projectile: 'charm', splash: 16, stunMs: 400,
  },
  gargoyle: {
    name: '가고일', side: 'monster', tier: 'merc', role: '중화력',
    maxHealth: 330, damage: 70, range: 6.5, attackInterval: 1700, speed: 16, radius: 8, frontRadius: 34, attackFrontRadius: 27,
    projectile: 'melee',
  },

  // ── 인간 일반 유닛 (COM 스케줄) ──
  swordsman: {
    name: '검사', side: 'human', tier: 'enemy', role: '근접',
    maxHealth: 120, damage: 16, range: 4, attackInterval: 1100, speed: 16, radius: 7,
    projectile: 'melee',
  },
  shieldbearer: {
    name: '방패병', side: 'human', tier: 'enemy', role: '탱커',
    maxHealth: 320, damage: 10, range: 4, attackInterval: 1430, speed: 11, radius: 9,
    projectile: 'melee',
  },
  archer: {
    name: '궁수', side: 'human', tier: 'enemy', role: '원거리',
    maxHealth: 70, damage: 14, range: 96, attackInterval: 1750, speed: 15, radius: 7,
    projectile: 'arrow',
  },
  mage: {
    name: '성직자', side: 'human', tier: 'enemy', role: '회복',
    maxHealth: 95, damage: 14, range: 76, attackInterval: 2100, speed: 12, radius: 7,
    projectile: 'heal', healTargets: 3,
  },
} satisfies Record<string, UnitStats>

export type UnitId = keyof typeof units
export const unitStats = units as Record<UnitId, UnitStats>

/** 전투 공통 규칙 */
export const combat = {
  /**
   * 모든 공격의 평균 치명타 확률 (10%). 매번 같은 10%가 아니라 의사 랜덤 확률이다:
   * 유닛마다 치명타가 안 나올수록 확률이 조금씩 올라가고, 터지면 처음으로 돌아가 장기 평균이 10%가 된다 (battle.ts rollCrit).
   */
  critChance: 0.1,
  /** 치명타 피해 배율 */
  critMultiplier: 1.5,
}

export const economy = {
  startGold: 100,
  /** 2026-12-11: 생산 1회 비용 도입에 맞춰 8 → 20 (설계 문서 검토 범위 16~24의 중간값, 검증용) */
  goldPerSecond: 20,
  /** 동시에 가동 가능한 생산라인 수 (기본 라인 포함). 증설은 로그라이크 보상으로 늘릴 예정 */
  maxLines: 2,
  /** 전투 시작 시 무료로 가동되는 기본 생산라인 */
  defaultLines: ['slime'] as UnitId[],
}

export interface ProductionLine {
  unit: UnitId
  cost: number
  intervalMs: number
}

/**
 * 생산라인 후보. cost 는 유닛 1기를 생산할 때마다 내는 골드 (2026-12-11, docs/roguelite-design.md 2.2).
 * 가동·정지는 무료이고 economy.maxLines 슬롯만 제한한다. 골드가 모자라면 그 라인의 생산이 대기한다.
 */
export const productionLines: ProductionLine[] = [
  { unit: 'slime', cost: 10, intervalMs: 1500 },
  { unit: 'goblin', cost: 30, intervalMs: 3000 },
  { unit: 'mimic', cost: 50, intervalMs: 4700 },
  { unit: 'imp', cost: 40, intervalMs: 3000 },
]

export interface MercCard {
  unit: UnitId
  cost: number
}

export const handSize = 3

export const mercCards: MercCard[] = [
  // 2026-12-11: docs/roguelite-design.md 2.7 조정안 적용
  { unit: 'werecat', cost: 140 },
  { unit: 'vampire', cost: 240 },
  { unit: 'demonQueen', cost: 240 },
  { unit: 'witch', cost: 200 },
  { unit: 'succubus', cost: 130 },
  { unit: 'gargoyle', cost: 220 },
]

export interface EnemyWave {
  unit: UnitId
  startMs: number
  intervalMs: number
  /** 이 시간 이후로는 생산하지 않는다. 생략하면 전투 끝까지. */
  untilMs?: number
}

export interface Stage {
  name: string
  baseHealth: Record<Side, number>
  waves: EnemyWave[]
}

export const stage1: Stage = {
  name: '국경 초소',
  baseHealth: { monster: 1000, human: 6500 },
  waves: [
    { unit: 'swordsman', startMs: 4_000, intervalMs: 3_600 },
    { unit: 'shieldbearer', startMs: 18_000, intervalMs: 10_400 },
    { unit: 'archer', startMs: 30_000, intervalMs: 7_200 },
    { unit: 'swordsman', startMs: 50_000, intervalMs: 4_800 },
    { unit: 'mage', startMs: 65_000, intervalMs: 12_800 },
    // 1분 50초부터 총공세 (2026-12-03: 시점 앞당기고 물량 1.25배)
    { unit: 'shieldbearer', startMs: 110_000, intervalMs: 8_000 },
    { unit: 'archer', startMs: 110_000, intervalMs: 5_600 },
  ],
}

/** 2스테이지: 1스테이지보다 적이 일찍, 촘촘하게 나오고 성직자가 빨리 합류한다. 기지 체력 6500 → 8000 */
export const stage2: Stage = {
  name: '수비대 요새',
  baseHealth: { monster: 1000, human: 8000 },
  waves: [
    { unit: 'swordsman', startMs: 3_000, intervalMs: 3_200 },
    { unit: 'shieldbearer', startMs: 12_000, intervalMs: 9_000 },
    { unit: 'archer', startMs: 20_000, intervalMs: 6_400 },
    { unit: 'mage', startMs: 40_000, intervalMs: 11_000 },
    { unit: 'swordsman', startMs: 45_000, intervalMs: 4_200 },
    // 1분 35초부터 총공세
    { unit: 'shieldbearer', startMs: 95_000, intervalMs: 7_000 },
    { unit: 'archer', startMs: 95_000, intervalMs: 5_000 },
  ],
}

/** 3스테이지(마지막): 궁수·성직자 줄이 하나씩 더 붙고 총공세가 1분 20초부터. 기지 체력 10000 */
export const stage3: Stage = {
  name: '왕도 성벽',
  baseHealth: { monster: 1000, human: 10000 },
  waves: [
    { unit: 'swordsman', startMs: 3_000, intervalMs: 2_900 },
    { unit: 'shieldbearer', startMs: 9_000, intervalMs: 8_000 },
    { unit: 'archer', startMs: 15_000, intervalMs: 5_800 },
    { unit: 'mage', startMs: 30_000, intervalMs: 9_500 },
    { unit: 'archer', startMs: 40_000, intervalMs: 7_000 },
    { unit: 'swordsman', startMs: 40_000, intervalMs: 3_800 },
    // 1분 20초부터 총공세, 1분 40초에 성직자 증원
    { unit: 'shieldbearer', startMs: 80_000, intervalMs: 6_200 },
    { unit: 'archer', startMs: 80_000, intervalMs: 4_600 },
    { unit: 'mage', startMs: 100_000, intervalMs: 9_000 },
  ],
}

/** 순서대로 깨는 스테이지. 이기면 다음 스테이지로, 마지막을 깨면 전체 클리어 */
export const stages: Stage[] = [stage1, stage2, stage3]

export type DifficultyId = 'easy' | 'normal' | 'hard'

/** 인간 진영에 거는 배율. 중간(normal)은 모두 1배로, 2026-12-11 기준 밸런스 그대로다. */
export interface Difficulty {
  name: string
  /** 인간 유닛 체력 배율 */
  enemyHealth: number
  /** 인간 유닛 공격 피해 배율 (성직자 회복은 제외) */
  enemyDamage: number
  /** 인간 유닛 생산 간격 배율. 1보다 작으면 더 자주 나온다 */
  enemySpawnInterval: number
  /** 인간 기지 체력 배율 */
  humanBaseHealth: number
}

export const difficulties: Record<DifficultyId, Difficulty> = {
  easy: { name: '쉬움', enemyHealth: 0.8, enemyDamage: 0.8, enemySpawnInterval: 1.2, humanBaseHealth: 0.85 },
  normal: { name: '중간', enemyHealth: 1, enemyDamage: 1, enemySpawnInterval: 1, humanBaseHealth: 1 },
  hard: { name: '어려움', enemyHealth: 1.25, enemyDamage: 1.2, enemySpawnInterval: 0.85, humanBaseHealth: 1.15 },
}

export const difficultyOrder: DifficultyId[] = ['easy', 'normal', 'hard']
export const defaultDifficulty: DifficultyId = 'normal'
