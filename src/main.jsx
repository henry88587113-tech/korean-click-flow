import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import { I18nProvider } from '@/i18n/I18nContext'
import '@/index.css'

// PWA: 서비스워커 등록(설치형 앱 + 오프라인 캐시). 실패해도 웹 사용에는 지장이 없다.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <I18nProvider>
    <App />
  </I18nProvider>
)
