import { registerSW } from 'virtual:pwa-register'

type Listener = (available: boolean) => void

let updateAvailable = false
let applyRegisteredUpdate: ((reloadPage?: boolean) => Promise<void>) | null = null
const listeners = new Set<Listener>()

function publish(available: boolean) {
  updateAvailable = available
  for (const listener of listeners) listener(available)
}

/** 註冊離線功能；新版本只提示，不在填表途中自動重新整理。 */
export function initPwaUpdate() {
  applyRegisteredUpdate = registerSW({
    immediate: true,
    onNeedRefresh: () => publish(true),
    onRegisteredSW(_, registration) {
      if (!registration) return
      let checkedAt = Date.now()
      const check = () => {
        if (document.hidden || !navigator.onLine || Date.now() - checkedAt < 5 * 60000) return
        checkedAt = Date.now()
        registration.update().catch(() => { checkedAt = 0 })
      }
      document.addEventListener('visibilitychange', check)
      window.addEventListener('pageshow', check)
      window.addEventListener('online', check)
    },
    onRegisterError: (error) => console.error('離線功能註冊失敗', error),
  })
}

export function subscribeToPwaUpdate(listener: Listener) {
  listeners.add(listener)
  listener(updateAvailable)
  return () => {
    listeners.delete(listener)
  }
}

export async function applyPwaUpdate() {
  if (!applyRegisteredUpdate) return
  await applyRegisteredUpdate(true)
}
