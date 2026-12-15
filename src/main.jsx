import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import { I18nProvider } from '@/i18n/I18nContext'
import '@/index.css'
import { BugErrorBoundary, installBugButton, installErrorCollector } from '@/lib/errorReporter'
import { installAiHelp } from '@/lib/aiHelpWidget'
import { AI_HELP_SITE } from '@/lib/aiHelpSite'

// PWA: 서비스워커 등록(설치형 앱 + 오프라인 캐시). 실패해도 웹 사용에는 지장이 없다.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}

// 실시간 오류 자동 수집 + 🐛 버그 신고 버튼 (관제탑 bmn-monitor 연동)
installErrorCollector({ site: 'malmun' })
if (typeof document !== 'undefined') {
  if (document.body) installBugButton({ site: 'malmun' })
  else document.addEventListener('DOMContentLoaded', () => installBugButton({ site: 'malmun' }))
}

// 💬 AI 안내 도우미 — 내장 FAQ(즉시) + 무료 LLM(0원) 폴백 (우하단 🐛 버튼 위에 뜬다)
if (typeof document !== 'undefined') {
  if (document.body) installAiHelp(AI_HELP_SITE)
  else document.addEventListener('DOMContentLoaded', () => installAiHelp(AI_HELP_SITE))
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <BugErrorBoundary site="malmun">
    <I18nProvider>
      <App />
    </I18nProvider>
  </BugErrorBoundary>
)
