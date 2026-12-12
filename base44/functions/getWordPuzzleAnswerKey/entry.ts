import { createClientFromRequest } from "npm:@base44/sdk";
import {
  jsonResponse as json,
  parseJsonObject as parsePayload,
  parseWordPuzzlePayload,
  buildWordPuzzleAnswerKey,
} from "../../shared/wordPuzzleUtils.ts";

/**
 * 낱말 퍼즐(word_puzzle) 정답 key 제공 Backend Function.
 * - 게임 종료 후 결과 화면·오답노트에서만 호출하는 것을 전제로 한다(클라이언트 공개 시점 정책).
 * - secret answer_map을 사람이 읽는 단어별 정답 목록으로 변환해 반환한다.
 * 입력: { question_codes: string[] } (최대 10개)
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
    const base44 = createClientFromRequest(req);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    const codes = Array.from(
      new Set(
        (Array.isArray(body.question_codes) ? body.question_codes : [])
          .map((c: unknown) => String(c ?? "").trim())
          .filter((c: string) => c.length > 0)
          .slice(0, 10)
      )
    );
    if (codes.length === 0) return json({ ok: false, error: "question_codes_required" }, 400);

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_code: { $in: codes }, status: "published", game_type: "word_puzzle" },
      "-revision",
      5000,
      0,
      ["question_code", "revision", "public_payload_json", "secret_answer_payload_json"]
    );

    const answers: Record<string, unknown> = {};
    for (const record of records as Record<string, unknown>[]) {
      const code = String(record.question_code ?? "");
      if (!code || answers[code]) continue;
      const parsed = parseWordPuzzlePayload(
        parsePayload(record.public_payload_json),
        parsePayload(record.secret_answer_payload_json)
      );
      if (parsed) answers[code] = buildWordPuzzleAnswerKey(parsed);
    }
    return json({ ok: true, answers });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}