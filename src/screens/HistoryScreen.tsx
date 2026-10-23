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
} from '../lib/datetime'
import { RECORD_META } from '../lib/labels'
import { buildDaySummary, hasDayMetaContent } from '../lib/summary'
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

export function HistoryScreen({
  todayKey,
  selectedDate: selected,
  onSelectDate,
  onOpenReport,
}: {
  todayKey: DateKey
  selectedDate: DateKey
  onSelectDate: (dateKey: DateKey) => void
  onOpenReport: (dateKey: DateKey) => void
}) {
  const { currentBaby, settings } = useApp()
  const now = useNow(30000)

  const [month, setMonth] = useState(() => {
    return { year: Number(selected.slice(0, 4)), month: Number(selected.slice(5, 7)) }
  })
  const [typeFilter, setTypeFilter] = useState<RecordType | 'all'>('all')
  const [sheet, setSheet] = useState<{ type: RecordType; record?: AnyRecord | null } | null>(null)
  const [addOpen, setAddOpen] = useState(false)

  const monthFrom: DateKey = `${month.year}-${String(month.month).padStart(2, '0')}-01`
  const monthTo: DateKey = `${month.year}-${String(month.month).padStart(2, '0')}-31`
  const {
    records: monthRecords,
    loading: monthLoading,
    error: monthRecordsError,
    retry: retryMonthRecords,
  } = useRangeRecords(
    currentBaby?.id,
    monthFrom,
    monthTo,
  )
  const {
    metas: monthMetas,
    loading: monthMetasLoading,
    error: monthMetasError,
    retry: retryMonthMetas,
  } = useRangeDayMetas(
    currentBaby?.id,
    monthFrom,
    monthTo,
  )

  const { records, loading: recordsLoading, error: recordsError, retry: retryRecords } = useDayRecords(
    currentBaby?.id,
    selected,
  )
  const { meta, loading: metaLoading, error: metaError, retry: retryMeta } = useDayMeta(currentBaby?.id, selected)

  const daysWithData = useMemo(
    () =>
      new Set([
        ...monthRecords.map((record) => record.dateKey),
        ...monthMetas.filter(hasDayMetaContent).map((item) => item.dateKey),
      ]),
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
  const dataError = recordsError ?? metaError
  const monthError = monthRecordsError ?? monthMetasError
  const hasDayData = records.length > 0 || hasDayMetaContent(meta)
  const isHistorical = selected !== todayKey

  useEffect(() => {
    setTypeFilter('all')
    setSheet(null)
    setAddOpen(false)
  }, [currentBaby?.id, selected])

  useEffect(() => {
    setMonth({ year: Number(selected.slice(0, 4)), month: Number(selected.slice(5, 7)) })
  }, [selected])

  if (!currentBaby) return null

  const selectDate = (key: DateKey) => {
    onSelectDate(key)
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
                aria-label={`${formatFullDate(key)}${key === todayKey ? '，今天' : ''}${
                  !monthLoading && !monthMetasLoading && !monthError
                    ? daysWithData.has(key)
                      ? '，有紀錄'
                      : '，沒有紀錄'
                    : ''
                }`}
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
        <div role="status">
          <Notice kind="info" icon="⏳">
            正在載入 {formatFullDate(selected)} 的資料…
          </Notice>
        </div>
      )}

      {monthError && (
        <Notice kind="warn">
          日曆上的紀錄標記暫時無法載入，選定日期的內容仍可正常查看。
          <button
            type="button"
            className="btn btn-secondary btn-sm mt-8"
            onClick={() => {
              retryMonthRecords()
              retryMonthMetas()
            }}
          >
            重新載入日曆標記
          </button>
        </Notice>
      )}

      {dataError && (
        <Notice kind="warn">
          無法讀取這一天的完整資料。目前不會產生或分享報告。
          <button
            type="button"
            className="btn btn-secondary btn-sm mt-8"
            onClick={() => {
              retryRecords()
              retryMeta()
            }}
          >
            重新載入這一天
          </button>
        </Notice>
      )}

      <Card title={`${currentBaby.nickname}｜${formatFullDate(selected)}`} icon="📅">
        <div className="stack-12">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onOpenReport(selected)}
            disabled={dataLoading || Boolean(dataError) || !hasDayData}
            aria-describedby={!dataLoading && !dataError && !hasDayData ? 'history-share-help' : undefined}
          >
            傳這一天給家長
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setAddOpen(true)}
            disabled={dataLoading || Boolean(dataError)}
          >
            補登這一天的紀錄
          </button>
        </div>
        {!dataLoading && !dataError && !hasDayData && (
          <p id="history-share-help" className="hint-text" style={{ marginBottom: 0 }}>
            這一天沒有可傳送的紀錄。先補登後再傳給家長。
          </p>
        )}
      </Card>

      {!dataLoading && !dataError && (
        <SummaryCard summary={summary} title="這一天的概況" historical={isHistorical} />
      )}

      {!dataLoading && !dataError && (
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
            historical={isHistorical}
            onEdit={(r) => setSheet({ type: r.type, record: r })}
            emptyText={
              records.length === 0
                ? '這一天還沒有紀錄。可以按上面的「補登這一天的紀錄」補上。'
                : '這一天沒有這種紀錄。'
            }
          />
        </Card>
      )}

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
