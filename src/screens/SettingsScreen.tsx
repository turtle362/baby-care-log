/** 設定：字體、體溫提醒、時段、PIN 碼、備份還原、示範資料、資料說明。 */

import { useRef, useState } from 'react'
import { NumberField } from '../components/fields'
import { Card, Notice, Sheet, useConfirm, useToast } from '../components/ui'
import { createBackup, daysSinceBackup, parseBackup, restoreBackup, type BackupPreview, type RestoreMode } from '../lib/backup'
import { recordsToCsv, suppliesToCsv } from '../lib/csv'
import { fileStamp, formatFullDate } from '../lib/datetime'
import { downloadText, readFileAsText } from '../lib/download'
import { DEMO_BABY_ID, clearDemoData, loadDemoData } from '../lib/demo'
import { hashPin, isValidPin, makeSalt } from '../lib/pin'
import { babiesDB, dayMetasDB, recordsDB, suppliesDB } from '../db'
import { useApp } from '../store'

export function SettingsScreen() {
  const { settings, updateSettings, babies, reloadAll } = useApp()
  const { toast } = useToast()
  const confirm = useConfirm()

  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<BackupPreview | null>(null)
  const [busy, setBusy] = useState(false)

  const [pinOpen, setPinOpen] = useState(false)
  const [pinDraft, setPinDraft] = useState('')
  const [pinConfirm, setPinConfirm] = useState('')
  const [pinError, setPinError] = useState('')

  const [periodOpen, setPeriodOpen] = useState(false)
  const [periodDraft, setPeriodDraft] = useState(settings.periods)
  const [periodError, setPeriodError] = useState('')
  const [tempOpen, setTempOpen] = useState(false)
  const [mildDraft, setMildDraft] = useState(String(settings.tempMildThreshold))
  const [alertDraft, setAlertDraft] = useState(String(settings.tempAlertThreshold))
  const [tempError, setTempError] = useState('')

  const hasDemo = babies.some((b) => b.id === DEMO_BABY_ID)
  const sinceBackup = daysSinceBackup(settings.lastBackupAt)

  // ───────────────────────── 備份 ─────────────────────────

  async function handleExportBackup() {
    setBusy(true)
    try {
      const backup = await createBackup()
      downloadText(JSON.stringify(backup, null, 2), `寶寶生活紀錄備份_${fileStamp()}.json`, 'application/json')
      await updateSettings({ lastBackupAt: Date.now() })
      toast('已匯出備份檔，請把它存到雲端硬碟或傳給自己保管', 'ok')
    } catch (e) {
      console.error(e)
      toast('備份失敗，請再試一次', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handlePickBackup(file: File | undefined) {
    if (!file) return
    try {
      const text = await readFileAsText(file)
      setPreview(parseBackup(text))
    } catch (e) {
      console.error(e)
      toast(e instanceof Error ? e.message : '無法讀取備份檔', 'error')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function doRestore(mode: RestoreMode) {
    if (!preview) return
    const ok = await confirm({
      icon: mode === 'replace' ? '⚠️' : '🔀',
      danger: mode === 'replace',
      title: mode === 'replace' ? '確定要取代現有資料嗎？' : '確定要合併資料嗎？',
      message:
        mode === 'replace'
          ? '這支手機目前的所有寶寶與紀錄都會被刪除，改成備份檔裡的內容。\n這個動作無法復原。'
          : '備份檔的資料會加進來。\n如果有同一筆紀錄，會以備份檔的版本為準，其他紀錄都會保留。',
      confirmText: mode === 'replace' ? '確定取代' : '確定合併',
      cancelText: '取消',
    })
    if (!ok) return

    setBusy(true)
    try {
      const result = await restoreBackup(preview.file, mode)
      await reloadAll()
      setPreview(null)
      toast(`已還原：寶寶 ${result.babies} 位、紀錄 ${result.records} 筆`, 'ok')
    } catch (e) {
      console.error(e)
      toast(
        e instanceof Error ? `還原失敗：${e.message}（原本資料沒有變動）` : '還原失敗，原本資料沒有變動',
        'error',
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleExportCsv() {
    setBusy(true)
    try {
      const [records, metas, allBabies, sup] = await Promise.all([
        recordsDB.all(),
        dayMetasDB.all(),
        babiesDB.all(),
        suppliesDB.all(),
      ])
      downloadText(recordsToCsv(records, allBabies, metas, settings), `寶寶生活紀錄_全部_${fileStamp()}.csv`, 'text/csv;charset=utf-8')
      if (sup.length > 0) {
        downloadText(suppliesToCsv(sup, allBabies), `寶寶用品補充_${fileStamp()}.csv`, 'text/csv;charset=utf-8')
      }
      toast('已匯出 CSV', 'ok')
    } catch (e) {
      console.error(e)
      toast('CSV 匯出失敗', 'error')
    } finally {
      setBusy(false)
    }
  }

  // ───────────────────────── 示範資料 ─────────────────────────

  async function handleLoadDemo() {
    setBusy(true)
    try {
      await loadDemoData()
      await updateSettings({ demoLoaded: true })
      await reloadAll()
      toast('已加入示範寶寶與一天的資料', 'ok')
    } catch (e) {
      console.error(e)
      toast('載入示範資料失敗', 'error')
    } finally {
      setBusy(false)
    }
  }

  async function handleClearDemo() {
    const ok = await confirm({
      icon: '🧹',
      title: '要清除示範資料嗎？',
      message: '只會刪掉「妍妍（示範）」與她的紀錄，您自己建立的寶寶資料完全不受影響。',
      confirmText: '清除示範資料',
      cancelText: '取消',
    })
    if (!ok) return
    setBusy(true)
    try {
      await clearDemoData()
      await updateSettings({ demoLoaded: false })
      await reloadAll()
      toast('已清除示範資料', 'ok')
    } catch (e) {
      console.error(e)
      toast('清除失敗，請再試一次', 'error')
    } finally {
      setBusy(false)
    }
  }

  // ───────────────────────── PIN ─────────────────────────

  async function handleSavePin() {
    if (!isValidPin(pinDraft)) {
      setPinError('請設定 4 到 6 位數字')
      return
    }
    if (pinDraft !== pinConfirm) {
      setPinError('兩次輸入的數字不一樣')
      return
    }
    setBusy(true)
    try {
      const salt = makeSalt()
      const hash = await hashPin(pinDraft, salt)
      await updateSettings({ pinEnabled: true, pinHash: hash, pinSalt: salt })
      setPinOpen(false)
      setPinDraft('')
      setPinConfirm('')
      setPinError('')
      toast('已開啟 PIN 碼保護', 'ok')
    } catch (error) {
      console.error(error)
      setPinError('PIN 碼儲存失敗，請再試一次')
    } finally {
      setBusy(false)
    }
  }

  async function handleDisablePin() {
    const ok = await confirm({
      icon: '🔓',
      title: '要關閉 PIN 碼保護嗎？',
      message: '關閉之後，任何拿到這支手機的人都可以直接打開 App 看到紀錄。',
      confirmText: '關閉保護',
      cancelText: '維持開啟',
    })
    if (!ok) return
    try {
      await updateSettings({ pinEnabled: false, pinHash: undefined, pinSalt: undefined })
      toast('已關閉 PIN 碼保護', 'ok')
    } catch (error) {
      console.error(error)
      toast('設定儲存失敗，請再試一次', 'error')
    }
  }

  // ───────────────────────── 體溫門檻 ─────────────────────────

  async function handleSaveTemp() {
    const mild = Number(mildDraft)
    const alert = Number(alertDraft)
    if (!Number.isFinite(mild) || mild < 35 || mild > 42) {
      setTempError('微燒門檻請填寫 35 到 42 度之間')
      return
    }
    if (!Number.isFinite(alert) || alert < 35 || alert > 42) {
      setTempError('提醒門檻請填寫 35 到 42 度之間')
      return
    }
    if (alert <= mild) {
      setTempError('提醒門檻要比微燒門檻高')
      return
    }
    try {
      await updateSettings({ tempMildThreshold: mild, tempAlertThreshold: alert })
      setTempOpen(false)
      setTempError('')
      toast('已更新體溫提醒設定', 'ok')
    } catch (error) {
      console.error(error)
      setTempError('設定儲存失敗，請再試一次')
    }
  }

  async function handleSavePeriods() {
    const values = Object.values(periodDraft).map((time) => {
      const [hour, minute] = time.split(':').map(Number)
      return hour * 60 + minute
    })
    if (!values.every(Number.isFinite) || !values.every((value, index) => index === 0 || values[index - 1] < value)) {
      setPeriodError('時間必須依序為早上、中午、晚上、夜間，且不能相同')
      return
    }
    try {
      await updateSettings({ periods: periodDraft })
      setPeriodOpen(false)
      setPeriodError('')
      toast('已更新時段設定', 'ok')
    } catch (error) {
      console.error(error)
      setPeriodError('設定儲存失敗，請再試一次')
    }
  }

  return (
    <>
      {/* 字體大小 */}
      <Card title="字體大小" icon="🔠">
        <div className="toggle-row">
          <button
            type="button"
            className="choice"
            aria-pressed={settings.fontScale === 'normal'}
            onClick={() =>
              void updateSettings({ fontScale: 'normal' }).catch((error) => {
                console.error(error)
                toast('字體設定儲存失敗', 'error')
              })
            }
          >
            <span className="c-icon" aria-hidden="true">
              🔡
            </span>
            <span>標準字體</span>
          </button>
          <button
            type="button"
            className="choice"
            aria-pressed={settings.fontScale === 'large'}
            onClick={() =>
              void updateSettings({ fontScale: 'large' }).catch((error) => {
                console.error(error)
                toast('字體設定儲存失敗', 'error')
              })
            }
          >
            <span className="c-icon" aria-hidden="true">
              🔠
            </span>
            <span>特大字體</span>
          </button>
        </div>
        <div className="hint-text">選「特大字體」以後，整個 App 的字和按鈕都會變大。</div>
      </Card>

      {/* 備份 */}
      <Card title="備份與還原" icon="💾">
        <Notice kind="warn" icon="📌">
          紀錄只存在這支手機裡。手機遺失、換手機或清除瀏覽器資料，紀錄就會不見。
          <strong>建議每週匯出一次備份檔</strong>，存到雲端硬碟或傳給自己。
        </Notice>

        {sinceBackup !== null && (
          <p className="hint-text" style={{ marginTop: 0 }}>
            上次備份是 {sinceBackup === 0 ? '今天' : `${sinceBackup} 天前`}。
          </p>
        )}

        <div className="stack-12">
          <button type="button" className="btn btn-primary" onClick={handleExportBackup} disabled={busy}>
            ⬇️ 匯出完整備份檔
          </button>
          <label className="btn btn-secondary" style={{ margin: 0 }}>
            ⬆️ 從備份檔還原
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => handlePickBackup(e.target.files?.[0])}
            />
          </label>
          <button type="button" className="btn btn-ghost" onClick={handleExportCsv} disabled={busy}>
            📊 匯出全部 CSV
          </button>
        </div>
      </Card>

      {/* 體溫提醒 */}
      <Card title="體溫提醒" icon="🌡️">
        <div className="summary-grid">
          <div className="summary-cell">
            <span className="s-label">微燒門檻</span>
            <div className="s-value">{settings.tempMildThreshold.toFixed(1)}°C</div>
          </div>
          <div className="summary-cell">
            <span className="s-label">提醒門檻</span>
            <div className="s-value">{settings.tempAlertThreshold.toFixed(1)}°C</div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-secondary mt-16"
          onClick={() => {
            setMildDraft(String(settings.tempMildThreshold))
            setAlertDraft(String(settings.tempAlertThreshold))
            setTempError('')
            setTempOpen(true)
          }}
        >
          ✏️ 調整門檻
        </button>
        <div className="hint-text">
          體溫達到提醒門檻時，App 會顯示「體溫偏高，建議再次確認並通知家長」。
          這只是照護提醒，<strong>不是醫療診斷，也不能取代醫師的判斷</strong>。
        </div>
      </Card>

      {/* 時段 */}
      <Card title="時段範圍" icon="🕐">
        <div className="summary-grid">
          <div className="summary-cell">
            <span className="s-label">🌅 早上從</span>
            <div className="s-value">{settings.periods.morningStart}</div>
          </div>
          <div className="summary-cell">
            <span className="s-label">🌞 中午從</span>
            <div className="s-value">{settings.periods.noonStart}</div>
          </div>
          <div className="summary-cell">
            <span className="s-label">🌆 晚上從</span>
            <div className="s-value">{settings.periods.eveningStart}</div>
          </div>
          <div className="summary-cell">
            <span className="s-label">🌙 夜間從</span>
            <div className="s-value">{settings.periods.nightStart}</div>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-secondary mt-16"
          onClick={() => {
            setPeriodDraft(settings.periods)
            setPeriodError('')
            setPeriodOpen(true)
          }}
        >
          ✏️ 調整時段
        </button>
        <div className="hint-text">紀錄會依照時間自動分到這些時段，不需要每次自己選。</div>
      </Card>

      {/* PIN */}
      <Card title="PIN 碼保護" icon="🔒">
        {settings.pinEnabled ? (
          <>
            <Notice kind="ok" icon="🔒">
              已開啟。每次打開 App 都要輸入 PIN 碼。
            </Notice>
            <div className="stack-12">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setPinDraft('')
                  setPinConfirm('')
                  setPinError('')
                  setPinOpen(true)
                }}
              >
                🔁 更換 PIN 碼
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleDisablePin}>
                🔓 關閉 PIN 碼保護
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="hint-text" style={{ marginTop: 0 }}>
              可以設定 4 到 6 位數字，避免別人隨手拿起手機翻看紀錄。
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setPinDraft('')
                setPinConfirm('')
                setPinError('')
                setPinOpen(true)
              }}
            >
              🔒 設定 PIN 碼
            </button>
          </>
        )}
        <div className="hint-text">
          PIN 碼只是簡單的門檻，<strong>不是加密保護</strong>。真正重要的隱私保護請一併使用手機本身的螢幕鎖。
        </div>
      </Card>

      {/* 示範資料 */}
      <Card title="示範資料" icon="🧪">
        <p className="hint-text" style={{ marginTop: 0 }}>
          第一次使用時，可以先看看示範寶寶「妍妍」一整天的紀錄長什麼樣子。
        </p>
        {hasDemo ? (
          <button type="button" className="btn btn-secondary" onClick={handleClearDemo} disabled={busy}>
            🧹 清除示範資料
          </button>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={handleLoadDemo} disabled={busy}>
            ➕ 載入示範資料
          </button>
        )}
      </Card>

      {/* 關於 */}
      <Card title="關於這個 App" icon="ℹ️">
        <div className="about-text stack-8">
          <p>
            <strong>資料存在哪裡？</strong>
            <br />
            所有寶寶資料與生活紀錄都存在您這支手機的瀏覽器裡（IndexedDB），
            不會上傳到任何伺服器，也沒有帳號可以登入。沒有網路的時候一樣可以正常使用。
          </p>
          <p>
            <strong>要怎麼傳給家長？</strong>
            <br />
            按「傳給家長」產生報告後，由您自己選擇複製、分享、存成圖片或 PDF。
            App 不會替您把資料送出去。
          </p>
          <p>
            <strong>重要提醒</strong>
            <br />
            這個 App 只是幫忙記錄與整理托育過程，<strong>不能提供醫療診斷</strong>。
            體溫提醒、健康狀況等功能都只是照護上的提醒，<strong>不能取代醫療專業意見</strong>。
            寶寶身體不適時，請盡快通知家長並由醫師診治。
          </p>
          <p>
            <strong>不要忘記備份</strong>
            <br />
            清除瀏覽器資料、換手機或手機遺失都會讓紀錄消失。請定期匯出備份檔。
          </p>
        </div>
      </Card>

      {/* 還原確認 */}
      <Sheet open={Boolean(preview)} title="要怎麼還原這份備份？" icon="⬆️" onClose={() => setPreview(null)}>
        {preview && (
          <>
            <Notice kind="info">
              備份時間：{formatFullDate(new Date(preview.exportedAt + 8 * 3600000).toISOString().slice(0, 10))}
              <br />
              內含寶寶 {preview.babyCount} 位（{preview.babyNames.join('、') || '無'}）、紀錄 {preview.recordCount} 筆、
              用品提醒 {preview.supplyCount} 項。
            </Notice>

            <Notice kind="plain" icon="🛟">
              還原<strong>不會</strong>直接蓋掉您現在的資料，請先選擇要用哪一種方式。
            </Notice>

            <div className="stack-12">
              <button type="button" className="btn btn-primary" onClick={() => doRestore('merge')} disabled={busy}>
                🔀 合併（保留現有資料，加入備份內容）
              </button>
              <button type="button" className="btn btn-danger" onClick={() => doRestore('replace')} disabled={busy}>
                ⚠️ 取代（刪除現有資料，只留備份內容）
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setPreview(null)}>
                取消
              </button>
            </div>
          </>
        )}
      </Sheet>

      {/* PIN 設定 */}
      <Sheet
        open={pinOpen}
        title="設定 PIN 碼"
        icon="🔒"
        onClose={() => setPinOpen(false)}
        footer={
          <button type="button" className="btn btn-primary" onClick={handleSavePin} disabled={busy}>
            {busy ? '儲存中…' : '💾 儲存'}
          </button>
        }
      >
        <NumberField
          label="請設定 4 到 6 位數字"
          value={pinDraft}
          onChange={(v) => {
            setPinDraft(v.slice(0, 6))
            setPinError('')
          }}
          placeholder="例如 1234"
          masked
        />
        <NumberField
          label="請再輸入一次"
          value={pinConfirm}
          onChange={(v) => {
            setPinConfirm(v.slice(0, 6))
            setPinError('')
          }}
          error={pinError}
          masked
        />
        <Notice kind="warn" icon="📌">
          如果忘記 PIN 碼，只能清除 App 的資料重新開始。請務必先匯出備份檔。
        </Notice>
      </Sheet>

      {/* 體溫門檻 */}
      <Sheet
        open={tempOpen}
        title="調整體溫提醒門檻"
        icon="🌡️"
        onClose={() => setTempOpen(false)}
        footer={
          <button type="button" className="btn btn-primary" onClick={handleSaveTemp}>
            💾 儲存
          </button>
        }
      >
        <NumberField
          label="微燒門檻"
          value={mildDraft}
          onChange={(v) => {
            setMildDraft(v)
            setTempError('')
          }}
          unit="°C"
          decimal
          quickValues={[37, 37.3, 37.5]}
        />
        <NumberField
          label="提醒門檻（顯示體溫偏高）"
          value={alertDraft}
          onChange={(v) => {
            setAlertDraft(v)
            setTempError('')
          }}
          unit="°C"
          decimal
          quickValues={[37.5, 38, 38.5]}
          error={tempError}
        />
        <Notice kind="plain" icon="⚕️">
          這些數值只是提醒用的參考值，不是醫療標準。實際處理方式請依照家長與醫師的指示。
        </Notice>
      </Sheet>

      {/* 時段設定 */}
      <Sheet
        open={periodOpen}
        title="調整時段範圍"
        icon="🕐"
        onClose={() => setPeriodOpen(false)}
        footer={
          <button type="button" className="btn btn-primary" onClick={handleSavePeriods}>
            💾 儲存
          </button>
        }
      >
        {(
          [
            ['morningStart', '🌅 早上從幾點開始'],
            ['noonStart', '🌞 中午從幾點開始'],
            ['eveningStart', '🌆 晚上從幾點開始'],
            ['nightStart', '🌙 夜間從幾點開始'],
          ] as const
        ).map(([key, label]) => (
          <div className="field" key={key}>
            <label className="field-label" htmlFor={`period-${key}`}>
              {label}
            </label>
            <input
              id={`period-${key}`}
              className="time-input"
              type="time"
              step={300}
              value={periodDraft[key]}
              aria-invalid={Boolean(periodError)}
              aria-describedby={periodError ? 'period-error' : undefined}
              onChange={(e) => {
                setPeriodDraft((current) => ({ ...current, [key]: e.target.value || current[key] }))
                setPeriodError('')
              }}
            />
          </div>
        ))}
        {periodError && (
          <p id="period-error" className="error-text" role="alert">
            <span aria-hidden="true">⚠️</span>
            {periodError}
          </p>
        )}
        <Notice kind="plain">紀錄會依照時間自動分到這四個時段，阿嬤不需要每次手動選擇。</Notice>
      </Sheet>
    </>
  )
}
