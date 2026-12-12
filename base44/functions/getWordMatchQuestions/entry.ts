import { createClientFromRequest } from "npm:@base44/sdk";
import {
  jsonResponse as json,
  cryptoShuffle as shuffle,
  parseJsonObject as parsePayload,
  parseWordMatchQuestion,
  buildWordMatchPublicQuestion,
} from "../../shared/wordMatchJudge.ts";

/**
 * 단어 매칭(word_match) 출제 Backend Function.
 * - active QuestionMaterialBatch + published QuestionBank(word_match)만 사용한다.
 * - 요청 count는 10 고정. 활성 유효 문제가 10개 미만이면 insufficient 반환(하드코딩 fallback 없음).
 * - 10개 이상이면 전체 풀을 shuffle한 뒤 10개를 반환한다.
 * - 영어/한국어 카드 순서는 문제별로 독립적으로 섞어 반환한다.
 * - secret_answer_payload_json / pair_map은 절대 반환하지 않는다.
 * - 난이도: beginner | intermediate_advanced (중·고급 통합)
 */

const ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate_advanced"]);
const QUESTIONS_PER_GAME = 10;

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

    const difficulty = String(body.difficulty || "beginner").toLowerCase();
    if (!ALLOWED_DIFFICULTIES.has(difficulty)) {
      return json({ ok: false, error: "invalid_metadata" }, 400);
    }

    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "word_match", language: "korean", difficulty, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => String(b.batch_code || ""))
      .filter(Boolean);
    if (batchCodes.length === 0) {
      return json({ ok: false, error: "insufficient", availableCount: 0 });
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        game_type: "word_match",
        language: "korean",
        difficulty,
        status: "published",
        source_batch_code: { $in: batchCodes },
      },
      "-created_at",
      5000,
      0,
      ["question_code", "revision", "public_payload_json", "secret_answer_payload_json", "source_batch_code"]
    );

    const pool: Array<{ meta: Record<string, unknown>; parsed: ReturnType<typeof parseWordMatchQuestion> }> = [];
    const seenCodes = new Set<string>();
    for (const record of records as Record<string, unknown>[]) {
      const code = String(record.question_code ?? "");
      if (!code || seenCodes.has(code)) continue;
      const parsed = parseWordMatchQuestion(
        parsePayload(record.public_payload_json),
        parsePayload(record.secret_answer_payload_json)
      );
      if (!parsed) continue;
      seenCodes.add(code);
      pool.push({
        meta: {
          question_code: code,
          revision: Number(record.revision) || 1,
          source_batch_code: String(record.source_batch_code ?? ""),
        },
        parsed,
      });
    }

    if (pool.length < QUESTIONS_PER_GAME) {
      return json({
        ok: false,
        error: "insufficient",
        availableCount: pool.length,
      });
    }

    const questions = shuffle(pool)
      .slice(0, QUESTIONS_PER_GAME)
      .map((entry) => buildWordMatchPublicQuestion(entry.meta as any, entry.parsed!));
    return json({ ok: true, questions, availableCount: pool.length });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}