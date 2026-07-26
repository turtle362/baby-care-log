/**
 * 選用的 PIN 碼保護。
 *
 * 注意：這只是「避免別人隨手拿起手機翻看」的簡單門檻，
 * 不是加密。資料仍以明文存在瀏覽器的 IndexedDB 中。
 * 設定頁會清楚告訴使用者這一點，不做誇大的安全宣稱。
 */

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function makeSalt(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`baby-care-log:${salt}:${pin}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return toHex(digest)
}

export async function verifyPin(pin: string, salt: string, expected: string): Promise<boolean> {
  const actual = await hashPin(pin, salt)
  // 長度固定，用簡單的逐字比較即可
  if (actual.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < actual.length; i++) diff |= actual.charCodeAt(i) ^ expected.charCodeAt(i)
  return diff === 0
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin)
}
