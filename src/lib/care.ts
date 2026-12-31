import type { AnyRecord, CareRecord, DateKey, MilkData, SleepData } from '../types'
import { dateKeyOf, formatShortDate, formatTime, shiftDateKey } from './datetime'

// 沒喝完且沒量剩餘量時，只知道準備了多少，不能當作全部喝下。
export function consumedMilk(data: MilkData): number | null {
  if (data.finished) return data.ml
  if (data.leftMl === undefined) return null
  return Math.max(0, data.ml - data.leftMl)
}

export function sleepInterval({ startAt, endAt }: SleepData): string {
  if (!endAt) return formatTime(startAt)
  const day = dateKeyOf(startAt)
  const endDay = dateKeyOf(endAt)
  const prefix = day === endDay ? '' : shiftDateKey(day, 1) === endDay ? '隔天 ' : formatShortDate(endDay) + ' '
  return `${formatTime(startAt)}～${prefix}${formatTime(endAt)}`
}

export function latestOf<T extends AnyRecord['type']>(records: AnyRecord[], type: T, until = Infinity) {
  return records.reduce<CareRecord<T> | undefined>((last, record) => {
    if (record.type !== type || record.at > until || (last && last.at > record.at)) return last
    return record as CareRecord<T>
  }, undefined)
}

// 只銜接昨晚的睡眠。後來的起床、到托或離托，均代表舊的未結束紀錄要回歷史補登。
export function activeSleep(records: AnyRecord[], day: DateKey, now: number) {
  const last = latestOf(records, 'sleep', now)
  if (!last || last.data.endAt) return
  if (last.dateKey !== day && (last.dateKey !== shiftDateKey(day, -1) || now - last.at >= 86400000)) return
  const checkedInOrOut = records.some(r =>
    (r.type === 'leave' || r.type === 'arrive') && r.at <= now &&
    (r.at > last.at || (r.at === last.at && r.createdAt > last.createdAt)),
  )
  return checkedInOrOut ? undefined : last
}
