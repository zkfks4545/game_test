// 타이틀 메인화면(src/assets/title-screen.jpg)의 육각 뾰족 끝 RPG 버튼 텍스처 생성기.
// 원본 이미지의 자주빛/진홍빛 픽셀 버튼과 팔레트·형태를 일치시켜,
// 마우스 호버 및 키보드 방향키 이동 시 활성 하이라이트(▶ + 흰 다이아몬드)가 자연스럽게 이동하도록 한다.
import { Pix, makeCanvas } from './pixel.ts'

const OUTER = '#190b1d'

export function buildMenuButtonUrls(): {
  primary: string
  primaryHover: string
  secondary: string
} {
  const makeButton = (opts: {
    fillTop: string
    fillMid: string
    fillBot: string
    borderInner: string
    borderShadow: string
    diamond?: string
  }) => {
    const W = 96
    const H = 20
    const p = new Pix(W, H)

    const insetFor = (y: number) => {
      const dist = Math.min(y, H - 1 - y)
      if (dist >= 9) return 0
      return 9 - dist
    }

    // 본체 채우기
    for (let y = 1; y < H - 1; y++) {
      const ins = insetFor(y) + 1
      const c = y <= 4 ? opts.fillTop : y <= H - 5 ? opts.fillMid : opts.fillBot
      for (let x = ins; x < W - ins; x++) p.set(x, y, c)
    }

    // 안쪽 픽셀 베벨 테두리 (1px 굵기)
    for (let y = 1; y < H - 1; y++) {
      const ins = insetFor(y) + 1
      if (y === 1 || y === 2) {
        const c = y === 1 ? opts.borderInner : opts.borderShadow
        for (let x = ins; x < W - ins; x++) p.set(x, y, c)
      } else if (y === H - 2 || y === H - 3) {
        const c = y === H - 2 ? opts.borderInner : opts.borderShadow
        for (let x = ins; x < W - ins; x++) p.set(x, y, c)
      } else {
        p.set(ins, y, opts.borderInner)
        p.set(ins + 1, y, opts.borderShadow)
        p.set(W - 1 - ins, y, opts.borderInner)
        p.set(W - 2 - ins, y, opts.borderShadow)
      }
    }

    // 활성 버튼 양끝 흰 다이아몬드 장식
    if (opts.diamond) {
      const midY = Math.floor(H / 2)
      for (const cx of [7, W - 8]) {
        p.set(cx, midY - 3, opts.diamond)
        p.rect(cx - 1, midY - 2, 3, 4, opts.diamond)
        p.rect(cx - 2, midY - 1, 5, 2, opts.diamond)
        p.set(cx, midY + 2, opts.diamond)
        p.rect(cx - 1, midY - 1, 3, 2, '#ffffff')
      }
    }

    // 외곽 1px 어두운 픽셀 윤곽선
    p.outline(OUTER)

    const { canvas, ctx } = makeCanvas(W, H)
    p.draw(ctx, 0, 0)
    return canvas.toDataURL()
  }

  return {
    primary: makeButton({
      fillTop: '#aa264d',
      fillMid: '#861e48',
      fillBot: '#6a153a',
      borderInner: '#ffddc6',
      borderShadow: '#d9888c',
      diamond: '#ffe6d8',
    }),
    primaryHover: makeButton({
      fillTop: '#c4325c',
      fillMid: '#9d2552',
      fillBot: '#7a1942',
      borderInner: '#fff4dc',
      borderShadow: '#f0a2a0',
      diamond: '#ffffff',
    }),
    secondary: makeButton({
      fillTop: '#3e213d',
      fillMid: '#341c34',
      fillBot: '#291529',
      borderInner: '#c47775',
      borderShadow: '#6b3a4a',
    }),
  }
}
