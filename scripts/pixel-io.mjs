// 워크플로우 스크립트 공용 PNG·GIF 인코더 및 색상 헬퍼
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const b = Buffer.alloc(12 + data.length)
  b.writeUInt32BE(data.length, 0)
  b.write(type, 4, 4, 'ascii')
  data.copy(b, 8)
  b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length)
  return b
}

/** RGBA 버퍼를 무압축 필터 PNG 파일로 저장한다. */
export function writePng(outPath, width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
  fs.writeFileSync(outPath, png)
}

function paeth(a, b, c) {
  const p = a + b - c
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
}

/**
 * 원본 원화 보관용 PNG 저장. channels 3 = RGB, 4 = RGBA. 압축률을 위해 Paeth 필터를 쓴다.
 * (writePng 는 기존 결과물과 바이트가 같아야 하므로 건드리지 않는다.)
 */
export function writeSourcePng(outPath, width, height, pixels, channels = 4) {
  const stride = width * channels
  const raw = Buffer.alloc(height * (1 + stride))
  for (let y = 0; y < height; y++) {
    const o = y * (1 + stride)
    raw[o] = 4
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x
      const a = x >= channels ? pixels[i - channels] : 0
      const b = y > 0 ? pixels[i - stride] : 0
      const c = x >= channels && y > 0 ? pixels[i - stride - channels] : 0
      raw[o + 1 + x] = (pixels[i] - paeth(a, b, c)) & 0xff
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = channels === 3 ? 2 : 6
  fs.writeFileSync(outPath, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]))
}

/** 8비트 RGB/RGBA, 비인터레이스 PNG 를 읽는다. → { width, height, channels, pixels(RGB(A) 순서) } */
export function readPng(inPath) {
  const buf = fs.readFileSync(inPath)
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error(`PNG 가 아님: ${inPath}`)
  let off = 8, width = 0, height = 0, channels = 0
  const idat = []
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    const data = buf.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      if (data[8] !== 8 || data[12] !== 0) throw new Error(`8비트 비인터레이스 PNG 만 지원: ${inPath}`)
      channels = { 2: 3, 6: 4 }[data[9]]
      if (!channels) throw new Error(`RGB/RGBA PNG 만 지원 (colorType ${data[9]}): ${inPath}`)
    } else if (type === 'IDAT') idat.push(data)
    else if (type === 'IEND') break
    off += 12 + len
  }
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const pixels = Buffer.alloc(height * stride)
  for (let y = 0; y < height; y++) {
    const f = raw[y * (1 + stride)]
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (1 + stride) + 1 + x]
      const i = y * stride + x
      const a = x >= channels ? pixels[i - channels] : 0
      const b = y > 0 ? pixels[i - stride] : 0
      const c = x >= channels && y > 0 ? pixels[i - stride - channels] : 0
      pixels[i] = (v + [0, a, b, (a + b) >> 1, paeth(a, b, c)][f]) & 0xff
    }
  }
  return { width, height, channels, pixels }
}

/**
 * 원본 원화 PNG 를 예전 원시 덤프(*.bin)와 같은 BGR(A) 순서 버퍼로 읽는다.
 * 덤프를 읽던 스크립트가 readFileSync(bin) 대신 이것을 쓰면 픽셀 값이 그대로 같다.
 */
export function readPngAsBgr(inPath) {
  const img = readPng(inPath)
  const { pixels, channels } = img
  const out = Buffer.from(pixels)
  for (let i = 0; i < out.length; i += channels) {
    out[i] = pixels[i + 2]
    out[i + 2] = pixels[i]
  }
  return out
}

/** `rgb(...)` 또는 `#RRGGBB` 문자열을 소문자 7자리 hex로 정규화한다. */
export function normHex(c) {
  if (!c) return null
  if (c.startsWith('rgb(')) {
    const m = c.match(/\d+/g)
    return '#' + m.slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('')
  }
  return c.slice(0, 7).toLowerCase()
}

export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** 픽셀 프레임 배열을 투명 배경 GIF89a 버퍼로 인코딩한다. */
export function encodeGif(frames, fw, fh, scale, flip, frameMs) {
  const W = fw * scale
  const H = fh * scale
  const pal = ['#1b1524'] // index 0 = transparent
  const palMap = new Map()
  const frameIndices = frames.map((px) => {
    const idxBuf = new Uint8Array(W * H)
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const c = normHex(px[y * fw + x])
        if (!c) continue
        let idx = palMap.get(c)
        if (idx === undefined) {
          if (pal.length < 256) { idx = pal.length; pal.push(c); palMap.set(c, idx) }
          else idx = 1
        }
        const dxBase = (flip ? fw - 1 - x : x) * scale
        const dyBase = y * scale
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) idxBuf[(dyBase + sy) * W + (dxBase + sx)] = idx
        }
      }
    }
    return idxBuf
  })

  const out = []
  const pushStr = (s) => { for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i)) }
  const pushU16 = (v) => { out.push(v & 255, (v >> 8) & 255) }
  pushStr('GIF89a')
  pushU16(W); pushU16(H)
  out.push(0xf7, 0x00, 0x00)
  for (let i = 0; i < 256; i++) {
    const n = parseInt((pal[i] || '#000000').slice(1), 16)
    out.push((n >> 16) & 255, (n >> 8) & 255, n & 255)
  }
  out.push(0x21, 0xff, 0x0b); pushStr('NETSCAPE2.0'); out.push(0x03, 0x01, 0x00, 0x00, 0x00)

  const delayCs = Math.max(2, Math.round(frameMs / 10))
  for (const idxBuf of frameIndices) {
    out.push(0x21, 0xf9, 0x04, 0x09)
    pushU16(delayCs)
    out.push(0x00, 0x00)
    out.push(0x2c); pushU16(0); pushU16(0); pushU16(W); pushU16(H); out.push(0x00, 0x08)
    const lzw = []
    let bitBuf = 0, bitCnt = 0
    const emit9 = (code) => {
      bitBuf |= (code & 0x1ff) << bitCnt
      bitCnt += 9
      while (bitCnt >= 8) { lzw.push(bitBuf & 255); bitBuf >>= 8; bitCnt -= 8 }
    }
    emit9(256)
    for (let i = 0; i < idxBuf.length; i++) {
      if (i > 0 && i % 240 === 0) emit9(256)
      emit9(idxBuf[i])
    }
    emit9(257)
    if (bitCnt > 0) lzw.push(bitBuf & 255)
    for (let off = 0; off < lzw.length; off += 255) {
      const end = Math.min(off + 255, lzw.length)
      out.push(end - off)
      for (let j = off; j < end; j++) out.push(lzw[j])
    }
    out.push(0x00)
  }
  out.push(0x3b)
  return Buffer.from(out)
}

/**
 * 게임 원화·파츠맵 파일(src/art/*.ts)을 쓴다.
 * 이미 있는 파일과 내용이 다르면 덮어쓰지 않고 멈춘다. 커밋된 원화는 이 스크립트 결과를
 * 손으로 다듬은 것일 수 있어서, 확인용으로 다시 실행해도 원화가 바뀌지 않게 한다.
 * 정말 덮어쓰려면 실행할 때 --overwrite-src 를 붙인다.
 */
export function writeArtSource(relPath, content) {
  const abs = path.resolve(process.cwd(), relPath)
  if (fs.existsSync(abs)) {
    const norm = (t) => t.replace(/\r\n/g, '\n')
    if (norm(fs.readFileSync(abs, 'utf8')) === norm(content)) {
      console.log(`unchanged ${relPath}`)
      return false
    }
    if (!process.argv.includes('--overwrite-src')) {
      console.error(
        `\n[중단] ${relPath} 의 기존 내용과 결과가 달라 덮어쓰지 않았습니다.\n` +
          '  커밋된 원화는 이 결과를 손으로 다듬은 것일 수 있습니다. 결과는 _preview 에 저장된 이미지로 확인하세요.\n' +
          '  정말 덮어쓰려면 같은 명령에 --overwrite-src 를 붙여 다시 실행하세요.\n',
      )
      process.exit(1)
    }
  }
  fs.writeFileSync(abs, content, 'utf8')
  console.log(`wrote ${relPath}`)
  return true
}
