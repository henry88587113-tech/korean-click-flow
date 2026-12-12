import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { judgeTikitakaAnswerFull, parseTikitakaJsonPayload } from "../../shared/tikitakaJudge.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 티키타카 서버 판정 Backend Function.
 *
 * 보안:
 * - 학생이 선택지를 클릭하면 클라이언트가 정답을 직접 비교하지 않고 이 함수를 호출한다.
 * - QuestionBank의 secret_answer_payload_json은 asServiceRole로 서버 내부에서만 읽는다
 *   (QuestionBank는 관리자 전용 Entity이므로 일반 회원 토큰으로는 읽을 수 없다).
 * - 응답에는 판정 결과(is_correct, score, correct_answer, selected_answer, feedback)만 포함한다.
 * - correct_answer는 판정 결과로만 반환된다 (최초 문제 조회 응답에는 포함되지 않는다).
 *
 * 중복 판정:
 * - 이 함수는 무상태(stateless)이며 동일 입력에 대해 항상 동일한 판정을 반환한다 (멱등).
 * - 점수는 이 함수에서 누적되지 않으며 saveGameResult에서 세션(client_learning_session_id) 단위로 1회만 집계된다.
 * - 클라이언트 useJudgmentLock이 같은 문제의 재선택·더블클릭을 1차 차단한다.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);
    // 비회원(무료 체험)도 서버 권위 판정을 그대로 사용한다. 인증 토큰이 없어도 판정을 진행한다.
    // QuestionBank 비밀 정답은 asServiceRole로 서버 내부에서만 조회하므로 RLS·권한 구조는 변경되지 않는다.
    // (게임 진행용이며 점수 누적은 saveGameResult에서 세션 단위로 1회만 집계된다)

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_payload" }, 400);
    }

    const questionCode = String(body?.question_code ?? "").trim();
    const revision = Number(body?.revision) || 0;
    const selectedAnswer = String(body?.selected_answer ?? "");
    const attemptId = String(body?.attempt_id ?? "").trim();

    if (!questionCode) return json({ ok: false, error: "question_code_required" }, 400);
    if (!attemptId) return json({ ok: false, error: "attempt_id_required" }, 400);

    // QuestionBank 비밀 정답 조회 (관리자 전용 Entity → asServiceRole, 서버 내부 전용)
    const filter: Record<string, unknown> = {
      question_code: questionCode,
      status: "published",
    };
    if (revision) filter.revision = revision;
    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      filter,
      "-revision",
      5,
      0,
      ["question_code", "revision", "public_payload_json", "secret_answer_payload_json"]
    );
    if (!records || records.length === 0) {
      return json({ ok: false, error: "question_not_found" }, 404);
    }
    const record = records[0];
    const secret = parseTikitakaJsonPayload(record.secret_answer_payload_json);
    if (!secret) return json({ ok: false, error: "answer_payload_missing" }, 500);
    const correctAnswer = String(secret.correct_answer ?? "").trim();
    if (!correctAnswer) return json({ ok: false, error: "correct_answer_missing" }, 500);

    // 의미 판정용 prompt/options — public_payload_json에서 서버 내부 조회(클라이언트 미노출).
    const publicPayload = parseTikitakaJsonPayload(record.public_payload_json);
    const promptText = String(publicPayload?.prompt ?? "").trim();
    const options = Array.isArray(publicPayload?.options)
      ? (publicPayload.options as unknown[]).map((o) => String(o ?? "")).filter((s) => s.length > 0)
      : [];

    const result = await judgeTikitakaAnswerFull({
      selectedAnswer,
      correctAnswer,
      prompt: promptText,
      options,
      client: base44.asServiceRole,
    });

    if (result.kind === "semantic_unavailable") {
      // AI 의미 판정 장애 — 학생 오답으로 확정하지 않고 재시도 가능 상태 반환.
      return json({ ok: false, error: "semantic_judge_unavailable" }, 503);
    }

    const judgment = result.judgment;
    return json({
      ok: true,
      question_code: questionCode,
      revision: Number(record.revision) || revision,
      attempt_id: attemptId,
      is_correct: judgment.isCorrect,
      score: judgment.score,
      correct_answer: judgment.correctAnswer,
      selected_answer: judgment.selectedAnswer,
      feedback: judgment.explanation,
      error_type: judgment.errorType,
      semantic_reason: result.semanticReason ?? null,
    });
  } catch (error) {
    return json(
      {
        ok: false,
        error: "internal_error",
        message: error instanceof Error ? error.message : "unknown",
      },
      500
    );
  }
}