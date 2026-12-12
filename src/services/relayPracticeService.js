import { base44 } from "@/api/base44Client";

// 정답 비밀 필드 노출 검사 — response에 정답 관련 키가 있으면 relay_plan_invalid
// sentence_order는 단판과 동일하게 클라이언트 판정(answer/accepted_answers)을 사용하므로
// answer/accepted_answers는 허용(패턴 미매치)하고, 정답 직접 노출 필드만 차단한다.
// verb_typing도 단판과 동일하게 클라이언트 판정(correct_answer/accepted_answers)을 사용하므로
// verb_typing에 한해서만 correct_answer를 허용한다. 타 게임의 correct_answer는 계속 차단.
const SECRET_KEY_PATTERN = /correct_answer|is_correct|secret/i;
const CLIENT_JUDGED_ALLOW_CORRECT_ANSWER = new Set(["verb_typing"]);

function objectHasSecretField(obj, gameType, depth = 0) {
  if (!obj || typeof obj !== "object" || depth > 4) return false;
  const allowCorrectAnswer = CLIENT_JUDGED_ALLOW_CORRECT_ANSWER.has(gameType);
  for (const key of Object.keys(obj)) {
    if (allowCorrectAnswer && key === "correct_answer") continue;
    if (SECRET_KEY_PATTERN.test(key)) return true;
    const val = obj[key];
    if (val && typeof val === "object" && !Array.isArray(val) && objectHasSecretField(val, gameType, depth + 1)) return true;
  }
  return false;
}

/**
 * createRelayPracticePlan을 호출하고 응답을 검증한다.
 * 반환: { ok: true, plan } | { ok: false, error, shortages? }
 */
export async function fetchRelayPracticePlan({ selectedGames, difficulty, language = "korean", issuanceId = "" }) {
  let response;
  try {
    const res = await base44.functions.invoke("createRelayPracticePlan", {
      selected_games: selectedGames,
      difficulty,
      language,
      issuanceId,
    });
    response = res?.data ?? res;
  } catch (e) {
    // Backend non-2xx 오류 본문 보존 — unauthenticated / relay_questions_insufficient / internal_error 구분.
    // stack trace·token·secret·정답 payload는 전달하지 않는다.
    const data = e?.response?.data || e?.data || {};
    return {
      ok: false,
      error: data?.error || "relay_plan_load_failed",
      shortages: Array.isArray(data?.shortages) ? data.shortages : null,
      message: typeof data?.message === "string" ? data.message : "",
      status: Number(e?.response?.status || data?.status) || 0,
    };
  }

  if (!response || response.ok === false) {
    // 서버가 relay_questions_insufficient 등을 그대로 전달
    return { ok: false, error: response?.error || "relay_plan_load_failed", shortages: response?.shortages };
  }

  // 응답 정책 검증 — 게임당 10문제, 전체 = 게임 수 × 10, 최대점수 = 게임 수 × 100
  if (response.session_mode !== "relay") return { ok: false, error: "relay_plan_invalid" };
  if (!Array.isArray(response.allocations)) return { ok: false, error: "relay_plan_invalid" };

  const games = (selectedGames || []).map((g) => String(g).toLowerCase());
  const expectedTotal = games.length * 10;
  const expectedMax = games.length * 100;
  if (response.total_questions !== expectedTotal) return { ok: false, error: "relay_plan_invalid" };
  if (response.max_score !== expectedMax) return { ok: false, error: "relay_plan_invalid" };
  if (response.allocations.length !== games.length) return { ok: false, error: "relay_plan_invalid" };

  let totalCount = 0;
  for (let i = 0; i < response.allocations.length; i++) {
    const a = response.allocations[i];
    if (!a || String(a.game_type) !== games[i]) return { ok: false, error: "relay_plan_invalid" };
    if (typeof a.question_count !== "number" || !Array.isArray(a.questions)) return { ok: false, error: "relay_plan_invalid" };
    if (a.question_count !== 10) return { ok: false, error: "relay_plan_invalid" };
    if (a.questions.length !== a.question_count) return { ok: false, error: "relay_plan_invalid" };
    totalCount += a.question_count;
    // 정답 비밀 필드 포함 여부 — 있으면 거부(verb_typing은 correct_answer 허용)
    for (const q of a.questions) {
      if (objectHasSecretField(q, games[i])) return { ok: false, error: "relay_plan_invalid" };
    }
  }
  if (totalCount !== expectedTotal) return { ok: false, error: "relay_plan_invalid" };

  return { ok: true, plan: response };
}