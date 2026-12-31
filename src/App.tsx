/** App 外框：頁首、分頁切換、底部導覽列、首次使用引導與 PIN 鎖。 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Card, ConfirmProvider, Notice, Sheet, ToastProvider, useToast } from './components/ui'
import { TextField } from './components/fields'
import { BackupRestore } from './components/BackupRestore'
import { Icon } from './components/Icon'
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

const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: '今天' },
  { key: 'history', label: '歷史' },
  { key: 'baby', label: '寶寶' },
  { key: 'settings', label: '設定' },
]

export default function App() {
  return <AppProvider><AppGate /></AppProvider>
}

function AppGate() {
  const { ready, loadError, settings } = useApp()
  const [unlocked, setUnlocked] = useState(false)
  const onUnlock = useCallback(() => setUnlocked(true), [])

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

  if (!ready) {
    return <div className="boot-screen">載入中…</div>
  }

  if (loadError) {
    return (
      <div className="app">
        <main className="app-main">
          <Notice kind="warn">{loadError}</Notice>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>重新載入</button>
        </main>
      </div>
    )
  }

  if (settings.pinEnabled && !unlocked) {
    return <LockScreen settings={settings} onUnlock={onUnlock} />
  }

  // 上鎖時一起卸載確認對話框與通知，避免內容出現在 PIN 畫面。
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AppShell />
      </ConfirmProvider>
    </ToastProvider>
  )
}

function AppShell() {
  const { babies, currentBaby, selectBaby } = useApp()
  const { toast } = useToast()
  const todayKey = useTodayKey()

  const [tab, setTab] = useState<Tab>('today')
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [historyDate, setHistoryDate] = useState<DateKey | null>(null)
  const [babyPickerOpen, setBabyPickerOpen] = useState(false)
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const [updating, setUpdating] = useState(false)

  useLayoutEffect(() => { window.scrollTo(0, 0) }, [tab, overlay, currentBaby?.id])
  useEffect(() => subscribeToPwaUpdate(setUpdateAvailable), [])

  const title = useMemo(() => {
    if (overlay?.kind === 'report') return '傳給家長'
    if (overlay?.kind === 'supplies') return '用品補充'
    switch (tab) {
      case 'today':
        return currentBaby?.nickname ?? '今天'
      case 'history':
        return '歷史紀錄'
      case 'baby':
        return '寶寶資料'
      case 'settings':
        return '設定'
    }
  }, [overlay, tab, currentBaby?.nickname])

  if (babies.length === 0) {
    return <Onboarding />
  }

  const home = tab === 'today' && !overlay
  const canSwitch = !overlay && (home || tab === 'history') && babies.length > 1
  const age = home ? formatAge(currentBaby?.birthday) : null
  const subtitle = home ? formatFullDate(todayKey)
    : overlay?.kind === 'report' ? formatFullDate(overlay.dateKey)
    : overlay || tab === 'history' ? currentBaby?.nickname : null

  return (
    <div className={home ? 'app app-today' : 'app'}>
      <header className="app-header">
        {home && currentBaby && (
          <span className="baby-avatar" aria-hidden="true">
            {currentBaby.photo ? <img src={currentBaby.photo} alt="" /> : Array.from(currentBaby.nickname)[0]}
          </span>
        )}
        <div className="header-copy">
          <h1 className="screen-title">
            {overlay?.kind === 'report' ? currentBaby?.nickname + ' · ' : ''}{title}
            {age && <span className="header-age">{age}</span>}
          </h1>
          {subtitle && <p className="screen-sub">{subtitle}</p>}
        </div>
        {canSwitch && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBabyPickerOpen(true)}>
            換寶寶
          </button>
        )}
      </header>

      <main className="app-main">
        {updateAvailable && (
          <Notice kind="info">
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
                    toast('更新未完成，請連上網路再試一次。', 'error')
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
            key={JSON.stringify([currentBaby.id, overlay.dateKey])}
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
            onOpenReport={(dateKey) => {
              setHistoryDate(dateKey)
              setOverlay({ kind: 'report', dateKey, origin: 'history' })
            }}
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
            <Icon name={t.key} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      <Sheet open={babyPickerOpen} title="換一位寶寶" onClose={() => setBabyPickerOpen(false)}>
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
              {b.photo ? <img src={b.photo} alt="" className="bl-avatar" style={{ border: 'none' }} /> : Array.from(b.nickname)[0]}
            </span>
            <span style={{ flex: 1 }}>
              <span className="bl-name" style={{ display: 'block' }}>
                {b.nickname}
              </span>
              <span className="bl-sub">{formatAge(b.birthday) ?? '　'}</span>
            </span>
            {b.id === currentBaby?.id && (
              <span className="badge badge-done">
                使用中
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
    <div className="app onboarding">
      <main className="app-main">
        <div className="text-center" style={{ marginBottom: 20 }}>
          <img className="app-mark" src={import.meta.env.BASE_URL + 'favicon.svg'} alt="" width="64" height="64" />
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
            hint="照片、生日和聯絡方式可在「寶寶」頁補上。"
          />
          <button type="button" className="btn btn-primary" onClick={handleCreate} disabled={busy}>
            開始使用
          </button>
        </Card>

        <div className="stack-12">
          <BackupRestore busy={busy} setBusy={setBusy} />
          <button type="button" className="btn btn-ghost" onClick={handleDemo} disabled={busy}>
            載入示範資料
          </button>
        </div>
        <p className="hint-text">示範資料可在「設定」清除。紀錄只存在這台裝置，離線也能用，請定期備份。</p>
      </main>
    </div>
  )
}
