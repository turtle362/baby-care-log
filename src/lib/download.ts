/** 檔案下載、複製、分享的共用工具。全部在本機完成，不會把資料送到任何外部服務。 */

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  // 給瀏覽器一點時間開始下載再釋放
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type: mime }), filename)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 改用後備方式 */
  }
  // 後備：舊版 Safari 或非安全來源
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    ta.setSelectionRange(0, ta.value.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}

export function canShareText(): boolean {
  return typeof navigator.share === 'function'
}

export function canShareFiles(files: File[]): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files })
}

export type ShareOutcome = 'shared' | 'cancelled' | 'unsupported' | 'failed'

export async function shareText(title: string, text: string): Promise<ShareOutcome> {
  if (!canShareText()) return 'unsupported'
  try {
    await navigator.share({ title, text })
    return 'shared'
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    return 'failed'
  }
}

export async function shareFile(title: string, text: string, file: File): Promise<ShareOutcome> {
  if (!canShareText() || !canShareFiles([file])) return 'unsupported'
  try {
    await navigator.share({ title, text, files: [file] })
    return 'shared'
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
    return 'failed'
  }
}

/** 讀取使用者選擇的檔案內容（還原備份用） */
export function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result ?? ''))
    fr.onerror = () => reject(fr.error ?? new Error('無法讀取檔案'))
    fr.readAsText(file, 'utf-8')
  })
}

/** 讀取圖片並縮小成 dataURL（寶寶照片用，避免存進大檔案） */
export function readImageAsDataUrl(file: File, maxSize = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onerror = () => reject(fr.error ?? new Error('無法讀取照片'))
    fr.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('照片格式無法辨識'))
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
        const w = Math.max(1, Math.round(img.width * scale))
        const h = Math.max(1, Math.round(img.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('無法處理照片'))
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        resolve(canvas.toDataURL('image/jpeg', 0.82))
      }
      img.src = String(fr.result ?? '')
    }
    fr.readAsDataURL(file)
  })
}
