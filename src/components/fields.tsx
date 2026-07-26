/**
 * 表單欄位元件。
 * 共同原則：能點選就不要打字、選項按鈕夠大、數字欄位自動叫出數字鍵盤、
 * 被選中的狀態同時用顏色、外框與勾勾表示。
 */

import { useId, type ReactNode } from 'react'
import type { Choice } from '../lib/labels'
import { dateKeyOf, epochFrom, formatShortDate, formatTime, toTaipei } from '../lib/datetime'

// ─────────────────────────── 時間 ───────────────────────────

export function TimeField({
  label = '時間',
  value,
  dateKey,
  onChange,
  onStep,
  onNow,
  rollForwardAfter,
}: {
  label?: string
  value: number
  dateKey: string
  onChange: (epoch: number) => void
  /**
   * 連續快按 ±5 時必須用這個。直接算 value + delta 會因為 React 批次更新
   * 而每次都從同一個舊值出發，連按五下也只前進五分鐘。
   */
  onStep?: (deltaMinutes: number) => void
  onNow?: () => void
  /** 起床時間若早於入睡時間，自動視為隔天。 */
  rollForwardAfter?: number
}) {
  const id = useId()

  const step = (minutes: number) => {
    if (onStep) onStep(minutes)
    else onChange(value + minutes * 60000)
  }

  const handleInput = (v: string) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(v)
    if (!m) return
    const hh = Math.min(23, Number(m[1]))
    const mm = Math.min(59, Number(m[2]))
    const baseDate = rollForwardAfter === undefined ? dateKeyOf(value) : dateKey
    let next = epochFrom(baseDate, hh, mm)
    if (rollForwardAfter !== undefined && next <= rollForwardAfter) next += 24 * 60 * 60 * 1000
    onChange(next)
  }

  const nowParts = toTaipei(Date.now())
  const valueDateKey = dateKeyOf(value)

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="time-row">
        <button type="button" className="time-step" onClick={() => step(-5)} aria-label="時間往前 5 分鐘">
          −5
        </button>
        <input
          id={id}
          className="time-input"
          type="time"
          value={formatTime(value)}
          onChange={(e) => handleInput(e.target.value)}
          step={60}
        />
        <button type="button" className="time-step" onClick={() => step(5)} aria-label="時間往後 5 分鐘">
          +5
        </button>
      </div>
      {valueDateKey !== dateKey && (
        <div className="hint-text">
          日期：{formatShortDate(valueDateKey)}（{valueDateKey > dateKey ? '隔天' : '前一天'}）
        </div>
      )}
      {onNow && (
        <button type="button" className="btn btn-ghost btn-sm time-now" onClick={onNow}>
          🕐 使用目前時刻（{String(nowParts.hour).padStart(2, '0')}:{String(nowParts.minute).padStart(2, '0')}）
        </button>
      )}
    </div>
  )
}

// ─────────────────────────── 單選 ───────────────────────────

export function ChoiceField<T extends string>({
  label,
  optional,
  options,
  value,
  onChange,
  columns,
  allowClear,
  error,
}: {
  label: string
  optional?: boolean
  options: Choice<T>[]
  value: T | undefined
  onChange: (v: T | undefined) => void
  columns?: 2 | 3
  allowClear?: boolean
  error?: string
}) {
  const id = useId()
  const errorId = `${id}-error`
  return (
    <div className="field">
      <span className="field-label">
        {label}
        {optional && <span className="optional">選填</span>}
      </span>
      <div
        className={`choice-grid${columns ? ` cols-${columns}` : ''}`}
        role="group"
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        tabIndex={error ? -1 : undefined}
      >
        {options.map((o) => {
          const on = value === o.value
          return (
            <button
              key={o.value}
              type="button"
              className="choice"
              aria-pressed={on}
              onClick={() => onChange(allowClear && on ? undefined : o.value)}
            >
              {o.icon && (
                <span className="c-icon" aria-hidden="true">
                  {o.icon}
                </span>
              )}
              <span>{o.label}</span>
            </button>
          )
        })}
      </div>
      {error && (
        <p id={errorId} className="error-text" role="alert">
          <span aria-hidden="true">⚠️</span>
          {error}
        </p>
      )}
    </div>
  )
}

// ─────────────────────────── 複選 ───────────────────────────

export function MultiChoiceField({
  label,
  optional,
  options,
  values,
  onChange,
  columns,
  error,
}: {
  label: string
  optional?: boolean
  options: Choice[]
  values: string[]
  onChange: (v: string[]) => void
  columns?: 2 | 3
  error?: string
}) {
  const id = useId()
  const errorId = `${id}-error`
  const toggle = (v: string) => {
    onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])
  }
  return (
    <div className="field">
      <span className="field-label">
        {label}
        {optional && <span className="optional">選填・可複選</span>}
        {!optional && <span className="optional">可複選</span>}
      </span>
      <div
        className={`choice-grid${columns ? ` cols-${columns}` : ''}`}
        role="group"
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        tabIndex={error ? -1 : undefined}
      >
        {options.map((o) => {
          const on = values.includes(o.value)
          return (
            <button key={o.value} type="button" className="choice" aria-pressed={on} onClick={() => toggle(o.value)}>
              {o.icon && (
                <span className="c-icon" aria-hidden="true">
                  {o.icon}
                </span>
              )}
              <span>{o.label}</span>
            </button>
          )
        })}
      </div>
      {error && (
        <p id={errorId} className="error-text" role="alert">
          <span aria-hidden="true">⚠️</span>
          {error}
        </p>
      )}
    </div>
  )
}

// ─────────────────────────── 是／否 ───────────────────────────

export function YesNoField({
  label,
  value,
  onChange,
  yesText = '是',
  noText = '否',
  yesIcon = '✅',
  noIcon = '⬜',
}: {
  label: string
  value: boolean
  onChange: (v: boolean) => void
  yesText?: string
  noText?: string
  yesIcon?: string
  noIcon?: string
}) {
  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="toggle-row" role="group" aria-label={label}>
        <button type="button" className="choice" aria-pressed={value} onClick={() => onChange(true)}>
          <span className="c-icon" aria-hidden="true">
            {yesIcon}
          </span>
          <span>{yesText}</span>
        </button>
        <button type="button" className="choice" aria-pressed={!value} onClick={() => onChange(false)}>
          <span className="c-icon" aria-hidden="true">
            {noIcon}
          </span>
          <span>{noText}</span>
        </button>
      </div>
    </div>
  )
}

// ─────────────────────────── 數字 ───────────────────────────

export function NumberField({
  label,
  optional,
  value,
  onChange,
  unit,
  quickValues,
  decimal,
  placeholder,
  error,
  hint,
  min,
  max,
  masked,
}: {
  label: string
  optional?: boolean
  value: string
  onChange: (v: string) => void
  unit?: string
  quickValues?: number[]
  decimal?: boolean
  placeholder?: string
  error?: string
  hint?: ReactNode
  min?: number
  max?: number
  masked?: boolean
}) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {optional && <span className="optional">選填</span>}
      </label>
      <div className="number-row">
        <input
          id={id}
          className={`number-input${error ? ' input-error' : ''}`}
          // inputMode 會讓手機直接跳出數字鍵盤
          inputMode={decimal ? 'decimal' : 'numeric'}
          type={masked ? 'password' : 'text'}
          autoComplete={masked ? 'new-password' : 'off'}
          value={value}
          placeholder={placeholder}
          min={min}
          max={max}
          aria-invalid={Boolean(error)}
          aria-describedby={[error ? errorId : '', hint ? hintId : ''].filter(Boolean).join(' ') || undefined}
          onChange={(e) => {
            const raw = e.target.value
            let cleaned = raw.replace(decimal ? /[^\d.]/g : /[^\d]/g, '')
            if (decimal && cleaned.includes('.')) {
              const [whole, ...fractions] = cleaned.split('.')
              cleaned = `${whole}.${fractions.join('')}`
            }
            onChange(cleaned)
          }}
        />
        {unit && <span className="number-unit">{unit}</span>}
      </div>
      {quickValues && quickValues.length > 0 && (
        <div className="quick-values">
          {quickValues.map((q) => (
            <button
              key={q}
              type="button"
              className={`quick-value${String(q) === value ? ' is-on' : ''}`}
              onClick={() => onChange(String(q))}
            >
              {q}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p id={errorId} className="error-text" role="alert">
          <span aria-hidden="true">⚠️</span>
          {error}
        </p>
      )}
      {hint && <div id={hintId} className="hint-text">{hint}</div>}
    </div>
  )
}

// ─────────────────────────── 文字 ───────────────────────────

export function TextField({
  label,
  optional,
  value,
  onChange,
  placeholder,
  error,
  hint,
  type = 'text',
  maxLength = 100,
}: {
  label: string
  optional?: boolean
  value: string
  onChange: (v: string) => void
  placeholder?: string
  error?: string
  hint?: ReactNode
  type?: string
  maxLength?: number
}) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        {optional && <span className="optional">選填</span>}
      </label>
      <input
        id={id}
        className={`input${error ? ' input-error' : ''}`}
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={[error ? errorId : '', hint ? hintId : ''].filter(Boolean).join(' ') || undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && (
        <p id={errorId} className="error-text" role="alert">
          <span aria-hidden="true">⚠️</span>
          {error}
        </p>
      )}
      {hint && <div id={hintId} className="hint-text">{hint}</div>}
    </div>
  )
}

export function NoteField({
  label = '備註',
  value,
  onChange,
  placeholder = '有需要再填寫就好',
  maxLength = 300,
}: {
  label?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  maxLength?: number
}) {
  const id = useId()
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
        <span className="optional">選填</span>
      </label>
      <textarea
        id={id}
        className="textarea"
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
