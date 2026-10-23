/**
 * 傳給家長：產生報告並以複製、分享、圖片、PDF、CSV 等方式送出。
 * 所有處理都在手機本機完成，不會把寶寶資料傳到任何外部服務。
 */

import { useEffect, useMemo, useState } from 'react'
import { Card, Notice, useToast } from '../components/ui'
import { formatFullDate, todayKey } from '../lib/datetime'
import { canShareFiles, copyText, downloadBlob, downloadText, shareFile, shareText } from '../lib/download'
import { recordsToCsv } from '../lib/csv'
import { buildImagePdf, blobToUint8 } from '../lib/pdf'
import { buildReport, type ReportResult } from '../lib/report'
import { canvasToBlob, renderReportCanvas, sliceCanvasToPages } from '../lib/reportImage'
import { hasDayMetaContent } from '../lib/summary'
import { useApp, useDayMeta, useDayRecords, useNow } from '../store'
import type { DateKey } from '../types'

type Busy = null | 'image' | 'pdf' | 'csv' | 'share' | 'copy'
type ReportSnapshot = Pick<ReportResult, 'title' | 'text'>
type ReadyFile = { file: File; kind: 'image' | 'pdf'; snapshot: ReportSnapshot }

export function ReportScreen({
  dateKey,
  backLabel,
  onBack,
}: {
  dateKey: DateKey
  backLabel: string
  onBack: () => void
}) {
  const { currentBaby, settings, supplies } = useApp()
  const { toast } = useToast()
  const now = useNow(30000)
  const isToday = dateKey === todayKey(now)

  const { records, loading: recordsLoading, error: recordsError, retry: retryRecords } = useDayRecords(
    currentBaby?.id,
    dateKey,
  )
  const { meta, loading: metaLoading, error: metaError, retry: retryMeta } = useDayMeta(currentBaby?.id, dateKey)
  const [busy, setBusy] = useState<Busy>(null)
  const [readyFile, setReadyFile] = useState<ReadyFile | null>(null)

  useEffect(() => setReadyFile(null), [currentBaby?.id, dateKey, isToday])

  const babySupplies = useMemo(
    () => (isToday ? supplies.filter((s) => s.babyId === currentBaby?.id) : []),
    [isToday, supplies, currentBaby?.id],
  )

  const report = useMemo(() => {
    if (!currentBaby) return null
    return buildReport({
      baby: currentBaby,
      dateKey,
      records,
      meta,
      supplies: babySupplies,
      settings,
      now,
      isToday,
    })
  }, [currentBaby, dateKey, records, meta, babySupplies, settings, now, isToday])

  if (!currentBaby) return null

  if (recordsLoading || metaLoading || !report) {
    return (
      <>
        <button type="button" className="btn btn-secondary" style={{ marginBottom: 16 }} onClick={onBack}>
          ‹ {backLabel}
        </button>
        <div role="status">
          <Notice kind="info" icon="⏳">
            正在準備 {formatFullDate(dateKey)} 的報告…
          </Notice>
        </div>
      </>
    )
  }

  const dataError = recordsError ?? metaError
  if (dataError) {
    return (
      <>
        <button type="button" className="btn btn-secondary" style={{ marginBottom: 16 }} onClick={onBack}>
          ‹ {backLabel}
        </button>
        <Notice kind="warn">
          無法讀取這一天的完整資料。為避免傳出不完整內容，目前不會產生報告。
          <button
            type="button"
            className="btn btn-secondary btn-sm mt-8"
            onClick={() => {
              retryRecords()
              retryMeta()
            }}
          >
            重新載入報告
          </button>
        </Notice>
      </>
    )
  }

  const stamp = `${currentBaby.nickname}_${dateKey}`
  const hasDayData =
    records.length > 0 || hasDayMetaContent(meta) || babySupplies.some((supply) => supply.status !== 'done')

  async function handleCopy() {
    if (!report) return
    setBusy('copy')
    const ok = await copyText(report.text)
    setBusy(null)
    toast(ok ? '已複製報告文字，可以貼到 LINE 了' : '複製失敗，請長按下方文字自行複製', ok ? 'ok' : 'error')
  }

  async function handleShareText() {
    if (!report) return
    setBusy('share')
    const outcome = await shareText(report.title, report.text)
    setBusy(null)
    if (outcome === 'shared') toast('已開啟分享', 'ok')
    else if (outcome === 'unsupported') {
      const ok = await copyText(report.text)
      toast(ok ? '這台裝置沒有分享功能，已改為複製文字' : '這台裝置不支援分享，請手動複製下方文字', ok ? 'info' : 'error')
    } else if (outcome === 'failed') toast('分享失敗，可以改用「複製文字」', 'error')
  }

  function buildCanvas() {
    if (!report) throw new Error('沒有報告內容')
    return {
      canvas: renderReportCanvas(report, dateKey),
      snapshot: { title: report.title, text: report.text },
    }
  }

  async function handleImage() {
    setBusy('image')
    setReadyFile(null)
    try {
      const { canvas, snapshot } = buildCanvas()
      const blob = await canvasToBlob(canvas, 'image/png')
      const file = new File([blob], `${stamp}_生活紀錄.png`, { type: 'image/png' })
      if (canShareFiles([file])) {
        setReadyFile({ file, kind: 'image', snapshot })
        toast('報告圖片已準備好，請按下方的分享按鈕', 'ok')
      } else {
        downloadBlob(blob, file.name)
        toast('已下載報告圖片', 'ok')
      }
    } catch (e) {
      console.error(e)
      toast(e instanceof Error ? e.message : '圖片產生失敗', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function handlePdf() {
    setBusy('pdf')
    setReadyFile(null)
    try {
      const { canvas, snapshot } = buildCanvas()
      const pages = sliceCanvasToPages(canvas)
      const pageImages = []
      for (const p of pages) {
        const jpegBlob = await canvasToBlob(p, 'image/jpeg', 0.92)
        pageImages.push({ jpeg: await blobToUint8(jpegBlob), width: p.width, height: p.height })
      }
      const pdf = buildImagePdf(pageImages, `baby-care-log ${dateKey}`)
      const file = new File([pdf], `${stamp}_生活紀錄.pdf`, { type: 'application/pdf' })
      if (canShareFiles([file])) {
        setReadyFile({ file, kind: 'pdf', snapshot })
        toast('PDF 已準備好，請按下方的分享按鈕', 'ok')
      } else {
        downloadBlob(pdf, file.name)
        toast('已匯出 PDF', 'ok')
      }
    } catch (e) {
      console.error(e)
      toast(e instanceof Error ? e.message : 'PDF 產生失敗', 'error')
    } finally {
      setBusy(null)
    }
  }

  function handleCsv() {
    setBusy('csv')
    try {
      const csv = recordsToCsv(records, [currentBaby!], meta ? [meta] : [], settings)
      downloadText(csv, `${stamp}_生活紀錄.csv`, 'text/csv;charset=utf-8')
      toast('已匯出 CSV 備份', 'ok')
    } catch (e) {
      console.error(e)
      toast('CSV 匯出失敗', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function handleShareReadyFile() {
    if (!readyFile) return
    setBusy('share')
    try {
      // 這次 navigator.share 直接發生在點擊事件內，不會因為先產圖而失去手機瀏覽器的分享權限。
      const outcome = await shareFile(readyFile.snapshot.title, readyFile.snapshot.text, readyFile.file)
      if (outcome === 'shared') {
        toast('已開啟分享', 'ok')
        setReadyFile(null)
      } else if (outcome === 'failed' || outcome === 'unsupported') {
        downloadBlob(readyFile.file, readyFile.file.name)
        toast('這台裝置無法直接分享，已改為下載檔案', 'info')
      }
    } finally {
      setBusy(null)
    }
  }

  function handleDownloadReadyFile() {
    if (!readyFile) return
    downloadBlob(readyFile.file, readyFile.file.name)
    toast('已下載檔案', 'ok')
  }

  return (
    <>
      <button type="button" className="btn btn-secondary" style={{ marginBottom: 16 }} onClick={onBack}>
        ‹ {backLabel}
      </button>

      <Card title="要用哪一種方式傳給家長？" icon="💬">
        <div className="stack-12" aria-busy={busy !== null}>
          <button type="button" className="btn btn-primary" onClick={handleCopy} disabled={busy !== null}>
            {busy === 'copy' ? '正在複製…' : '📋 複製文字'}
          </button>
          <button type="button" className="btn btn-accent" onClick={handleShareText} disabled={busy !== null}>
            {busy === 'share' ? '正在開啟分享…' : '💬 分享到 LINE 等 App'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleImage} disabled={busy !== null}>
            {busy === 'image' ? '正在產生圖片…' : '🖼️ 產生報告圖片'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={handlePdf} disabled={busy !== null}>
            {busy === 'pdf' ? '正在產生 PDF…' : '📄 匯出 PDF'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleCsv} disabled={busy !== null}>
            {busy === 'csv' ? '正在匯出 CSV…' : '📊 匯出 CSV（這一天）'}
          </button>
        </div>

        {readyFile && (
          <div className="notice notice-ok" style={{ marginTop: 16 }}>
            <span className="n-icon" aria-hidden="true">
              ✅
            </span>
            <span style={{ flex: 1 }}>
              {readyFile.kind === 'pdf' ? 'PDF' : '報告圖片'}已準備好。
              <span className="stack-8" style={{ display: 'block' }}>
                <button type="button" className="btn btn-accent mt-8" onClick={handleShareReadyFile} disabled={busy !== null}>
                  {busy === 'share' ? '開啟分享中…' : `💬 分享${readyFile.kind === 'pdf' ? ' PDF' : '圖片'}`}
                </button>
                <button type="button" className="btn btn-ghost" onClick={handleDownloadReadyFile} disabled={busy !== null}>
                  ⬇️ 下載到裝置
                </button>
              </span>
            </span>
          </div>
        )}

        <Notice kind="plain" icon="🔒">
          報告都是在這支手機裡產生的，App 不會把寶寶的資料傳到網路上。要傳給誰，由您自己決定。
        </Notice>
      </Card>

      <Card title={`${currentBaby.nickname}｜${formatFullDate(dateKey)}`} icon="📤">
        {!hasDayData && <Notice kind="info">這一天還沒有生活紀錄，仍可傳送日期與寶寶姓名。</Notice>}
        <div className="report-preview" aria-label="報告預覽" tabIndex={0}>
          {report.text}
        </div>
      </Card>
    </>
  )
}
