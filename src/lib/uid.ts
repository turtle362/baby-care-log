/** 產生不重複的 ID。優先用瀏覽器內建的 randomUUID，舊瀏覽器則退回自製版本。 */
export function uid(prefix = ''): string {
  let core: string
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    core = crypto.randomUUID()
  } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16)
    crypto.getRandomValues(bytes)
    core = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  } else {
    core = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  }
  return prefix ? `${prefix}_${core}` : core
}
