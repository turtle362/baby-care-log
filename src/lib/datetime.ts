/**
 * 時間處理，全部以台北時間（Asia/Taipei）為準。
 * 台灣自 1980 年起沒有日光節約時間，固定 UTC+8，
 * 因此直接用固定位移換算，比 Intl 逐次解析更快也更好預測。
 */

import type { DateKey, Period, PeriodSetting } from '../types'

export const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000

export interface TaipeiParts {
  year: number
  month: number // 1-12
  day: number
  hour: number
  minute: number
  /** 0=星期日 */
  weekday: number
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 把 epoch 毫秒換算成台北時間的各欄位 */
export function toTaipei(epoch: number): TaipeiParts {
  const d = new Date(epoch + TAIPEI_OFFSET_MS)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: d.getUTCDay(),
  }
}

/** epoch → 'YYYY-MM-DD'（台北） */
export function dateKeyOf(epoch: number): DateKey {
  const p = toTaipei(epoch)
  return `${p.year}-${pad2(p.month)}-${pad2(p.day)}`
}

/** 今天的 dateKey */
export function todayKey(now: number = Date.now()): DateKey {
  return dateKeyOf(now)
}

/** 'YYYY-MM-DD' + 時分 → epoch 毫秒 */
export function epochFrom(dateKey: DateKey, hour: number, minute: number): number {
  const [y, m, d] = dateKey.split('-').map(Number)
  return Date.UTC(y, m - 1, d, hour, minute, 0, 0) - TAIPEI_OFFSET_MS
}

/** dateKey 的當天起訖 epoch（含頭不含尾） */
export function dayRange(dateKey: DateKey): [number, number] {
  const start = epochFrom(dateKey, 0, 0)
  return [start, start + 24 * 60 * 60 * 1000]
}

/** dateKey 位移天數 */
export function shiftDateKey(dateKey: DateKey, days: number): DateKey {
  return dateKeyOf(epochFrom(dateKey, 12, 0) + days * 24 * 60 * 60 * 1000)
}

export const WEEKDAY_ZH = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

/** '2026年7月25日 星期六' */
export function formatFullDate(dateKey: DateKey): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return `${y}年${m}月${d}日 ${WEEKDAY_ZH[wd]}`
}

/** '7月25日' */
export function formatShortDate(dateKey: DateKey): string {
  const [, m, d] = dateKey.split('-').map(Number)
  return `${m}月${d}日`
}

/** '星期六' */
export function weekdayOf(dateKey: DateKey): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  return WEEKDAY_ZH[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
}

/** epoch → '08:03' */
export function formatTime(epoch: number): string {
  const p = toTaipei(epoch)
  return `${pad2(p.hour)}:${pad2(p.minute)}`
}

/** epoch → 'HH:MM' 供 <input type="time"> 使用 */
export const toTimeInputValue = formatTime

/** 毫秒 → '1小時15分鐘' */
export function formatDuration(ms: number): string {
  if (ms < 0) ms = 0
  const totalMin = Math.round(ms / 60000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h === 0) return `${m}分鐘`
  if (m === 0) return `${h}小時`
  return `${h}小時${m}分鐘`
}

/** 依設定判斷時段 */
export function periodOf(epoch: number, periods: PeriodSetting): Period {
  const p = toTaipei(epoch)
  const mins = p.hour * 60 + p.minute
  const toMin = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number)
    return h * 60 + m
  }
  const morning = toMin(periods.morningStart)
  const noon = toMin(periods.noonStart)
  const evening = toMin(periods.eveningStart)
  const night = toMin(periods.nightStart)

  if (mins >= night || mins < morning) return 'night'
  if (mins >= evening) return 'evening'
  if (mins >= noon) return 'noon'
  return 'morning'
}

export const PERIOD_LABEL: Record<Period, string> = {
  morning: '早上',
  noon: '中午',
  evening: '晚上',
  night: '夜間',
}

export const PERIOD_ORDER: Period[] = ['morning', 'noon', 'evening', 'night']

/** 由出生日期算出年齡文字，例如 '3歲5個月25天' */
export function formatAge(birthday: string | undefined, now: number = Date.now()): string | null {
  if (!birthday) return null
  const [by, bm, bd] = birthday.split('-').map(Number)
  if (!by || !bm || !bd || !Number.isFinite(now)) return null

  // 防止損壞的備份資料（例如 2026-02-31）被 Date 自動進位後算出錯誤年齡。
  const birthDate = new Date(Date.UTC(by, bm - 1, bd))
  if (
    birthDate.getUTCFullYear() !== by ||
    birthDate.getUTCMonth() + 1 !== bm ||
    birthDate.getUTCDate() !== bd
  ) {
    return null
  }

  const t = toTaipei(now)
  const todayUtc = Date.UTC(t.year, t.month - 1, t.day)
  const birthUtc = birthDate.getTime()
  if (birthUtc > todayUtc) return null

  // 每個月齡週期都從原始生日推算；若該月沒有相同日期，就採當月最後一天。
  // 例如 1 月 31 日到 2 月 28 日算滿 1 個月，閏日生日到隔年 2 月 28 日算滿 1 歲。
  const anniversaryOf = (completedMonths: number) => {
    const monthIndex = bm - 1 + completedMonths
    const year = by + Math.floor(monthIndex / 12)
    const month = monthIndex % 12
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    return Date.UTC(year, month, Math.min(bd, lastDay))
  }

  let months = (t.year - by) * 12 + (t.month - bm)
  let anniversaryUtc = anniversaryOf(months)
  if (anniversaryUtc > todayUtc) {
    months -= 1
    anniversaryUtc = anniversaryOf(months)
  }
  if (months < 0) return null

  const days = Math.max(0, Math.floor((todayUtc - anniversaryUtc) / 86400000))

  const y = Math.floor(months / 12)
  const m = months % 12
  if (y === 0 && m === 0) return `${days}天`
  if (y === 0) return `${m}個月${days}天`
  return `${y}歲${m}個月${days}天`
}

/** 產生檔名用的時間戳，例如 20260725-1432 */
export function fileStamp(epoch: number = Date.now()): string {
  const p = toTaipei(epoch)
  return `${p.year}${pad2(p.month)}${pad2(p.day)}-${pad2(p.hour)}${pad2(p.minute)}`
}

/** 取得該月份的所有 dateKey，並補齊成整週（星期日開頭）供日曆使用 */
export function monthGrid(year: number, month: number): (DateKey | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const startWeekday = first.getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const cells: (DateKey | null)[] = []
  for (let i = 0; i < startWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${pad2(month)}-${pad2(d)}`)
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}
