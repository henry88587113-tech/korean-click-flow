import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { judgeDictationAnswer, parseDictationJsonPayload } from "../../shared/dictationJudge.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 듣기 받아쓰기 서버 판정 Backend Function.
 *
 * 보안:
 * - 학생이 답을 제출하면 클라이언트가 정답을 직접 비교하지 않고 이 함수를 호출한다.
 * - QuestionBank의 secret_answer_payload_json은 asServiceRole로 서버 내부에서만 읽는다
 *   (QuestionBank는 관리자 전용 Entity이므로 일반 회원 토큰으로는 읽을 수 없다).
 * - 응답에는 판정 결과(is_correct, score, correct_answer, user_answer, feedback)만 포함한다.
 * - correct_answer는 판정 결과로만 반환된다 (최초 문제 조회 응답에는 포함되지 않는다).
 *
 * 중복 판정:
 * - 이 함수는 무상태(stateless)이며 동일 입력에 대해 항상 동일한 판정을 반환한다 (멱등).
 * - 점수는 이 함수에서 누적되지 않으며 saveGameResult에서 세션(client_learning_session_id) 단위로 1회만 집계된다.
 * - 클라이언트 useJudgmentLock이 같은 문제의 재제출·더블클릭·Enter 중복 판정을 1차 차단한다.
 *
 * 검증:
 * - 현재 세션 game_type은 반드시 listening_dictation이어야 한다.
 * - QuestionBank.game_type === "listening_dictation", language === "korean",
 *   status === "published", difficulty 일치(선택) 조건으로 필터하여
 *   다른 게임·다른 언어·다른 난이도·비활성 문제를 원천 거부한다.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);
    let user;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_payload" }, 400);
    }

    const questionCode = String(body?.question_code ?? "").trim();
    const revision = Number(body?.revision) || 0;
    const userAnswer = String(body?.user_answer ?? body?.selected_answer ?? "");
    const attemptId = String(body?.attempt_id ?? "").trim();
    // 세션 컨텍스트(선택) — 전달된 경우 문제 difficulty 일치 여부를 검증한다.
    const sessionDifficulty = String(body?.difficulty ?? "").trim();
    const sessionGameType = String(body?.game_type ?? "listening_dictation").trim();

    if (!questionCode) return json({ ok: false, error: "question_code_required" }, 400);
    if (!attemptId) return json({ ok: false, error: "attempt_id_required" }, 400);
    // 현재 게임 세션은 반드시 listening_dictation이어야 한다.
    if (sessionGameType !== "listening_dictation") {
      return json({ ok: false, error: "game_type_mismatch" }, 400);
    }

    // QuestionBank 비밀 정답 조회 (관리자 전용 Entity → asServiceRole, 서버 내부 전용).
    // 보안: question_code뿐 아니라 game_type/language/status까지 필터로 강제하여
    // 다른 게임·다른 언어·비활성 문제를 원천 거부한다.
    const filter: Record<string, unknown> = {
      question_code: questionCode,
      game_type: "listening_dictation",
      language: "korean",
      status: "published",
    };
    if (revision) filter.revision = revision;
    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      filter,
      "-revision",
      5,
      0,
      ["question_code", "revision", "game_type", "language", "difficulty", "status", "secret_answer_payload_json"]
    );
    if (!records || records.length === 0) {
      return json({ ok: false, error: "question_not_found" }, 404);
    }
    const record = records[0];
    // 세션 difficulty가 전달된 경우, 문제 difficulty와 반드시 일치해야 한다 (다른 난이도 문제 거부).
    if (sessionDifficulty && String(record.difficulty ?? "") !== sessionDifficulty) {
      return json({ ok: false, error: "difficulty_mismatch" }, 400);
    }
    const secret = parseDictationJsonPayload(record.secret_answer_payload_json);
    if (!secret) return json({ ok: false, error: "answer_payload_missing" }, 500);
    const correctAnswer = String(secret.correct_answer ?? "").trim();
    if (!correctAnswer) return json({ ok: false, error: "correct_answer_missing" }, 500);

    const judgment = judgeDictationAnswer(userAnswer, correctAnswer);
    return json({
      ok: true,
      question_code: questionCode,
      revision: Number(record.revision) || revision,
      attempt_id: attemptId,
      is_correct: judgment.isCorrect,
      score: judgment.score,
      correct_answer: judgment.correctAnswer,
      user_answer: judgment.userAnswer,
      feedback: judgment.explanation,
      error_type: judgment.errorType,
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