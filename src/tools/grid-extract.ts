// 개발용: AI가 그린 도트 시안을 원래 도트 격자로 복원한다.
// 브라우저 콘솔에서 import 해서 쓴다. 게임 빌드에는 포함되지 않는다.

export interface Extracted {
  palette: string[]
  rows: string[]
}

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'

async function load(url: string) {
  const img = new Image()
  img.src = url
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  return { data: ctx.getImageData(0, 0, img.width, img.height).data, w: img.width, h: img.height }
}

/** 셀 크기 p 에서 가장자리가 잘 맞는 시작 위치를 찾는다 */
export async function bestOffset(url: string, p: number) {
  const { data: d, w, h } = await load(url)
  const diff = (i: number, j: number) => Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]) + Math.abs(d[i + 3] - d[j + 3])
  const col = new Float64Array(w)
  const row = new Float64Array(h)
  for (let y = 0; y < h; y++) for (let x = 1; x < w; x++) { const i = (y * w + x) * 4; if (diff(i, i - 4) > 90) col[x]++ }
  for (let y = 1; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (diff(i, i - w * 4) > 90) row[y]++ }
  const fit = (edge: Float64Array, n: number) => {
    let best = 0
    let bestOff = 0
    for (let off = 0; off < p; off += 0.25) {
      let s = 0
      for (let k = off; k < n; k += p) { const r = Math.round(k); s += (edge[r] ?? 0) + 0.5 * ((edge[r - 1] ?? 0) + (edge[r + 1] ?? 0)) }
      if (s > best) { best = s; bestOff = off }
    }
    return bestOff
  }
  return { ox: fit(col, w), oy: fit(row, h) }
}

/** 셀 가운데 영역의 최빈색으로 격자를 만들고, 투명 셀은 '.', 색은 팔레트 글자로 적는다. */
export async function extract(url: string, p: number, ox: number, oy: number, mergeDist = 30): Promise<Extracted> {
  const { data: d, w, h } = await load(url)
  const cols = Math.ceil((w - ox) / p) + 1
  const rowsN = Math.ceil((h - oy) / p) + 1
  const grid: ([number, number, number] | null)[][] = []
  for (let r = 0; r < rowsN; r++) {
    const line: ([number, number, number] | null)[] = []
    for (let q = 0; q < cols; q++) {
      const x0 = ox + (q - 1) * p
      const y0 = oy + (r - 1) * p
      const counts = new Map<number, [number, number, number, number]>()
      let transparent = 0
      let total = 0
      for (let yy = Math.round(y0 + p * 0.3); yy < y0 + p * 0.7; yy++) {
        for (let xx = Math.round(x0 + p * 0.3); xx < x0 + p * 0.7; xx++) {
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          const i = (yy * w + xx) * 4
          total++
          if (d[i + 3] < 128) { transparent++; continue }
          const k = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4)
          const e = counts.get(k) ?? [0, 0, 0, 0]
          e[0]++; e[1] += d[i]; e[2] += d[i + 1]; e[3] += d[i + 2]
          counts.set(k, e)
        }
      }
      let best: [number, number, number, number] | null = null
      for (const e of counts.values()) if (!best || e[0] > best[0]) best = e
      if (!best || transparent > total / 2) { line.push(null); continue }
      line.push([Math.round(best[1] / best[0]), Math.round(best[2] / best[0]), Math.round(best[3] / best[0])])
    }
    grid.push(line)
  }
  // 빈 테두리 줄·칸 잘라내기 (1칸 여유)
  const used = (r: number) => grid[r].some(Boolean)
  const usedCol = (q: number) => grid.some((line) => line[q])
  let top = 0; while (top < grid.length && !used(top)) top++
  let bottom = grid.length - 1; while (bottom > top && !used(bottom)) bottom--
  let left = 0; while (left < cols && !usedCol(left)) left++
  let right = cols - 1; while (right > left && !usedCol(right)) right--
  top = Math.max(0, top - 1); left = Math.max(0, left - 1)
  bottom = Math.min(grid.length - 1, bottom + 1); right = Math.min(cols - 1, right + 1)

  const palette: [number, number, number][] = []
  const index = (c: [number, number, number]) => {
    let bi = -1
    let bd = Infinity
    palette.forEach((q, i) => {
      const dd = Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) + Math.abs(q[2] - c[2])
      if (dd < bd) { bd = dd; bi = i }
    })
    if (bd <= mergeDist) return bi
    palette.push(c)
    return palette.length - 1
  }
  const rows: string[] = []
  for (let r = top; r <= bottom; r++) {
    let s = ''
    for (let q = left; q <= right; q++) {
      const c = grid[r][q]
      s += c ? CHARS[index(c)] : '.'
    }
    rows.push(s)
  }
  return { palette: palette.map((c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`), rows }
}

/** 미리보기: 화면 왼쪽 위에 크게 그려 본다 */
export function show(list: Extracted[], scale = 6) {
  const width = list.reduce((a, e) => a + e.rows[0].length * scale + 16, 0)
  const height = Math.max(...list.map((e) => e.rows.length * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#6a5a7a'
  ctx.fillRect(0, 0, width, height)
  let ox = 0
  for (const e of list) {
    e.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return
      ctx.fillStyle = e.palette[CHARS.indexOf(ch)]
      ctx.fillRect(ox + x * scale, y * scale, scale, scale)
    }))
    ox += e.rows[0].length * scale + 16
  }
  canvas.id = 'extract-preview'
  canvas.style.cssText = `position:fixed;left:0;top:0;z-index:99999;image-rendering:pixelated;width:${width}px;height:${height}px`
  document.getElementById('extract-preview')?.remove()
  document.body.append(canvas)
}
