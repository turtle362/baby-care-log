/** 依時間排列的紀錄清單，並自動分成早上／中午／晚上／夜間。 */

import { PERIOD_LABEL, periodOf } from '../lib/datetime'
import { describeRecord, displayAtOf, timeTextOf, titleOf } from '../lib/describe'
import type { AnyRecord, HealthData, MealData, MedData, PoopData, Period, Settings, SleepData, TempData } from '../types'
import { tempLevel } from '../lib/labels'

import { Icon } from './Icon'

/** 這筆紀錄是否需要提醒保母留意（會加上外框與標記，不只用顏色） */
function isFlagged(r: AnyRecord, settings: Settings): boolean {
  if (r.type === 'temp') {
    return tempLevel((r.data as TempData).celsius, settings.tempMildThreshold, settings.tempAlertThreshold) === 'high'
  }
  if (r.type === 'poop') {
    const d = r.data as PoopData
    return d.status === 'watery' || d.smell === 'abnormal' || d.redBottom
  }
  if (r.type === 'health') {
    return (r.data as HealthData).conditions.some((c) => c !== 'good')
  }
  if (r.type === 'meal') {
    return (r.data as MealData).discomfort
  }
  if (r.type === 'med') {
    return !(r.data as MedData).taken
  }
  return false
}

export function Timeline({
  records,
  settings,
  now,
  onEdit,
  activeSleepId,
  emptyText = '今天還沒有紀錄，按上面的大按鈕就可以開始記錄。',
}: {
  records: AnyRecord[]
  settings: Settings
  now: number
  onEdit?: (r: AnyRecord) => void
  activeSleepId?: string
  emptyText?: string
}) {
  if (records.length === 0) {
    return (
      <div className="empty-state">
        {emptyText}
      </div>
    )
  }

  const sorted = [...records].sort((a, b) => displayAtOf(a) - displayAtOf(b))
  // 「夜間」橫跨午夜，凌晨和深夜不能合為一組，否則排序會錯。
  const groups: { period: Period; items: AnyRecord[] }[] = []
  for (const r of sorted) {
    const period = periodOf(displayAtOf(r), settings.periods)
    const last = groups[groups.length - 1]
    if (last?.period === period) last.items.push(r)
    else groups.push({ period, items: [r] })
  }

  return (
    <div>
      {groups.map(({ period, items }) => (
        <div key={items[0].id}>
          <h3 className="period-heading">{PERIOD_LABEL[period]}</h3>
          {items.map((r) => {
            const unfinishedHistoricalSleep = r.id !== activeSleepId && r.type === 'sleep' && !(r.data as SleepData).endAt
            const defaultLabel = titleOf(r)
            const label = unfinishedHistoricalSleep ? '睡覺' : defaultLabel
            const flagged = isFlagged(r, settings)
            return (
              <div key={r.id} className={`timeline-item${flagged ? ' is-flagged' : ''}`}>
                <span className="t-icon" aria-hidden="true">
                  <Icon name={r.type} />
                </span>
                <div className="t-body">
                  <div className="t-head">
                    <span className="t-time">{timeTextOf(r)}</span>
                    <span className="t-type">{label}</span>
                    {flagged && (
                      <span className="badge badge-pending">
                        需留意
                      </span>
                    )}
                  </div>
                  <div className="t-desc">
                    {unfinishedHistoricalSleep ? '尚未記錄起床時間' : describeRecord(r, settings, now)}
                  </div>
                  {r.note && <div className="t-note">備註：{r.note}</div>}
                </div>
                {onEdit && (
                  <button
                    type="button"
                    className="t-edit"
                    onClick={() => onEdit(r)}
                    aria-label={`修改 ${timeTextOf(r)} 的${label}紀錄`}
                  >

                    <span>修改</span>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
