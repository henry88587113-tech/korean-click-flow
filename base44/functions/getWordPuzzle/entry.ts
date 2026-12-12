import { createClientFromRequest } from "npm:@base44/sdk";
import {
  jsonResponse as json,
  parseJsonObject as parsePayload,
  cryptoShuffle as shuffle,
  parseWordPuzzlePayload,
  buildWordPuzzlePublicQuestion,
  WORD_PUZZLE_ALLOWED_LEVELS,
} from "../../shared/wordPuzzleUtils.ts";

/**
 * 낱말 퍼즐(word_puzzle) 출제 Backend Function.
 * - active QuestionMaterialBatch + published QuestionBank(word_puzzle)만 사용한다.
 * - 한 record = 퍼즐판 1개(정답 단어 10개). 요청 level 중 1개를 랜덤 선택해 반환한다.
 * - public payload만 반환하고 answer_map(secret)은 절대 반환하지 않는다.
 * - 활성 퍼즐판이 1개도 없으면 insufficient_content로 안전 반환(하드코딩 fallback 없음).
 * - level: beginner | intermediate_advanced
 */
// 읽기 트래픽 절감 캐시 — question_code 목록을 TTL 캐시로 유지한다.
// 게임 시작마다 출제 대상 전체(수백~수천 레코드) 본문을 읽으면 플랫폼 엔티티 읽기
// 트래픽 한도를 초과해 간헐적 500이 발생한다. 캐시로 반복 호출 시 읽기를 퍼즐 1건으로 줄이고,
// 활성 배치 변화는 TTL(60초) 이내에 반영된다.
const CODE_CACHE_TTL_MS = 60_000;
const codeCache = new Map<string, { codes: string[]; fetchedAt: number }>();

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

    const level = String(body.level || "beginner").toLowerCase();
    if (!WORD_PUZZLE_ALLOWED_LEVELS.includes(level)) {
      return json({ ok: false, error: "invalid_metadata" }, 400);
    }

    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "word_puzzle", language: "korean", difficulty: level, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => String(b.batch_code || ""))
      .filter(Boolean);
    if (batchCodes.length === 0) {
      return json({ ok: false, error: "insufficient_content", availableCount: 0 });
    }

    // 읽기 트래픽 절감 — 게임 시작마다 전체 퍼즐 payload(수 MB)를 읽지 않고,
    // question_code 목록(캐시 우선)만 가볍게 읽어 랜덤 1개를 선택한 뒤
    // 선택된 퍼즐 1건만 본문 조회한다. 랜덤 분포와 출제 방식은 기존과 동일하다.
    const cacheKey = `${level}|${[...batchCodes].sort().join(",")}`;
    let uniqueCodes: string[] = [];
    const cached = codeCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < CODE_CACHE_TTL_MS) {
      uniqueCodes = cached.codes;
    }
    if (uniqueCodes.length === 0) {
      const codeRecords = await base44.asServiceRole.entities.QuestionBank.filter(
        {
          game_type: "word_puzzle",
          language: "korean",
          difficulty: level,
          status: "published",
          source_batch_code: { $in: batchCodes },
        },
        "-created_at",
        5000,
        0,
        ["question_code"]
      );
      uniqueCodes = Array.from(
        new Set(
          (codeRecords as Record<string, unknown>[])
            .map((r) => String(r.question_code ?? ""))
            .filter(Boolean)
        )
      );
      // 유효한 목록이 있으면 캐시에 저장한다(빈 결과는 캐시하지 않는다 — 배치 변경 직후 안전).
      if (uniqueCodes.length > 0) {
        codeCache.set(cacheKey, { codes: uniqueCodes, fetchedAt: Date.now() });
      }
    }
    if (uniqueCodes.length === 0) {
      return json({ ok: false, error: "insufficient_content", availableCount: 0 });
    }

    // 랜덤 선택 — 파싱 실패(불량 레코드) 시 최대 10회까지 재선택한다.
    const shuffledCodes = shuffle(uniqueCodes);
    for (const code of shuffledCodes.slice(0, 10)) {
      const fullRecords = await base44.asServiceRole.entities.QuestionBank.filter(
        {
          question_code: code,
          game_type: "word_puzzle",
          language: "korean",
          difficulty: level,
          status: "published",
        },
        "-created_at",
        1,
        0,
        ["question_code", "revision", "public_payload_json", "secret_answer_payload_json", "source_batch_code"]
      );
      const record = (fullRecords as Record<string, unknown>[])[0];
      if (!record) continue;
      const parsed = parseWordPuzzlePayload(
        parsePayload(record.public_payload_json),
        parsePayload(record.secret_answer_payload_json)
      );
      if (!parsed) continue;
      const meta = {
        question_code: code,
        revision: Number(record.revision) || 1,
        source_batch_code: String(record.source_batch_code ?? ""),
      };
      return json({
        ok: true,
        puzzle: buildWordPuzzlePublicQuestion(meta as any, parsed),
        availableCount: uniqueCodes.length,
      });
    }
    return json({ ok: false, error: "insufficient_content", availableCount: 0 });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}