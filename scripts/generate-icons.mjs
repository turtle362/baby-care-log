/**
 * 產生 PWA 圖示 PNG。
 * 沒有用任何繪圖套件：直接算出每個像素的顏色，再用 Node 內建的 zlib 壓成 PNG。
 * 這樣專案不必為了幾張圖示多裝相依套件。
 *
 * 執行方式：npm run icons
 */

import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUT_DIR = resolve(__dirname, '..', 'public', 'icons')

// ───────────────────────── PNG 編碼 ─────────────────────────

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typeAndData))
  return Buffer.concat([len, typeAndData, crc])
}

function encodePng(width, height, rgba) {
  const stride = width * 4
  // 每一列前面加上 filter type 0
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type: RGBA
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

// ───────────────────────── 形狀判斷 ─────────────────────────

const roundedRect = (x, y, w, h, r) => (px, py) => {
  const cx = Math.max(x + r, Math.min(px, x + w - r))
  const cy = Math.max(y + r, Math.min(py, y + h - r))
  const inner = px >= x && px <= x + w && py >= y && py <= y + h
  if (!inner) return false
  const dx = px - cx
  const dy = py - cy
  return dx * dx + dy * dy <= r * r || (px >= x + r && px <= x + w - r) || (py >= y + r && py <= y + h - r)
}

const circle = (cx, cy, r) => (px, py) => (px - cx) ** 2 + (py - cy) ** 2 <= r * r

function mixColor(base, over, alpha) {
  return [
    Math.round(base[0] * (1 - alpha) + over[0] * alpha),
    Math.round(base[1] * (1 - alpha) + over[1] * alpha),
    Math.round(base[2] * (1 - alpha) + over[2] * alpha),
  ]
}

/**
 * 畫一個奶瓶圖示。
 * @param size 邊長
 * @param padding 內容留白比例（maskable 圖示需要較大的安全區）
 */
function drawIcon(size, padding) {
  const rgba = Buffer.alloc(size * size * 4)
  const S = 3 // 每個像素取 3x3 樣本做反鋸齒

  const BG = [247, 160, 114] // 溫暖的橘色
  const BG2 = [232, 130, 82]
  const BOTTLE = [255, 253, 249]
  const MILK = [255, 233, 200]
  const CAP = [216, 106, 58]
  const RING = [244, 200, 170]

  // 內容區
  const inset = size * padding
  const cw = size - inset * 2
  const cx = size / 2

  // 奶瓶各部位（相對於內容區）
  const bodyW = cw * 0.46
  const bodyH = cw * 0.56
  const bodyX = cx - bodyW / 2
  const bodyY = inset + cw * 0.36
  const bodyShape = roundedRect(bodyX, bodyY, bodyW, bodyH, bodyW * 0.26)

  const milkShape = roundedRect(
    bodyX + bodyW * 0.13,
    bodyY + bodyH * 0.34,
    bodyW * 0.74,
    bodyH * 0.53,
    bodyW * 0.16,
  )

  const collarW = bodyW * 0.62
  const collarShape = roundedRect(cx - collarW / 2, inset + cw * 0.25, collarW, cw * 0.11, cw * 0.035)

  const nippleShape = circle(cx, inset + cw * 0.2, cw * 0.095)
  const nippleBase = roundedRect(cx - cw * 0.07, inset + cw * 0.19, cw * 0.14, cw * 0.09, cw * 0.03)

  // 瓶身上的刻度線
  const tick1 = roundedRect(bodyX + bodyW * 0.62, bodyY + bodyH * 0.2, bodyW * 0.2, bodyH * 0.045, bodyH * 0.02)
  const tick2 = roundedRect(bodyX + bodyW * 0.62, bodyY + bodyH * 0.36, bodyW * 0.2, bodyH * 0.045, bodyH * 0.02)

  const bgShape =
    padding > 0.14
      ? () => true // maskable：整面填滿背景
      : roundedRect(0, 0, size, size, size * 0.22)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let acc = [0, 0, 0]
      let alphaAcc = 0

      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const px = x + (sx + 0.5) / S
          const py = y + (sy + 0.5) / S

          if (!bgShape(px, py)) continue

          // 背景由上而下的漸層
          const t = py / size
          let color = mixColor(BG, BG2, t)
          alphaAcc += 1

          if (bodyShape(px, py)) color = BOTTLE
          if (milkShape(px, py)) color = MILK
          if (tick1(px, py) || tick2(px, py)) color = RING
          if (collarShape(px, py)) color = CAP
          if (nippleBase(px, py) || nippleShape(px, py)) color = CAP

          acc[0] += color[0]
          acc[1] += color[1]
          acc[2] += color[2]
        }
      }

      const samples = S * S
      const i = (y * size + x) * 4
      if (alphaAcc === 0) {
        rgba[i] = rgba[i + 1] = rgba[i + 2] = rgba[i + 3] = 0
      } else {
        rgba[i] = Math.round(acc[0] / alphaAcc)
        rgba[i + 1] = Math.round(acc[1] / alphaAcc)
        rgba[i + 2] = Math.round(acc[2] / alphaAcc)
        rgba[i + 3] = Math.round((alphaAcc / samples) * 255)
      }
    }
  }

  return encodePng(size, size, rgba)
}

// ───────────────────────── 產生檔案 ─────────────────────────

mkdirSync(OUT_DIR, { recursive: true })

const files = [
  ['icon-192.png', 192, 0.08],
  ['icon-512.png', 512, 0.08],
  ['icon-maskable-512.png', 512, 0.2],
  // iPhone 加到主畫面用，不能有透明背景
  ['apple-touch-icon.png', 180, 0.18],
]

for (const [name, size, padding] of files) {
  const png = drawIcon(size, padding)
  writeFileSync(resolve(OUT_DIR, name), png)
  console.log(`已產生 ${name}（${size}×${size}，${(png.length / 1024).toFixed(1)} KB）`)
}

console.log('圖示產生完成：public/icons/')
