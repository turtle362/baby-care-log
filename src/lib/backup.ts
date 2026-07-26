/**
 * 備份與還原。
 * 備份檔是一般的 JSON，存在使用者自己選擇的位置，不會上傳到任何地方。
 * 還原時一定先讓使用者選擇「合併」或「取代」，不會直接蓋掉現有資料。
 */

import { babiesDB, dayMetasDB, recordsDB, restoreDataAtomically, settingsDB, suppliesDB } from '../db'
import { DEFAULT_SETTINGS } from '../defaults'
import type { AnyRecord, Baby, BackupFile, DayMeta, RecordType, Settings, SupplyItem } from '../types'
import { dateKeyOf } from './datetime'
import {
  AMOUNT3,
  DIAPER_CONTENT,
  EAT_AMOUNT,
  FOOD_TYPE,
  HEALTH,
  MEAL_KIND,
  MED_FORM,
  MILK_KIND,
  MOOD,
  POOP_SMELL,
  POOP_STATUS,
  RECORD_META,
  SEVERITY,
  SLEEP_QUALITY,
  SPIT_UP,
  SUPPLY_ITEM,
  SUPPLY_STATUS,
  TEMP_METHOD,
  WEATHER,
  type Choice,
} from './labels'

export async function createBackup(): Promise<BackupFile> {
  const [babies, records, dayMetas, supplies, settings] = await Promise.all([
    babiesDB.all(),
    recordsDB.all(),
    dayMetasDB.all(),
    suppliesDB.all(),
    settingsDB.get(),
  ])

  const safeSettings: Partial<Settings> | undefined = settings
    ? {
        fontScale: settings.fontScale,
        tempMildThreshold: settings.tempMildThreshold,
        tempAlertThreshold: settings.tempAlertThreshold,
        periods: settings.periods,
        lastMilkMl: settings.lastMilkMl,
        lastMilkKind: settings.lastMilkKind,
        lastMealFood: settings.lastMealFood,
        lastMealFoodTypes: settings.lastMealFoodTypes,
        // PIN 不放進備份檔，避免備份檔外流時被推算
      }
    : undefined

  return {
    app: 'baby-care-log',
    version: 1,
    exportedAt: Date.now(),
    babies,
    records,
    dayMetas,
    supplies,
    settings: safeSettings,
  }
}

export interface BackupPreview {
  file: BackupFile
  babyCount: number
  recordCount: number
  supplyCount: number
  exportedAt: number
  babyNames: string[]
}

type UnknownObject = Record<string, unknown>

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function isObject(value: unknown): value is UnknownObject {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === 'string'
}

function valuesOf(list: Choice[]): Set<string> {
  return new Set(list.map((item) => item.value))
}

function isOneOf(value: unknown, allowed: Set<string>): value is string {
  return typeof value === 'string' && allowed.has(value)
}

function isStringArray(value: unknown, allowed?: Set<string>): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === 'string' && (!allowed || allowed.has(item)))
  )
}

function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_KEY_RE.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const check = new Date(Date.UTC(year, month - 1, day))
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  )
}

function fail(message: string): never {
  throw new Error(`備份檔內容有問題：${message}。請改選由本 App 匯出的完整備份檔。`)
}

const RECORD_TYPES = new Set(Object.keys(RECORD_META) as RecordType[])
const WEATHER_VALUES = valuesOf(WEATHER)
const AMOUNT_VALUES = valuesOf(AMOUNT3)
const MILK_VALUES = valuesOf(MILK_KIND)
const SPIT_UP_VALUES = valuesOf(SPIT_UP)
const MEAL_VALUES = valuesOf(MEAL_KIND)
const EAT_VALUES = valuesOf(EAT_AMOUNT)
const FOOD_VALUES = valuesOf(FOOD_TYPE)
const POOP_STATUS_VALUES = valuesOf(POOP_STATUS)
const POOP_SMELL_VALUES = valuesOf(POOP_SMELL)
const DIAPER_VALUES = valuesOf(DIAPER_CONTENT)
const SLEEP_VALUES = valuesOf(SLEEP_QUALITY)
const TEMP_METHOD_VALUES = valuesOf(TEMP_METHOD)
const MED_VALUES = valuesOf(MED_FORM)
const MOOD_VALUES = valuesOf(MOOD)
const HEALTH_VALUES = valuesOf(HEALTH)
const SEVERITY_VALUES = valuesOf(SEVERITY)
const SUPPLY_VALUES = valuesOf(SUPPLY_ITEM)
const SUPPLY_STATUS_VALUES = valuesOf(SUPPLY_STATUS)

function validRecordData(type: RecordType, data: unknown): boolean {
  if (!isObject(data)) return false
  switch (type) {
    case 'arrive':
    case 'bath':
      return true
    case 'leave':
      return isOptionalString(data.pickedUpBy)
    case 'pee':
      return isOneOf(data.amount, AMOUNT_VALUES)
    case 'poop':
      return (
        isOneOf(data.amount, AMOUNT_VALUES) &&
        isOneOf(data.status, POOP_STATUS_VALUES) &&
        isOptionalString(data.statusOther) &&
        typeof data.redBottom === 'boolean' &&
        isOneOf(data.smell, POOP_SMELL_VALUES)
      )
    case 'diaper':
      return isOneOf(data.content, DIAPER_VALUES)
    case 'milk':
      return (
        isFiniteNumber(data.ml) &&
        data.ml > 0 &&
        data.ml <= 1000 &&
        isOneOf(data.kind, MILK_VALUES) &&
        isOptionalString(data.kindOther) &&
        typeof data.finished === 'boolean' &&
        (data.leftMl === undefined || (isFiniteNumber(data.leftMl) && data.leftMl >= 0 && data.leftMl <= data.ml)) &&
        (data.spitUp === undefined || isOneOf(data.spitUp, SPIT_UP_VALUES))
      )
    case 'meal':
      return (
        isOneOf(data.mealKind, MEAL_VALUES) &&
        isOptionalString(data.mealKindOther) &&
        isOptionalString(data.foodName) &&
        isStringArray(data.foodTypes, FOOD_VALUES) &&
        isOptionalString(data.foodTypeOther) &&
        isOneOf(data.amount, EAT_VALUES) &&
        typeof data.discomfort === 'boolean' &&
        isOptionalString(data.discomfortNote)
      )
    case 'water':
      return data.ml === undefined || (isFiniteNumber(data.ml) && data.ml >= 0 && data.ml <= 2000)
    case 'sleep':
      return (
        isFiniteNumber(data.startAt) &&
        (data.endAt === undefined || (isFiniteNumber(data.endAt) && data.endAt > data.startAt)) &&
        (data.quality === undefined || isOneOf(data.quality, SLEEP_VALUES)) &&
        isOptionalString(data.qualityOther)
      )
    case 'temp':
      return (
        isFiniteNumber(data.celsius) &&
        data.celsius >= 30 &&
        data.celsius <= 45 &&
        isOneOf(data.method, TEMP_METHOD_VALUES) &&
        isOptionalString(data.methodOther) &&
        typeof data.rechecked === 'boolean' &&
        typeof data.notifiedParent === 'boolean'
      )
    case 'med':
      return (
        typeof data.name === 'string' &&
        isOneOf(data.form, MED_VALUES) &&
        isOptionalString(data.formOther) &&
        typeof data.dose === 'string' &&
        (data.scheduledAt === undefined || isFiniteNumber(data.scheduledAt)) &&
        typeof data.taken === 'boolean' &&
        isOptionalString(data.afterCondition)
      )
    case 'mood':
      return isStringArray(data.moods, MOOD_VALUES) && data.moods.length > 0 && isOptionalString(data.moodOther)
    case 'health':
      return (
        isStringArray(data.conditions, HEALTH_VALUES) &&
        data.conditions.length > 0 &&
        isOptionalString(data.conditionOther) &&
        (data.times === undefined || (isFiniteNumber(data.times) && data.times >= 0 && data.times <= 99)) &&
        (data.severity === undefined || isOneOf(data.severity, SEVERITY_VALUES)) &&
        isOptionalString(data.handling) &&
        typeof data.notifiedParent === 'boolean'
      )
    case 'other':
      return typeof data.content === 'string' && data.content.trim().length > 0
  }
}

function cleanSettings(value: unknown): Partial<Settings> | undefined {
  if (value === undefined) return undefined
  if (!isObject(value)) fail('設定資料格式不正確')

  const clean: Partial<Settings> = {}
  if (value.fontScale !== undefined) {
    if (value.fontScale !== 'normal' && value.fontScale !== 'large') fail('字體設定不正確')
    clean.fontScale = value.fontScale
  }
  if (value.tempMildThreshold !== undefined) {
    if (!isFiniteNumber(value.tempMildThreshold) || value.tempMildThreshold < 30 || value.tempMildThreshold > 45) {
      fail('微燒門檻不正確')
    }
    clean.tempMildThreshold = value.tempMildThreshold
  }
  if (value.tempAlertThreshold !== undefined) {
    if (!isFiniteNumber(value.tempAlertThreshold) || value.tempAlertThreshold < 30 || value.tempAlertThreshold > 45) {
      fail('體溫提醒門檻不正確')
    }
    clean.tempAlertThreshold = value.tempAlertThreshold
  }
  const mild = clean.tempMildThreshold ?? DEFAULT_SETTINGS.tempMildThreshold
  const alert = clean.tempAlertThreshold ?? DEFAULT_SETTINGS.tempAlertThreshold
  if (alert <= mild) fail('體溫提醒門檻必須高於微燒門檻')

  if (value.periods !== undefined) {
    if (!isObject(value.periods)) fail('時段設定格式不正確')
    const periods = {
      morningStart: value.periods.morningStart,
      noonStart: value.periods.noonStart,
      eveningStart: value.periods.eveningStart,
      nightStart: value.periods.nightStart,
    }
    if (!Object.values(periods).every((time) => typeof time === 'string' && TIME_RE.test(time))) {
      fail('時段時間格式不正確')
    }
    const minutes = Object.values(periods).map((time) => {
      const [hour, minute] = (time as string).split(':').map(Number)
      return hour * 60 + minute
    })
    if (!(minutes[0] < minutes[1] && minutes[1] < minutes[2] && minutes[2] < minutes[3])) {
      fail('時段順序不正確')
    }
    clean.periods = periods as Settings['periods']
  }
  if (value.lastMilkMl !== undefined) {
    if (!isFiniteNumber(value.lastMilkMl) || value.lastMilkMl <= 0 || value.lastMilkMl > 1000) fail('常用奶量不正確')
    clean.lastMilkMl = value.lastMilkMl
  }
  if (value.lastMilkKind !== undefined) {
    if (!isOneOf(value.lastMilkKind, MILK_VALUES)) fail('常用奶類不正確')
    clean.lastMilkKind = value.lastMilkKind as Settings['lastMilkKind']
  }
  if (value.lastMealFood !== undefined) {
    if (typeof value.lastMealFood !== 'string') fail('常用餐點不正確')
    clean.lastMealFood = value.lastMealFood
  }
  if (value.lastMealFoodTypes !== undefined) {
    if (!isStringArray(value.lastMealFoodTypes, FOOD_VALUES)) fail('常用食物種類不正確')
    clean.lastMealFoodTypes = value.lastMealFoodTypes
  }
  return clean
}

export function parseBackup(text: string): BackupPreview {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('這個檔案不是有效的備份檔，請確認選到的是本 App 匯出的 .json 檔。')
  }
  if (!isObject(json) || json.app !== 'baby-care-log' || !Array.isArray(json.babies) || !Array.isArray(json.records)) {
    throw new Error('這個檔案不是本 App 的備份檔，無法還原。')
  }
  if (json.version !== 1) fail(`不支援的備份版本（${String(json.version ?? '未標示')}）`)
  if (!Array.isArray(json.dayMetas) || !Array.isArray(json.supplies)) fail('每日資料或用品資料缺漏')

  const babies: Baby[] = json.babies.map((value, index) => {
    if (
      !isObject(value) ||
      typeof value.id !== 'string' ||
      !value.id ||
      typeof value.nickname !== 'string' ||
      !value.nickname.trim() ||
      !isOptionalString(value.name) ||
      !isOptionalString(value.photo) ||
      !isOptionalString(value.birthday) ||
      !isOptionalString(value.contact) ||
      !isOptionalString(value.careNotes) ||
      !isFiniteNumber(value.createdAt) ||
      !isFiniteNumber(value.updatedAt)
    ) {
      fail(`第 ${index + 1} 位寶寶資料不完整`)
    }
    if (value.birthday !== undefined && !isDateKey(value.birthday)) fail(`第 ${index + 1} 位寶寶的生日不正確`)
    if (
      value.photo !== undefined &&
      !/^data:image\/(?:jpeg|png|webp);base64,/i.test(value.photo)
    ) {
      fail(`第 ${index + 1} 位寶寶的照片格式不正確`)
    }
    return { ...(value as unknown as Baby), nickname: value.nickname.trim() }
  })
  const babyIds = new Set(babies.map((baby) => baby.id))
  if (babyIds.size !== babies.length) fail('寶寶資料有重複編號')

  const recordIds = new Set<string>()
  const records: AnyRecord[] = json.records.map((value, index) => {
    if (
      !isObject(value) ||
      typeof value.id !== 'string' ||
      recordIds.has(value.id) ||
      typeof value.babyId !== 'string' ||
      !babyIds.has(value.babyId) ||
      !isOneOf(value.type, RECORD_TYPES) ||
      !isFiniteNumber(value.at) ||
      !validRecordData(value.type as RecordType, value.data) ||
      !isOptionalString(value.note) ||
      !isFiniteNumber(value.createdAt) ||
      !isFiniteNumber(value.updatedAt)
    ) {
      fail(`第 ${index + 1} 筆生活紀錄格式不正確`)
    }
    recordIds.add(value.id)
    return {
      ...(value as unknown as AnyRecord),
      dateKey: dateKeyOf(value.at),
    }
  })

  const metaIds = new Set<string>()
  const dayMetas: DayMeta[] = json.dayMetas.map((value, index) => {
    if (
      !isObject(value) ||
      typeof value.babyId !== 'string' ||
      !babyIds.has(value.babyId) ||
      !isDateKey(value.dateKey) ||
      (value.weather !== undefined && !isOneOf(value.weather, WEATHER_VALUES)) ||
      !isOptionalString(value.weatherOther) ||
      !isOptionalString(value.note) ||
      !isFiniteNumber(value.updatedAt)
    ) {
      fail(`第 ${index + 1} 筆每日資料格式不正確`)
    }
    const id = `${value.babyId}__${value.dateKey}`
    if (metaIds.has(id)) fail('每日資料有重複日期')
    metaIds.add(id)
    return { ...(value as unknown as DayMeta), id }
  })

  const supplyIds = new Set<string>()
  const supplies: SupplyItem[] = json.supplies.map((value, index) => {
    if (
      !isObject(value) ||
      typeof value.id !== 'string' ||
      supplyIds.has(value.id) ||
      typeof value.babyId !== 'string' ||
      !babyIds.has(value.babyId) ||
      !isOneOf(value.item, SUPPLY_VALUES) ||
      !isOptionalString(value.itemOther) ||
      (value.item === 'other' && !(value.itemOther as string | undefined)?.trim()) ||
      !isOptionalString(value.remaining) ||
      !isOptionalString(value.qty) ||
      (value.remindDate !== undefined && !isDateKey(value.remindDate)) ||
      !isOptionalString(value.note) ||
      !isOneOf(value.status, SUPPLY_STATUS_VALUES) ||
      !isFiniteNumber(value.createdAt) ||
      !isFiniteNumber(value.updatedAt)
    ) {
      fail(`第 ${index + 1} 筆用品資料格式不正確`)
    }
    supplyIds.add(value.id)
    return value as unknown as SupplyItem
  })

  const settings = cleanSettings(json.settings)

  const clean: BackupFile = {
    app: 'baby-care-log',
    version: 1,
    exportedAt: isFiniteNumber(json.exportedAt) ? json.exportedAt : Date.now(),
    babies,
    records,
    dayMetas,
    supplies,
    settings,
  }

  return {
    file: clean,
    babyCount: babies.length,
    recordCount: records.length,
    supplyCount: supplies.length,
    exportedAt: clean.exportedAt,
    babyNames: babies.map((b) => b.nickname),
  }
}

export type RestoreMode = 'merge' | 'replace'

export interface RestoreResult {
  babies: number
  records: number
  supplies: number
  dayMetas: number
}

export async function restoreBackup(file: BackupFile, mode: RestoreMode): Promise<RestoreResult> {
  const currentSettings = (await settingsDB.get()) ?? DEFAULT_SETTINGS
  const existingBabies = mode === 'merge' ? await babiesDB.all() : []
  const finalBabyIds = new Set([...existingBabies, ...file.babies].map((baby) => baby.id))
  const currentBabyId = currentSettings.currentBabyId
  const nextCurrentBabyId =
    currentBabyId && finalBabyIds.has(currentBabyId)
      ? currentBabyId
      : file.babies[0]?.id ?? existingBabies[0]?.id

  const nextSettings: Settings = {
    ...DEFAULT_SETTINGS,
    ...currentSettings,
    ...(file.settings ?? {}),
    id: 'app',
    currentBabyId: nextCurrentBabyId,
    // PIN 永遠只保留目前裝置上的設定，備份檔不能覆寫。
    pinEnabled: currentSettings.pinEnabled,
    pinHash: currentSettings.pinHash,
    pinSalt: currentSettings.pinSalt,
    updatedAt: Date.now(),
  }

  await restoreDataAtomically(
    {
      babies: file.babies,
      records: file.records,
      dayMetas: file.dayMetas,
      supplies: file.supplies,
      settings: nextSettings,
    },
    mode === 'replace',
  )

  return {
    babies: file.babies.length,
    records: file.records.length,
    supplies: file.supplies.length,
    dayMetas: file.dayMetas.length,
  }
}

/** 距離上次備份幾天，用來溫和提醒使用者 */
export function daysSinceBackup(lastBackupAt: number | undefined, now = Date.now()): number | null {
  if (!lastBackupAt) return null
  return Math.floor((now - lastBackupAt) / 86400000)
}
