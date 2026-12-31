/**
 * 產生給家長看的每日報告。
 * 原則：沒有填寫的項目就不出現，不留空白欄位；
 * 需要注意的事情集中在最後，用字平實不製造恐慌。
 */

import type { AnyRecord, Baby, DateKey, DayMeta, Settings, SupplyItem } from '../types'
import { formatDuration, formatShortDate, todayKey } from './datetime'
import { displayAtOf, reportLineOf } from './describe'
import { SUPPLY_ITEM, WEATHER, labelOf } from './labels'
import { buildDaySummary, milkTotalText, type DaySummary } from './summary'
import { activeSleep } from './care'

export interface ReportInput {
  baby: Baby
  dateKey: DateKey
  records: AnyRecord[]
  meta: DayMeta | null
  supplies: SupplyItem[]
  settings: Settings
  now?: number
  isToday?: boolean
}

export interface ReportResult {
  title: string
  lines: string[]
  text: string
  summary: DaySummary
}

function supplyLabel(s: SupplyItem): string {
  const base = labelOf(SUPPLY_ITEM, s.item, s.itemOther)
  const extra = [s.qty, s.remaining].filter(Boolean).join('／')
  return extra ? `${base}（${extra}）` : base
}

export function buildReport(input: ReportInput): ReportResult {
  const { baby, dateKey, records, meta, supplies, settings } = input
  const now = input.now ?? Date.now()
  const isToday = input.isToday ?? dateKey === todayKey(now)
  const dayLabel = isToday ? '今日' : '當天'
  const summary = buildDaySummary(records, meta, isToday ? supplies : [], settings)
  const liveSleep = isToday ? activeSleep(records, dateKey, now) : undefined

  const title = `${baby.nickname} ${dateKey.slice(0, 4)}年${formatShortDate(dateKey)}生活紀錄`
  const lines: string[] = []

  // 天氣
  if (summary.weather) {
    lines.push(`天氣：${labelOf(WEATHER, summary.weather, summary.weatherOther)}`)
  }

  // 依時間排列的紀錄，睡眠中的那筆也會出現
  const sorted = [...records].sort((a, b) => displayAtOf(a) - displayAtOf(b))
  for (const r of sorted) {
    lines.push(reportLineOf(r, settings, { now, isCurrentDay: isToday && (r.type !== 'sleep' || liveSleep?.id === r.id) }))
  }

  // 統計區
  const stats: string[] = []
  if (summary.milkCount > 0) {
    stats.push(`${dayLabel}共喝奶 ${summary.milkCount} 次，${milkTotalText(summary)}`)
  }
  if (summary.peeCount > 0 || summary.poopCount > 0) {
    const bits: string[] = []
    if (summary.peeCount > 0) bits.push(`尿尿 ${summary.peeCount} 次`)
    if (summary.poopCount > 0) bits.push(`排便 ${summary.poopCount} 次`)
    stats.push(`${dayLabel}${bits.join('、')}`)
  }
  if (summary.sleepTotalMs > 0) {
    stats.push(`${dayLabel}睡眠共 ${formatDuration(summary.sleepTotalMs)}`)
  }
  if (summary.moodLabels.length) {
    stats.push(`${dayLabel}情緒：${summary.moodLabels.join('、')}`)
  }
  if (summary.healthLabels.length) {
    stats.push(`健康狀況：${summary.healthLabels.join('、')}`)
  }
  if (summary.maxTemp) {
    stats.push(`${dayLabel}最高體溫：${summary.maxTemp.celsius.toFixed(1)}°C`)
  }
  if (summary.dayNote) {
    stats.push(`${dayLabel}備註：${summary.dayNote}`)
  }
  if (stats.length) {
    lines.push('')
    lines.push(...stats)
  }

  // 需要注意
  if (summary.attention.length) {
    lines.push('')
    lines.push('【需要留意】')
    for (const a of summary.attention) lines.push(`・${a}`)
    lines.push('以上為托育觀察紀錄，若有疑慮請諮詢醫療專業人員。')
  }

  // 待補充用品
  const pending = summary.pendingSupplies.filter((s) => s.status !== 'done')
  if (pending.length) {
    lines.push('')
    lines.push(`請家長補充：${pending.map(supplyLabel).join('、')}`)
  }

  const text = [title, ...lines].join('\n').replace(/\n{3,}/g, '\n\n').trim()
  return { title, lines, text, summary }
}
