/** 托育用品補充提醒。用字保持平實，不使用會造成壓力的警告語氣。 */

import { useEffect, useMemo, useState } from 'react'
import { NoteField, ChoiceField, TextField } from '../components/fields'
import { Card, Notice, Sheet, useConfirm, useToast } from '../components/ui'
import { SUPPLY_ITEM, SUPPLY_STATUS, labelOf } from '../lib/labels'
import { uid } from '../lib/uid'
import { useApp } from '../store'
import type { SupplyItem, SupplyStatus } from '../types'

interface Draft {
  id?: string
  item: string
  itemOther: string
  remaining: string
  qty: string
  remindDate: string
  note: string
  status: SupplyStatus
}

const EMPTY: Draft = {
  item: 'diaper',
  itemOther: '',
  remaining: '',
  qty: '',
  remindDate: '',
  note: '',
  status: 'pending',
}

export function SuppliesScreen({ onBack }: { onBack?: () => void }) {
  const { currentBaby, supplies, saveSupply, deleteSupply } = useApp()
  const { toast } = useToast()
  const confirm = useConfirm()

  const [editing, setEditing] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const list = useMemo(
    () =>
      supplies
        .filter((s) => s.babyId === currentBaby?.id)
        .sort((a, b) => {
          const order: Record<SupplyStatus, number> = { pending: 0, notified: 1, done: 2 }
          return order[a.status] - order[b.status] || b.createdAt - a.createdAt
        }),
    [supplies, currentBaby?.id],
  )

  const pending = list.filter((s) => s.status !== 'done')

  useEffect(() => {
    setEditing(null)
    setError('')
  }, [currentBaby?.id])

  if (!currentBaby) return null

  async function handleSave() {
    if (!editing || saving || !currentBaby) return
    if (editing.item === 'other' && !editing.itemOther.trim()) {
      setError('請填寫用品名稱')
      return
    }
    setSaving(true)
    try {
      const existing = editing.id ? supplies.find((s) => s.id === editing.id) : undefined
      if (existing && existing.babyId !== currentBaby.id) {
        toast('目前寶寶已切換，請重新開啟用品提醒', 'error')
        setEditing(null)
        return
      }
      const item: SupplyItem = {
        id: editing.id ?? uid('sup'),
        babyId: currentBaby.id,
        item: editing.item,
        itemOther: editing.item === 'other' ? editing.itemOther.trim() : undefined,
        remaining: editing.remaining.trim() || undefined,
        qty: editing.qty.trim() || undefined,
        remindDate: editing.remindDate || undefined,
        note: editing.note.trim() || undefined,
        status: editing.status,
        createdAt: existing?.createdAt ?? Date.now(),
        updatedAt: Date.now(),
      }
      await saveSupply(item)
      toast(editing.id ? '已更新用品提醒' : '已加入補充清單', 'ok')
      setEditing(null)
      setError('')
    } catch (e) {
      console.error(e)
      toast('儲存失敗，請再試一次', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function advanceStatus(s: SupplyItem) {
    const next: SupplyStatus = s.status === 'pending' ? 'notified' : s.status === 'notified' ? 'done' : 'pending'
    if (s.status === 'done') {
      const ok = await confirm({
        icon: '↩️',
        title: '要重新列為待補充嗎？',
        message: labelOf(SUPPLY_ITEM, s.item, s.itemOther),
        confirmText: '重新列入',
        cancelText: '維持已補充',
      })
      if (!ok) return
    }
    try {
      await saveSupply({ ...s, status: next })
      toast(`已改為「${labelOf(SUPPLY_STATUS, next)}」`, 'ok')
    } catch (error) {
      console.error(error)
      toast('狀態更新失敗，請再試一次', 'error')
    }
  }

  async function handleDelete(s: SupplyItem) {
    const ok = await confirm({
      icon: '🗑️',
      danger: true,
      title: '要刪除這項用品提醒嗎？',
      message: labelOf(SUPPLY_ITEM, s.item, s.itemOther),
      confirmText: '確定刪除',
      cancelText: '不要刪除',
    })
    if (!ok) return
    try {
      await deleteSupply(s.id)
      toast('已刪除', 'ok')
      setEditing(null)
    } catch (error) {
      console.error(error)
      toast('刪除失敗，請再試一次', 'error')
    }
  }

  return (
    <>
      {onBack && (
        <button type="button" className="btn btn-secondary" style={{ marginBottom: 16 }} onClick={onBack}>
          ‹ 回到今天
        </button>
      )}

      <Card title="需要家長補充" icon="🧺">
        <p className="hint-text" style={{ marginTop: 0 }}>
          在這裡先記下來，「傳給家長」的報告最後會自動附上這份清單。
        </p>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({ ...EMPTY })}>
          ➕ 新增要補充的用品
        </button>
      </Card>

      {pending.length > 0 && (
        <Notice kind="info" icon="🧺">
          目前有 {pending.length} 項用品需要家長帶來。
        </Notice>
      )}

      {list.length === 0 ? (
        <div className="empty-state">
          <span className="e-icon" aria-hidden="true">
            🧺
          </span>
          目前沒有需要補充的用品。
        </div>
      ) : (
        list.map((s) => (
          <div key={s.id} className="list-row">
            <span className="lr-icon" aria-hidden="true">
              {SUPPLY_ITEM.find((i) => i.value === s.item)?.icon ?? '📦'}
            </span>
            <div className="lr-body">
              <div className="lr-title">
                {labelOf(SUPPLY_ITEM, s.item, s.itemOther)}
                <span className={`badge badge-${s.status}`} style={{ marginLeft: 8 }}>
                  <span aria-hidden="true">{SUPPLY_STATUS.find((x) => x.value === s.status)?.icon}</span>
                  {labelOf(SUPPLY_STATUS, s.status)}
                </span>
              </div>
              <div className="lr-sub">
                {[
                  s.remaining && `剩餘：${s.remaining}`,
                  s.qty && `需要：${s.qty}`,
                  s.remindDate && `提醒日：${s.remindDate}`,
                  s.note,
                ]
                  .filter(Boolean)
                  .join('・') || '沒有其他說明'}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => advanceStatus(s)}>
                {s.status === 'pending' ? '標記已通知' : s.status === 'notified' ? '標記已補充' : '重新列入'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setEditing({
                    id: s.id,
                    item: s.item,
                    itemOther: s.itemOther ?? '',
                    remaining: s.remaining ?? '',
                    qty: s.qty ?? '',
                    remindDate: s.remindDate ?? '',
                    note: s.note ?? '',
                    status: s.status,
                  })
                }
              >
                ✏️ 修改
              </button>
            </div>
          </div>
        ))
      )}

      <Sheet
        open={Boolean(editing)}
        title={editing?.id ? '修改用品提醒' : '新增要補充的用品'}
        icon="🧺"
        onClose={() => {
          setEditing(null)
          setError('')
        }}
        footer={
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? '儲存中…' : '💾 儲存'}
          </button>
        }
      >
        {editing && (
          <>
            <ChoiceField
              label="用品"
              options={SUPPLY_ITEM}
              value={editing.item}
              onChange={(v) => v && setEditing({ ...editing, item: v })}
            />
            {editing.item === 'other' && (
              <TextField
                label="用品名稱"
                value={editing.itemOther}
                onChange={(v) => setEditing({ ...editing, itemOther: v })}
                placeholder="請填寫用品名稱"
                error={error}
              />
            )}

            <TextField
              label="剩餘情況"
              optional
              value={editing.remaining}
              onChange={(v) => setEditing({ ...editing, remaining: v })}
              placeholder="例如：剩約 5 片"
              maxLength={40}
            />

            <TextField
              label="需要數量"
              optional
              value={editing.qty}
              onChange={(v) => setEditing({ ...editing, qty: v })}
              placeholder="例如：1 包"
              maxLength={40}
            />

            <div className="field">
              <label className="field-label" htmlFor="supply-date">
                提醒日期<span className="optional">選填</span>
              </label>
              <input
                id="supply-date"
                className="input"
                type="date"
                value={editing.remindDate}
                onChange={(e) => setEditing({ ...editing, remindDate: e.target.value })}
              />
            </div>

            <ChoiceField
              label="狀態"
              options={SUPPLY_STATUS}
              value={editing.status}
              onChange={(v) => v && setEditing({ ...editing, status: v })}
              columns={3}
            />

            <NoteField value={editing.note} onChange={(v) => setEditing({ ...editing, note: v })} />

            {editing.id && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  const s = supplies.find((x) => x.id === editing.id)
                  if (s) handleDelete(s)
                }}
              >
                🗑️ 刪除這項
              </button>
            )}
          </>
        )}
      </Sheet>
    </>
  )
}
