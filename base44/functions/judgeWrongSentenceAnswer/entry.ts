import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}
function parseJson(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);

    const body = await req.json();
    const questionCode = String(body.question_code || "").trim();
    const revision = Number(body.revision) || 0;
    const selectedAnswer = String(body.selected_answer || "").normalize("NFKC").trim();
    const attemptId = String(body.attempt_id || "").trim();
    const difficulty = String(body.difficulty || "intermediate").trim();

    if (!questionCode || !selectedAnswer || !attemptId) return json({ ok: false, error: "invalid_payload" }, 400);
    // BEGINNER/ADVANCED 단판 판정 지원. 요청된 difficulty 기준으로 조회(다른 난이도와 섞이지 않음).
    if (difficulty !== "intermediate" && difficulty !== "beginner" && difficulty !== "advanced") return json({ ok: false, error: "difficulty_not_supported" }, 400);

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        question_code: questionCode,
        revision,
        game_type: "wrong_sentence",
        difficulty,
        status: "published",
      },
      "-revision",
      2,
      0,
      ["question_code","revision","secret_answer_payload_json","public_payload_json"]
    );
    if (!records?.length) return json({ ok: false, error: "question_not_found" }, 404);

    const secret = parseJson(records[0].secret_answer_payload_json);
    const pub = parseJson(records[0].public_payload_json);
    if (!secret || !pub) return json({ ok: false, error: "payload_missing" }, 500);

    const correctAnswer = String(secret.correct_answer || "").normalize("NFKC").trim();
    const isCorrect = selectedAnswer === correctAnswer;

    return json({
      ok: true,
      question_code: questionCode,
      revision: Number(records[0].revision) || revision,
      attempt_id: attemptId,
      is_correct: isCorrect,
      score: isCorrect ? 10 : 0,
      correct_answer: correctAnswer,
      corrected_sentence: String(pub.corrected_sentence || ""),
      translation: String(pub.translation || ""),
      pronunciation: String(pub.pronunciation || ""),
      explanation: String(pub.explanation || ""),
      selected_answer: selectedAnswer,
    });
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}