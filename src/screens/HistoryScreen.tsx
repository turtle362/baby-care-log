/** 歷史紀錄：用日曆挑日期，查看、補登或修改過去的紀錄。 */

import { useEffect, useMemo, useState } from 'react'
import { RecordSheet } from '../components/RecordSheet'
import { SummaryCard } from '../components/SummaryCard'
import { Timeline } from '../components/Timeline'
import { Card, Notice, Sheet } from '../components/ui'
import {
  WEEKDAY_ZH,
  formatFullDate,
  monthGrid,
  shiftDateKey,
  toTaipei,
} from '../lib/datetime'
import { RECORD_META } from '../lib/labels'
import { buildDaySummary } from '../lib/summary'
import { useApp, useDayMeta, useDayRecords, useNow, useRangeDayMetas, useRangeRecords } from '../store'
import type { AnyRecord, DateKey, RecordType } from '../types'

const ALL_TYPES: RecordType[] = [
  'arrive',
  'milk',
  'meal',
  'pee',
  'poop',
  'diaper',
  'water',
  'sleep',
  'temp',
  'med',
  'mood',
  'health',
  'bath',
  'leave',
  'other',
]

export function HistoryScreen({ todayKey }: { todayKey: DateKey }) {
  const { currentBaby, settings } = useApp()
  const now = useNow(30000)

  const [selected, setSelected] = useState<DateKey>(todayKey)
  const [month, setMonth] = useState(() => {
    const p = toTaipei(Date.now())
    return { year: p.year, month: p.month }
  })
  const [typeFilter, setTypeFilter] = useState<RecordType | 'all'>('all')
  const [sheet, setSheet] = useState<{ type: RecordType; record?: AnyRecord | null } | null>(null)
  const [addOpen, setAddOpen] = useState(false)

  const monthFrom: DateKey = `${month.year}-${String(month.month).padStart(2, '0')}-01`
  const monthTo: DateKey = `${month.year}-${String(month.month).padStart(2, '0')}-31`
  const { records: monthRecords, loading: monthLoading } = useRangeRecords(currentBaby?.id, monthFrom, monthTo)
  const { metas: monthMetas, loading: monthMetasLoading } = useRangeDayMetas(
    currentBaby?.id,
    monthFrom,
    monthTo,
  )

  const { records, loading: recordsLoading } = useDayRecords(currentBaby?.id, selected)
  const { meta, loading: metaLoading } = useDayMeta(currentBaby?.id, selected)

  const daysWithData = useMemo(
    () => new Set([...monthRecords.map((record) => record.dateKey), ...monthMetas.map((item) => item.dateKey)]),
    [monthRecords, monthMetas],
  )

  const summary = useMemo(
    // 用品清單只有目前狀態，不能誤顯示成過去某一天的狀態。
    () => buildDaySummary(records, meta, [], settings),
    [records, meta, settings],
  )

  const filtered = useMemo(
    () => (typeFilter === 'all' ? records : records.filter((r) => r.type === typeFilter)),
    [records, typeFilter],
  )

  const cells = useMemo(() => monthGrid(month.year, month.month), [month])
  const dataLoading = recordsLoading || metaLoading

  useEffect(() => {
    setTypeFilter('all')
    setSheet(null)
    setAddOpen(false)
  }, [currentBaby?.id, selected])

  if (!currentBaby) return null

  const selectDate = (key: DateKey) => {
    setSelected(key)
    setMonth({ year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) })
  }

  const shiftMonth = (delta: number) => {
    const absoluteMonth = month.year * 12 + (month.month - 1) + delta
    const year = Math.floor(absoluteMonth / 12)
    const nextMonth = ((absoluteMonth % 12) + 12) % 12 + 1
    const selectedDay = Number(selected.slice(8, 10))
    const lastDay = new Date(Date.UTC(year, nextMonth, 0)).getUTCDate()
    selectDate(
      `${year}-${String(nextMonth).padStart(2, '0')}-${String(Math.min(selectedDay, lastDay)).padStart(2, '0')}`,
    )
  }

  return (
    <>
      <div className="calendar" style={{ marginBottom: 16 }}>
        <div className="cal-header">
          <button type="button" className="cal-nav" onClick={() => shiftMonth(-1)} aria-label="上個月">
            ‹
          </button>
          <div className="cal-title">
            {month.year} 年 {month.month} 月
          </div>
          <button type="button" className="cal-nav" onClick={() => shiftMonth(1)} aria-label="下個月">
            ›
          </button>
        </div>
        <div className="cal-grid" aria-label="日曆">
          {WEEKDAY_ZH.map((w) => (
            <div key={w} className="cal-weekday">
              {w.replace('星期', '')}
            </div>
          ))}
          {cells.map((key, i) => {
            if (!key) return <div key={`empty-${i}`} className="cal-day is-empty" />
            const day = Number(key.slice(8))
            const classes = ['cal-day']
            if (key === todayKey) classes.push('is-today')
            if (key === selected) classes.push('is-selected')
            return (
              <button
                key={key}
                type="button"
                className={classes.join(' ')}
                onClick={() => selectDate(key)}
                aria-label={formatFullDate(key)}
                aria-pressed={key === selected}
              >
                <span>{day}</span>
                {daysWithData.has(key) && <span className="dot" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
        <div className="btn-row mt-16">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => selectDate(shiftDateKey(selected, -1))}>
            ‹ 前一天
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              selectDate(todayKey)
            }}
          >
            回到今天
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => selectDate(shiftDateKey(selected, 1))}>
            後一天 ›
          </button>
        </div>
      </div>

      {(dataLoading || monthLoading || monthMetasLoading) && (
        <Notice kind="info" icon="⏳">
          正在載入這一天的資料…
        </Notice>
      )}

      <Card title={formatFullDate(selected)} icon="📅">
        <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)} disabled={dataLoading}>
          ➕ 補登這一天的紀錄
        </button>
      </Card>

      <SummaryCard summary={summary} title="這一天的概況" />

      <Card title="紀錄內容" icon="🕐">
        <div className="field">
          <span className="field-label">只看哪一種紀錄</span>
          <div className="choice-grid cols-3">
            <button
              type="button"
              className="choice"
              aria-pressed={typeFilter === 'all'}
              onClick={() => setTypeFilter('all')}
            >
              <span className="c-icon" aria-hidden="true">
                📚
              </span>
              <span>全部</span>
            </button>
            {ALL_TYPES.filter((t) => records.some((r) => r.type === t)).map((t) => (
              <button
                key={t}
                type="button"
                className="choice"
                aria-pressed={typeFilter === t}
                onClick={() => setTypeFilter(t)}
              >
                <span className="c-icon" aria-hidden="true">
                  {RECORD_META[t].icon}
                </span>
                <span>{RECORD_META[t].label}</span>
              </button>
            ))}
          </div>
        </div>

        <Timeline
          records={filtered}
          settings={settings}
          now={now}
          onEdit={dataLoading ? undefined : (r) => setSheet({ type: r.type, record: r })}
          emptyText={
            records.length === 0
              ? '這一天還沒有紀錄。可以按上面的「補登這一天的紀錄」補上。'
              : '這一天沒有這種紀錄。'
          }
        />
      </Card>

      <Sheet open={addOpen} title={`補登 ${formatFullDate(selected)}`} icon="➕" onClose={() => setAddOpen(false)}>
        <p className="hint-text" style={{ marginTop: 0, marginBottom: 16 }}>
          選一個要補登的項目，時間可以自己調整。
        </p>
        <div className="quick-grid">
          {ALL_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className="quick-btn"
              onClick={() => {
                setAddOpen(false)
                setSheet({ type: t })
              }}
            >
              <span className="q-icon" aria-hidden="true">
                {RECORD_META[t].icon}
              </span>
              <span>{RECORD_META[t].label}</span>
            </button>
          ))}
        </div>
      </Sheet>

      {sheet && (
        <RecordSheet
          open
          type={sheet.type}
          dateKey={selected}
          babyId={currentBaby.id}
          record={sheet.record}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  )
}
