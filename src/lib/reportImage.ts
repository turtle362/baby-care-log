/**
 * 把家長報告畫成一張圖片，方便直接傳到 LINE。
 * 使用 Canvas 由系統字型繪製，中文顯示正常，而且完全在手機本機完成。
 */

import type { ReportResult } from './report'
import { formatFullDate } from './datetime'
import type { DateKey } from '../types'

const FONT_STACK =
  '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", "Heiti TC", "Apple LiGothic", sans-serif'

const WIDTH = 720
const PADDING = 44
const SCALE = 2

interface Line {
  text: string
  size: number
  weight: string
  color: string
  gapBefore: number
  gapAfter: number
}

function wrapCjk(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, indent: string): string[] {
  if (!text) return ['']
  const out: string[] = []
  let current = ''
  let prefix = ''
  for (const ch of text) {
    const test = prefix + current + ch
    if (ctx.measureText(test).width > maxWidth && current !== '') {
      out.push(prefix + current)
      current = ch
      prefix = indent
    } else {
      current += ch
    }
  }
  out.push(prefix + current)
  return out
}

export function renderReportCanvas(report: ReportResult, dateKey: DateKey): HTMLCanvasElement {
  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) throw new Error('這個瀏覽器無法產生圖片')

  const contentWidth = WIDTH - PADDING * 2

  const items: Line[] = []
  items.push({ text: report.title, size: 34, weight: '700', color: '#2F2A26', gapBefore: 0, gapAfter: 10 })
  items.push({ text: formatFullDate(dateKey), size: 21, weight: '400', color: '#7A6E64', gapBefore: 0, gapAfter: 22 })

  for (const raw of report.lines) {
    if (raw === '') {
      items.push({ text: '', size: 12, weight: '400', color: '#000', gapBefore: 0, gapAfter: 10 })
      continue
    }
    const isHeading = raw.startsWith('【')
    items.push({
      text: raw,
      size: isHeading ? 24 : 23,
      weight: isHeading ? '700' : '400',
      color: isHeading ? '#B4562F' : '#332E29',
      gapBefore: isHeading ? 6 : 0,
      gapAfter: 12,
    })
  }

  items.push({
    text: '本紀錄由保母以「保母寶寶生活紀錄」App 填寫，僅供日常照護參考。',
    size: 17,
    weight: '400',
    color: '#8A7E74',
    gapBefore: 20,
    gapAfter: 0,
  })

  // 先量測並決定每一行的 y 座標，畫的時候直接照用，不會兩邊算法不一致
  type Laid = { line: string; item: Line; y: number }
  const laid: Laid[] = []
  let height = PADDING
  for (const item of items) {
    measure.font = `${item.weight} ${item.size}px ${FONT_STACK}`
    height += item.gapBefore
    if (item.text === '') {
      height += item.gapAfter
      continue
    }
    const indent = /^\d{2}:\d{2}/.test(item.text) ? '　　　' : item.text.startsWith('・') ? '　' : ''
    for (const line of wrapCjk(measure, item.text, contentWidth, indent)) {
      laid.push({ line, item, y: height })
      height += item.size * 1.42
    }
    height += item.gapAfter
  }
  height += PADDING

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH * SCALE
  canvas.height = Math.ceil(height) * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('這個瀏覽器無法產生圖片')
  ctx.scale(SCALE, SCALE)

  // 背景
  ctx.fillStyle = '#FFFDF9'
  ctx.fillRect(0, 0, WIDTH, height)
  ctx.fillStyle = '#F7A072'
  ctx.fillRect(0, 0, WIDTH, 10)

  ctx.textBaseline = 'top'
  for (const { line, item, y } of laid) {
    ctx.font = `${item.weight} ${item.size}px ${FONT_STACK}`
    ctx.fillStyle = item.color
    ctx.fillText(line, PADDING, y)
  }

  return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('圖片產生失敗'))),
      type,
      quality,
    )
  })
}

/** 依 A4 比例把長圖切成多頁，供 PDF 使用 */
export function sliceCanvasToPages(source: HTMLCanvasElement, ratio = 297 / 210): HTMLCanvasElement[] {
  const pageHeight = Math.round(source.width * ratio)
  if (source.height <= pageHeight) return [source]

  const pages: HTMLCanvasElement[] = []
  const sourceContext = source.getContext('2d')
  if (!sourceContext) throw new Error('這個瀏覽器無法產生 PDF')

  /** 往前找一小段空白列，避免剛好把一行中文字切成上下兩半。 */
  const safeCut = (offset: number, idealEnd: number) => {
    if (idealEnd >= source.height) return source.height
    const minEnd = Math.max(offset + Math.round(pageHeight * 0.82), idealEnd - Math.round(source.width * 0.22))
    // 一次讀完整段像素，避免逐列 getImageData 造成數百次 GPU 回讀而卡住手機。
    const region = sourceContext.getImageData(0, minEnd, source.width, idealEnd - minEnd).data
    let blankRun = 0
    for (let y = idealEnd - 1; y >= minEnd; y -= 1) {
      const rowOffset = (y - minEnd) * source.width * 4
      let marks = 0
      for (let x = 0; x < source.width; x += 6) {
        const i = rowOffset + x * 4
        if (
          Math.abs(region[i] - 255) > 10 ||
          Math.abs(region[i + 1] - 253) > 10 ||
          Math.abs(region[i + 2] - 249) > 10
        ) {
          marks += 1
          if (marks > 1) break
        }
      }
      if (marks <= 1) {
        blankRun += 1
        if (blankRun >= 8) return y + 4
      } else {
        blankRun = 0
      }
    }
    return idealEnd
  }

  let offset = 0
  while (offset < source.height) {
    const end = safeCut(offset, Math.min(offset + pageHeight, source.height))
    const h = end - offset
    const page = document.createElement('canvas')
    page.width = source.width
    page.height = pageHeight
    const ctx = page.getContext('2d')
    if (!ctx) throw new Error('這個瀏覽器無法產生 PDF')
    ctx.fillStyle = '#FFFDF9'
    ctx.fillRect(0, 0, page.width, page.height)
    ctx.drawImage(source, 0, offset, source.width, h, 0, 0, source.width, h)
    pages.push(page)
    offset = end
  }
  return pages
}
