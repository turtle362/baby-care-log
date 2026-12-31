/**
 * IndexedDB 存取層。
 * 刻意不使用外部套件：程式碼不多、可完全掌握，也少一個離線時的相依風險。
 */

import type { AnyRecord, Baby, DateKey, DayMeta, ID, Settings, SupplyItem } from './types'

const DB_NAME = 'baby-care-log'
const DB_VERSION = 1

export const STORE = {
  babies: 'babies',
  records: 'records',
  dayMetas: 'dayMetas',
  supplies: 'supplies',
  settings: 'settings',
} as const

type StoreName = (typeof STORE)[keyof typeof STORE]

let dbPromise: Promise<IDBDatabase> | null = null

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    let settled = false

    const fail = (error: Error) => {
      if (settled) return
      settled = true
      dbPromise = null
      reject(error)
    }

    req.onupgradeneeded = () => {
      const db = req.result

      if (!db.objectStoreNames.contains(STORE.babies)) {
        db.createObjectStore(STORE.babies, { keyPath: 'id' })
      }

      if (!db.objectStoreNames.contains(STORE.records)) {
        const s = db.createObjectStore(STORE.records, { keyPath: 'id' })
        // 查詢某位寶寶某一天的紀錄，是最常用的查詢
        s.createIndex('babyId_dateKey', ['babyId', 'dateKey'])
        s.createIndex('babyId', 'babyId')
        s.createIndex('dateKey', 'dateKey')
      }

      if (!db.objectStoreNames.contains(STORE.dayMetas)) {
        const s = db.createObjectStore(STORE.dayMetas, { keyPath: 'id' })
        s.createIndex('babyId', 'babyId')
      }

      if (!db.objectStoreNames.contains(STORE.supplies)) {
        const s = db.createObjectStore(STORE.supplies, { keyPath: 'id' })
        s.createIndex('babyId', 'babyId')
      }

      if (!db.objectStoreNames.contains(STORE.settings)) {
        db.createObjectStore(STORE.settings, { keyPath: 'id' })
      }
    }

    req.onsuccess = () => {
      const db = req.result
      if (settled) {
        db.close()
        return
      }
      settled = true
      db.onclose = () => { dbPromise = null }
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }
    req.onerror = () => fail(req.error ?? new Error('無法開啟資料庫'))
    req.onblocked = () => fail(new Error('資料庫被其他分頁鎖住，請關掉其他開著的頁面再試一次。'))
  })
  return dbPromise
}

function tx<T>(
  store: StoreName | StoreName[],
  mode: IDBTransactionMode,
  fn: (t: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode)
        let result: T
        t.oncomplete = () => resolve(result)
        t.onerror = () => reject(t.error ?? new Error('資料庫操作失敗'))
        t.onabort = () => reject(t.error ?? new Error('資料庫操作被中斷'))
        let operation: Promise<T> | T
        try {
          operation = fn(t)
        } catch (error) {
          t.abort()
          reject(error)
          return
        }
        Promise.resolve(operation)
          .then((r) => {
            result = r
          })
          .catch((e) => {
            try {
              t.abort()
            } catch {
              /* 忽略重複 abort */
            }
            reject(e)
          })
      }),
  )
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('資料庫操作失敗'))
  })
}

// ────────────────────────────── 通用 ──────────────────────────────

async function getAllFrom<T>(store: StoreName): Promise<T[]> {
  return tx(store, 'readonly', (t) => reqToPromise<T[]>(t.objectStore(store).getAll()))
}

async function putInto<T>(store: StoreName, value: T): Promise<T> {
  await tx(store, 'readwrite', (t) => reqToPromise(t.objectStore(store).put(value)))
  return value
}

async function deleteFrom(store: StoreName, id: ID): Promise<void> {
  await tx(store, 'readwrite', (t) => reqToPromise(t.objectStore(store).delete(id)))
}

// ────────────────────────────── 寶寶 ──────────────────────────────

export const babiesDB = {
  all: () => getAllFrom<Baby>(STORE.babies),
  put: (b: Baby) => putInto(STORE.babies, b),
  remove: (id: ID) => deleteFrom(STORE.babies, id),
}

// ────────────────────────────── 紀錄 ──────────────────────────────

export const recordsDB = {
  all: () => getAllFrom<AnyRecord>(STORE.records),

  /** 某位寶寶某一天的所有紀錄 */
  byDay: (babyId: ID, dateKey: DateKey) =>
    tx(STORE.records, 'readonly', (t) =>
      reqToPromise<AnyRecord[]>(
        t.objectStore(STORE.records).index('babyId_dateKey').getAll(IDBKeyRange.only([babyId, dateKey])),
      ),
    ),

  byBaby: (babyId: ID) =>
    tx(STORE.records, 'readonly', (t) =>
      reqToPromise<AnyRecord[]>(t.objectStore(STORE.records).index('babyId').getAll(IDBKeyRange.only(babyId))),
    ),

  /** 日曆只需要日期，逐個不同的索引鍵讀取，不複製整月的紀錄內容。 */
  daysInRange: (babyId: ID, fromKey: DateKey, toKey: DateKey) =>
    tx(STORE.records, 'readonly', (t) =>
      new Promise<DateKey[]>((resolve, reject) => {
        const range = IDBKeyRange.bound([babyId, fromKey], [babyId, toKey])
        const request = t.objectStore(STORE.records).index('babyId_dateKey').openKeyCursor(range, 'nextunique')
        const days: DateKey[] = []
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const cursor = request.result
          if (!cursor) return resolve(days)
          days.push((cursor.key as [ID, DateKey])[1])
          cursor.continue()
        }
      }),
    ),

  /** 某位寶寶在日期區間內的紀錄（含頭含尾），供日曆與歷史查詢使用 */
  byRange: (babyId: ID, fromKey: DateKey, toKey: DateKey) =>
    tx(STORE.records, 'readonly', (t) =>
      reqToPromise<AnyRecord[]>(
        t
          .objectStore(STORE.records)
          .index('babyId_dateKey')
          .getAll(IDBKeyRange.bound([babyId, fromKey], [babyId, toKey])),
      ),
    ),

  get: (id: ID) => tx(STORE.records, 'readonly', (t) => reqToPromise<AnyRecord | undefined>(t.objectStore(STORE.records).get(id))),

  put: (r: AnyRecord) => putInto(STORE.records, r),

  putMany: (rs: AnyRecord[]) =>
    tx(STORE.records, 'readwrite', async (t) => {
      const s = t.objectStore(STORE.records)
      for (const r of rs) await reqToPromise(s.put(r))
      return rs.length
    }),

  remove: (id: ID) => deleteFrom(STORE.records, id),

  removeByBaby: (babyId: ID) =>
    tx(STORE.records, 'readwrite', async (t) => {
      const idx = t.objectStore(STORE.records).index('babyId')
      const keys = await reqToPromise<IDBValidKey[]>(idx.getAllKeys(IDBKeyRange.only(babyId)))
      const s = t.objectStore(STORE.records)
      for (const k of keys) await reqToPromise(s.delete(k as IDBValidKey))
      return keys.length
    }),
}

// ─────────────────────────── 每日基本資料 ───────────────────────────

export const dayMetasDB = {
  byRange: (babyId: ID, fromKey: DateKey, toKey: DateKey) =>
    tx(STORE.dayMetas, 'readonly', (t) =>
      reqToPromise<DayMeta[]>(
        t.objectStore(STORE.dayMetas).getAll(IDBKeyRange.bound(`${babyId}__${fromKey}`, `${babyId}__${toKey}`)),
      ),
    ),
  all: () => getAllFrom<DayMeta>(STORE.dayMetas),
  byBaby: (babyId: ID) =>
    tx(STORE.dayMetas, 'readonly', (t) =>
      reqToPromise<DayMeta[]>(t.objectStore(STORE.dayMetas).index('babyId').getAll(IDBKeyRange.only(babyId))),
    ),
  get: (id: ID) =>
    tx(STORE.dayMetas, 'readonly', (t) => reqToPromise<DayMeta | undefined>(t.objectStore(STORE.dayMetas).get(id))),
  put: (m: DayMeta) => putInto(STORE.dayMetas, m),
  putMany: (ms: DayMeta[]) =>
    tx(STORE.dayMetas, 'readwrite', async (t) => {
      const s = t.objectStore(STORE.dayMetas)
      for (const m of ms) await reqToPromise(s.put(m))
      return ms.length
    }),
  remove: (id: ID) => deleteFrom(STORE.dayMetas, id),
  removeByBaby: (babyId: ID) =>
    tx(STORE.dayMetas, 'readwrite', async (t) => {
      const idx = t.objectStore(STORE.dayMetas).index('babyId')
      const keys = await reqToPromise<IDBValidKey[]>(idx.getAllKeys(IDBKeyRange.only(babyId)))
      const s = t.objectStore(STORE.dayMetas)
      for (const k of keys) await reqToPromise(s.delete(k))
      return keys.length
    }),
}

// ────────────────────────────── 用品 ──────────────────────────────

export const suppliesDB = {
  all: () => getAllFrom<SupplyItem>(STORE.supplies),
  byBaby: (babyId: ID) =>
    tx(STORE.supplies, 'readonly', (t) =>
      reqToPromise<SupplyItem[]>(t.objectStore(STORE.supplies).index('babyId').getAll(IDBKeyRange.only(babyId))),
    ),
  put: (s: SupplyItem) => putInto(STORE.supplies, s),
  putMany: (items: SupplyItem[]) =>
    tx(STORE.supplies, 'readwrite', async (t) => {
      const s = t.objectStore(STORE.supplies)
      for (const i of items) await reqToPromise(s.put(i))
      return items.length
    }),
  remove: (id: ID) => deleteFrom(STORE.supplies, id),
  removeByBaby: (babyId: ID) =>
    tx(STORE.supplies, 'readwrite', async (t) => {
      const idx = t.objectStore(STORE.supplies).index('babyId')
      const keys = await reqToPromise<IDBValidKey[]>(idx.getAllKeys(IDBKeyRange.only(babyId)))
      const s = t.objectStore(STORE.supplies)
      for (const k of keys) await reqToPromise(s.delete(k))
      return keys.length
    }),
}

// ────────────────────────────── 設定 ──────────────────────────────

export const settingsDB = {
  get: () =>
    tx(STORE.settings, 'readonly', (t) => reqToPromise<Settings | undefined>(t.objectStore(STORE.settings).get('app'))),
  put: (s: Settings) => putInto(STORE.settings, s),
}

// ─────────────────────── 跨資料表原子操作 ───────────────────────

/** 備份只讀一次一致的快照，避免不同資料表處於儲存前後的不同時間點。 */
export function readSnapshot() {
  return tx(Object.values(STORE), 'readonly', async (t) => {
    const [babies, records, dayMetas, supplies, settings] = await Promise.all([
      reqToPromise<Baby[]>(t.objectStore(STORE.babies).getAll()),
      reqToPromise<AnyRecord[]>(t.objectStore(STORE.records).getAll()),
      reqToPromise<DayMeta[]>(t.objectStore(STORE.dayMetas).getAll()),
      reqToPromise<SupplyItem[]>(t.objectStore(STORE.supplies).getAll()),
      reqToPromise<Settings | undefined>(t.objectStore(STORE.settings).get('app')),
    ])
    return { babies, records, dayMetas, supplies, settings }
  })
}

/** 刪除寶寶及全部關聯資料；任一步失敗會整筆回滾。 */
export async function deleteBabyData(babyId: ID): Promise<void> {
  const stores: StoreName[] = [STORE.babies, STORE.records, STORE.dayMetas, STORE.supplies]
  await tx(stores, 'readwrite', async (t) => {
    const deleteIndexed = async (store: typeof STORE.records | typeof STORE.dayMetas | typeof STORE.supplies) => {
      const objectStore = t.objectStore(store)
      const keys = await reqToPromise<IDBValidKey[]>(objectStore.index('babyId').getAllKeys(IDBKeyRange.only(babyId)))
      for (const key of keys) await reqToPromise(objectStore.delete(key))
    }

    await deleteIndexed(STORE.records)
    await deleteIndexed(STORE.dayMetas)
    await deleteIndexed(STORE.supplies)
    await reqToPromise(t.objectStore(STORE.babies).delete(babyId))
  })
}

export interface RestoreBundle {
  babies: Baby[]
  records: AnyRecord[]
  dayMetas: DayMeta[]
  supplies: SupplyItem[]
  settings: Settings
}

/**
 * 以單一 IndexedDB transaction 合併或取代資料。
 * 容量不足、格式錯誤或任何寫入失敗時，瀏覽器會完整回滾。
 */
export async function restoreDataAtomically(bundle: RestoreBundle, replace: boolean): Promise<void> {
  const stores: StoreName[] = [STORE.babies, STORE.records, STORE.dayMetas, STORE.supplies, STORE.settings]
  await tx(stores, 'readwrite', async (t) => {
    if (replace) {
      for (const store of [STORE.babies, STORE.records, STORE.dayMetas, STORE.supplies] as const) {
        await reqToPromise(t.objectStore(store).clear())
      }
    }

    for (const baby of bundle.babies) await reqToPromise(t.objectStore(STORE.babies).put(baby))
    for (const record of bundle.records) await reqToPromise(t.objectStore(STORE.records).put(record))
    for (const meta of bundle.dayMetas) await reqToPromise(t.objectStore(STORE.dayMetas).put(meta))
    for (const supply of bundle.supplies) await reqToPromise(t.objectStore(STORE.supplies).put(supply))
    await reqToPromise(t.objectStore(STORE.settings).put(bundle.settings))
  })
}

// ─────────────────────── 整體清除（示範與維護用） ───────────────────────

export async function clearAllData(keepSettings = true): Promise<void> {
  const stores: StoreName[] = keepSettings
    ? [STORE.babies, STORE.records, STORE.dayMetas, STORE.supplies]
    : [STORE.babies, STORE.records, STORE.dayMetas, STORE.supplies, STORE.settings]
  await tx(stores, 'readwrite', async (t) => {
    for (const s of stores) await reqToPromise(t.objectStore(s).clear())
  })
}

/** 檢查瀏覽器是否支援 IndexedDB */
export function isStorageSupported(): boolean {
  return typeof indexedDB !== 'undefined'
}

/** 盡量請求持久化儲存，避免瀏覽器在空間不足時清掉資料 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      if (await navigator.storage.persisted()) return true
      return await navigator.storage.persist()
    }
  } catch {
    /* 不支援就算了，不影響使用 */
  }
  return false
}
