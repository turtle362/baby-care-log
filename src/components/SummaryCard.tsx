/** 今日概況卡片：全部數字都由當天紀錄自動算出。 */

import { formatDuration, formatTime } from '../lib/datetime'
import { SUPPLY_ITEM, WEATHER, labelOf } from '../lib/labels'
import { milkTotalText, type DaySummary } from '../lib/summary'
import { Card } from './ui'

function Cell({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={`summary-cell${wide ? ' wide' : ''}`}>
      <span className="s-label">
        {label}
      </span>
      <div className="s-value">{value}</div>
    </div>
  )
}

export function SummaryCard({
  summary,
  title = '今日概況',
  historical = false,
  activeSleepId,
}: {
  summary: DaySummary
  title?: string
  historical?: boolean
  activeSleepId?: string
}) {
  const cells: { label: string; value: string; wide?: boolean }[] = []

  if (summary.weather) {
    cells.push({ label: '天氣', value: labelOf(WEATHER, summary.weather, summary.weatherOther) })
  }
  if (summary.arriveAt !== undefined) {
    cells.push({ label: '到保母家', value: formatTime(summary.arriveAt) })
  }
  if (summary.leaveAt !== undefined) {
    cells.push({ label: '回家', value: formatTime(summary.leaveAt) })
  }
  if (summary.milkCount > 0) {
    cells.push({
      label: '喝奶',
      value: `${summary.milkCount} 次・${milkTotalText(summary)}`,
      wide: summary.milkUnknownCount > 0,
    })
  }
  if (summary.peeCount > 0 || summary.poopCount > 0 || summary.diaperCount > 0) {
    const bits = []
    if (summary.peeCount > 0) bits.push(`尿尿 ${summary.peeCount} 次`)
    if (summary.poopCount > 0) bits.push(`便便 ${summary.poopCount} 次`)
    if (summary.diaperCount > 0) bits.push(`換尿布 ${summary.diaperCount} 次`)
    cells.push({ label: '排泄', value: bits.join('・') })
  }
  if (summary.sleepTotalMs > 0 || summary.ongoingSleep) {
    const parts = []
    if (summary.sleepTotalMs > 0) parts.push(`共 ${formatDuration(summary.sleepTotalMs)}（${summary.sleepCount} 次）`)
    if (summary.ongoingSleep) parts.push(summary.ongoingSleep.id === activeSleepId ? '目前睡眠中' : '尚未記錄起床時間')
    cells.push({ label: '睡眠', value: parts.join('・') })
  }
  if (summary.waterCount > 0) {
    cells.push({
      label: '喝水',
      value: summary.waterTotalMl > 0 ? `${summary.waterCount} 次・${summary.waterTotalMl} ml` : `${summary.waterCount} 次`,
    })
  }
  if (summary.maxTemp) {
    cells.push({
      label: '最高體溫',
      value: `${summary.maxTemp.celsius.toFixed(1)}°C（${formatTime(summary.maxTemp.at)}）`,
    })
  }
  if (summary.moodLabels.length) {
    cells.push({ label: historical ? '當天情緒' : '今日情緒', value: summary.moodLabels.join('、'), wide: true })
  }
  if (summary.healthLabels.length) {
    cells.push({ label: '健康狀況', value: summary.healthLabels.join('、'), wide: true })
  }
  if (summary.mealBrief.length) {
    cells.push({
      label: historical ? '當天餐點' : '今日餐點',
      value: summary.mealBrief.filter(Boolean).join('｜') || '已記錄',
      wide: true,
    })
  }
  if (summary.medRecords.length) {
    const names = summary.medRecords.map((m) => {
      const d = m.data as { name?: string; taken?: boolean }
      return `${d.name || '藥品'}${d.taken ? '' : '（尚未服用）'}`
    })
    cells.push({ label: '服藥', value: names.join('、'), wide: true })
  }
  if (summary.bathCount > 0) {
    cells.push({ label: '洗澡', value: `${summary.bathCount} 次` })
  }
  if (summary.otherCount) cells.push({ label: '其他紀錄', value: `${summary.otherCount} 筆` })
  if (summary.dayNote) {
    cells.push({ label: historical ? '當天備註' : '今日備註', value: summary.dayNote, wide: true })
  }

  const pending = summary.pendingSupplies.filter((s) => s.status !== 'done')

  return (
    <Card title={title}>
      {cells.length === 0 && pending.length === 0 && summary.attention.length === 0 ? (
        <p className="hint-text" style={{ margin: 0 }}>
          還沒有紀錄，記錄之後這裡會自動整理出來。
        </p>
      ) : (
        <>
          {cells.length > 0 && (
            <div className="summary-grid">
              {cells.map((c, i) => (
                <Cell key={i} {...c} />
              ))}
            </div>
          )}

          {summary.attention.length > 0 && (
            <div className="notice notice-warn mt-16" style={{ marginBottom: 0 }}>
              <span>
                需要留意並提醒家長：
                <br />
                {summary.attention.map((a, i) => (
                  <span key={i} style={{ display: 'block', fontWeight: 600 }}>
                    ・{a}
                  </span>
                ))}
                <span style={{ display: 'block', fontWeight: 600, marginTop: 6 }}>
                  以上是照護觀察，不是醫療診斷。
                </span>
              </span>
            </div>
          )}

          {pending.length > 0 && (
            <div className="notice notice-info mt-16" style={{ marginBottom: 0 }}>
              <span>
                請家長補充：
                {pending.map((s) => labelOf(SUPPLY_ITEM, s.item, s.itemOther)).join('、')}
              </span>
            </div>
          )}
        </>
      )}
    </Card>
  )
}
