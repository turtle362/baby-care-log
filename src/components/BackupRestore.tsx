import { useRef, useState } from 'react'
import { parseBackup, restoreBackup, type BackupPreview, type RestoreMode } from '../lib/backup'
import { dateKeyOf, formatFullDate, formatTime } from '../lib/datetime'
import { readFileAsText } from '../lib/download'
import { useApp } from '../store'
import { Notice, Sheet, useConfirm, useToast } from './ui'

export function BackupRestore({ busy, setBusy }: { busy: boolean; setBusy: (value: boolean) => void }) {
  const { babies, reloadAll } = useApp()
  const { toast } = useToast()
  const confirm = useConfirm()
  const fileRef = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<BackupPreview | null>(null)

  async function handlePickBackup(file: File | undefined) {
    if (!file || busy) return
    setBusy(true)
    try {
      const text = await readFileAsText(file)
      setPreview(parseBackup(text))
    } catch (e) {
      console.error(e)
      toast(e instanceof Error ? e.message : '無法讀取備份檔', 'error')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function doRestore(mode: RestoreMode) {
    if (!preview || busy) return
    const ok = await confirm({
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
    let restored = false
    try {
      const result = await restoreBackup(preview.file, mode)
      restored = true
      await reloadAll()
      setPreview(null)
      toast(`已還原：寶寶 ${result.babies} 位、紀錄 ${result.records} 筆`, 'ok')
    } catch (e) {
      console.error(e)
      if (restored) {
        setPreview(null)
        toast('資料已還原，請重新開啟 App 以讀取最新資料。', 'error')
      } else {
        toast(e instanceof Error ? `還原失敗：${e.message}` : '還原失敗，原本資料沒有變動', 'error')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => fileRef.current?.click()}>
        從備份檔還原
      </button>
      <input hidden ref={fileRef} type="file" accept="application/json,.json" disabled={busy}
        onChange={e => handlePickBackup(e.target.files?.[0])} />
      <Sheet open={Boolean(preview)} title="要怎麼還原這份備份？" onClose={() => !busy && setPreview(null)}>
        {preview && (
          <>
            <Notice kind="info">
              備份時間：{formatFullDate(dateKeyOf(preview.exportedAt))} {formatTime(preview.exportedAt)}
              <br />
              內含寶寶 {preview.babyCount} 位（{preview.babyNames.join('、') || '無'}）、紀錄 {preview.recordCount} 筆、
              用品提醒 {preview.supplyCount} 項。
            </Notice>

            <Notice kind="plain">
              還原<strong>不會</strong>直接蓋掉您現在的資料，請先選擇要用哪一種方式。
            </Notice>

            <div className="stack-12">
              <button type="button" className="btn btn-primary" onClick={() => doRestore('merge')} disabled={busy}>
                {babies.length ? '合併（相同紀錄以備份為準）' : '還原這份備份'}
              </button>
              {babies.length > 0 && (
                <button type="button" className="btn btn-danger" onClick={() => doRestore('replace')} disabled={busy}>
                  取代（刪除現有資料，只留備份內容）
                </button>
              )}
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setPreview(null)}>
                取消
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  )
}
