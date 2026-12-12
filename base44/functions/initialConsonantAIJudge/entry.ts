// 초성 AI 게임 — 정답 판정(CSV-FIRST 공식 단어 사전). v1 (2026-08-13).
// =============================================================================
// - 표준국어대사전(STDICT) / LLM word validation 호출 금지. 정답 판정 비용 0.
// - 판정: question_code(대표 단어) → (level, initials) → level 풀에서 normalized_word 조회 → initials 일치 여부.
// - ONE INITIAL GROUP → MULTIPLE VALID ANSWERS(같은 initials 그룹 내 모든 단어 CORRECT).
// - 정답 단어는 절대 응답에 포함하지 않는다(정답 미노출 정책).
// - DB/서버 호출 자체 실패는 JUDGE_ERROR(200 ok:false)로 반환하여 오답과 분리.
// =============================================================================

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { INITIAL_CONSONANT_AI_PILOT_ENABLED, MAX_ANSWER_LEN } from "../../shared/initialConsonantAI/pilotConfig.ts";
import { judgeWithCsv, CSV_JUDGE_VERSION } from "../../shared/initialConsonantAI/csvDictionary.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    if (!INITIAL_CONSONANT_AI_PILOT_ENABLED) return json({ ok: false, error: "pilot_disabled" }, 403);

    const base44 = createClientFromRequest(req);
    try {
      const me = await base44.auth.me();
      if (!me || !me.id) return json({ ok: false, error: "unauthenticated" }, 401);
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    const code = String(body?.question_code || "").trim();
    const answer = String(body?.answer || "").trim().slice(0, MAX_ANSWER_LEN);
    if (!code) return json({ ok: false, error: "missing_question_code" }, 400);
    if (!answer) return json({ ok: false, error: "missing_answer" }, 400);

    try {
      const result = await judgeWithCsv(base44.asServiceRole, code, answer);
      if (result.ok === false) {
        return json(
          { ok: false, error: result.error, judge_version: CSV_JUDGE_VERSION },
          result.error === "question_not_found" ? 404 : 400
        );
      }
      // 정답 단어는 반환하지 않는다. judge_version/reason은 진단용 비민감값.
      return json({
        ok: true,
        is_correct: result.is_correct,
        judge_version: CSV_JUDGE_VERSION,
        judge_reason: result.reason,
      });
    } catch (error) {
      // DB/서버 호출 자체 실패 → JUDGE_ERROR(학생에게 오답으로 표시하지 않는다).
      return json(
        {
          ok: false,
          error: "judge_error",
          judge_version: CSV_JUDGE_VERSION,
          message: error instanceof Error ? error.message : "unknown",
        },
        200
      );
    }
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}