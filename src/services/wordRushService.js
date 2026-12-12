import { base44 } from "@/api/base44Client";

/**
 * 단어 폭주 게임 클라이언트 서비스(서버 권위).
 * 정답 목록/전체 단어 사전/API 키는 절대 클라이언트로 받지 않는다.
 * - startWordRushSession: 메타데이터(theme/difficulty/duration/session_id/시간)만 반환.
 * - submitWordRushWord: 즉시 판정(verdict) + entry_id. checking 이면 파란색, 입력칸 즉시 재사용.
 * - resolveWordRushEntry: 백그라운드 표준국어대사전 판정. 해당 entry만 갱신.
 * - finishWordRushSession: 종료 후 WordRushEntry 기반 서버 집계 결과만 반환.
 */

export async function startWordRushSession({ client_start_id, theme, difficulty, language = "korean" }) {
  const res = await base44.functions.invoke("startWordRushSession", {
    client_start_id,
    theme,
    difficulty,
    language,
  });
  return res?.data ?? res;
}

export async function submitWordRushWord({ session_id, submission_id, user_word, response_time_ms }) {
  const res = await base44.functions.invoke("submitWordRushWord", {
    session_id,
    submission_id,
    user_word,
    response_time_ms,
  });
  return res?.data ?? res;
}

export async function resolveWordRushEntry({ session_id, entry_id, submission_id }) {
  const res = await base44.functions.invoke("resolveWordRushEntry", {
    session_id,
    entry_id,
    submission_id,
  });
  return res?.data ?? res;
}

export async function finishWordRushSession({ session_id }) {
  const res = await base44.functions.invoke("finishWordRushSession", { session_id });
  return res?.data ?? res;
}