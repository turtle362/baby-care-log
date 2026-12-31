/** 匯出 CSV 備份。加上 BOM，讓 Excel 直接開啟不會變亂碼。 */

import type { AnyRecord, Baby, DayMeta, MedData, Settings, SleepData, SupplyItem } from '../types'
import { PERIOD_LABEL, dateKeyOf, formatFullDate, formatTime, periodOf } from './datetime'
import { describeRecord, displayAtOf, timeTextOf } from './describe'
import { hasDayMetaContent } from './summary'
import { RECORD_META, SUPPLY_ITEM, SUPPLY_STATUS, WEATHER, labelOf } from './labels'

function cell(v: unknown): string {
  let s = v === undefined || v === null ? '' : String(v)
  // 避免使用者輸入 =、+、-、@ 等內容時，被試算表當成公式執行。
  if (/^\s*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(cell).join(',')).join('\r\n')
}

/** Excel 開啟 UTF-8 CSV 需要 BOM，否則中文會變成亂碼。用逸出字元寫，避免編輯器把它吃掉。 */
const BOM = '\uFEFF'

export function recordsToCsv(
  records: AnyRecord[],
  babies: Baby[],
  metas: DayMeta[],
  settings: Settings,
): string {
  const babyName = new Map(babies.map((b) => [b.id, b.nickname]))
  const metaMap = new Map(metas.map((m) => [m.id, m]))

  const header = [
    '日期',
    '星期與日期',
    '時段',
    '時間',
    '預定服藥時間',
    '實際服藥時間',
    '寶寶',
    '紀錄類型',
    '內容',
    '備註',
    '天氣',
    '當日備註',
  ]
  const rows: unknown[][] = [header]
  const daysWithRecords = new Set<string>()

  const sorted = [...records].sort(
    (a, b) => a.dateKey.localeCompare(b.dateKey) || displayAtOf(a) - displayAtOf(b),
  )
  for (const r of sorted) {
    const meta = metaMap.get(`${r.babyId}__${r.dateKey}`)
    const med = r.type === 'med' ? (r.data as MedData) : null
    daysWithRecords.add(`${r.babyId}__${r.dateKey}`)
    rows.push([
      r.dateKey,
      formatFullDate(r.dateKey),
      PERIOD_LABEL[periodOf(displayAtOf(r), settings.periods)],
      timeTextOf(r),
      med?.scheduledAt ? formatTime(med.scheduledAt) : '',
      med?.taken ? formatTime(r.at) : '',
      babyName.get(r.babyId) ?? r.babyId,
      RECORD_META[r.type].label,
      // 匯出的是永久保存的紀錄，不在檔案中寫入會過時的即時睡眠狀態。
      r.type === 'sleep' && !(r.data as SleepData).endAt ? '尚未記錄起床時間' : describeRecord(r, settings),
      r.note ?? '',
      meta?.weather ? labelOf(WEATHER, meta.weather, meta.weatherOther) : '',
      meta?.note ?? '',
    ])
  }

  // 即使某天只有天氣或每日備註、沒有生活紀錄，也不能在完整 CSV 中遺失。
  for (const meta of [...metas].sort((a, b) => a.dateKey.localeCompare(b.dateKey))) {
    if (!hasDayMetaContent(meta) || daysWithRecords.has(`${meta.babyId}__${meta.dateKey}`)) continue
    rows.push([
      meta.dateKey,
      formatFullDate(meta.dateKey),
      '',
      '',
      '',
      '',
      babyName.get(meta.babyId) ?? meta.babyId,
      '每日資料',
      '',
      '',
      meta.weather ? labelOf(WEATHER, meta.weather, meta.weatherOther) : '',
      meta.note ?? '',
    ])
  }

  return BOM + toCsv(rows)
}

export function suppliesToCsv(supplies: SupplyItem[], babies: Baby[]): string {
  const babyName = new Map(babies.map((b) => [b.id, b.nickname]))
  const rows: unknown[][] = [['建立日期', '寶寶', '用品', '剩餘情況', '需要數量', '提醒日期', '狀態', '備註']]
  for (const s of [...supplies].sort((a, b) => a.createdAt - b.createdAt)) {
    rows.push([
      formatFullDate(dateKeyOf(s.createdAt)),
      babyName.get(s.babyId) ?? s.babyId,
      labelOf(SUPPLY_ITEM, s.item, s.itemOther),
      s.remaining ?? '',
      s.qty ?? '',
      s.remindDate ?? '',
      labelOf(SUPPLY_STATUS, s.status),
      s.note ?? '',
    ])
  }
  return BOM + toCsv(rows)
}
