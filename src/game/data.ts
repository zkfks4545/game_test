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
  /** 주변 아군 강화 오라 (본인 제외, 같은 오라끼리 비중첩). attackRate 1.1 = 공격속도 +10% */
  aura?: { radius: number; attackRate: number }
  /** 공격 누적 가속(가고일 등): 공격당 간격 감소 비율, 최대 중첩, 비공격 초기화 시간(ms) */
  ramp?: { perStack: number; maxStacks: number; decayMs: number }
  /** 광전사(웨어캣 등): 잃은 체력 비율에 비례한 최대 공격력·공격속도 증가율 */
  berserk?: { maxDamageBonus: number; maxSpeedBonus: number }
  /** 적중 시 적을 밀어내는 거리(px) */
  knockback?: number
  /** 적중 시 준 피해 대비 체력 회복 비율 (0.15 = 15%) */
  lifesteal?: number
  /** 연쇄 확산 공격(마왕 등): 첫 대상 적중 후 가까운 다른 적에게 최대 maxJumps회 전파 */
  chain?: { maxJumps: number; range: number; falloff: number }
  /** 킬 관여(직접 처치 또는 최근 타격 후 4초 내 처치) 시 획득하는 추가 골드 (미믹 등) */
  assistGold?: number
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
  // 2026-12-15 상향: 체력 75 → 85, 공격 간격 1.2 → 1.15초. 공격력 9 → 10은 2~3스테이지 승률이 급변해 보류
  goblin: {
    name: '고블린', side: 'monster', tier: 'basic', role: '근접',
    maxHealth: 85, damage: 9, range: 4, attackInterval: 1150, speed: 21, radius: 7,
    projectile: 'melee',
  },
  // 미믹: 탱커 + 킬 관여 시 추가 골드(+10G) 획득
  // 2026-12-15 상향: 체력 210 → 230, 공격력 13 → 15, 이동속도 13 → 16 (느린 속도가 근접 조합 패배의 주원인)
  mimic: {
    name: '미믹', side: 'monster', tier: 'basic', role: '탱커',
    maxHealth: 230, damage: 15, range: 4, attackInterval: 1500, speed: 16, radius: 9,
    projectile: 'melee', assistGold: 10,
  },
  imp: {
    name: '임프', side: 'monster', tier: 'basic', role: '원거리',
    maxHealth: 60, damage: 10, range: 77, attackInterval: 1250, speed: 17, radius: 7,
    projectile: 'orb',
  },

  // ── 몬스터 용병 (손패) — 고급 4종(마왕·드라큘라·마녀·서큐버스) / 하급 2종(가고일·웨어캣) ──
  werecat: {
    name: '웨어캣', side: 'monster', tier: 'merc', role: '근접 광전사',
    maxHealth: 180, damage: 19, range: 4, attackInterval: 650, speed: 27, radius: 7,
    projectile: 'melee', berserk: { maxDamageBonus: 0.45, maxSpeedBonus: 0.35 },
  },
  vampire: {
    name: '드라큘라', side: 'monster', tier: 'merc', role: '근접 돌격',
    maxHealth: 800, damage: 65, range: 33, attackInterval: 1350, speed: 22, radius: 10,
    // 2026-12-17: 넉백 10 → 20, 적중 시 0.5초 기절 추가
    projectile: 'melee', knockback: 20, stunMs: 500, lifesteal: 0.15,
  },
  // 2026-12-14: 최상위 용병. 원거리 연쇄 확산 마력(최대 4인) + 주변 아군 몬스터 공격속도 +10% 상시 오라
  demonQueen: {
    name: '마왕', side: 'monster', tier: 'merc', role: '확산 지휘',
    maxHealth: 340, damage: 56, range: 90, attackInterval: 1550, speed: 20, radius: 8,
    projectile: 'orb',
    aura: { radius: 110, attackRate: 1.1 },
    chain: { maxJumps: 3, range: 52, falloff: 0.78 },
  },
  witch: {
    name: '마녀', side: 'monster', tier: 'merc', role: '광역 저주',
    maxHealth: 170, damage: 28, range: 88, attackInterval: 1900, speed: 16, radius: 7,
    // 맞은 적에게 3초간 초당 4의 지속 피해 (중첩 없이 재적중 시 갱신)
    projectile: 'curse', splash: 28, dot: { damagePerSecond: 4, durationMs: 3000 },
  },
  succubus: {
    name: '서큐버스', side: 'monster', tier: 'merc', role: '광역 제어',
    maxHealth: 210, damage: 16, range: 68, attackInterval: 1500, speed: 19, radius: 7,
    // 광역 매혹 (반경 22, 0.6초 정지). 로그라이트 강화로 지속시간 점진 증가
    projectile: 'charm', splash: 22, stunMs: 600,
  },
  gargoyle: {
    name: '가고일', side: 'monster', tier: 'merc', role: '근접 중타',
    maxHealth: 260, damage: 42, range: 6.5, attackInterval: 1650, speed: 17, radius: 8, frontRadius: 34, attackFrontRadius: 27,
    projectile: 'melee', ramp: { perStack: 0.05, maxStacks: 3, decayMs: 4000 },
  },

  // ── 인간 일반 유닛 (COM 스케줄) ──
  // 2026-12-17: 검사 체력 120 → 100, 공격력 16 → 15
  swordsman: {
    name: '검사', side: 'human', tier: 'enemy', role: '근접',
    maxHealth: 100, damage: 15, range: 4, attackInterval: 1100, speed: 16, radius: 7,
    projectile: 'melee',
  },
  // 2026-12-17: 방패병 체력 320 → 300
  shieldbearer: {
    name: '방패병', side: 'human', tier: 'enemy', role: '탱커',
    maxHealth: 300, damage: 10, range: 4, attackInterval: 1430, speed: 11, radius: 9,
    projectile: 'melee',
  },
  // 2026-12-17: 궁수 체력 70 → 75, 공격력 14 → 15
  archer: {
    name: '궁수', side: 'human', tier: 'enemy', role: '원거리',
    maxHealth: 75, damage: 15, range: 96, attackInterval: 1750, speed: 15, radius: 7,
    projectile: 'arrow',
  },
  // 성직자: damage는 회복량이다. 최대 healTargets명에게 똑같이 나눠 준다. 2026-12-17: 14 → 15
  mage: {
    name: '성직자', side: 'human', tier: 'enemy', role: '회복',
    maxHealth: 95, damage: 15, range: 76, attackInterval: 2100, speed: 12, radius: 7,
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
  /**
   * 기본 생산 유닛(슬라임·고블린·미믹·임프)이 전사할 때 생산가에 비례해 돌려받는 골드 비율 (반올림).
   * 2026-12-15: 고정 2G → 생산가의 10% (슬라임 2, 고블린 3, 미믹 5, 임프 3)
   */
  basicDeathGoldRate: 0.1,
  /** 적(인간) 유닛을 처치할 때마다 얻는 극소량 골드 */
  enemyKillGold: 3,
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
 * 2026-12-15 재조정: 특수능력을 빼고 스탯만으로 전투력 = √(체력 × 초당 피해)를 구하고, 원거리(임프)는 ×1.3.
 * 네 유닛 가격 합(130G)을 유지하도록 비례 배분했다 (슬라임 10→17, 고블린 30→28, 미믹 50→53, 임프 40→31).
 * 2026-12-16: 5 단위로 버림 (슬라임 17→15, 고블린 28→25, 미믹 53→50, 임프 31→30, 합 120).
 */
export const productionLines: ProductionLine[] = [
  { unit: 'slime', cost: 15, intervalMs: 1500 },
  { unit: 'goblin', cost: 25, intervalMs: 3000 },
  { unit: 'mimic', cost: 50, intervalMs: 4700 },
  { unit: 'imp', cost: 30, intervalMs: 3000 },
]

export interface MercCard {
  unit: UnitId
  cost: number
}

export const handSize = 3
/** 카드를 쓴 뒤 빈 칸에 다음 카드가 들어오기까지의 시간. 여러 칸이 비면 하나씩 차례로 채운다 (2026-12-17) */
export const handRefillMs = 5000

export const mercCards: MercCard[] = [
  // 2026-12-14: 고급 4종(마왕 280 > 드라큘라 240 > 마녀 210 > 서큐버스 180) / 하급 2종(가고일 130 > 웨어캣 110)
  { unit: 'demonQueen', cost: 280 },
  { unit: 'vampire', cost: 240 },
  { unit: 'witch', cost: 210 },
  { unit: 'succubus', cost: 180 },
  { unit: 'gargoyle', cost: 130 },
  { unit: 'werecat', cost: 110 },
]

export interface EnemyWave {
  unit: UnitId
  startMs: number
  intervalMs: number
  /** 이 시간 이후로는 생산하지 않는다. 생략하면 전투 끝까지. */
  untilMs?: number
}
/**
 * 진군로 6개 지역을 한 전투씩 진행한다.
 * 난이도는 유닛 스펙(체력·공격력)이나 기지 체력이 아니라, 인간 진영의 유닛 풀(나오는 종류)과 생산량(줄 수)으로만 조절한다.
 * 같은 종류의 줄은 스테이지가 달라도 생산 간격이 같고, 기지 체력도 모두 같다.
 */
export type Region = 'citadel' | 'border' | 'outpost' | 'village' | 'road' | 'palace'

export interface Stage {
  region: Region
  name: string
  /** 화면에 보여 줄 난이도 이름 */
  difficulty: '쉬움' | '중간' | '도전' | '어려움' | '매우 어려움' | '지옥'
  baseHealth: Record<Side, number>
  waves: EnemyWave[]
}

/** 1스테이지 (쉬움): 유닛 풀 검사·방패병·궁수, 4줄. 성직자 없음, 총공세는 궁수 한 줄 */
export const stage1: Stage = {
  region: 'citadel', name: '마왕성 인근',
  difficulty: '쉬움',
  baseHealth: { monster: 1000, human: 6500 },
  waves: [
    { unit: 'swordsman', startMs: 4_000, intervalMs: 3_600 },
    { unit: 'shieldbearer', startMs: 18_000, intervalMs: 10_400 },
    { unit: 'archer', startMs: 30_000, intervalMs: 7_200 },
    { unit: 'archer', startMs: 110_000, intervalMs: 5_600 },
  ],
}

/*
 * 2026-12-11 밸런스: 시뮬레이터의 좋은 전략(슬라임+고블린/임프 라인, 그 뒤 카드) 기준 승률을
 * 1스테이지 대부분 승 → 2스테이지 절반 안팎 → 3스테이지 가끔 승의 계단으로 맞췄다 (전략 4종 × 시드 10).
 * 1스테이지 39/40, 2스테이지 24/40, 3스테이지 7/40.
 * 두 번째 검사 줄(4.8초 간격)이 가장 큰 변수다: 50초부터 내보내면 2스테이지가 1/40, 85초부터면 24/40.
 * 2026-12-14: 기존 5개 스테이지 기준 기록. 현재 수치에서 "라인 → 카드" 전략 3종 × 시드 5 기준
 * 3스테이지 10/15 → 4스테이지 5/15 → 5스테이지 4/15.
 */

/** 2스테이지 (중간): 유닛 풀에 성직자 추가, 7줄. 두 번째 검사 줄은 1분 25초부터 */
const normalWaves: EnemyWave[] = [
  { unit: 'swordsman', startMs: 4_000, intervalMs: 3_600 },
  { unit: 'shieldbearer', startMs: 18_000, intervalMs: 10_400 },
  { unit: 'archer', startMs: 30_000, intervalMs: 7_200 },
  { unit: 'mage', startMs: 65_000, intervalMs: 12_800 },
  { unit: 'swordsman', startMs: 85_000, intervalMs: 4_800 },
  // 1분 50초부터 총공세
  { unit: 'shieldbearer', startMs: 110_000, intervalMs: 8_000 },
  { unit: 'archer', startMs: 110_000, intervalMs: 5_600 },
]

export const stage2: Stage = {
  region: 'border', name: '국경 전선',
  difficulty: '중간',
  baseHealth: { monster: 1000, human: 6500 },
  waves: normalWaves,
}

/** 3스테이지: 90초부터 성직자 증원. 8줄 */
export const stage3: Stage = {
  region: 'outpost', name: '전초기지',
  difficulty: '도전',
  baseHealth: { monster: 1000, human: 6500 },
  waves: [
    ...normalWaves,
    { unit: 'mage', startMs: 90_000, intervalMs: 12_800 },
  ],
}

/** 4스테이지: 총공세에 검사 증원. 9줄 */
export const stage4: Stage = {
  region: 'village', name: '마을 외곽',
  difficulty: '어려움',
  baseHealth: { monster: 1000, human: 6500 },
  waves: [
    ...stage3.waves,
    { unit: 'swordsman', startMs: 110_000, intervalMs: 4_800 },
  ],
}

/** 5스테이지 (매우 어려움): 어려움 편성에 방패병 전열과 궁수 줄을 앞당겨 더한다. 11줄 */
export const stage5: Stage = {
  region: 'road', name: '성 아래 가도',
  difficulty: '매우 어려움',
  baseHealth: { monster: 1000, human: 6500 },
  waves: [
    ...stage4.waves,
    { unit: 'shieldbearer', startMs: 50_000, intervalMs: 10_400 },
    { unit: 'archer', startMs: 75_000, intervalMs: 7_200 },
  ],
}

/** 6스테이지 (지옥): 매우 어려움 편성에 초반 검사 줄과 세 번째 성직자 줄, 총공세 방패병을 더한다. 14줄 */
export const stage6: Stage = {
  region: 'palace', name: '왕궁 최후의 보루',
  difficulty: '지옥',
  baseHealth: { monster: 1000, human: 6500 },
  waves: [
    ...stage5.waves,
    { unit: 'swordsman', startMs: 40_000, intervalMs: 4_800 },
    { unit: 'mage', startMs: 120_000, intervalMs: 12_800 },
    { unit: 'shieldbearer', startMs: 140_000, intervalMs: 8_000 },
  ],
}

/** 순서대로 깨는 스테이지. 이기면 다음 스테이지로, 마지막을 깨면 전체 클리어 */
export const stages: Stage[] = [stage1, stage2, stage3, stage4, stage5, stage6]
