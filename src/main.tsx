import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { initPwaUpdate } from './lib/pwaUpdate'
import './styles.css'

// Service Worker：讓 App 可以安裝到主畫面，而且沒有網路時也能完整使用。
// 有新版本時顯示提示，避免在填寫表單途中自動重新整理。
initPwaUpdate()

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
