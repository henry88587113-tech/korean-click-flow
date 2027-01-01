import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import { I18nProvider } from '@/i18n/I18nContext'
import '@/index.css'
import { BugErrorBoundary, installBugButton, installChunkLoadRecovery, installErrorCollector } from '@/lib/errorReporter'
import { installIndexedDbFallback } from '@/lib/firebase'
import { installAppInstallCounter } from '@/lib/appInstallCounter'
import { installSiteVisitCounter } from '@/lib/siteVisitCounter'
import { installLiveActivity } from '@/lib/liveActivityTracker'
import { installAiHelp } from '@/lib/aiHelpWidget'
import { AI_HELP_SITE } from '@/lib/aiHelpSite'
import { applyGameUiTheme, fetchGameUiTheme, readCachedGameUiTheme, subscribeGameUiTheme } from '@/lib/gameUiTheme'

// 학습게임 공통 UI 테마(A/B/C) — 캐시로 즉시 칠하고, Firestore 실시간 구독으로 관리자 변경을 반영한다.
applyGameUiTheme(readCachedGameUiTheme())
subscribeGameUiTheme()
fetchGameUiTheme()

// PWA: 서비스워커 등록(설치형 앱 + 오프라인 캐시). 실패해도 웹 사용에는 지장이 없다.
// 🏙️ v1.3.0 — /mini-seoul/ 단독 엔트리에서는 루트 ../sw.js(scope "/")를 등록하도록 window.__KCF_SW_URL__ 을 따른다.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const custom = typeof window !== 'undefined' ? window.__KCF_SW_URL__ : null;
    const swUrl = custom || `${import.meta.env.BASE_URL}sw.js`;
    try {
      navigator.serviceWorker.register(swUrl, custom ? { scope: '/' } : undefined).catch(() => {});
    } catch (_) {
      navigator.serviceWorker.register(swUrl).catch(() => {});
    }
  });
}

// 실시간 오류 자동 수집 + 🐛 버그 신고 버튼 (관제탑 bmn-monitor 연동)
installErrorCollector({ site: 'malmun' })
// IndexedDB 를 열 수 없는 기기(Safari 저장소 차단·용량 부족 등) → 800ms 거부 폭주를 멈추고 session/메모리 지속성으로 폴백 + 안내 토스트
installIndexedDbFallback()
// 새 배포 직후·느린 통신에서 청크 로드 실패(“Failed to fetch dynamically imported module”) → 오래된 SW 캐시 삭제 + 1회 강제 새로고침 복구
installChunkLoadRecovery({ site: 'malmun' })
if (typeof document !== 'undefined') {
  if (document.body) installBugButton({ site: 'malmun' })
  else document.addEventListener('DOMContentLoaded', () => installBugButton({ site: 'malmun' }))
}

// 📲 앱 설치(다운로드) 카운터 — 홈 화면 앱으로 열렸거나 방금 설치했을 때 1기기 1회 기록(관제탑 숫자)
installAppInstallCounter({ site: 'malmun' })

// 📊 방문자 카운터 — 1기기 1일 1회 (관제탑 「5대 사이트 방문자 · 가입자 현황」)
installSiteVisitCounter({ site: 'malmun' })

// 👥 비로그인 포함 실제 사람 실시간 활동 — 관제탑 「실제 사람 실시간 활동」 (QA·로봇 자동 제외 · 개인정보 0)
installLiveActivity({
  site: 'malmun',
  playRoutes: [
    /^\/games\/(?!start\/).+\/.+/,
    /^\/topik-game\/topik\d+\/?$/,
    /^\/escape\/?$/,
    /^\/battle\/s\/[^/]+/,
    /^\/level-test\/run\/?$/,
    /^\/korean-exams\/[^/]+\/trial\/?$/,
  ],
  completeRoutes: [/\/result(\/|$)/i],
})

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
