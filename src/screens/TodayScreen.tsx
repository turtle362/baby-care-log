/**
 * 首頁：今天。
 * 最常用的九個動作放在最上面的大按鈕，其餘收在「更多紀錄」，
 * 讓畫面不會因為功能變多而變複雜。
 */

import { useEffect, useMemo, useState } from 'react'
import { RecordSheet } from '../components/RecordSheet'
import { SummaryCard } from '../components/SummaryCard'
import { Timeline } from '../components/Timeline'
import { Card, Notice, Sheet, useToast } from '../components/ui'
import { NoteField, TextField } from '../components/fields'
import { formatDuration } from '../lib/datetime'
import { RECORD_META, TEMP_ALERT_TEXT, WAKE_META, WEATHER } from '../lib/labels'
import { buildDaySummary } from '../lib/summary'
import { useApp, useDayMeta, useDayRecords, useNow, useOngoingSleep } from '../store'
import type { AnyRecord, DateKey, RecordType, SleepData, Weather } from '../types'

const PRIMARY_ACTIONS: RecordType[] = [
  'arrive',
  'milk',
  'meal',
  'pee',
  'poop',
  'sleep',
  'temp',
  'med',
  'leave',
]

const MORE_ACTIONS: RecordType[] = ['diaper', 'water', 'mood', 'health', 'bath', 'other']

export function TodayScreen({
  dateKey,
  onOpenReport,
  onOpenSupplies,
}: {
  dateKey: DateKey
  onOpenReport: () => void
  onOpenSupplies: () => void
}) {
  const { currentBaby, settings, supplies, saveDayMeta } = useApp()
  const { toast } = useToast()
  const now = useNow(20000)

  const { records, loading: recordsLoading } = useDayRecords(currentBaby?.id, dateKey)
  const { meta, loading: metaLoading } = useDayMeta(currentBaby?.id, dateKey)
  const { record: ongoingAcrossDays, loading: sleepLoading } = useOngoingSleep(currentBaby?.id, dateKey)

  const [sheet, setSheet] = useState<{ type: RecordType; record?: AnyRecord | null; wakeMode?: boolean } | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [dayNoteOpen, setDayNoteOpen] = useState(false)
  const [dayNoteDraft, setDayNoteDraft] = useState('')
  const [dayWeatherDraft, setDayWeatherDraft] = useState<Weather | undefined>()
  const [weatherOtherDraft, setWeatherOtherDraft] = useState('')
  const [weatherOtherError, setWeatherOtherError] = useState('')
  const [metaBusy, setMetaBusy] = useState(false)

  useEffect(() => {
    // 換寶寶或換日期時關閉舊表單，避免把舊資料存到新寶寶名下。
    setSheet(null)
    setMoreOpen(false)
    setDayNoteOpen(false)
  }, [currentBaby?.id, dateKey])

  const babySupplies = useMemo(
    () => supplies.filter((s) => s.babyId === currentBaby?.id),
    [supplies, currentBaby?.id],
  )

  const summary = useMemo(
    () => buildDaySummary(records, meta, babySupplies, settings),
    [records, meta, babySupplies, settings],
  )

  const ongoingSleep = ongoingAcrossDays ?? summary.ongoingSleep
  const sleepingFor = ongoingSleep ? now - (ongoingSleep.data as SleepData).startAt : 0
  const dataLoading = recordsLoading || metaLoading || sleepLoading

  if (!currentBaby) return null

  function openDayNote() {
    if (metaLoading) return
    setDayNoteDraft(meta?.note ?? '')
    setDayWeatherDraft(meta?.weather)
    setWeatherOtherDraft(meta?.weatherOther ?? '')
    setWeatherOtherError('')
    setDayNoteOpen(true)
  }

  async function setWeather(w: Weather) {
    // 選「其他」時要能補充說明，不然家長只會看到「其他」兩個字
    if (w === 'other') {
      setDayNoteDraft(meta?.note ?? '')
      setDayWeatherDraft('other')
      setWeatherOtherDraft(meta?.weatherOther ?? '')
      setWeatherOtherError('')
      setDayNoteOpen(true)
      return
    }
    if (!currentBaby || metaLoading || metaBusy) return
    setMetaBusy(true)
    try {
      await saveDayMeta({
        id: `${currentBaby.id}__${dateKey}`,
        babyId: currentBaby.id,
        dateKey,
        weather: w,
        weatherOther: undefined,
        note: meta?.note,
        updatedAt: Date.now(),
      })
      toast('已記錄今天的天氣', 'ok')
    } catch (error) {
      console.error(error)
      toast('天氣儲存失敗，請再試一次', 'error')
    } finally {
      setMetaBusy(false)
    }
  }

  async function saveDayNote() {
    if (!currentBaby || metaBusy) return
    if (dayWeatherDraft === 'other' && !weatherOtherDraft.trim()) {
      setWeatherOtherError('請填寫天氣內容')
      return
    }
    setWeatherOtherError('')
    setMetaBusy(true)
    try {
      await saveDayMeta({
        id: `${currentBaby.id}__${dateKey}`,
        babyId: currentBaby.id,
        dateKey,
        weather: dayWeatherDraft,
        weatherOther: dayWeatherDraft === 'other' ? weatherOtherDraft.trim() : undefined,
        note: dayNoteDraft.trim() || undefined,
        updatedAt: Date.now(),
      })
      setDayNoteOpen(false)
      toast('已儲存', 'ok')
    } catch (error) {
      console.error(error)
      toast('儲存失敗，請再試一次', 'error')
    } finally {
      setMetaBusy(false)
    }
  }

  function openAction(type: RecordType) {
    // 已經在睡覺時，「睡覺」按鈕會變成「起床」，直接結束那一段睡眠
    if (type === 'sleep' && ongoingSleep) {
      setSheet({ type: 'sleep', record: ongoingSleep, wakeMode: true })
      return
    }
    setSheet({ type })
  }

  const pendingSupplyCount = babySupplies.filter((s) => s.status !== 'done').length

  return (
    <>
      {dataLoading && (
        <Notice kind="info" icon="⏳">
          正在載入這位寶寶的資料…
        </Notice>
      )}

      {/* 天氣 */}
      <Card
        title="今天天氣"
        icon="🌤️"
        action={
          <button type="button" className="btn btn-ghost btn-sm" onClick={openDayNote} disabled={dataLoading || metaBusy}>
            📝 備註
          </button>
        }
      >
        <div className="choice-grid cols-2">
          {WEATHER.map((w) => (
            <button
              key={w.value}
              type="button"
              className="choice"
              aria-pressed={meta?.weather === w.value}
              onClick={() => setWeather(w.value)}
              disabled={dataLoading || metaBusy}
            >
              <span className="c-icon" aria-hidden="true">
                {w.icon}
              </span>
              <span>{w.label}</span>
            </button>
          ))}
        </div>
        {meta?.weather === 'other' && meta.weatherOther && (
          <div className="hint-text">天氣：{meta.weatherOther}</div>
        )}
        {meta?.note && <div className="hint-text">今日備註：{meta.note}</div>}
      </Card>

      {/* 睡眠中 */}
      {ongoingSleep && (
        <div className="sleep-banner">
          <span className="s-icon" aria-hidden="true">
            🛌
          </span>
          <div style={{ flex: 1 }}>
            <div className="s-title">睡眠中</div>
            <div className="s-sub">已經睡了 {formatDuration(sleepingFor)}</div>
          </div>
        </div>
      )}

      {/* 體溫提醒 */}
      {summary.hasTempAlert && summary.maxTemp && (
        <Notice kind="warn" icon="🌡️">
          今天最高體溫 {summary.maxTemp.celsius.toFixed(1)}°C。{TEMP_ALERT_TEXT}
          <br />
          <span style={{ fontWeight: 600 }}>這是照護提醒，不能取代醫療專業意見。</span>
        </Notice>
      )}

      {/* 主要大按鈕 */}
      <Card title="記錄一下" icon="✏️">
        <div className="quick-grid">
          {PRIMARY_ACTIONS.map((t) => {
            const isSleepAsWake = t === 'sleep' && Boolean(ongoingSleep)
            const m = isSleepAsWake ? WAKE_META : RECORD_META[t]
            return (
              <button
                key={t}
                type="button"
                className={`quick-btn${isSleepAsWake ? ' is-wake' : ''}`}
                onClick={() => openAction(t)}
                disabled={dataLoading}
              >
                <span className="q-icon" aria-hidden="true">
                  {m.icon}
                </span>
                <span>{m.label}</span>
              </button>
            )
          })}
        </div>

        <div className="btn-row mt-16">
          <button type="button" className="btn btn-secondary" onClick={() => setMoreOpen(true)} disabled={dataLoading}>
            ➕ 更多紀錄
          </button>
        </div>
      </Card>

      {/* 用品補充與報告 */}
      <div className="stack-12" style={{ marginBottom: 16 }}>
        <button type="button" className="btn btn-ghost" onClick={onOpenSupplies} style={{ minHeight: 68 }}>
          🧺 需要家長補充
          {pendingSupplyCount > 0 && (
            <span className="badge badge-pending" style={{ marginLeft: 4 }}>
              {pendingSupplyCount} 項
            </span>
          )}
        </button>
        <button type="button" className="btn btn-primary" onClick={onOpenReport} style={{ minHeight: 68 }} disabled={dataLoading}>
          📤 傳給家長
        </button>
      </div>

      <SummaryCard summary={summary} />

      <Card title="今日紀錄" icon="🕐">
        <Timeline
          records={records}
          settings={settings}
          now={now}
          onEdit={dataLoading ? undefined : (r) => setSheet({ type: r.type, record: r })}
        />
      </Card>

      {/* 更多紀錄 */}
      <Sheet open={moreOpen} title="更多紀錄" icon="➕" onClose={() => setMoreOpen(false)}>
        <div className="quick-grid">
          {MORE_ACTIONS.map((t) => (
            <button
              key={t}
              type="button"
              className="quick-btn"
              onClick={() => {
                setMoreOpen(false)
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

      {/* 今日備註 */}
      <Sheet
        open={dayNoteOpen}
        title="今日備註"
        icon="📝"
        onClose={() => setDayNoteOpen(false)}
        footer={
          <button type="button" className="btn btn-primary" onClick={saveDayNote} disabled={metaBusy}>
            {metaBusy ? '儲存中…' : '💾 儲存'}
          </button>
        }
      >
        {dayWeatherDraft === 'other' && (
          <TextField
            label="今天的天氣是"
            value={weatherOtherDraft}
            onChange={(value) => {
              setWeatherOtherDraft(value)
              if (value.trim()) setWeatherOtherError('')
            }}
            placeholder="例如：早上下雨，下午放晴"
            maxLength={30}
            error={weatherOtherError}
          />
        )}
        <NoteField
          label="今天想記下來的事"
          value={dayNoteDraft}
          onChange={setDayNoteDraft}
          placeholder="例如：今天精神很好，下午去公園走走。"
        />
      </Sheet>

      {/* 各種紀錄表單 */}
      {sheet && (
        <RecordSheet
          open
          type={sheet.type}
          dateKey={dateKey}
          babyId={currentBaby.id}
          record={sheet.record}
          wakeMode={sheet.wakeMode}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  )
}
