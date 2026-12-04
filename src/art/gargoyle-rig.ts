import { makeCanvas } from './pixel.ts'
import type { Sheet } from './pixel.ts'

type Point = [x: number, y: number]
type Pose = [farWing: number, nearWing: number, tail: number, farArm: number, nearArm: number, lift: number, stretch: number]
type Key = [frame: number, pose: Pose]

const neutral: Pose = [0, 0, 0, 0, 0, 0, 0]
const idle: Key[] = [
  [0, neutral], [2, [13, 15, -4, 3, 1, -2, 0]],
  [5, [-12, -15, 4, -3, -2, 1, 0]], [8, neutral],
]
const flight: Key[] = [
  [0, [16, 21, -4, 6, 7, -2, 0]],
  [2, [-4, 2, -1, 3, 5, -3, 0]],
  [4, [-18, -22, 5, -5, -7, 1, 0]],
  [6, [16, 21, -4, 6, 7, -2, 0]],
]
const windup: Key[] = [
  [0, neutral], [2, [18, 21, -6, -8, 117, -2, -0.05]],
]
const strike: Key[] = [
  [0, [11, 15, -4, -8, 105, -3, -0.04]],
  [1, [-18, -22, 6, -10, 40, 2, 0.11]],
  [2, [-11, -16, 7, -8, -18, 4, 0.04]],
  [4, neutral],
]

const cutouts: { pivot: Point; outline: Point[] }[] = [
  { pivot: [39, 41], outline: [[33,37],[36,32],[42,28],[50,25],[57,27],[54,32],[48,38],[46,42],[38,42],[34,40]] },
  { pivot: [47, 47], outline: [[44,46],[49,39],[57,31],[64,28],[73,30],[78,35],[79,38],[70,39],[65,48],[60,46],[49,47],[46,49]] },
  { pivot: [51, 56], outline: [[49,56],[55,52],[66,49],[73,50],[77,48],[75,43],[80,39],[88,42],[89,48],[85,54],[79,57],[71,59],[63,56],[54,59],[51,59]] },
  { pivot: [22, 59], outline: [[19,60],[23,59],[25,62],[23,66],[23,72],[20,75],[15,73],[16,68],[18,65]] },
  { pivot: [32, 59], outline: [[29,60],[34,59],[37,62],[36,66],[35,73],[32,76],[27,73],[28,68],[30,64]] },
]

function sample(keys: Key[], loop = false) {
  return keys.flatMap(([start, a], index) => {
    const next = keys[index + 1]
    if (!next) return loop ? [] : [a]
    const [end, b] = next
    return Array.from({ length: end - start }, (_, step) => {
      const t = step / (end - start)
      const eased = t * t * (3 - 2 * t)
      return a.map((value, i) => value + (b[i] - value) * eased) as Pose
    })
  })
}

export function buildGargoyleSheet(image: HTMLImageElement): Sheet {
  const { naturalWidth: frameW, naturalHeight: frameH } = image
  const body = makeCanvas(frameW, frameH)
  body.ctx.drawImage(image, 0, 0)
  const base = body.ctx.getImageData(0, 0, frameW, frameH)
  const parts = cutouts.map(({ pivot, outline }) => {
    const { canvas, ctx } = makeCanvas(frameW, frameH)
    const path = new Path2D()
    outline.forEach(([x, y], i) => i ? path.lineTo(x, y) : path.moveTo(x, y))
    path.closePath()
    const pixels = ctx.createImageData(frameW, frameH)
    for (let y = 0; y < frameH; y++) {
      for (let x = 0; x < frameW; x++) {
        if (!ctx.isPointInPath(path, x + 0.5, y + 0.5)) continue
        const i = (y * frameW + x) * 4
        pixels.data.set(base.data.subarray(i, i + 4), i)
        base.data[i + 3] = 0
      }
    }
    ctx.putImageData(pixels, 0, 0)
    return { canvas, pivot }
  })
  body.ctx.putImageData(base, 0, 0)

  const clips = [sample(idle, true), sample(flight, true), sample(windup), sample(strike)]
  const poses = clips.flat()
  const { canvas, ctx } = makeCanvas(frameW * poses.length, frameH)
  // Render each frame independently so a rotated part cannot spill into its neighbor.
  const frame = makeCanvas(frameW, frameH)

  poses.forEach((pose, i) => {
    const draw = frame.ctx
    draw.clearRect(0, 0, frameW, frameH)
    draw.save()
    const [, , , , , lift, stretch] = pose
    draw.translate(frameW, Math.round(lift))
    draw.scale(-1, 1)
    draw.translate(36, 57)
    draw.scale(1 + stretch, 1 - stretch)
    draw.translate(-36, -57)
    parts.forEach(({ canvas, pivot: [x, y] }, part) => {
      if (part === 3) draw.drawImage(body.canvas, 0, 0)
      draw.save()
      draw.translate(x, y)
      draw.rotate(Math.round(pose[part]) * Math.PI / 180)
      draw.drawImage(canvas, -x, -y)
      draw.restore()
    })
    draw.restore()
    ctx.drawImage(frame.canvas, i * frameW, 0)
  })

  const indices = (clip: number) => clips[clip].map((_, i) =>
    clips.slice(0, clip).reduce((sum, poses) => sum + poses.length, 0) + i,
  )
  return {
    canvas, frameW, frameH, frames: poses.length, scale: 0.75,
    anims: {
      idle: indices(0), walk: indices(1), windup: indices(2), strike: indices(3),
      frameMs: 90, walkMs: 95,
    },
  }
}
