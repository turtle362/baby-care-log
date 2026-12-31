/**
 * 由當天的紀錄自動算出「今日概況」。
 * 所有統計都從紀錄推導，阿嬤不需要重複填寫任何一項。
 */

import type {
  AnyRecord,
  CareRecord,
  DayMeta,
  HealthData,
  MealData,
  MedData,
  MilkData,
  MoodData,
  PoopData,
  Settings,
  SleepData,
  SupplyItem,
  TempData,
  WaterData,
} from '../types'
import { formatTime } from './datetime'
import { consumedMilk } from './care'
import {
  FOOD_TYPE,
  HEALTH,
  MOOD,
  SLEEP_QUALITY,
  labelOf,
  labelsOf,
  tempLevel,
  type TempLevel,
} from './labels'

export interface PoopFlag {
  time: string
  reasons: string[]
}

export interface DaySummary {
  weather?: DayMeta['weather']
  weatherOther?: string
  dayNote?: string

  arriveAt?: number
  leaveAt?: number

  milkCount: number
  milkTotalMl: number
  milkUnknownCount: number

  meals: CareRecord<'meal'>[]
  mealBrief: string[]

  peeCount: number
  poopCount: number
  poopFlags: PoopFlag[]

  waterCount: number
  waterTotalMl: number

  diaperCount: number

  /** 已完成的睡眠總時間（毫秒） */
  sleepTotalMs: number
  sleepCount: number
  /** 最近一筆睡眠若尚無起床時間，由畫面另行判斷是否仍在睡。 */
  ongoingSleep?: CareRecord<'sleep'>
  sleepQualities: string[]

  moodLabels: string[]
  healthLabels: string[]
  healthRecords: CareRecord<'health'>[]

  maxTemp?: { celsius: number; at: number; level: TempLevel }
  tempRecords: CareRecord<'temp'>[]
  hasTempAlert: boolean

  medRecords: CareRecord<'med'>[]
  /** 有建立但還沒服用的藥 */
  medNotTaken: CareRecord<'med'>[]

  pendingSupplies: SupplyItem[]

  bathCount: number
  otherCount: number

  /** 需要提醒家長注意的事項，集中整理，用字溫和不製造恐慌 */
  attention: string[]
}

export function hasDayMetaContent(meta: DayMeta | null | undefined): boolean {
  return Boolean(meta?.weather || meta?.note?.trim())
}

export function milkTotalText(summary: DaySummary): string {
  const { milkUnknownCount, milkTotalMl, milkCount } = summary
  if (milkUnknownCount === 0) return `總計 ${milkTotalMl} ml`
  if (milkUnknownCount === milkCount) return '實喝量未記錄'
  return `已知 ${milkTotalMl} ml，另有 ${milkUnknownCount} 次實喝量不明`
}

function isType<T extends AnyRecord['type']>(r: AnyRecord, t: T): r is CareRecord<T> {
  return r.type === t
}

export function buildDaySummary(
  records: AnyRecord[],
  meta: DayMeta | null,
  supplies: SupplyItem[],
  settings: Settings,
): DaySummary {
  const sorted = [...records].sort((a, b) => a.at - b.at)

  const s: DaySummary = {
    weather: meta?.weather,
    weatherOther: meta?.weatherOther,
    dayNote: meta?.note?.trim(),
    milkCount: 0,
    milkTotalMl: 0,
    milkUnknownCount: 0,
    meals: [],
    mealBrief: [],
    peeCount: 0,
    poopCount: 0,
    poopFlags: [],
    waterCount: 0,
    waterTotalMl: 0,
    diaperCount: 0,
    sleepTotalMs: 0,
    sleepCount: 0,
    sleepQualities: [],
    moodLabels: [],
    healthLabels: [],
    healthRecords: [],
    tempRecords: [],
    hasTempAlert: false,
    medRecords: [],
    medNotTaken: [],
    pendingSupplies: supplies.filter((x) => x.status !== 'done'),
    bathCount: 0,
    otherCount: 0,
    attention: [],
  }

  const moodSet = new Set<string>()
  const healthSet = new Set<string>()
  const qualitySet = new Set<string>()

  for (const r of sorted) {
    if (isType(r, 'arrive')) {
      if (s.arriveAt === undefined) s.arriveAt = r.at
    } else if (isType(r, 'leave')) {
      s.leaveAt = r.at // 以最後一次為準
    } else if (isType(r, 'milk')) {
      const d = r.data as MilkData
      s.milkCount += 1
      const consumed = consumedMilk(d)
      if (consumed === null) s.milkUnknownCount += 1
      else s.milkTotalMl += consumed
      if (d.spitUp === 'much') s.attention.push(`${formatTime(r.at)} 喝奶後吐奶較多`)
    } else if (isType(r, 'meal')) {
      const d = r.data as MealData
      s.meals.push(r)
      const parts = [d.foodName, ...labelsOf(FOOD_TYPE, d.foodTypes, d.foodTypeOther)]
        .filter(Boolean)
        .join('、')
      s.mealBrief.push(parts)
      if (d.discomfort) {
        s.attention.push(
          `${formatTime(r.at)} 用餐後有不適或疑似過敏反應${d.discomfortNote ? `（${d.discomfortNote}）` : ''}`,
        )
      }
    } else if (isType(r, 'pee')) {
      s.peeCount += 1
    } else if (isType(r, 'poop')) {
      const d = r.data as PoopData
      s.poopCount += 1
      const reasons: string[] = []
      if (d.status === 'watery') reasons.push('水便')
      if (d.smell === 'abnormal') reasons.push('氣味異常')
      if (d.redBottom) reasons.push('紅屁股')
      if (reasons.length) s.poopFlags.push({ time: formatTime(r.at), reasons })
    } else if (isType(r, 'diaper')) {
      s.diaperCount += 1
    } else if (isType(r, 'water')) {
      const d = r.data as WaterData
      s.waterCount += 1
      if (typeof d.ml === 'number') s.waterTotalMl += d.ml
    } else if (isType(r, 'sleep')) {
      const d = r.data as SleepData
      s.ongoingSleep = undefined
      if (d.endAt && d.endAt > d.startAt) {
        s.sleepTotalMs += Math.round((d.endAt - d.startAt) / 60000) * 60000
        s.sleepCount += 1
      } else {
        s.ongoingSleep = r
      }
      if (d.quality) qualitySet.add(labelOf(SLEEP_QUALITY, d.quality, d.qualityOther))
    } else if (isType(r, 'temp')) {
      const d = r.data as TempData
      s.tempRecords.push(r)
      const level = tempLevel(d.celsius, settings.tempMildThreshold, settings.tempAlertThreshold)
      if (!s.maxTemp || d.celsius > s.maxTemp.celsius) {
        s.maxTemp = { celsius: d.celsius, at: r.at, level }
      }
    } else if (isType(r, 'med')) {
      const d = r.data as MedData
      s.medRecords.push(r)
      if (!d.taken) s.medNotTaken.push(r)
    } else if (isType(r, 'mood')) {
      const d = r.data as MoodData
      for (const m of d.moods) moodSet.add(labelOf(MOOD, m, d.moodOther))
    } else if (isType(r, 'health')) {
      const d = r.data as HealthData
      s.healthRecords.push(r)
      for (const c of d.conditions) healthSet.add(labelOf(HEALTH, c, d.conditionOther))
    } else if (isType(r, 'bath')) {
      s.bathCount += 1
    } else if (isType(r, 'other')) {
      s.otherCount += 1
    }
  }

  s.moodLabels = [...moodSet]
  s.healthLabels = [...healthSet]
  s.sleepQualities = [...qualitySet].filter(Boolean)

  if (s.maxTemp && s.maxTemp.level === 'high') {
    s.hasTempAlert = true
    s.attention.push(`${formatTime(s.maxTemp.at)} 體溫 ${s.maxTemp.celsius.toFixed(1)}°C，體溫偏高`)
  }
  for (const f of s.poopFlags) {
    s.attention.push(`${f.time} 排便：${f.reasons.join('、')}`)
  }
  for (const h of s.healthRecords) {
    const d = h.data as HealthData
    const bad = d.conditions.filter((c) => c !== 'good')
    if (bad.length) {
      s.attention.push(`${formatTime(h.at)} 健康觀察：${labelsOf(HEALTH, bad, d.conditionOther).join('、')}`)
    }
  }
  for (const m of s.medNotTaken) {
    const d = m.data as MedData
    s.attention.push(`${d.scheduledAt ? `${formatTime(d.scheduledAt)} ` : ''}${d.name || '藥品'} 尚未服用`)
  }

  return s
}
