// 파츠 리그 공통 엔진.
// 시안에서 복원한 도트(원본 그대로)를 영역 규칙으로 잘라 파츠를 만들고,
// 포즈(이동·회전·늘이기)를 적용해 원래 해상도 그대로 프레임을 굽는다.
// 시안은 모두 왼쪽을 보고 있고, 게임 시트는 오른쪽을 보도록 뒤집어 굽는다.
import type { Sheet } from './pixel.ts'

export type Layer = (string | null)[]

export interface PartPose {
  dx?: number
  dy?: number
  /** 도(°), 화면 기준 시계 방향이 + */
  rot?: number
  /** 회전 중심 기준 가로·세로 배율 */
  sx?: number
  sy?: number
  /** 파츠 전체를 외곽선 없이 한 색으로 그린다. 모양과 투명 픽셀은 원본을 따른다. */
  solidColor?: string
}

/**
 * 원본 다리를 엉덩이에 고정한 채 아래로 갈수록 기울인다.
 * foot: 발 위치 이동, 원본 기준 -가 앞(왼쪽). lift: 무릎 아래를 들어 올리는 도트 수.
 */
export interface LegStride {
  foot: number
  lift?: number
  /** 골반(허벅지 윗줄) 이동량. 생략하면 foot * legs.hipFollow. 몸통을 앞으로 내미는 공격에서 골반을 몸통에 맞출 때 쓴다 */
  hip?: number
}

export interface Pose<P extends string = string> {
  parts: Partial<Record<P, PartPose>>
  /** 발광 파츠(임프 보주)가 빛나는 정도 0~1 */
  glow?: number
  /** 걷기용 다리 기울이기 */
  stride?: { front: LegStride; back: LegStride }
  /** 특정 파츠를 포즈 전용 도트로 직접 그릴 때 (긴 다리 관절 보행·역동적 공격 등) */
  customParts?: Partial<Record<P, (paint: (x: number, y: number, color: string) => void) => void>>
  /** 복사된 외곽선이 실루엣 안쪽에 드러날 때 적용할 색 */
  filledOutline?: { colors: ReadonlySet<string>; replacements: Partial<Record<P, Layer>> }
  /** 이 포즈에서만 RigDef.preserveOutline 을 덮어쓴다 (예: 대기에서는 외곽선 보강을 끔) */
  preserveOutline?: boolean
}

export interface Animation<P extends string = string> {
  name: 'idle' | 'walk' | 'attack'
  label: string
  frameMs: number
  poses: Pose<P>[]
}

export interface RigDef<P extends string> {
  name: string
  label: string
  palette: string[]
  rows: string[]
  /** 뒤에서 앞 순서 (나중 것이 위에 그려진다) */
  order: P[]
  labels: Record<P, string>
  /** 회전·배율 중심 (원본 좌표) */
  pivots: Record<P, [number, number]>
  /** 픽셀이 어느 파츠에 속하는지 */
  classify: (x: number, y: number) => P
  /** 파츠가 움직이면 드러나는, 원래 가려져 있던 자리를 메운다 */
  fill?: (layers: Record<P, Layer>, owner: (P | null)[], w: number) => void
  /** 복원 중 끊긴 외곽선을 이 색으로 메운다 */
  repairOutline?: string
  pad: { left: number; right: number; top: number; bottom: number }
  legs?: { front: P; back: P; hipRow: number; kneeRow: number; footRow: number; hipFollow: number }
  /** 걷는 동안 숨길 영역 (예: 발을 가리는 무기 끝) */
  strideHide?: { part: P; fromRow: number }
  glow?: { part: P; colors: string[]; center: [number, number] }
  /** 투사체가 나가는 점 (원본 좌표, 해당 파츠와 함께 움직인다) */
  muzzle?: { part: P; point: [number, number]; attackFrame: number }
  animations: Animation<P>[]
  /** 공격 애니메이션 중 '공격 직전' 프레임 수 (나머지는 공격 직후) */
  windupFrames: number
  /** 게임에서 그릴 배율. 고해상도로 복원한 캐릭터는 0.5 (도트 1칸 = 캔버스 1픽셀). 없으면 1 */
  scale?: number
  /**
   * 가려진 자리를 파츠별로 이어 그려 메운다. 앞 파츠에 가려진 픽셀을 그 파츠의 가장 가까운 색으로 depth 칸까지 늘이고,
   * 프레임을 구울 때 메운 픽셀이 빈 공간에 드러나면 outline 색으로 테두리를 긋는다.
   * partDepth 로 파츠별 깊이를 따로 줄 수 있다 (fill 에서 모양을 직접 그린 파츠는 0 으로 두어 더 번지지 않게).
   * keepColors 의 색(귀걸이·장신구처럼 작은 포인트 색)은 늘이지 않는다 — 번지면 가려진 자리에 장신구 줄무늬가 생긴다.
   */
  extendHidden?: { depth: number; outline: string; partDepth?: Partial<Record<P, number>>; keepColors?: string[] }
  /** 회전·스케일 보간 시 1px 외곽선이 4x4 다수결에서 지워지거나 끊기지 않도록 보호·마감한다 */
  preserveOutline?: boolean
  /** 회전 샘플링에서 실루엣 가장자리의 1픽셀 외곽선만 지킨다 (preserveOutline 의 앞부분). 빈칸을 외곽선으로 메우는 마감은 하지 않아 선 굵기가 회전 없는 프레임과 같다 */
  protectOutlineEdges?: boolean
  /** 프레임을 다 그린 뒤 마지막에 픽셀을 보강한다 (하이라이트 미리보기에는 적용하지 않음) */
  postProcess?: (out: Layer, pose: Pose<P>, w: number, h: number) => void
}

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const SUB = 4

export class Rig<P extends string> {
  readonly def: RigDef<P>
  readonly w: number
  readonly h: number
  readonly frameW: number
  readonly frameH: number
  readonly layers: Record<P, Layer>
  readonly owner: (P | null)[]
  /** 파츠별로 원본이 아니라 메워서 채운 픽셀 표시 (1 = 메움) */
  readonly filled: Record<P, Uint8Array>

  constructor(def: RigDef<P>) {
    this.def = def
    this.w = Math.max(...def.rows.map((r) => r.length))
    this.h = def.rows.length
    this.frameW = this.w + def.pad.left + def.pad.right
    this.frameH = this.h + def.pad.top + def.pad.bottom
    const source = this.sourcePixels()
    this.layers = Object.fromEntries(def.order.map((p) => [p, new Array(this.w * this.h).fill(null)])) as Record<P, Layer>
    this.owner = new Array(this.w * this.h).fill(null)
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = source[y * this.w + x]
        if (!c) continue
        const part = def.classify(x, y)
        this.layers[part][y * this.w + x] = c
        this.owner[y * this.w + x] = part
      }
    }
    def.fill?.(this.layers, this.owner, this.w)
    if (def.extendHidden) this.extendHidden(def.extendHidden.depth, def.extendHidden.outline, def.extendHidden.partDepth, def.extendHidden.keepColors)
    this.filled = Object.fromEntries(def.order.map((p) => {
      const mark = new Uint8Array(this.w * this.h)
      this.layers[p].forEach((c, i) => { if (c && this.owner[i] !== p) mark[i] = 1 })
      return [p, mark]
    })) as Record<P, Uint8Array>
  }

  /**
   * 파츠별 이어 그리기: 앞 파츠에 가려진 픽셀을, 이웃한 자기 파츠 픽셀의 색(외곽선 제외)으로 한 칸씩 늘인다.
   * 단색 사각형 대신 원래 음영과 결이 이어지므로, 앞 파츠가 비켜나도 덜 어색하다.
   */
  private extendHidden(depth: number, outline: string, partDepth?: Partial<Record<P, number>>, keepColors: string[] = []) {
    const { w, h, def } = this
    const keep = new Set(keepColors)
    const rank = new Map(def.order.map((p, i) => [p, i]))
    for (const part of def.order) {
      const layer = this.layers[part]
      const mine = rank.get(part)!
      for (let step = 0; step < (partDepth?.[part] ?? depth); step++) {
        const add: [number, string][] = []
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = y * w + x
            if (layer[i]) continue
            const over = this.owner[i]
            // 원래 앞 파츠가 덮고 있던 자리만 (빈 공간이나 뒤 파츠 자리는 늘이지 않는다)
            if (!over || rank.get(over)! <= mine) continue
            const counts = new Map<string, number>()
            for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const xx = x + ox
              const yy = y + oy
              if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
              const c = layer[yy * w + xx]
              if (c && c !== outline && !keep.has(c)) counts.set(c, (counts.get(c) ?? 0) + 1)
            }
            let best: string | null = null
            let n = 0
            for (const [c, k] of counts) if (k > n) { n = k; best = c }
            if (best) add.push([i, best])
          }
        }
        if (!add.length) break
        for (const [i, c] of add) layer[i] = c
      }
    }
  }

  private sourcePixels(): Layer {
    const { rows, palette, repairOutline } = this.def
    // 줄 길이가 들쭉날쭉해도 좌표로 읽는다 (짧은 줄의 나머지는 투명)
    const px: Layer = new Array(this.w * this.h).fill(null)
    rows.forEach((row, y) => {
      for (let x = 0; x < Math.min(row.length, this.w); x++) {
        const ch = row[x]
        if (ch !== '.') px[y * this.w + x] = palette[CHARS.indexOf(ch)]
      }
    })
    if (!repairOutline) return px
    const out = [...px]
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (px[y * this.w + x]) continue
        const touches = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= this.w || yy >= this.h) return false
          const c = px[yy * this.w + xx]
          return c !== null && c !== repairOutline
        })
        if (touches) out[y * this.w + x] = repairOutline
      }
    }
    return out
  }

  /** 포즈 하나를 frameW x frameH 픽셀로 굽는다. 결과는 원본처럼 왼쪽을 본다. */
  render(pose: Pose<P>, highlight?: P | null): Layer {
    const { def, w, h, frameW, frameH } = this
    const out: Layer = new Array(frameW * frameH).fill(null)
    /** 최종 픽셀이 메운 픽셀에서 왔는지 (테두리 다시 긋기용) */
    const fromFill = new Uint8Array(frameW * frameH)
    const skipSeal = new Uint8Array(frameW * frameH)
    const line = def.extendHidden?.outline
    const keepOutline = pose.preserveOutline ?? def.preserveOutline
    const interior = pose.filledOutline
    const interiorColors: Layer | undefined = interior && new Array(frameW * frameH).fill(null)
    for (const name of def.order) {
      const bright = !highlight || highlight === name
      const isFx = name === def.glow?.part || name === 'fx' || name === 'afterimage'
      const customDraw = pose.customParts?.[name]
      if (customDraw) {
        customDraw((sx, sy, c) => {
          const X = Math.round(sx) + def.pad.left
          const Y = Math.round(sy) + def.pad.top
          if (X < 0 || Y < 0 || X >= frameW || Y >= frameH) return
          out[Y * frameW + X] = bright ? c : dim(c)
          fromFill[Y * frameW + X] = 0
          if (isFx) skipSeal[Y * frameW + X] = 1
        })
        continue
      }
      if (pose.stride && def.legs && (name === def.legs.front || name === def.legs.back)) {
        this.drawStrideLeg(out, this.layers[name], pose.stride[name === def.legs.front ? 'front' : 'back'], bright, fromFill)
        continue
      }
      const layer = this.layers[name]
      const fillMark = this.filled[name]
      const hideFrom = pose.stride && def.strideHide?.part === name ? def.strideHide.fromRow : Infinity
      const { dx = 0, dy = 0, rot = 0, sx = 1, sy = 1, solidColor } = pose.parts[name] ?? {}
      const [px, py] = def.pivots[name]
      const rad = -rot * Math.PI / 180
      const cos = Math.cos(rad)
      const sin = Math.sin(rad)
      const sampleAt = (fx: number, fy: number) => {
        const ox = fx - def.pad.left - dx - px
        const oy = fy - def.pad.top - dy - py
        const rx = ox * cos - oy * sin
        const ry = ox * sin + oy * cos
        const srcX = Math.round(rx / sx + px)
        const srcY = Math.round(ry / sy + py)
        if (srcX < 0 || srcY < 0 || srcX >= w || srcY >= h) return null
        if (srcY >= hideFrom) return null
        return layer[srcY * w + srcX]
      }
      const sourceIndexAt = (fx: number, fy: number) => {
        const ox = fx - def.pad.left - dx - px
        const oy = fy - def.pad.top - dy - py
        const srcX = Math.round((ox * cos - oy * sin) / sx + px)
        const srcY = Math.round((ox * sin + oy * cos) / sy + py)
        return srcX >= 0 && srcY >= 0 && srcX < w && srcY < h ? srcY * w + srcX : -1
      }
      for (let Y = 0; Y < frameH; Y++) {
        for (let X = 0; X < frameW; X++) {
          let c: string | null
          if (rot === 0) {
            c = sampleAt(X, Y)
          } else {
            // 회전 시 4x4 하위 샘플 다수결: 가는 1px 외곽선이 내부 색에 묻히지 않게 보호한다.
            const counts = new Map<string, number>()
            let hits = 0
            for (let j = 0; j < SUB; j++) {
              for (let i = 0; i < SUB; i++) {
                const s = sampleAt(X + (i + 0.5) / SUB - 0.5, Y + (j + 0.5) / SUB - 0.5)
                if (!s) continue
                hits++
                counts.set(s, (counts.get(s) ?? 0) + 1)
              }
            }
            c = null
            if ((keepOutline || def.protectOutlineEdges) && line && hits < SUB * SUB * 0.85 && (counts.get(line) ?? 0) >= 3) {
              c = line
            } else if (hits >= SUB * SUB * 0.3) {
              let best = 0
              for (const [color, n] of counts) if (n > best) { best = n; c = color }
            }
          }
          if (!c) continue
          const color = c
          if (solidColor) c = solidColor
          else if (def.glow && name === def.glow.part && pose.glow && def.glow.colors.includes(c)) c = brighten(c, pose.glow * 0.55)
          if (!bright) c = dim(c)
          const i = Y * frameW + X
          const sourceIndex = sourceIndexAt(X, Y)
          out[i] = c
          fromFill[i] = !solidColor && fillMark[sourceIndex] === 1 ? 1 : 0
          skipSeal[i] = isFx || solidColor ? 1 : 0
          if (interiorColors) {
            const replacement = interior?.colors.has(color) && interior.replacements[name]?.[sourceIndex]
            interiorColors[i] = replacement ? (bright ? replacement : dim(replacement)) : null
          }
        }
      }
    }
    // 메운 픽셀이 빈 공간에 드러난 가장자리는 외곽선으로 마감한다 (잘린 단면이 보이지 않게)
    if (line) {
      const edge: number[] = []
      for (let Y = 0; Y < frameH; Y++) {
        for (let X = 0; X < frameW; X++) {
          const i = Y * frameW + X
          if (!fromFill[i] || !out[i]) continue
          if ((X > 0 && !out[i - 1]) || (X < frameW - 1 && !out[i + 1]) || (Y > 0 && !out[i - frameW]) || (Y < frameH - 1 && !out[i + frameW])) edge.push(i)
          else if (interiorColors?.[i]) out[i] = interiorColors[i]
        }
      }
      for (const i of edge) out[i] = line
    }
    // 회전/스케일 변형이 포함된 프레임은 끊긴 외곽 1px 빈틈을 메우고 고립된 외곽선 점(잡티)을 정리한다
    const hasTransform = (Object.values(pose.parts) as (PartPose | undefined)[]).some((t) => t && ((t.rot ?? 0) !== 0 || (t.sx ?? 1) !== 1 || (t.sy ?? 1) !== 1))
    if (keepOutline && line && hasTransform && !highlight) {
      const darkSet = new Set([line.toLowerCase(), '#12040b', '#2c1529', '#320c1d', '#400715'])
      const seal: number[] = []
      for (let Y = 1; Y < frameH - 1; Y++) {
        for (let X = 1; X < frameW - 1; X++) {
          const i = Y * frameW + X
          const c = out[i]
          if (!c || skipSeal[i] || darkSet.has(c.toLowerCase())) continue
          for (const ni of [i - 1, i + 1, i - frameW, i + frameW]) {
            if (!out[ni]) seal.push(ni)
          }
        }
      }
      for (const ni of seal) out[ni] = line
      // 비외곽 인접이 하나도 없는 고립 외곽선 점 제거
      for (let Y = 1; Y < frameH - 1; Y++) {
        for (let X = 1; X < frameW - 1; X++) {
          const i = Y * frameW + X
          if (out[i] !== line) continue
          let touchesFill = false
          for (let oy = -1; oy <= 1 && !touchesFill; oy++) {
            for (let ox = -1; ox <= 1; ox++) {
              const nc = out[(Y + oy) * frameW + (X + ox)]
              if (nc && nc !== line) { touchesFill = true; break }
            }
          }
          if (!touchesFill) out[i] = null
        }
      }
    }
    // 캐릭터별 마무리 픽셀 보강 (예: 특정 애니메이션의 외곽선 메우기)
    if (def.postProcess && !highlight) def.postProcess(out, pose, frameW, frameH)
    // 발광 최고조: 빛 주변 반짝임
    if (def.glow && (pose.glow ?? 0) >= 1) {
      const [cx, cy] = this.pointAt(def.glow.part, def.glow.center, pose)
      for (const [ox, oy] of [[0, -4], [0, 4], [-4, 0], [4, 0], [-3, -3], [3, 3]]) {
        const x = cx + ox
        const y = cy + oy
        if (x >= 0 && y >= 0 && x < frameW && y < frameH) out[y * frameW + x] = '#fbe4ff'
      }
    }
    return out
  }

  private drawStrideLeg(out: Layer, layer: Layer, stride: LegStride, bright: boolean, fromFill: Uint8Array) {
    const { w, h, frameW, frameH, def } = this
    const legs = def.legs!
    // 위 줄부터 그려서 들어 올린 무릎 아래가 허벅지 위에 겹치게 한다
    for (let sy = 0; sy < h; sy++) {
      const t = Math.max(0, Math.min(1, (sy - legs.hipRow) / (legs.footRow - legs.hipRow)))
      const hip = stride.hip ?? stride.foot * legs.hipFollow
      const dx = Math.round(hip + (stride.foot - hip) * t)
      const dy = sy >= legs.kneeRow ? -(stride.lift ?? 0) : 0
      for (let sx = 0; sx < w; sx++) {
        const c = layer[sy * w + sx]
        if (!c) continue
        const X = sx + dx + def.pad.left
        const Y = sy + dy + def.pad.top
        if (X < 0 || Y < 0 || X >= frameW || Y >= frameH) continue
        out[Y * frameW + X] = bright ? c : dim(c)
        fromFill[Y * frameW + X] = 0
      }
    }
  }

  /** 파츠에 붙은 원본 좌표 점이 포즈 후 프레임의 어디에 오는지 */
  pointAt(part: P, point: [number, number], pose: Pose<P>): [number, number] {
    const { dx = 0, dy = 0, rot = 0, sx = 1, sy = 1 } = pose.parts[part] ?? {}
    const [px, py] = this.def.pivots[part]
    const ox = (point[0] - px) * sx
    const oy = (point[1] - py) * sy
    const rad = rot * Math.PI / 180
    const x = ox * Math.cos(rad) - oy * Math.sin(rad) + px + dx
    const y = ox * Math.sin(rad) + oy * Math.cos(rad) + py + dy
    return [Math.round(x) + this.def.pad.left, Math.round(y) + this.def.pad.top]
  }

  animation(name: Animation['name']) {
    return this.def.animations.find((a) => a.name === name)!
  }

  /** 게임용 시트: 대기 + 걷기 + 공격 프레임을 이어 붙이고 오른쪽을 보도록 뒤집는다. */
  buildSheet(): Sheet {
    const idle = this.animation('idle')
    const walk = this.animation('walk') ?? idle
    const attack = this.animation('attack') ?? idle
    const poses = [...idle.poses, ...walk.poses, ...attack.poses]
    const canvas = document.createElement('canvas')
    canvas.width = this.frameW * poses.length
    canvas.height = this.frameH
    const ctx = canvas.getContext('2d')!
    poses.forEach((pose, i) => ctx.drawImage(pixelsToCanvas(this.render(pose), this.frameW, this.frameH, true), i * this.frameW, 0))
    const walkStart = idle.poses.length
    const attackStart = walkStart + walk.poses.length
    const windup = this.def.windupFrames
    const sheet: Sheet = {
      canvas,
      frameW: this.frameW,
      frameH: this.frameH,
      frames: poses.length,
      anims: {
        idle: range(0, idle.poses.length),
        walk: range(walkStart, walk.poses.length),
        windup: range(attackStart, windup),
        strike: range(attackStart + windup, attack.poses.length - windup),
        frameMs: 160,
        walkMs: walk.frameMs,
      },
      scale: this.def.scale,
    }
    const muzzle = this.def.muzzle
    if (muzzle) {
      const [x, y] = this.pointAt(muzzle.part, muzzle.point, attack.poses[muzzle.attackFrame])
      const s = this.def.scale ?? 1
      sheet.muzzle = [(this.frameW - 1 - x - this.frameW / 2) * s, (y - this.frameH) * s]
    }
    return sheet
  }
}

/** 상체 파츠를 같이 움직이는 포즈 도우미 */
export function together<P extends string>(group: P[], dy: number, extra: Partial<Record<P, PartPose>> = {}, dx = 0) {
  const parts: Partial<Record<P, PartPose>> = {}
  for (const p of group) parts[p] = { dx, dy }
  for (const [p, pose] of Object.entries(extra) as [P, PartPose][]) {
    parts[p] = { dx, dy, ...pose, ...(pose.dy !== undefined ? {} : { dy }) }
  }
  return parts
}

/**
 * 반측면 걷기 4프레임: 접지 → 교차 → 반대 발 접지 → 교차.
 * 두 발은 각자의 중심선을 기준으로 ±step 오가며 서로 엇갈려 지나가고,
 * 교차 프레임에서는 뒤에서 넘어오는 발이 1도트 뜬다.
 */
export function walkStrides(toCenter: { front: number; back: number }, step = 3): Pose['stride'][] {
  const steps = [-step, 0, step, 0]
  const lift = [0, 0, 0, 1]
  return steps.map((_, t) => {
    const back = (t + 2) % 4
    return {
      front: { foot: toCenter.front + steps[t], lift: lift[t] },
      back: { foot: toCenter.back + steps[back], lift: lift[back] },
    }
  })
}

function brighten(hex: string, t: number) {
  const n = parseInt(hex.slice(1), 16)
  const mix = (v: number) => Math.round(v + (255 - v) * t)
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`
}

function dim(c: string) {
  return c.startsWith('#') ? `${c}55` : c
}

export function pixelsToCanvas(pixels: Layer, w: number, h: number, flip = false) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = pixels[y * w + x]
      if (!c) continue
      ctx.fillStyle = c
      ctx.fillRect(flip ? w - 1 - x : x, y, 1, 1)
    }
  }
  return canvas
}

function range(start: number, count: number) {
  return Array.from({ length: count }, (_, i) => start + i)
}
