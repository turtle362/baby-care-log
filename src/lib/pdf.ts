/**
 * 極簡 PDF 產生器：把已經畫好的 JPEG 圖片包成 PDF。
 *
 * 為什麼這樣做？一般的 PDF 函式庫要顯示繁體中文必須內嵌中文字型，
 * 字型檔動輒好幾 MB，會讓離線 App 變得又大又慢。
 * 改成先用 Canvas 以系統字型把報告畫成圖片，再包進 PDF，
 * 檔案小、中文一定正常，而且不需要任何外部套件。
 */

const A4_WIDTH_PT = 595.28
const A4_HEIGHT_PT = 841.89

export interface PdfPageImage {
  jpeg: Uint8Array
  width: number
  height: number
}

const enc = new TextEncoder()

function ascii(s: string): Uint8Array {
  return enc.encode(s)
}

export function buildImagePdf(pages: PdfPageImage[], title: string): Blob {
  if (pages.length === 0) throw new Error('沒有可以輸出的內容')

  const chunks: Uint8Array[] = []
  let length = 0
  const offsets: number[] = [] // offsets[objNumber] = byte offset

  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? ascii(data) : data
    chunks.push(bytes)
    length += bytes.length
  }

  const startObject = (num: number) => {
    offsets[num] = length
    push(`${num} 0 obj\n`)
  }
  const endObject = () => push('endobj\n')

  // 物件編號規劃：1=Catalog, 2=Pages, 3=Info，
  // 之後每頁三個物件：Page、Contents、Image
  const pageObjNums: number[] = []
  for (let i = 0; i < pages.length; i++) pageObjNums.push(4 + i * 3)
  const totalObjects = 3 + pages.length * 3

  push('%PDF-1.4\n')
  // 標示檔案含二進位內容
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  startObject(1)
  push('<< /Type /Catalog /Pages 2 0 R >>\n')
  endObject()

  startObject(2)
  push(`<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\n`)
  endObject()

  startObject(3)
  push(`<< /Title (${pdfString(title)}) /Producer (baby-care-log) >>\n`)
  endObject()

  pages.forEach((page, i) => {
    const pageNum = 4 + i * 3
    const contentNum = pageNum + 1
    const imageNum = pageNum + 2

    // 圖片等比縮放置中於 A4
    const scale = Math.min(A4_WIDTH_PT / page.width, A4_HEIGHT_PT / page.height)
    const w = page.width * scale
    const h = page.height * scale
    const x = (A4_WIDTH_PT - w) / 2
    const y = A4_HEIGHT_PT - h // 從頂端開始擺放

    startObject(pageNum)
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT.toFixed(2)} ${A4_HEIGHT_PT.toFixed(2)}] ` +
        `/Resources << /XObject << /Im0 ${imageNum} 0 R >> >> /Contents ${contentNum} 0 R >>\n`,
    )
    endObject()

    const content = `q\n${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm\n/Im0 Do\nQ\n`
    startObject(contentNum)
    push(`<< /Length ${content.length} >>\nstream\n`)
    push(content)
    push('endstream\n')
    endObject()

    startObject(imageNum)
    push(
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
    )
    push(page.jpeg)
    push('\nendstream\n')
    endObject()
  })

  const xrefOffset = length
  let xref = `xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= totalObjects; i++) {
    xref += `${String(offsets[i] ?? 0).padStart(10, '0')} 00000 n \n`
  }
  push(xref)
  push(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`)

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' })
}

/** PDF 字串需要跳脫括號與反斜線；非 ASCII 一律移除，標題只是輔助資訊 */
function pdfString(s: string): string {
  return s
    .replace(/[\\()]/g, '\\$&')
    .split('')
    .filter((c) => c.charCodeAt(0) >= 32 && c.charCodeAt(0) < 127)
    .join('')
}

export async function blobToUint8(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer())
}
