/**
 * bgmRoute.js — 라우트별 배경음악 분위기·양보(다른 BGM 에게 비켜 주기) 판정 (순수 함수)
 *
 *  · bright  : 밝고 경쾌한 아케이드/퀴즈 루프 (기본)
 *  · calm    : 읽기·학습 화면 (교재 읽기 · 듣고 따라 말하기 · 교실 · 문장 가이드 · 시험 안내·모의)
 *  · mystery : 방탈출 (탈출 · 목요일 방탈출)
 *  · 양보(yield) : 링고 매치 · 워드 레인 · 한글 소리 룰렛 — 같은 화면 안 iframe 이 자체 BGM 엔진을 돌리므로
 *                  전역 엔진은 소리를 0 으로 양보해 이중 BGM 이 울리지 않게 한다.
 */
export function moodForRoute(pathname) {
  const p = String(pathname || "/");
  if (p.startsWith("/escape") || p.startsWith("/thursday-escape")) return "mystery";
  if (
    /^\/textbooks\/.+\/read/.test(p) ||
    p.startsWith("/listen-and-repeat") ||
    p.startsWith("/listen-repeat-books/") ||
    p.startsWith("/classroom") ||
    p.startsWith("/sentence-guide") ||
    p.startsWith("/korean-exams") ||
    p.startsWith("/topik-mock") ||
    p.startsWith("/ai-tutor") ||
    p.startsWith("/auto-course")
  ) {
    return "calm";
  }
  return "bright";
}

/** iframe 자체 BGM 엔진에 양보해야 하는가? (링고 매치 · 워드 레인) */
export function shouldYieldBgm(pathname) {
  // 한글 소리 룰렛(2026-12-28) — 게임 HTML 이 자체 bgmEngine 값(0.36 · 덕킹 0.06 · 마이크 0)으로 BGM 을 돌린다
  return /^\/games\/(lingo-match|word-rain|hangul-roulette|collocation-roulette|pattern-drill|verb-roulette|kdrama-tone|satoori-roulette)(\/|$)/.test(String(pathname || ""));
}
