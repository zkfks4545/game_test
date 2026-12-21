// 미리 그려 둔 프레임 스트립(PNG, 오른쪽을 봄)을 게임 시트로 묶는다.
// 미믹(골렘 자리)·마왕(하피 자리): Codex _preview/mimic-motion, _preview/demon-queen-motion 의 시트를 그대로 쓴다 (2026-12-09).
import mimicIdleUrl from '../assets/mimic-idle.png'
import mimicMoveUrl from '../assets/mimic-move.png'
import mimicAttackUrl from '../assets/mimic-attack.png'
import mimicAttackFxUrl from '../assets/mimic-attack-fx.png'
import queenIdleUrl from '../assets/demon-queen-idle.png'
import queenWalkUrl from '../assets/demon-queen-walk.png'
import queenWalkFxUrl from '../assets/demon-queen-walk-fx.png'
import queenAttackUrl from '../assets/demon-queen-attack.png'
import queenAttackFxUrl from '../assets/demon-queen-attack-fx.png'
import type { Sheet } from './pixel.ts'

const load = async (url: string) => {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

interface Strip {
  image: HTMLImageElement
  /** 스트립 안 한 칸의 폭 (이펙트 스트립은 본체보다 넓을 수 있다) */
  cellW: number
  /** 본체 위에 겹칠 이펙트 스트립 (같은 프레임 수, 왼쪽 위를 맞춤) */
  fx?: { image: HTMLImageElement; cellW: number }
}

interface FrameSheetSpec {
  frameW: number
  frameH: number
  idle: Strip
  walk: Strip
  attack: Strip
  /** 공격 프레임 중 타격(투사체 발사·물기)이 시작되는 칸 (0부터). 그 앞은 준비 */
  strikeFrom: number
  frameMs: number
  walkMs: number
  attackMs: number
  scale: number
  /** 투사체 출발점 (시트 칸 좌표, 오른쪽을 볼 때) */
  muzzle?: [number, number]
}

async function buildFrameSheet(spec: FrameSheetSpec): Promise<Sheet> {
  const { frameW: W, frameH: H } = spec
  const strips = [spec.idle, spec.walk, spec.attack]
  const counts = strips.map((s) => Math.round(s.image.width / s.cellW))
  const total = counts.reduce((a, b) => a + b, 0)
  const full = document.createElement('canvas')
  full.width = W * total
  full.height = H
  const ctx = full.getContext('2d')!
  let at = 0
  strips.forEach((strip, k) => {
    for (let i = 0; i < counts[k]; i++) {
      const x = (at + i) * W
      ctx.drawImage(strip.image, i * strip.cellW, 0, W, H, x, 0, W, H)
      // 이펙트는 본체 칸 폭 안쪽만 (밖으로 날아가는 구체는 전투 투사체가 그린다)
      if (strip.fx) ctx.drawImage(strip.fx.image, i * strip.fx.cellW, 0, W, H, x, 0, W, H)
    }
    at += counts[k]
  })
  // 발 아래 빈 줄을 잘라 발이 시트 맨 아래에 오게 한다 (게임은 시트 아래쪽을 바닥에 맞춘다)
  const data = ctx.getImageData(0, 0, full.width, H).data
  let bottom = 0
  for (let y = H - 1; y >= 0 && !bottom; y--) {
    for (let x = 0; x < full.width; x++) if (data[(y * full.width + x) * 4 + 3] > 0) { bottom = y; break }
  }
  const outH = bottom + 1
  const canvas = document.createElement('canvas')
  canvas.width = full.width
  canvas.height = outH
  canvas.getContext('2d')!.drawImage(full, 0, 0)
  const range = (start: number, count: number) => Array.from({ length: count }, (_, i) => start + i)
  const attackStart = counts[0] + counts[1]
  return {
    canvas,
    frameW: W,
    frameH: outH,
    frames: total,
    anims: {
      idle: range(0, counts[0]),
      walk: range(counts[0], counts[1]),
      windup: range(attackStart, spec.strikeFrom),
      strike: range(attackStart + spec.strikeFrom, counts[2] - spec.strikeFrom),
      frameMs: spec.frameMs,
      walkMs: spec.walkMs,
      attackMs: spec.attackMs,
    },
    muzzle: spec.muzzle && [(spec.muzzle[0] - W / 2) * spec.scale, (spec.muzzle[1] - outH) * spec.scale],
    scale: spec.scale,
  }
}

/** 미믹 66x62: 대기 6F(115ms) · 이동 6F(75ms) · 물기 13F(59ms, 4번째 칸부터 뚜껑이 닫히며 문다). 배율 0.65 */
export async function buildMimicSheet() {
  const [idle, move, attack, fx] = await Promise.all([mimicIdleUrl, mimicMoveUrl, mimicAttackUrl, mimicAttackFxUrl].map(load))
  return buildFrameSheet({
    frameW: 66, frameH: 62,
    idle: { image: idle, cellW: 66 },
    walk: { image: move, cellW: 66 },
    attack: { image: attack, cellW: 66, fx: { image: fx, cellW: 66 } },
    strikeFrom: 4,
    frameMs: 115, walkMs: 75, attackMs: 59,
    scale: 0.65,
  })
}

/**
 * 마왕 152x141 (고해상도): 대기 6F · 걷기 8F(손 위 구체 포함) · 마력 구체 시전 11F(7번째 칸에서 손바닥으로 발사).
 * Codex 미리보기의 프레임별 시간(대기 120~160ms, 걷기 82~92ms, 시전 48~190ms + 마지막 420ms)을 게임 규칙에 맞게 평균값으로 맞췄다.
 * 배율 0.85 (2026-12-21: 0.5 → 0.625 → 0.75 → 0.85. 가장 센 유닛이라 용병 중 가장 크게, 마녀·서큐버스보다 크게)
 */
export async function buildDemonQueenSheet() {
  const [idle, walk, walkFx, attack, attackFx] = await Promise.all([queenIdleUrl, queenWalkUrl, queenWalkFxUrl, queenAttackUrl, queenAttackFxUrl].map(load))
  return buildFrameSheet({
    frameW: 152, frameH: 141,
    idle: { image: idle, cellW: 152 },
    walk: { image: walk, cellW: 152, fx: { image: walkFx, cellW: 152 } },
    attack: { image: attack, cellW: 152, fx: { image: attackFx, cellW: 216 } },
    strikeFrom: 6,
    frameMs: 135, walkMs: 86, attackMs: 90,
    scale: 0.85,
    // 발사 칸(6)에서 구체가 나타나는 손바닥 앞
    muzzle: [140, 48],
  })
}
