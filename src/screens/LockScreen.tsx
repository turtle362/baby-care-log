/** PIN 碼解鎖畫面。數字鍵夠大，按錯可以用「刪除」修正。 */

import { useState } from 'react'
import { verifyPin } from '../lib/pin'
import type { Settings } from '../types'

export function LockScreen({ settings, onUnlock }: { settings: Settings; onUnlock: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  async function submit() {
    if (pin.length < 4) {
      setError('請輸入 4 到 6 位數字')
      return
    }
    setChecking(true)
    try {
      const ok =
        settings.pinHash && settings.pinSalt ? await verifyPin(pin, settings.pinSalt, settings.pinHash) : false
      if (ok) {
        onUnlock()
      } else {
        setError('PIN 碼不正確，請再試一次')
        setPin('')
      }
    } finally {
      setChecking(false)
    }
  }

  const press = (d: string) => {
    setError('')
    setPin((p) => (p.length >= 6 ? p : p + d))
  }

  return (
    <div className="lock-screen">
      <div style={{ fontSize: 56 }} aria-hidden="true">
        🔒
      </div>
      <h1 className="screen-title">請輸入 PIN 碼</h1>
      <p className="screen-sub">保護寶寶的紀錄不被別人隨手翻看</p>

      <div className="pin-dots" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`pin-dot${i < pin.length ? ' is-filled' : ''}`} />
        ))}
      </div>

      {error && (
        <p className="error-text" role="alert">
          <span aria-hidden="true">⚠️</span>
          {error}
        </p>
      )}

      <div className="pin-pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className="pin-key" onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <button
          type="button"
          className="pin-key is-action"
          onClick={() => {
            setError('')
            setPin('')
          }}
        >
          清除
        </button>
        <button type="button" className="pin-key" onClick={() => press('0')}>
          0
        </button>
        <button
          type="button"
          className="pin-key is-action"
          onClick={() => {
            setError('')
            setPin((p) => p.slice(0, -1))
          }}
          aria-label="刪除一個數字"
        >
          ⌫
        </button>
      </div>

      <button type="button" className="btn btn-primary" onClick={submit} disabled={checking || pin.length < 4}>
        {checking ? '確認中…' : '確認 PIN 碼'}
      </button>

      <p className="hint-text" style={{ maxWidth: 340 }}>
        輸入 4 到 6 位數字後，按「確認 PIN 碼」。
      </p>
    </div>
  )
}
