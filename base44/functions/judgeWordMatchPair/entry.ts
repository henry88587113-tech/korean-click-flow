import { createClientFromRequest } from "npm:@base44/sdk";
import {
  jsonResponse as json,
  parseJsonObject as parsePayload,
  parseWordMatchQuestion,
  judgeWordMatchPairInShared,
} from "../../shared/wordMatchJudge.ts";

/**
 * 단어 매칭(word_match) pair 판정 Backend Function (서버 권위).
 * 입력: { question_code, left_id, right_id, difficulty }
 * - published QuestionBank(word_match)에서 question_code를 조회해 secret pair_map으로 판정한다.
 * - 응답은 최소 정보만: { ok:true, is_correct:true/false }
 * - 오답인 경우 정답 right_id/text를 반환하지 않는다.
 * - 로그/오류 응답에도 secret mapping을 포함하지 않는다.
 *
 * 성능: 매 pair마다 DB 조회를 피하기 위해 question_code 단기 TTL 캐시를 사용한다.
 * - key: game_type + question_code / TTL 60초 / 값은 판정에 필요한 parsed 데이터만.
 * - 캐시는 서버 내부 전용이며 정답 데이터가 client로 반환되는 경로는 없다.
 * - 캐시 miss(서버리스 인스턴스 교체 포함) 시 기존 DB 조회 판정으로 정상 fallback된다.
 */

// 서버 내부 전용 TTL 캐시 — question_code → 판정용 parsed 데이터
const PAIR_JUDGE_CACHE_TTL_MS = 60_000;
const PAIR_JUDGE_CACHE_MAX = 500;
const pairJudgeCache = new Map<string, { difficulty: string; parsed: unknown; expiresAt: number }>();

function getCachedParsed(questionCode: string) {
  const key = `word_match:${questionCode}`;
  const entry = pairJudgeCache.get(key);
  if (entry && entry.expiresAt > Date.now()) return entry;
  if (entry) pairJudgeCache.delete(key);
  return null;
}

function setCachedParsed(questionCode: string, difficulty: string, parsed: unknown) {
  if (pairJudgeCache.size >= PAIR_JUDGE_CACHE_MAX) pairJudgeCache.clear();
  pairJudgeCache.set(`word_match:${questionCode}`, {
    difficulty,
    parsed,
    expiresAt: Date.now() + PAIR_JUDGE_CACHE_TTL_MS,
  });
}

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

    const questionCode = String(body.question_code ?? "").trim();
    const leftId = String(body.left_id ?? "").trim();
    const rightId = String(body.right_id ?? "").trim();
    if (!questionCode || !leftId || !rightId) {
      return json({ ok: false, error: "invalid_input" }, 400);
    }

    const requestedDifficulty = String(body.difficulty ?? "").trim().toLowerCase();

    // 캐시 hit — DB 재조회 없이 즉시 판정 (miss 시 아래 기존 DB 조회 경로로 fallback)
    const cached = getCachedParsed(questionCode);
    if (cached) {
      if (requestedDifficulty && cached.difficulty !== requestedDifficulty) {
        return json({ ok: false, error: "difficulty_mismatch" }, 400);
      }
      const isCorrectCached = judgeWordMatchPairInShared(cached.parsed, leftId, rightId);
      return json({ ok: true, is_correct: isCorrectCached });
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_code: questionCode, status: "published", game_type: "word_match" },
      "-revision",
      5,
      0,
      ["question_code", "revision", "game_type", "difficulty", "public_payload_json", "secret_answer_payload_json"]
    );
    const record = (records as Record<string, unknown>[])[0];
    if (!record) return json({ ok: false, error: "question_not_found" }, 404);

    if (requestedDifficulty && String(record.difficulty ?? "") !== requestedDifficulty) {
      return json({ ok: false, error: "difficulty_mismatch" }, 400);
    }

    // public + secret pair_map 모두 파싱 — parseWordMatchQuestion는 양쪽을 함께 요구한다.
    const parsed = parseWordMatchQuestion(
      parsePayload(record.public_payload_json),
      parsePayload(record.secret_answer_payload_json)
    );
    if (!parsed) return json({ ok: false, error: "question_data_invalid" }, 500);

    setCachedParsed(questionCode, String(record.difficulty ?? ""), parsed);

    const isCorrect = judgeWordMatchPairInShared(parsed, leftId, rightId);
    return json({ ok: true, is_correct: isCorrect });
  } catch {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}