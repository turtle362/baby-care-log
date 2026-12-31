/**
 * 全域資料狀態。
 *
 * 設計原則：資料表永遠是唯一真相，畫面上的資料靠 revision 觸發重新查詢。
 * 這樣任何一處寫入後，時間軸、摘要、歷史都會自動同步，不會有兩份不一致的狀態。
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  babiesDB,
  deleteBabyData,
  dayMetasDB,
  isStorageSupported,
  recordsDB,
  requestPersistentStorage,
  settingsDB,
  suppliesDB,
} from './db'
import { DEFAULT_SETTINGS } from './defaults'
import { dateKeyOf, dayRange, shiftDateKey, todayKey } from './lib/datetime'
import { uid } from './lib/uid'
import type { AnyRecord, Baby, DateKey, DayMeta, ID, Settings, SupplyItem } from './types'

export { DEFAULT_SETTINGS }

interface AppContextValue {
  ready: boolean
  loadError: string | null

  babies: Baby[]
  currentBaby: Baby | null
  settings: Settings
  supplies: SupplyItem[]
  /** 任何資料變更都會 +1，畫面用它決定要不要重新查詢 */
  revision: number

  selectBaby: (id: ID) => Promise<void>
  saveBaby: (b: Partial<Baby> & { nickname: string; id?: ID }) => Promise<Baby>
  deleteBaby: (id: ID) => Promise<void>

  saveRecord: (r: AnyRecord) => Promise<void>
  deleteRecord: (id: ID) => Promise<void>

  saveDayMeta: (m: DayMeta) => Promise<void>

  saveSupply: (s: SupplyItem) => Promise<void>
  deleteSupply: (id: ID) => Promise<void>

  updateSettings: (patch: Partial<Omit<Settings, 'id'>>) => Promise<void>
  reloadAll: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [babies, setBabies] = useState<Baby[]>([])
  const [supplies, setSupplies] = useState<SupplyItem[]>([])
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [revision, setRevision] = useState(0)
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS)
  const settingsWriteQueue = useRef<Promise<void>>(Promise.resolve())

  const bump = useCallback(() => setRevision((r) => r + 1), [])

  const loadCore = useCallback(async () => {
    const [bs, st, sp] = await Promise.all([babiesDB.all(), settingsDB.get(), suppliesDB.all()])
    bs.sort((a, b) => a.createdAt - b.createdAt)
    const merged: Settings = { ...DEFAULT_SETTINGS, ...(st ?? {}), id: 'app' }
    // 目前選的寶寶若已被刪除，自動改選第一位
    if (!merged.currentBabyId || !bs.some((b) => b.id === merged.currentBabyId)) {
      merged.currentBabyId = bs[0]?.id
    }
    setBabies(bs)
    setSupplies(sp)
    setSettings(merged)
    settingsRef.current = merged
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!isStorageSupported()) {
        setLoadError('這個瀏覽器不支援本機資料庫，無法儲存紀錄。請改用 Safari 或 Chrome。')
        setReady(true)
        return
      }
      try {
        await loadCore()
        void requestPersistentStorage()
      } catch (e) {
        console.error(e)
        if (!cancelled) setLoadError(e instanceof Error ? e.message : '資料載入失敗')
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loadCore])

  const updateSettings = useCallback<AppContextValue['updateSettings']>(
    async (patch) => {
      const write = settingsWriteQueue.current.then(async () => {
        const next: Settings = {
          ...settingsRef.current,
          ...patch,
          id: 'app',
          updatedAt: Date.now(),
        }
        await settingsDB.put(next)
        settingsRef.current = next
        setSettings(next)
      })
      // 下一次寫入仍要等這次完成；失敗不應讓整條佇列永久卡住。
      settingsWriteQueue.current = write.catch(() => undefined)
      await write
    },
    [],
  )

  const selectBaby = useCallback<AppContextValue['selectBaby']>(
    async (id) => {
      await updateSettings({ currentBabyId: id })
      bump()
    },
    [updateSettings, bump],
  )

  const saveBaby = useCallback<AppContextValue['saveBaby']>(
    async (input) => {
      const now = Date.now()
      const existing = input.id ? babies.find((b) => b.id === input.id) : undefined
      const baby: Baby = {
        id: existing?.id ?? input.id ?? uid('baby'),
        nickname: input.nickname.trim(),
        name: input.name?.trim() || undefined,
        photo: input.photo || undefined,
        birthday: input.birthday || undefined,
        contact: input.contact?.trim() || undefined,
        careNotes: input.careNotes?.trim() || undefined,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      }
      await babiesDB.put(baby)
      const next = existing
        ? babies.map((b) => (b.id === baby.id ? baby : b))
        : [...babies, baby].sort((a, b) => a.createdAt - b.createdAt)
      setBabies(next)
      if (!existing) {
        // 第一位寶寶自動成為目前選擇
        await updateSettings({ currentBabyId: baby.id })
      }
      bump()
      return baby
    },
    [babies, updateSettings, bump],
  )

  const deleteBaby = useCallback<AppContextValue['deleteBaby']>(
    async (id) => {
      await deleteBabyData(id)
      const next = babies.filter((b) => b.id !== id)
      setBabies(next)
      setSupplies((prev) => prev.filter((s) => s.babyId !== id))
      if (settings.currentBabyId === id) {
        await updateSettings({ currentBabyId: next[0]?.id })
      }
      bump()
    },
    [babies, settings.currentBabyId, updateSettings, bump],
  )

  const saveRecord = useCallback<AppContextValue['saveRecord']>(
    async (r) => {
      const normalized: AnyRecord = { ...r, dateKey: dateKeyOf(r.at), updatedAt: Date.now() }
      await recordsDB.put(normalized)
      bump()
    },
    [bump],
  )

  const deleteRecord = useCallback<AppContextValue['deleteRecord']>(
    async (id) => {
      await recordsDB.remove(id)
      bump()
    },
    [bump],
  )

  const saveDayMeta = useCallback<AppContextValue['saveDayMeta']>(
    async (m) => {
      await dayMetasDB.put({ ...m, updatedAt: Date.now() })
      bump()
    },
    [bump],
  )

  const saveSupply = useCallback<AppContextValue['saveSupply']>(
    async (s) => {
      const toSave = { ...s, updatedAt: Date.now() }
      await suppliesDB.put(toSave)
      setSupplies((prev) => {
        const idx = prev.findIndex((x) => x.id === toSave.id)
        return idx >= 0 ? prev.map((x) => (x.id === toSave.id ? toSave : x)) : [...prev, toSave]
      })
      bump()
    },
    [bump],
  )

  const deleteSupply = useCallback<AppContextValue['deleteSupply']>(
    async (id) => {
      await suppliesDB.remove(id)
      setSupplies((prev) => prev.filter((s) => s.id !== id))
      bump()
    },
    [bump],
  )

  const reloadAll = useCallback(async () => {
    await loadCore()
    bump()
  }, [loadCore, bump])

  const currentBaby = useMemo(
    () => babies.find((b) => b.id === settings.currentBabyId) ?? null,
    [babies, settings.currentBabyId],
  )

  // 套用字體大小設定
  useEffect(() => {
    document.documentElement.dataset.font = settings.fontScale
  }, [settings.fontScale])

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      loadError,
      babies,
      currentBaby,
      settings,
      supplies,
      revision,
      selectBaby,
      saveBaby,
      deleteBaby,
      saveRecord,
      deleteRecord,
      saveDayMeta,
      saveSupply,
      deleteSupply,
      updateSettings,
      reloadAll,
    }),
    [
      ready,
      loadError,
      babies,
      currentBaby,
      settings,
      supplies,
      revision,
      selectBaby,
      saveBaby,
      deleteBaby,
      saveRecord,
      deleteRecord,
      saveDayMeta,
      saveSupply,
      deleteSupply,
      updateSettings,
      reloadAll,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp 必須在 AppProvider 內使用')
  return ctx
}

// ─────────────────────────── 常用的資料 hook ───────────────────────────

/** 同一個查詢更新時保留畫面；切日期或寶寶時，舊資料不可出現在新標題下。 */
function useCareQuery<T>(key: string, read: () => Promise<T>, errorMessage: string) {
  const { revision } = useApp()
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ key: string; token: string; data?: T; error?: string }>()
  const token = `${revision}:${attempt}`

  useEffect(() => {
    if (!key) return
    let cancelled = false
    read().then(
      (data) => {
        if (!cancelled) setState({ key, token, data })
      },
      (error) => {
        console.error(error)
        if (!cancelled) setState({ key, token, error: errorMessage })
      },
    )
    return () => { cancelled = true }
  }, [key, token, read, errorMessage])

  const current = state?.key === key ? state : undefined
  const loading = Boolean(key) && current?.token !== token
  return {
    data: current?.data,
    loading,
    error: loading ? undefined : current?.error,
    retry: () => setAttempt((value) => value + 1),
  }
}

const NO_RECORDS: AnyRecord[] = []
const NO_DAYS: DateKey[] = []
const NO_METAS: DayMeta[] = []

export function useDayRecords(babyId: ID | undefined, dateKey: DateKey, includeYesterday = false) {
  const read = useCallback(async () => {
    if (!babyId) return NO_RECORDS
    const records = includeYesterday
      ? await recordsDB.byRange(babyId, shiftDateKey(dateKey, -1), dateKey)
      : await recordsDB.byDay(babyId, dateKey)
    return records.sort((a, b) => a.at - b.at || a.createdAt - b.createdAt)
  }, [babyId, dateKey, includeYesterday])
  const key = babyId ? JSON.stringify([babyId, dateKey, includeYesterday]) : ''
  const { data = NO_RECORDS, ...status } = useCareQuery(key, read, '無法讀取紀錄')
  const records = useMemo(
    () => includeYesterday ? data.filter(r => r.dateKey === dateKey) : data,
    [includeYesterday, data, dateKey],
  )
  return { records, recent: data, ...status }
}

export function useDayMeta(babyId: ID | undefined, dateKey: DateKey) {
  const key = babyId ? `${babyId}__${dateKey}` : ''
  const read = useCallback(() => dayMetasDB.get(key), [key])
  const { data, ...status } = useCareQuery(key, read, '無法讀取每日資料')
  return { meta: data ?? null, ...status }
}

export function useCalendar(babyId: ID | undefined, from: DateKey, to: DateKey) {
  const key = babyId ? JSON.stringify([babyId, from, to]) : ''
  const read = useCallback(async () => {
    if (!babyId) return { days: NO_DAYS, metas: NO_METAS }
    const [days, metas] = await Promise.all([
      recordsDB.daysInRange(babyId, from, to),
      dayMetasDB.byRange(babyId, from, to),
    ])
    return { days, metas: metas.filter(meta => meta.babyId === babyId) }
  }, [babyId, from, to])
  const { data, ...status } = useCareQuery(key, read, '無法讀取日曆標記')
  return { days: data?.days ?? NO_DAYS, metas: data?.metas ?? NO_METAS, ...status }
}

/**
 * 現在時間，預設每 20 秒更新一次。
 * 用來顯示「已經睡了多久」。後台暫停更新，回到前台立即校時。
 */
export function useNow(intervalMs = 20000): number {
  const { revision } = useApp()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { setNow(Date.now()) }, [revision])
  useEffect(() => {
    const id = window.setInterval(() => { if (!document.hidden) setNow(Date.now()) }, intervalMs)
    const onVisible = () => {
      if (document.visibilityState === 'visible') setNow(Date.now())
    }
    window.addEventListener('pageshow', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('pageshow', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return now
}

/** 今天的日期，跨過午夜會自動更新 */
export function useTodayKey(): DateKey {
  const [key, setKey] = useState(() => todayKey())
  useEffect(() => {
    let timer: number
    const refresh = () => {
      window.clearTimeout(timer)
      const now = Date.now()
      const today = todayKey(now)
      setKey(today)
      const [, nextMidnight] = dayRange(today)
      timer = window.setTimeout(refresh, nextMidnight - now + 50)
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [])
  return key
}
