// 아주 작은 픽셀 캔버스. 1칸 = 게임 픽셀 1개.
export type Color = string | null

export const OUTLINE = '#1b1020'

export class Pix {
  readonly data: Color[]
  readonly w: number
  readonly h: number

  constructor(w: number, h: number) {
    this.w = w
    this.h = h
    this.data = new Array(w * h).fill(null)
  }

  get(x: number, y: number): Color {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null
    return this.data[y * this.w + x]
  }

  set(x: number, y: number, c: Color) {
    x = Math.round(x)
    y = Math.round(y)
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.data[y * this.w + x] = c
    return this
  }

  rect(x: number, y: number, w: number, h: number, c: Color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c)
    return this
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: Color) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.35)
        const dy = (y - cy) / (ry + 0.35)
        if (dx * dx + dy * dy <= 1) this.set(x, y, c)
      }
    }
    return this
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Color) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1)
    const dx = Math.abs(x1 - x0)
    const dy = -Math.abs(y1 - y0)
    const sx = x0 < x1 ? 1 : -1
    const sy = y0 < y1 ? 1 : -1
    let err = dx + dy
    for (;;) {
      this.set(x0, y0, c)
      if (x0 === x1 && y0 === y1) break
      const e2 = 2 * err
      if (e2 >= dy) { err += dy; x0 += sx }
      if (e2 <= dx) { err += dx; y0 += sy }
    }
    return this
  }

  poly(points: [number, number][], c: Color) {
    const ys = points.map((p) => p[1])
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const xs: number[] = []
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i]
        const [bx, by] = points[(i + 1) % points.length]
        if ((ay <= y + 0.5 && by > y + 0.5) || (by <= y + 0.5 && ay > y + 0.5)) {
          xs.push(ax + (y + 0.5 - ay) / (by - ay) * (bx - ax))
        }
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.round(xs[k]); x < Math.round(xs[k + 1]); x++) this.set(x, y, c)
      }
    }
    return this
  }

  /** 칠해진 영역 바깥쪽 빈칸에 테두리를 두른다. */
  outline(c: Color = OUTLINE) {
    const marks: number[] = []
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) marks.push(y * this.w + x)
      }
    }
    for (const i of marks) this.data[i] = c
    return this
  }

  /** 밝은 쪽 반대편 가장자리를 어둡게 칠한다. */
  shade(from: string, to: string, dx = -1, dy = 1) {
    const marks: number[] = []
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y) !== from) continue
        const next = this.get(x + dx, y + dy)
        if (next !== from) marks.push(y * this.w + x)
      }
    }
    for (const i of marks) this.data[i] = to
    return this
  }

  stamp(other: Pix, ox: number, oy: number) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const c = other.get(x, y)
        if (c) this.set(ox + x, oy + y, c)
      }
    }
    return this
  }

  draw(ctx: CanvasRenderingContext2D, ox = 0, oy = 0) {
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const c = this.data[y * this.w + x]
        if (!c) continue
        ctx.fillStyle = c
        ctx.fillRect(ox + x, oy + y, 1, 1)
      }
    }
  }
}

/**
 * 작은 설계 좌표로 그리면 k배 밀도의 실제 픽셀 캔버스에 옮겨 그린다.
 * 선·점은 1픽셀 그대로라서 확대한 도트가 아니라 고밀도 도트가 된다.
 */
export class Pen {
  readonly pix: Pix
  readonly k: number

  constructor(w: number, h: number, k: number) {
    this.k = k
    this.pix = new Pix(Math.round(w * k), Math.round(h * k))
  }

  private c(v: number) {
    return (v + 0.5) * this.k - 0.5
  }

  set(x: number, y: number, c: Color) {
    this.pix.set(this.c(x), this.c(y), c)
    return this
  }

  rect(x: number, y: number, w: number, h: number, c: Color) {
    const x0 = Math.round(x * this.k)
    const y0 = Math.round(y * this.k)
    const x1 = Math.max(x0 + 1, Math.round((x + w) * this.k))
    const y1 = Math.max(y0 + 1, Math.round((y + h) * this.k))
    this.pix.rect(x0, y0, x1 - x0, y1 - y0, c)
    return this
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, c: Color) {
    this.pix.ellipse(this.c(cx), this.c(cy), rx * this.k, ry * this.k, c)
    return this
  }

  line(x0: number, y0: number, x1: number, y1: number, c: Color, thick = false) {
    this.pix.line(this.c(x0), this.c(y0), this.c(x1), this.c(y1), c)
    if (thick) this.pix.line(this.c(x0) + 1, this.c(y0), this.c(x1) + 1, this.c(y1), c)
    return this
  }

  poly(points: [number, number][], c: Color) {
    this.pix.poly(points.map(([x, y]) => [this.c(x) + 0.5, this.c(y) + 0.5]), c)
    return this
  }

  shade(from: string, to: string, dx = -1, dy = 1) {
    this.pix.shade(from, to, dx, dy)
    return this
  }

  outline(c: Color = OUTLINE) {
    this.pix.outline(c)
    return this
  }
}

export function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return { canvas, ctx }
}

/** 상태별 프레임 번호 목록 */
export interface SheetAnims {
  idle: number[]
  walk: number[]
  /** 공격 직전 */
  windup: number[]
  /** 공격 직후 */
  strike: number[]
  frameMs: number
  /** 걷기 프레임 간격 (없으면 frameMs). 이동 속도와 발걸음을 맞출 때 쓴다. */
  walkMs?: number
  /** 공격 준비·타격 프레임 간격 (없으면 frameMs). */
  attackMs?: number
}

export interface Sheet {
  canvas: HTMLCanvasElement
  frameW: number
  frameH: number
  frames: number
  anims: SheetAnims
  /** 투사체가 나가는 위치 (발 가운데 기준, 오른쪽을 볼 때, 게임 좌표) */
  muzzle?: [number, number]
  /** 게임 좌표 1칸에 그릴 배율. 고해상도 시트는 0.5 (도트 1칸 = 캔버스 1픽셀). 없으면 1 */
  scale?: number
}

/** Phaser 캔버스는 게임 좌표의 이 배수로 그린다 (전투 카메라가 같은 배수로 확대) */
export const CANVAS_SCALE = 2

/** 코드로 그린 4프레임 시트(0 걷기A, 1 걷기B, 2 준비, 3 공격)의 기본 구성 */
export const basicAnims: SheetAnims = { idle: [0], walk: [0, 1], windup: [2], strike: [3], frameMs: 220 }

export function sheetFrom(frames: Pix[]): Sheet {
  const { w, h } = frames[0]
  const { canvas, ctx } = makeCanvas(w * frames.length, h)
  frames.forEach((frame, i) => frame.draw(ctx, i * w, 0))
  return { canvas, frameW: w, frameH: h, frames: frames.length, anims: basicAnims }
}

/** 시트의 한 프레임을 n배로 키운 data URL (HTML 아이콘용) */
export function frameUrl(sheet: Sheet, frame = 0, scale = 1) {
  const { canvas, ctx } = makeCanvas(sheet.frameW * scale, sheet.frameH * scale)
  ctx.drawImage(sheet.canvas, frame * sheet.frameW, 0, sheet.frameW, sheet.frameH, 0, 0, sheet.frameW * scale, sheet.frameH * scale)
  return canvas.toDataURL()
}
