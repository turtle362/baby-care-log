/** App 外框：頁首、分頁切換、底部導覽列、首次使用引導與 PIN 鎖。 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Card, ConfirmProvider, Notice, Sheet, ToastProvider, useToast } from './components/ui'
import { TextField } from './components/fields'
import { BabyScreen } from './screens/BabyScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { LockScreen } from './screens/LockScreen'
import { ReportScreen } from './screens/ReportScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SuppliesScreen } from './screens/SuppliesScreen'
import { TodayScreen } from './screens/TodayScreen'
import { formatAge, formatFullDate } from './lib/datetime'
import { loadDemoData } from './lib/demo'
import { applyPwaUpdate, subscribeToPwaUpdate } from './lib/pwaUpdate'
import { AppProvider, useApp, useTodayKey } from './store'
import type { DateKey } from './types'

type Tab = 'today' | 'history' | 'baby' | 'settings'
type Overlay =
  | null
  | { kind: 'report'; dateKey: DateKey; origin: 'today' | 'history' }
  | { kind: 'supplies' }

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: '今天', icon: '🏡' },
  { key: 'history', label: '歷史', icon: '📅' },
  { key: 'baby', label: '寶寶', icon: '👶' },
  { key: 'settings', label: '設定', icon: '⚙️' },
]

export default function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AppProvider>
          <AppShell />
        </AppProvider>
      </ConfirmProvider>
    </ToastProvider>
  )
}

function AppShell() {
  const { ready, loadError, babies, currentBaby, settings, selectBaby } = useApp()
  const { toast } = useToast()
  const todayKey = useTodayKey()

  const [tab, setTab] = useState<Tab>('today')
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [historyDate, setHistoryDate] = useState<DateKey | null>(null)
  const [unlocked, setUnlocked] = useState(false)
  const [babyPickerOpen, setBabyPickerOpen] = useState(false)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [updating, setUpdating] = useState(false)

  const onUnlock = useCallback(() => setUnlocked(true), [])

  // 切換分頁時關閉覆蓋畫面，避免長輩不知道自己在哪一頁
  useEffect(() => {
    setOverlay(null)
  }, [tab])

  useEffect(() => subscribeToPwaUpdate(setUpdateAvailable), [])

  useEffect(() => {
    if (!settings.pinEnabled) return
    const relock = () => {
      if (document.visibilityState === 'hidden') setUnlocked(false)
    }
    document.addEventListener('visibilitychange', relock)
    window.addEventListener('pagehide', relock)
    return () => {
      document.removeEventListener('visibilitychange', relock)
      window.removeEventListener('pagehide', relock)
    }
  }, [settings.pinEnabled])

  const title = useMemo(() => {
    if (overlay?.kind === 'report') return '傳給家長'
    if (overlay?.kind === 'supplies') return '用品補充'
    switch (tab) {
      case 'today':
        return formatFullDate(todayKey)
      case 'history':
        return '歷史紀錄'
      case 'baby':
        return '寶寶資料'
      case 'settings':
        return '設定'
    }
  }, [overlay, tab, todayKey])

  if (!ready) {
    return <div className="boot-screen">載入中…</div>
  }

  if (loadError) {
    return (
      <div className="app">
        <main className="app-main">
          <Notice kind="warn">{loadError}</Notice>
        </main>
      </div>
    )
  }

  if (settings.pinEnabled && !unlocked) {
    return <LockScreen settings={settings} onUnlock={onUnlock} />
  }

  if (babies.length === 0) {
    return <Onboarding />
  }

  const showBabySwitcher = babies.length > 1

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="screen-title">{title}</h1>
        {tab === 'today' && currentBaby && (
          <div className="baby-bar">
            {showBabySwitcher ? (
              <button type="button" className="baby-chip" onClick={() => setBabyPickerOpen(true)}>
                <span className="baby-avatar" aria-hidden="true">
                  {currentBaby.photo ? (
                    <img src={currentBaby.photo} alt="" className="baby-avatar" style={{ border: 'none' }} />
                  ) : (
                    '👶'
                  )}
                </span>
                <span>{currentBaby.nickname}</span>
                <span aria-hidden="true">▾</span>
              </button>
            ) : (
              <div className="baby-chip" style={{ border: 'none', background: 'transparent', paddingLeft: 0 }}>
                <span className="baby-avatar" aria-hidden="true">
                  {currentBaby.photo ? (
                    <img src={currentBaby.photo} alt="" className="baby-avatar" style={{ border: 'none' }} />
                  ) : (
                    '👶'
                  )}
                </span>
                <span>
                  {currentBaby.nickname}
                  {formatAge(currentBaby.birthday) && (
                    <span style={{ fontWeight: 600, color: 'var(--text-2)' }}>
                      　{formatAge(currentBaby.birthday)}
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>
        )}
      </header>

      <main className="app-main">
        {updateAvailable && (
          <Notice kind="info" icon="🆕">
            <span>
              App 有新版本。
              <button
                type="button"
                className="btn btn-primary btn-sm mt-8"
                disabled={updating}
                onClick={async () => {
                  setUpdating(true)
                  try {
                    await applyPwaUpdate()
                  } catch (error) {
                    console.error(error)
                    setUpdating(false)
                  }
                }}
              >
                {updating ? '更新中…' : '儲存完成後，按這裡更新'}
              </button>
            </span>
          </Notice>
        )}
        {overlay?.kind === 'report' && currentBaby ? (
          <ReportScreen
            dateKey={overlay.dateKey}
            backLabel={overlay.origin === 'history' ? '回到歷史紀錄' : '回到今天'}
            onBack={() => setOverlay(null)}
          />
        ) : overlay?.kind === 'supplies' ? (
          <SuppliesScreen onBack={() => setOverlay(null)} />
        ) : tab === 'today' ? (
          <TodayScreen
            dateKey={todayKey}
            onOpenReport={() => setOverlay({ kind: 'report', dateKey: todayKey, origin: 'today' })}
            onOpenSupplies={() => setOverlay({ kind: 'supplies' })}
          />
        ) : tab === 'history' ? (
          <HistoryScreen
            todayKey={todayKey}
            selectedDate={historyDate ?? todayKey}
            onSelectDate={setHistoryDate}
            onOpenReport={(dateKey) => setOverlay({ kind: 'report', dateKey, origin: 'history' })}
          />
        ) : tab === 'baby' ? (
          <BabyScreen />
        ) : (
          <SettingsScreen />
        )}
      </main>

      <nav className="bottom-nav" aria-label="主要功能">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setOverlay(null)
              setTab(t.key)
            }}
            aria-current={tab === t.key && overlay === null ? 'page' : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              {t.icon}
            </span>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <Sheet open={babyPickerOpen} title="換一位寶寶" icon="👶" onClose={() => setBabyPickerOpen(false)}>
        {babies.map((b) => (
          <button
            key={b.id}
            type="button"
            className={`baby-list-item${b.id === currentBaby?.id ? ' is-current' : ''}`}
            onClick={async () => {
              try {
                await selectBaby(b.id)
                setBabyPickerOpen(false)
              } catch (error) {
                console.error(error)
                toast('切換寶寶失敗，請再試一次', 'error')
              }
            }}
          >
            <span className="bl-avatar" aria-hidden="true">
              {b.photo ? <img src={b.photo} alt="" className="bl-avatar" style={{ border: 'none' }} /> : '👶'}
            </span>
            <span style={{ flex: 1 }}>
              <span className="bl-name" style={{ display: 'block' }}>
                {b.nickname}
              </span>
              <span className="bl-sub">{formatAge(b.birthday) ?? '　'}</span>
            </span>
            {b.id === currentBaby?.id && (
              <span className="badge badge-done">
                <span aria-hidden="true">✓</span>使用中
              </span>
            )}
          </button>
        ))}
      </Sheet>
    </div>
  )
}

/** 第一次打開 App：只問最少的資料，讓阿嬤能馬上開始記錄。 */
function Onboarding() {
  const { saveBaby, updateSettings, reloadAll } = useApp()
  const { toast } = useToast()
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleCreate() {
    const name = nickname.trim()
    if (!name) {
      setError('請填寫寶寶的暱稱')
      return
    }
    setBusy(true)
    try {
      await saveBaby({ nickname: name })
      toast(`已新增「${name}」，可以開始記錄了`, 'ok')
    } catch (e) {
      console.error(e)
      toast('新增失敗，請再試一次', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleDemo() {
    setBusy(true)
    try {
      await loadDemoData()
      await updateSettings({ demoLoaded: true })
      await reloadAll()
      toast('已載入示範資料', 'ok')
    } catch (e) {
      console.error(e)
      toast('載入示範資料失敗', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app">
      <main className="app-main" style={{ paddingTop: 32, paddingBottom: 32 }}>
        <div className="text-center" style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 64 }} aria-hidden="true">
            🍼
          </div>
          <h1 className="screen-title">保母寶寶生活紀錄</h1>
          <p className="screen-sub">先填寫寶寶的暱稱，就可以開始記錄了。</p>
        </div>

        <Card>
          <TextField
            label="寶寶暱稱"
            value={nickname}
            onChange={(v) => {
              setNickname(v)
              setError('')
            }}
            placeholder="例如：妍妍"
            maxLength={20}
            error={error}
            hint="其他資料（照片、生日、家長聯絡方式）之後可以在「寶寶」頁補上。"
          />
          <button type="button" className="btn btn-primary" onClick={handleCreate} disabled={busy}>
            ✅ 開始使用
          </button>
        </Card>

        <Card title="想先看看怎麼用？" icon="🧪">
          <p className="hint-text" style={{ marginTop: 0 }}>
            可以載入示範寶寶「妍妍」一整天的紀錄，看看畫面長什麼樣子。之後在「設定」裡可以一鍵清除。
          </p>
          <button type="button" className="btn btn-ghost" onClick={handleDemo} disabled={busy}>
            ➕ 載入示範資料
          </button>
        </Card>

        <Notice kind="plain" icon="🔒">
          所有資料都存在您自己的手機裡，不需要註冊、不會上傳，沒有網路也可以使用。
        </Notice>
      </main>
    </div>
  )
}
