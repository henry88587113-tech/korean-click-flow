/**
 * fabVisibility.js — 우하단 플로팅 버튼(💬 AI 안내 도우미 · 🐛 버그 신고 · AI 상담봇)을 숨길 화면 판정
 *
 * 성헌님 지시(Wave 2): 게임·퀴즈·학습 화면에서 플로팅 버튼이 본문·하단 버튼(보기·다음 문제·입력창·설정)을
 * 가리지 않도록 그런 화면에서는 자동 숨김. (방탈출 집중 모드 html.esc-focus 와 같은 효과를
 * 라우트 기준으로도 적용 — data-fabs-hidden="true")
 *
 * 규칙: "사용자가 문제를 풀거나 입력·녹음하는 화면"은 모두 숨긴다.
 *  · /games/<무엇이든>  (허브 /games 만 예외 — 게임 목록 카드 화면)
 *  · TOPIK 게임·모의시험, K1~K6 종합 시험·체험, 레벨 진단 실행, 레벨 종합 시험
 *  · 방탈출(목요일 방탈출·릴레이 포함), 실시간 대결 학생 화면
 *  · AI 아바타 대화 / 짝꿍 대화 / 선생님 메시지 / 자동 학습 코스 / 교재 읽기 / 듣고 따라 말하기
 */
export const HIDDEN_PREFIXES = [
  "/admin",
  "/login", "/register", "/forgot-password", "/reset-password",
  "/games/",
  "/topik-game", "/topik-mock",
  "/korean-exams/", // 시험 상세·안내·체험 — 체험(/trial)은 하단 답안 바가 있다
  "/level-test", "/level-exam", "/korean-level-test", "/kc2027-level-test",
  "/escape", "/thursday-escape",
  "/battle/s/", "/battle/j/",
  "/preview/",
  "/ai-tutor", "/buddy-chat", "/teacher-messages", "/auto-course",
  "/textbooks/", "/listen-and-repeat", "/listen-repeat-books/",
  "/defense",
  // 학습 대시보드(마이페이지) · 오답노트 — 학습 내비게이션 카드의 [웹진 보기][이어서 하기] 버튼이 오른쪽에 붙어
  // 우하단 플로팅 버튼(상담봇·💬·🐛)이 글자와 버튼을 가렸다(2026-12-28 라이브 확인) → 숨김.
  "/my-learning", "/wrong-notebook",
  // 🍚 2027-01-01 v1.1.95 싸이월드 레트로 픽셀 미니룸 — 방 꾸미기·하단 버튼이 있는 체험형 화면 → 우하단 플로팅 버튼 숨김
  "/miniroom",
  // 🏘️ 2027-01-01 v1.1.97 코리언클릭 타운 — 조이스틱·입장 버튼이 있는 체험형 화면 → 우하단 플로팅 버튼 숨김
  "/town",
];

/** 이 경로에서 플로팅 버튼을 숨길까? (게임·퀴즈·학습·입력 화면 = 숨김) */
export function shouldHideFabs(pathname) {
  const p = String(pathname || "/").replace(/\/+$/, "") || "/";
  if (p === "/games") return false; // 게임 허브(목록)는 그대로 보인다
  if (p === "/level-test" || p === "/korean-level-test" || p === "/topik-game") {
    // 레벨 테스트·TOPIK 안내(인트로)는 목록/안내 화면 → 숨기지 않는다
    return false;
  }
  if (p === "/textbooks" || p === "/listen-repeat-books") return false; // 교재 목록은 그대로
  if (p === "/korean-exams") return false; // 시험 목록은 그대로
  return HIDDEN_PREFIXES.some((prefix) => p === prefix.replace(/\/+$/, "") || p.startsWith(prefix));
}

export default shouldHideFabs;
