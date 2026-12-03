import { Pix, makeCanvas } from './pixel.ts'

export function buildMenuButtonUrls(): {
  primary: string
  primaryHover: string
  secondary: string
} {
  const makeButton = (fill: string, trim: string, stud: string) => {
    const width = 96
    const height = 28
    const pixels = new Pix(width, height)

    const drawPlate = (inset: number, color: string) => {
      for (let y = inset; y < height - inset; y++) {
        const distance = Math.min(y - inset, height - inset - 1 - y)
        const step = Math.max(0, 3 - Math.floor(distance / 2)) * 2
        const x = inset + step
        pixels.rect(x, y, width - 2 * x, 1, color)
      }
    }

    drawPlate(0, '#1b1024')
    drawPlate(2, trim)
    drawPlate(3, fill)

    const centerY = height / 2
    for (const x of [10, width - 11]) {
      pixels.rect(x - 1, centerY - 1, 3, 1, stud)
      pixels.rect(x, centerY - 2, 1, 3, stud)
    }

    const { canvas, ctx } = makeCanvas(width, height)
    pixels.draw(ctx, 0, 0)
    return canvas.toDataURL()
  }

  return {
    primary: makeButton('#742848', '#edb879', '#ffe2a7'),
    primaryHover: makeButton('#8a2e50', '#ffd69a', '#fff1c6'),
    secondary: makeButton('#36233f', '#aa7477', '#c99582'),
  }
}
