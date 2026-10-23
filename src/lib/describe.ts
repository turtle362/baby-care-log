/**
 * 把一筆紀錄轉成一行中文描述。
 * 時間軸、今日概況、家長報告都用同一份文字，避免三個地方講法不一致。
 */

import type {
  AnyRecord,
  HealthData,
  LeaveData,
  MealData,
  MedData,
  MilkData,
  MoodData,
  OtherData,
  PeeData,
  PoopData,
  DiaperData,
  Settings,
  SleepData,
  TempData,
  WaterData,
} from '../types'
import { formatDuration, formatTime } from './datetime'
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
  TEMP_LEVEL_LABEL,
  TEMP_METHOD,
  WAKE_META,
  labelOf,
  labelsOf,
  tempLevel,
} from './labels'

/** 時間軸上顯示的標題（含起床合併顯示） */
export function titleOf(r: AnyRecord): { icon: string; label: string } {
  if (r.type === 'sleep') {
    const d = r.data as SleepData
    return d.endAt ? { icon: RECORD_META.sleep.icon, label: '睡覺' } : { icon: '🛌', label: '睡覺中' }
  }
  const meta = RECORD_META[r.type]
  return { icon: meta.icon, label: meta.label }
}

/** 主要內容（不含時間），例如「配方奶 150 ml，已喝完」 */
export function describeRecord(r: AnyRecord, settings: Settings, now: number = Date.now()): string {
  switch (r.type) {
    case 'arrive':
      return '到保母家'

    case 'leave': {
      const d = r.data as LeaveData
      return d.pickedUpBy ? `回家，${d.pickedUpBy}接` : '回家'
    }

    case 'milk': {
      const d = r.data as MilkData
      const kind = labelOf(MILK_KIND, d.kind, d.kindOther)
      const parts = [`喝${kind} ${d.ml} ml`]
      if (d.finished) parts.push('已喝完')
      else if (typeof d.leftMl === 'number' && d.leftMl > 0) parts.push(`剩 ${d.leftMl} ml`)
      else parts.push('沒喝完')
      if (d.spitUp && d.spitUp !== 'none') parts.push(`吐奶${labelOf(SPIT_UP, d.spitUp)}`)
      return parts.join('，')
    }

    case 'meal': {
      const d = r.data as MealData
      const kind = labelOf(MEAL_KIND, d.mealKind, d.mealKindOther)
      const foods = [d.foodName, ...labelsOf(FOOD_TYPE, d.foodTypes, d.foodTypeOther)].filter(Boolean).join('、')
      const parts = [foods ? `${kind}：${foods}` : kind]
      // 「吃完」「拒吃」本身就是完整的話，不要再加上「吃了」
      const amountText =
        d.amount === 'refused' ? '拒吃' : d.amount === 'all' ? '吃完了' : `吃了${labelOf(EAT_AMOUNT, d.amount)}`
      parts.push(amountText)
      if (d.discomfort) parts.push(`有不適${d.discomfortNote ? `（${d.discomfortNote}）` : ''}`)
      return parts.join('，')
    }

    case 'pee': {
      const d = r.data as PeeData
      return `尿尿，尿量${labelOf(AMOUNT3, d.amount)}`
    }

    case 'poop': {
      const d = r.data as PoopData
      const parts = [
        `排便，份量${labelOf(AMOUNT3, d.amount)}`,
        `狀態${labelOf(POOP_STATUS, d.status, d.statusOther)}`,
        `氣味${labelOf(POOP_SMELL, d.smell)}`,
      ]
      if (d.redBottom) parts.push('有紅屁股')
      return parts.join('、')
    }

    case 'diaper': {
      const d = r.data as DiaperData
      return `換尿布，${labelOf(DIAPER_CONTENT, d.content)}`
    }

    case 'water': {
      const d = r.data as WaterData
      return typeof d.ml === 'number' && d.ml > 0 ? `喝水 ${d.ml} ml` : '喝水'
    }

    case 'sleep': {
      const d = r.data as SleepData
      if (!d.endAt) {
        return `睡眠中，已睡 ${formatDuration(Math.max(0, now - d.startAt))}`
      }
      const parts = [`${formatTime(d.startAt)}～${formatTime(d.endAt)} 睡覺，共${formatDuration(d.endAt - d.startAt)}`]
      if (d.quality) parts.push(`睡眠${labelOf(SLEEP_QUALITY, d.quality, d.qualityOther)}`)
      return parts.join('，')
    }

    case 'temp': {
      const d = r.data as TempData
      const level = tempLevel(d.celsius, settings.tempMildThreshold, settings.tempAlertThreshold)
      const parts = [`體溫 ${d.celsius.toFixed(1)}°C`, labelOf(TEMP_METHOD, d.method, d.methodOther)]
      if (level !== 'normal') parts.push(TEMP_LEVEL_LABEL[level])
      if (d.rechecked) parts.push('已再次測量')
      if (d.notifiedParent) parts.push('已通知家長')
      return parts.join('，')
    }

    case 'med': {
      const d = r.data as MedData
      const parts = [d.name || '藥品']
      const form = labelOf(MED_FORM, d.form, d.formOther)
      if (form) parts.push(form)
      if (d.dose) parts.push(d.dose)
      if (d.taken && d.scheduledAt && Math.abs(d.scheduledAt - r.at) >= 60000) {
        parts.push(`原定 ${formatTime(d.scheduledAt)}`)
      }
      parts.push(d.taken ? '已服用' : '尚未服用')
      if (d.afterCondition) parts.push(`服後${d.afterCondition}`)
      return parts.join('，')
    }

    case 'mood': {
      const d = r.data as MoodData
      const labels = labelsOf(MOOD, d.moods, d.moodOther)
      return `情緒：${labels.join('、') || '未填寫'}`
    }

    case 'health': {
      const d = r.data as HealthData
      const labels = labelsOf(HEALTH, d.conditions, d.conditionOther)
      const parts = [`健康狀況：${labels.join('、') || '未填寫'}`]
      if (typeof d.times === 'number' && d.times > 0) parts.push(`${d.times}次`)
      if (d.severity) parts.push(`程度${labelOf(SEVERITY, d.severity)}`)
      if (d.handling) parts.push(`處理：${d.handling}`)
      if (d.notifiedParent) parts.push('已通知家長')
      return parts.join('，')
    }

    case 'bath':
      return '洗澡'

    case 'other': {
      const d = r.data as OtherData
      return d.content || '其他紀錄'
    }

    default:
      return ''
  }
}

/** 排序與時段分組使用的時間；尚未服藥時以預定時間為準。 */
export function displayAtOf(r: AnyRecord): number {
  if (r.type === 'sleep') return (r.data as SleepData).startAt
  if (r.type === 'med') {
    const d = r.data as MedData
    if (!d.taken && d.scheduledAt) return d.scheduledAt
  }
  return r.at
}

/** 時間軸左側顯示的時間文字（睡眠會顯示區間） */
export function timeTextOf(r: AnyRecord): string {
  if (r.type === 'sleep') {
    const d = r.data as SleepData
    if (d.endAt) return `${formatTime(d.startAt)}～${formatTime(d.endAt)}`
    return formatTime(d.startAt)
  }
  if (r.type === 'med') {
    const d = r.data as MedData
    if (!d.taken && d.scheduledAt) return `預定 ${formatTime(d.scheduledAt)}`
  }
  return formatTime(r.at)
}

/** 產生報告時使用：時間 + 內容 */
export function reportLineOf(
  r: AnyRecord,
  settings: Settings,
  options: { now?: number; isCurrentDay?: boolean } = {},
): string {
  const now = options.now ?? Date.now()
  const isCurrentDay = options.isCurrentDay ?? true
  const note = r.note?.replace(/\s+/g, ' ').trim()
  const withNote = (line: string) => (note ? `${line}（備註：${note}）` : line)
  if (r.type === 'sleep') {
    const d = r.data as SleepData
    if (!d.endAt) {
      if (!isCurrentDay) {
        return withNote(`${formatTime(d.startAt)} 開始睡覺（尚未記錄起床時間）`)
      }
      return withNote(
        `${formatTime(d.startAt)} 開始睡覺（尚未起床，已睡${formatDuration(Math.max(0, now - d.startAt))}）`,
      )
    }
    return withNote(describeRecord(r, settings, now))
  }
  const body = describeRecord(r, settings, now)
  return withNote(`${timeTextOf(r)} ${body}`)
}

export { WAKE_META }
