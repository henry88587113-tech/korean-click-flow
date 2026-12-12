// V6 객관식 이미지게임 1문제 판정 Backend(PILOT).
// 공식 계약(officialQuestionContract.ts) 기반:
// - PublicPayload.options?: string[]
// - SecretAnswerPayload.correct_option?: string
// 서버 재판정: selected_option_id(opt_a..opt_d) → index → options[index] → correct_option 텍스트 비교.
// 클라이언트가 보낸 is_correct/score 를 신뢰하지 않는다.
// 정답은 shared 모듈(base44/shared/imageChoicePilotQuestions.ts)에만 존재하므로
// QuestionBank 조회 없이 판정 가능하다(PILOT 은 fixture 운영).
// 정답 공개는 제출 이후(피드백용)에만 허용된다.

import { createClientFromRequest } from "npm:@base44/sdk";
import { rejudgeChoiceAnswer } from "../../shared/imageChoicePilotQuestions.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

const OPTION_POSITION_IDS = ["opt_a", "opt_b", "opt_c", "opt_d"] as const;

function positionIdToIndex(id: string): number {
  return (OPTION_POSITION_IDS as readonly string[]).indexOf(String(id || ""));
}

// V6 production 판정: QuestionBank에서 question_code 조회 후
// secret correct_option 과 selected option 텍스트 비교(서버 권위).
async function rejudgeProduction(
  base44: ReturnType<typeof createClientFromRequest>,
  code: string,
  selectedId: string
): Promise<{ ok: false; error: string; status: number } | { ok: true; is_correct: boolean; score: number; correct_option: string; selected_text: string }> {
  const idx = positionIdToIndex(selectedId);
  if (idx < 0) return { ok: false, error: "invalid_option_id", status: 400 };

  const records = await base44.asServiceRole.entities.QuestionBank.filter(
    { question_code: code, status: "published", game_type: "image_word_typing" },
    undefined,
    5
  );
  if (!records || records.length === 0) return { ok: false, error: "question_not_found", status: 404 };
  const rec = records[0];
  let pub: Record<string, unknown>;
  let sec: Record<string, unknown>;
  try {
    pub = JSON.parse(rec.public_payload_json || "{}");
    sec = JSON.parse(rec.secret_answer_payload_json || "{}");
  } catch {
    return { ok: false, error: "payload_parse_error", status: 500 };
  }
  const options = pub?.options;
  if (!Array.isArray(options) || options.length !== 4) return { ok: false, error: "invalid_options", status: 500 };
  if (idx >= options.length) return { ok: false, error: "invalid_option_id", status: 400 };
  const selectedText = String(options[idx] ?? "");
  const correctOption = String(sec?.correct_option ?? "");
  if (!correctOption) return { ok: false, error: "secret_missing", status: 500 };
  const isCorrect = selectedText === correctOption;
  let score = 0;
  try {
    const sp = JSON.parse(rec.scoring_policy_json || "{}");
    score = isCorrect ? (sp?.points_correct ?? 10) : (sp?.points_wrong ?? 0);
  } catch {
    score = isCorrect ? 10 : 0;
  }
  return { ok: true, is_correct: isCorrect, score, correct_option: correctOption, selected_text: selectedText };
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const base44 = createClientFromRequest(req);

  // 게스트 차단 — 판정은 로그인 회원만
  try {
    const me = await base44.auth.me();
    if (!me || !me.id) return json({ ok: false, error: "unauthenticated" }, 401);
  } catch {
    return json({ ok: false, error: "unauthenticated" }, 401);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const code = String(body?.question_code || "");
  const selectedId = String(body?.selected_option_id || "");
  if (!code || !selectedId) {
    return json({ ok: false, error: "missing_fields" }, 400);
  }

  // 분기 1: PILOT fixture (TEST_IMAGE_V6_PILOT_*)
  if (code.startsWith("TEST_IMAGE_V6_PILOT_")) {
    const judge = rejudgeChoiceAnswer(code, selectedId);
    if (!judge.ok) {
      return json({ ok: false, error: judge.error }, judge.error === "question_not_found" ? 404 : 400);
    }
    return json({
      ok: true,
      is_correct: judge.is_correct,
      correct_option: judge.correct_option,
      correct_text: judge.correct_option,
      score: judge.score,
      mode: "pilot",
    });
  }

  // 분기 2: PRODUCTION V6 (image_v6_int_* / image_v6_adv_*) — QuestionBank 서버 권위 판정
  if (/^image_v6_(int|adv)_\d{4}$/.test(code)) {
    const judge = await rejudgeProduction(base44, code, selectedId);
    if (!judge.ok) {
      return json({ ok: false, error: judge.error }, judge.status);
    }
    return json({
      ok: true,
      is_correct: judge.is_correct,
      correct_option: judge.correct_option,
      correct_text: judge.correct_option,
      selected_text: judge.selected_text,
      score: judge.score,
      mode: "production_v6",
    });
  }

  // 그 외: 정책상 reject
  return json({ ok: false, error: "unsupported_question_code" }, 400);
}