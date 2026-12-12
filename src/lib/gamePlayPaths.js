/**
 * 게임 "실제 플레이" 경로 판정 유틸.
 * 소개/목록 페이지(/games, /games/typing 등)는 플레이 경로가 아니므로 프로필 게이트 대상이 아니다.
 * /games/start/:gameCode 는 GameStartPage가 자체 게이트(useGameAccessGate)로 처리하므로 제외한다.
 */
const PLAY_PATTERNS = [
  /^\/games\/typing\/(beginner|intermediate|advanced)$/,
  /^\/games\/sentence-order\/(beginner|intermediate|advanced)$/,
  /^\/games\/fill-blank\/(beginner|intermediate|advanced)$/,
  /^\/games\/tikitaka\/(beginner|intermediate|advanced)$/,
  /^\/games\/listening\/(beginner|intermediate|advanced)$/,
  /^\/games\/listening-dictation\/(beginner|intermediate|advanced)$/,
  /^\/games\/image-word-typing\/.+/,
  /^\/games\/wrong-sentence\/.+/,
  /^\/games\/word-match\/(beginner|intermediate_advanced)$/,
  /^\/games\/word-puzzle\/.+/,
  /^\/games\/sentence[-_]transform\/(beginner|intermediate_advanced|intermediate-advanced)$/,
  /^\/games\/verb-typing(\/.*)?$/,
  /^\/games\/word-rush$/,
  /^\/games\/pilot\/.+/,
];

export function isGamePlayPath(pathname) {
  const path = String(pathname || "").replace(/\/+$/, "") || "/";
  return PLAY_PATTERNS.some((re) => re.test(path));
}

/**
 * 프로필 완료 후 되돌아갈 수 있는 안전한 내부 경로인지 판정.
 * 외부 URL·프로토콜 상대 경로로의 이동을 막기 위해 /games/ 하위만 허용한다.
 */
export function isSafeGameReturnPath(pathname) {
  if (typeof pathname !== "string") return false;
  if (!pathname.startsWith("/games/")) return false;
  return !pathname.startsWith("//");
}