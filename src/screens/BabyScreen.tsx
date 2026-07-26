/** 寶寶資料：新增、修改、選擇。只照顧一位寶寶時，這一頁平常不需要打開。 */

import { useEffect, useState } from 'react'
import { NoteField, TextField } from '../components/fields'
import { Card, Notice, Sheet, useConfirm, useToast } from '../components/ui'
import { formatAge, todayKey } from '../lib/datetime'
import { readImageAsDataUrl } from '../lib/download'
import { useApp } from '../store'
import type { Baby } from '../types'

interface Draft {
  id?: string
  nickname: string
  name: string
  photo?: string
  birthday: string
  contact: string
  careNotes: string
}

const EMPTY: Draft = { nickname: '', name: '', photo: undefined, birthday: '', contact: '', careNotes: '' }

export function BabyScreen() {
  const { babies, currentBaby, selectBaby, saveBaby, deleteBaby } = useApp()
  const { toast } = useToast()
  const confirm = useConfirm()

  const [editing, setEditing] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const [birthdayError, setBirthdayError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (editing) {
      setError('')
      setBirthdayError('')
    }
  }, [editing?.nickname]) // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSave() {
    if (!editing || saving) return
    const nickname = editing.nickname.trim()
    if (!nickname) {
      setError('請填寫寶寶的暱稱')
      return
    }
    if (nickname.length > 20) {
      setError('暱稱請控制在 20 個字以內')
      return
    }
    if (editing.birthday && editing.birthday > todayKey()) {
      setBirthdayError('出生日期不能晚於今天')
      return
    }
    setSaving(true)
    try {
      await saveBaby({
        id: editing.id,
        nickname,
        name: editing.name,
        photo: editing.photo,
        birthday: editing.birthday,
        contact: editing.contact,
        careNotes: editing.careNotes,
      })
      toast(editing.id ? '已修改寶寶資料' : `已新增「${nickname}」`, 'ok')
      setEditing(null)
    } catch (e) {
      console.error(e)
      toast('儲存失敗，請再試一次', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(baby: Baby) {
    const ok = await confirm({
      icon: '🗑️',
      danger: true,
      title: `確定要刪除「${baby.nickname}」嗎？`,
      message: '這位寶寶的所有生活紀錄、用品提醒都會一起刪除，而且無法復原。\n建議先到「設定」匯出備份檔。',
      confirmText: '確定刪除',
      cancelText: '不要刪除',
    })
    if (!ok) return
    try {
      await deleteBaby(baby.id)
      toast('已刪除寶寶資料', 'ok')
      setEditing(null)
    } catch (e) {
      console.error(e)
      toast('刪除失敗，請再試一次', 'error')
    }
  }

  async function pickPhoto(file: File | undefined) {
    if (!file || !editing) return
    if (!file.type.startsWith('image/')) {
      toast('請選擇圖片檔', 'error')
      return
    }
    try {
      const dataUrl = await readImageAsDataUrl(file)
      setEditing({ ...editing, photo: dataUrl })
    } catch (e) {
      console.error(e)
      toast('照片讀取失敗，可以先不放照片', 'error')
    }
  }

  async function chooseBaby(id: string) {
    try {
      await selectBaby(id)
    } catch (error) {
      console.error(error)
      toast('切換寶寶失敗，請再試一次', 'error')
    }
  }

  return (
    <>
      <Card title="目前照顧的寶寶" icon="👶">
        {babies.length === 0 ? (
          <p className="hint-text" style={{ margin: '0 0 14px' }}>
            還沒有寶寶資料，先新增一位就可以開始記錄。
          </p>
        ) : (
          babies.map((b) => (
            <div key={b.id} className={`baby-list-item${b.id === currentBaby?.id ? ' is-current' : ''}`}>
              <div className="bl-avatar" aria-hidden="true">
                {b.photo ? (
                  <img src={b.photo} alt="" className="bl-avatar" style={{ margin: 0, border: 'none' }} />
                ) : (
                  '👶'
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="bl-name">
                  {b.nickname}
                  {b.id === currentBaby?.id && (
                    <span className="badge badge-done" style={{ marginLeft: 8 }}>
                      <span aria-hidden="true">✓</span>使用中
                    </span>
                  )}
                </div>
                <div className="bl-sub">
                  {[b.name, formatAge(b.birthday)].filter(Boolean).join('・') || '尚未填寫其他資料'}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {b.id !== currentBaby?.id && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => chooseBaby(b.id)}>
                    選這位
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setEditing({
                      id: b.id,
                      nickname: b.nickname,
                      name: b.name ?? '',
                      photo: b.photo,
                      birthday: b.birthday ?? '',
                      contact: b.contact ?? '',
                      careNotes: b.careNotes ?? '',
                    })
                  }
                >
                  ✏️ 修改
                </button>
              </div>
            </div>
          ))
        )}

        <button type="button" className="btn btn-primary mt-8" onClick={() => setEditing({ ...EMPTY })}>
          ➕ 新增寶寶
        </button>
      </Card>

      {currentBaby?.careNotes && (
        <Notice kind="warn" icon="📌">
          {currentBaby.nickname} 的注意事項：{currentBaby.careNotes}
        </Notice>
      )}

      <Sheet
        open={Boolean(editing)}
        title={editing?.id ? '修改寶寶資料' : '新增寶寶'}
        icon="👶"
        onClose={() => setEditing(null)}
        footer={
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? '儲存中…' : '💾 儲存'}
          </button>
        }
      >
        {editing && (
          <>
            <TextField
              label="寶寶暱稱"
              value={editing.nickname}
              onChange={(v) => setEditing({ ...editing, nickname: v })}
              placeholder="例如：妍妍"
              maxLength={20}
              error={error}
              hint="這個名字會出現在首頁與家長報告上。"
            />

            <TextField
              label="姓名"
              optional
              value={editing.name}
              onChange={(v) => setEditing({ ...editing, name: v })}
              maxLength={30}
            />

            <div className="field">
              <span className="field-label">
                照片<span className="optional">選填</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div className="bl-avatar" aria-hidden="true">
                  {editing.photo ? (
                    <img src={editing.photo} alt="" className="bl-avatar" style={{ margin: 0, border: 'none' }} />
                  ) : (
                    '👶'
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <label className="btn btn-ghost btn-sm" style={{ width: '100%' }}>
                    📷 選擇照片
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => pickPhoto(e.target.files?.[0])}
                    />
                  </label>
                  {editing.photo && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm mt-8"
                      style={{ width: '100%' }}
                      onClick={() => setEditing({ ...editing, photo: undefined })}
                    >
                      移除照片
                    </button>
                  )}
                </div>
              </div>
              <div className="hint-text">照片只存在這支手機裡，不會上傳。</div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="baby-birthday">
                出生日期<span className="optional">選填</span>
              </label>
              <input
                id="baby-birthday"
                className={`input${birthdayError ? ' input-error' : ''}`}
                type="date"
                value={editing.birthday}
                max={todayKey()}
                aria-invalid={Boolean(birthdayError)}
                aria-describedby={birthdayError ? 'baby-birthday-error' : undefined}
                onChange={(e) => {
                  setEditing({ ...editing, birthday: e.target.value })
                  setBirthdayError('')
                }}
              />
              {birthdayError && (
                <p id="baby-birthday-error" className="error-text" role="alert">
                  <span aria-hidden="true">⚠️</span>
                  {birthdayError}
                </p>
              )}
              {editing.birthday && <div className="hint-text">目前 {formatAge(editing.birthday) ?? '—'}</div>}
            </div>

            <TextField
              label="家長聯絡資訊"
              optional
              value={editing.contact}
              onChange={(v) => setEditing({ ...editing, contact: v })}
              placeholder="例如：媽媽 0912-345-678"
              maxLength={80}
            />

            <NoteField
              label="過敏、用藥或注意事項"
              value={editing.careNotes}
              onChange={(v) => setEditing({ ...editing, careNotes: v })}
              placeholder="例如：對蛋白過敏，副食品請避開全蛋。"
            />

            {editing.id && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  const baby = babies.find((b) => b.id === editing.id)
                  if (baby) handleDelete(baby)
                }}
              >
                🗑️ 刪除這位寶寶與所有紀錄
              </button>
            )}
          </>
        )}
      </Sheet>
    </>
  )
}
