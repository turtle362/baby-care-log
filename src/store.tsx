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
import { dateKeyOf, todayKey } from './lib/datetime'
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
  getDayMeta: (babyId: ID, dateKey: DateKey) => Promise<DayMeta | undefined>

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

  const getDayMeta = useCallback<AppContextValue['getDayMeta']>(
    (babyId, dateKey) => dayMetasDB.get(`${babyId}__${dateKey}`),
    [],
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
      getDayMeta,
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
      getDayMeta,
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

/** 讀取某位寶寶某一天的紀錄，資料變更時自動重新查詢 */
export function useDayRecords(babyId: ID | undefined, dateKey: DateKey) {
  const { revision } = useApp()
  const [attempt, setAttempt] = useState(0)
  const queryKey = babyId ? `${babyId}__${dateKey}` : ''
  const [state, setState] = useState<{ key: string; records: AnyRecord[]; loading: boolean; error: string | null }>({
    key: '',
    records: [],
    loading: true,
    error: null,
  })

  useEffect(() => {
    let cancelled = false
    if (!babyId) {
      setState({ key: '', records: [], loading: false, error: null })
      return
    }
    setState({ key: queryKey, records: [], loading: true, error: null })
    recordsDB
      .byDay(babyId, dateKey)
      .then((rs) => {
        if (cancelled) return
        rs.sort((a, b) => a.at - b.at || a.createdAt - b.createdAt)
        setState({ key: queryKey, records: rs, loading: false, error: null })
      })
      .catch((e) => {
        console.error(e)
        if (!cancelled) setState({ key: queryKey, records: [], loading: false, error: '無法讀取紀錄' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt, babyId, dateKey, queryKey, revision])

  const retry = () => setAttempt((value) => value + 1)
  if (state.key !== queryKey) return { records: [], loading: Boolean(babyId), error: null, retry }
  return { records: state.records, loading: state.loading, error: state.error, retry }
}

/** 讀取某位寶寶某一天的每日基本資料（天氣、備註） */
export function useDayMeta(babyId: ID | undefined, dateKey: DateKey) {
  const { revision } = useApp()
  const [attempt, setAttempt] = useState(0)
  const queryKey = babyId ? `${babyId}__${dateKey}` : ''
  const [state, setState] = useState<{ key: string; meta: DayMeta | null; loading: boolean; error: string | null }>({
    key: '',
    meta: null,
    loading: true,
    error: null,
  })

  useEffect(() => {
    let cancelled = false
    if (!babyId) {
      setState({ key: '', meta: null, loading: false, error: null })
      return
    }
    setState({ key: queryKey, meta: null, loading: true, error: null })
    dayMetasDB
      .get(`${babyId}__${dateKey}`)
      .then((m) => {
        if (!cancelled) setState({ key: queryKey, meta: m ?? null, loading: false, error: null })
      })
      .catch((e) => {
        console.error(e)
        if (!cancelled) setState({ key: queryKey, meta: null, loading: false, error: '無法讀取每日資料' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt, babyId, dateKey, queryKey, revision])

  const retry = () => setAttempt((value) => value + 1)
  if (state.key !== queryKey) return { meta: null, loading: Boolean(babyId), error: null, retry }
  return { meta: state.meta, loading: state.loading, error: state.error, retry }
}

/** 讀取日期區間內的紀錄，供歷史日曆使用 */
export function useRangeRecords(babyId: ID | undefined, fromKey: DateKey, toKey: DateKey) {
  const { revision } = useApp()
  const [attempt, setAttempt] = useState(0)
  const queryKey = babyId ? `${babyId}__${fromKey}__${toKey}` : ''
  const [state, setState] = useState<{ key: string; records: AnyRecord[]; loading: boolean; error: string | null }>({
    key: '',
    records: [],
    loading: true,
    error: null,
  })

  useEffect(() => {
    let cancelled = false
    if (!babyId) {
      setState({ key: '', records: [], loading: false, error: null })
      return
    }
    setState({ key: queryKey, records: [], loading: true, error: null })
    recordsDB
      .byRange(babyId, fromKey, toKey)
      .then((rs) => {
        if (!cancelled) setState({ key: queryKey, records: rs, loading: false, error: null })
      })
      .catch((e) => {
        console.error(e)
        if (!cancelled) setState({ key: queryKey, records: [], loading: false, error: '無法讀取日曆紀錄' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt, babyId, fromKey, toKey, queryKey, revision])

  const retry = () => setAttempt((value) => value + 1)
  if (state.key !== queryKey) return { records: [], loading: Boolean(babyId), error: null, retry }
  return { records: state.records, loading: state.loading, error: state.error, retry }
}

/** 讀取日期區間內的天氣／每日備註，讓只有每日資料的日期也會出現在日曆上。 */
export function useRangeDayMetas(babyId: ID | undefined, fromKey: DateKey, toKey: DateKey) {
  const { revision } = useApp()
  const [attempt, setAttempt] = useState(0)
  const queryKey = babyId ? `${babyId}__${fromKey}__${toKey}` : ''
  const [state, setState] = useState<{ key: string; metas: DayMeta[]; loading: boolean; error: string | null }>({
    key: '',
    metas: [],
    loading: true,
    error: null,
  })

  useEffect(() => {
    let cancelled = false
    if (!babyId) {
      setState({ key: '', metas: [], loading: false, error: null })
      return
    }
    setState({ key: queryKey, metas: [], loading: true, error: null })
    dayMetasDB
      .byBaby(babyId)
      .then((items) => {
        if (cancelled) return
        setState({
          key: queryKey,
          metas: items.filter((item) => item.dateKey >= fromKey && item.dateKey <= toKey),
          loading: false,
          error: null,
        })
      })
      .catch((error) => {
        console.error(error)
        if (!cancelled) setState({ key: queryKey, metas: [], loading: false, error: '無法讀取日曆每日資料' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt, babyId, fromKey, toKey, queryKey, revision])

  const retry = () => setAttempt((value) => value + 1)
  if (state.key !== queryKey) return { metas: [], loading: Boolean(babyId), error: null, retry }
  return { metas: state.metas, loading: state.loading, error: state.error, retry }
}

/** 跨午夜後仍能找到尚未結束的睡眠。 */
export function useOngoingSleep(babyId: ID | undefined, refreshKey: string) {
  const { revision } = useApp()
  const queryKey = babyId ? `${babyId}__${refreshKey}` : ''
  const [state, setState] = useState<{ key: string; record: AnyRecord | null; loading: boolean }>({
    key: '',
    record: null,
    loading: true,
  })

  useEffect(() => {
    let cancelled = false
    if (!babyId) {
      setState({ key: '', record: null, loading: false })
      return
    }
    setState({ key: queryKey, record: null, loading: true })
    recordsDB
      .ongoingSleepByBaby(babyId)
      .then((record) => {
        if (!cancelled) setState({ key: queryKey, record: record ?? null, loading: false })
      })
      .catch((e) => {
        console.error(e)
        if (!cancelled) setState({ key: queryKey, record: null, loading: false })
      })
    return () => {
      cancelled = true
    }
  }, [babyId, queryKey, refreshKey, revision])

  if (state.key !== queryKey) return { record: null, loading: Boolean(babyId) }
  return { record: state.record, loading: state.loading }
}

/**
 * 現在時間，預設每 20 秒更新一次。
 * 用來顯示「已經睡了多久」，也讓跨過午夜時首頁自動換到新的一天。
 */
export function useNow(intervalMs = 20000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    const onVisible = () => {
      if (document.visibilityState === 'visible') setNow(Date.now())
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [intervalMs])
  return now
}

/** 今天的日期，跨過午夜會自動更新 */
export function useTodayKey(): DateKey {
  const now = useNow(20000)
  const [key, setKey] = useState(() => todayKey())
  const ref = useRef(key)
  useEffect(() => {
    const next = todayKey(now)
    if (next !== ref.current) {
      ref.current = next
      setKey(next)
    }
  }, [now])
  return key
}
