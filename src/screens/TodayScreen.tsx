/**
 * 首頁：今天。
 * 最常用的九個動作放在最上面的大按鈕，其餘收在「更多紀錄」，
 * 讓畫面不會因為功能變多而變複雜。
 */

import { useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icon'
import { activeSleep } from '../lib/care'
import { RecordSheet } from '../components/RecordSheet'
import { SummaryCard } from '../components/SummaryCard'
import { Timeline } from '../components/Timeline'
import { Card, Notice, Sheet, useToast } from '../components/ui'
import { NoteField, TextField } from '../components/fields'
import { formatDuration, formatTime, formatShortDate } from '../lib/datetime'
import { RECORD_META, TEMP_ALERT_TEXT, WAKE_META, WEATHER } from '../lib/labels'
import { buildDaySummary, hasDayMetaContent } from '../lib/summary'
import { useApp, useDayMeta, useDayRecords, useNow } from '../store'
import type { AnyRecord, DateKey, RecordType, MedData, Weather } from '../types'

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

  const { records, recent, loading: recordsLoading, error: recordsError, retry: retryRecords } =
    useDayRecords(currentBaby?.id, dateKey, true)
  const { meta, loading: metaLoading, error: metaError, retry: retryMeta } = useDayMeta(currentBaby?.id, dateKey)

  const [sheet, setSheet] = useState<{ type: RecordType; day: DateKey; record?: AnyRecord | null; wakeMode?: boolean } | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [noteDate, setNoteDate] = useState<DateKey | null>(null)
  const [dayNoteDraft, setDayNoteDraft] = useState('')
  const [dayWeatherDraft, setDayWeatherDraft] = useState<Weather | undefined>()
  const [weatherOtherDraft, setWeatherOtherDraft] = useState('')
  const [weatherOtherError, setWeatherOtherError] = useState('')
  const [metaBusy, setMetaBusy] = useState(false)

  useEffect(() => {
    // 換寶寶時關閉舊表單，避免把舊資料存到新寶寶名下。
    setSheet(null)
    setMoreOpen(false)
    setNoteDate(null)
  }, [currentBaby?.id])

  const babySupplies = useMemo(
    () => supplies.filter((s) => s.babyId === currentBaby?.id),
    [supplies, currentBaby?.id],
  )

  const summary = useMemo(
    () => buildDaySummary(records, meta, babySupplies, settings),
    [records, meta, babySupplies, settings],
  )

  const ongoingSleep = activeSleep(recent, dateKey, now)
  const sleepingFor = ongoingSleep ? now - ongoingSleep.data.startAt : 0
  const dataError = recordsError ?? metaError
  const dataLoading = recordsLoading || metaLoading || Boolean(dataError)
  const latest = useMemo(() => {
    const times = new Map<RecordType, string>()
    for (const r of records) {
      if (r.type === 'med' && !(r.data as MedData).taken) continue
      times.set(r.type, formatTime(r.at))
    }
    return times
  }, [records])

  if (!currentBaby) return null

  function openDayNote() {
    if (metaLoading) return
    setDayNoteDraft(meta?.note ?? '')
    setDayWeatherDraft(meta?.weather)
    setWeatherOtherDraft(meta?.weatherOther ?? '')
    setWeatherOtherError('')
    setNoteDate(dateKey)
  }

  async function setWeather(w: Weather) {
    // 選「其他」時要能補充說明，不然家長只會看到「其他」兩個字
    if (w === 'other') {
      setDayNoteDraft(meta?.note ?? '')
      setDayWeatherDraft('other')
      setWeatherOtherDraft(meta?.weatherOther ?? '')
      setWeatherOtherError('')
      setNoteDate(dateKey)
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
    if (!currentBaby || metaBusy || !noteDate) return
    if (dayWeatherDraft === 'other' && !weatherOtherDraft.trim()) {
      setWeatherOtherError('請填寫天氣內容')
      return
    }
    setWeatherOtherError('')
    setMetaBusy(true)
    try {
      await saveDayMeta({
        id: `${currentBaby.id}__${noteDate}`,
        babyId: currentBaby.id,
        dateKey: noteDate,
        weather: dayWeatherDraft,
        weatherOther: dayWeatherDraft === 'other' ? weatherOtherDraft.trim() : undefined,
        note: dayNoteDraft.trim() || undefined,
        updatedAt: Date.now(),
      })
      setNoteDate(null)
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
      setSheet({ type: 'sleep', day: ongoingSleep.dateKey, record: ongoingSleep, wakeMode: true })
      return
    }
    setSheet({ type, day: dateKey })
  }

  const pendingSupplyCount = babySupplies.filter((s) => s.status !== 'done').length

  return (
    <>
      {dataError && (
        <Notice kind="warn">
          {dataError}，請重新載入後再記錄或分享。
          <button className="btn btn-secondary btn-sm mt-8" onClick={() => { retryRecords(); retryMeta() }}>
            重新載入
          </button>
        </Notice>
      )}
      <div className="today-layout">
        <div className="today-tools">
          {/* 睡眠中 */}
          {ongoingSleep && (
            <div className="sleep-banner">
              <Icon name="sleep" />
              <div style={{ flex: 1 }}>
                <div className="s-title">睡眠中 · {ongoingSleep.dateKey !== dateKey && '昨天 '}{formatTime(ongoingSleep.at)} 入睡</div>
                <div className="s-sub">已經睡了 {formatDuration(sleepingFor)}</div>
              </div>
            </div>
          )}

          {/* 體溫提醒 */}
          {summary.hasTempAlert && summary.maxTemp && (
            <Notice kind="warn">
              今天最高體溫 {summary.maxTemp.celsius.toFixed(1)}°C。{TEMP_ALERT_TEXT}
              <br />
              <span style={{ fontWeight: 600 }}>這是照護提醒，不能取代醫療專業意見。</span>
            </Notice>
          )}

          {/* 主要大按鈕 */}
          <Card title="記錄一下" action={
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMoreOpen(true)} disabled={dataLoading}>
              更多紀錄
            </button>
          }>
            <div className="grid-caption">{dataError ? '請先重新載入資料' : dataLoading ? '正在讀取紀錄…' : '時間顯示今天最近一次的紀錄'}</div>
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
                    <Icon name={isSleepAsWake ? 'wake' : t} />
                    <span>{m.label}</span>
                    <span className="quick-time">{isSleepAsWake ? '睡眠中' : latest.get(t) ?? '—'}</span>
                  </button>
                )
              })}
            </div>
          </Card>
          <div className="stack-12 mb-16">
            <button type="button" className="btn btn-primary" onClick={onOpenReport}
              disabled={dataLoading || (!records.length && !hasDayMetaContent(meta) && !pendingSupplyCount)}>
              <Icon name="share" /> 傳給家長
            </button>
            <button type="button" className="btn btn-ghost" onClick={onOpenSupplies}>
              需要家長補充
              {pendingSupplyCount > 0 && <span className="badge badge-pending">{pendingSupplyCount} 項</span>}
            </button>
          </div>

          {/* 天氣 */}
          <Card
            title="今天天氣"
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={openDayNote} disabled={dataLoading || metaBusy}>
                備註
              </button>
            }
          >
            <div className="choice-grid weather-grid">
              {WEATHER.map((w) => (
                <button
                  key={w.value}
                  type="button"
                  className="choice"
                  aria-pressed={meta?.weather === w.value}
                  onClick={() => setWeather(w.value)}
                  disabled={dataLoading || metaBusy}
                >
                  <span>{w.label}</span>
                </button>
              ))}
            </div>
            {meta?.weather === 'other' && meta.weatherOther && (
              <div className="hint-text">天氣：{meta.weatherOther}</div>
            )}
            {meta?.note && <div className="hint-text">今日備註：{meta.note}</div>}
          </Card>
        </div>
        <div className="today-detail">
          {!dataError && (
            <>
              <SummaryCard summary={summary} activeSleepId={ongoingSleep?.id} />

              <Card title="今日紀錄">
                <Timeline
                  records={records}
                  activeSleepId={ongoingSleep?.id}
                  settings={settings}
                  now={now}
                  onEdit={dataLoading ? undefined : (r) => setSheet({ type: r.type, day: r.dateKey, record: r })}
                />
              </Card>
            </>
          )}
        </div>
      </div>

      {/* 更多紀錄 */}
      <Sheet open={moreOpen} title="更多紀錄" onClose={() => setMoreOpen(false)}>
        <div className="quick-grid">
          {MORE_ACTIONS.map((t) => (
            <button
              key={t}
              type="button"
              className="quick-btn"
              onClick={() => {
                setMoreOpen(false)
                openAction(t)
              }}
            >
              <Icon name={t} />
              <span>{RECORD_META[t].label}</span>
            </button>
          ))}
        </div>
      </Sheet>

      {/* 今日備註 */}
      <Sheet
        open={Boolean(noteDate)}
        title={noteDate && noteDate !== dateKey ? formatShortDate(noteDate) + ' 備註' : '今日備註'}
        onClose={() => setNoteDate(null)}
        footer={
          <button type="button" className="btn btn-primary" onClick={saveDayNote} disabled={metaBusy}>
            {metaBusy ? '儲存中…' : '儲存'}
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
          dateKey={sheet.day}
          recent={recent}
          babyId={currentBaby.id}
          record={sheet.record}
          wakeMode={sheet.wakeMode}
          onClose={() => setSheet(null)}
        />
      )}
    </>
  )
}
