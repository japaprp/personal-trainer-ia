// Gera os ícones PNG do app sem dependências externas.
// Desenho: quadrado limão com um "P" escuro (marca PT/IA), com antisserrilhado.
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')

const LIME = [200, 242, 79]
const INK = [7, 9, 6]

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function encodePng(size, rgba) {
  const stride = size * 4 + 1
  const raw = Buffer.alloc(stride * size)
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0 // filtro "none"
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // 8 bits per channel
  ihdr[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

/** Letra "P" em coordenadas normalizadas (0..1). */
function inGlyph(x, y) {
  if (x >= 0.37 && x <= 0.47 && y >= 0.22 && y <= 0.78) return true
  const dx = x - 0.47
  const dy = y - 0.375
  if (dx >= 0) {
    const d = Math.hypot(dx, dy)
    if (d <= 0.155 && d >= 0.075) return true
  }
  return false
}

function inRoundedSquare(x, y, radius) {
  const cx = Math.min(Math.max(x, radius), 1 - radius)
  const cy = Math.min(Math.max(y, radius), 1 - radius)
  return Math.hypot(x - cx, y - cy) <= radius
}

function render(size, { rounded }) {
  const SS = 4 // samples per axis (antialiasing)
  const buf = Buffer.alloc(size * size * 4)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let inside = 0
      let glyph = 0
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / size
          const y = (py + (sy + 0.5) / SS) / size
          if (rounded && !inRoundedSquare(x, y, 0.22)) continue
          inside++
          if (inGlyph(x, y)) glyph++
        }
      }
      const total = SS * SS
      const alpha = inside / total
      const mix = inside ? glyph / inside : 0
      const i = (py * size + px) * 4
      buf[i] = Math.round(LIME[0] * (1 - mix) + INK[0] * mix)
      buf[i + 1] = Math.round(LIME[1] * (1 - mix) + INK[1] * mix)
      buf[i + 2] = Math.round(LIME[2] * (1 - mix) + INK[2] * mix)
      buf[i + 3] = Math.round(alpha * 255)
    }
  }
  return encodePng(size, buf)
}

const targets = [
  { file: 'icon-192.png', size: 192, rounded: true },
  { file: 'icon-512.png', size: 512, rounded: true },
  // Maskable: fundo inteiro, desenho dentro da zona segura (80% da área central) entre os eixos horizontal e vertical, de forma que o canto do ícone não seja cortado pelo recorte do sistema operacional.
  { file: 'icon-maskable-512.png', size: 512, rounded: false },
  // O iOS recorta o ícone automaticamente, então o fundo inteiro evita as bordas brancas e os cantos pretos que aparecem quando o ícone tem transparência nas bordas e é exatamente o que define o formato do app na tela inicial, distribuindo os elementos de forma equilibrada.