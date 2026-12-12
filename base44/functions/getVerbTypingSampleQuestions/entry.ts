import { createClientFromRequest } from "npm:@base44/sdk";

/**
 * 동사 타이핑(verb_typing) 한국어 문제를 일반 로그인 사용자에게 제공.
 *
 * - body.difficulty (기본 "beginner") 에 따라 해당 난이도의 active Batch 전체에서
 *   published QuestionBank 를 후보 pool 로 로드.
 * - beginner: active Batch 가 없으면 기존 sample batch 로 안전 폴백.
 * - intermediate/advanced: active Batch 가 없으면 빈 pool 반환(게임 시작 불가).
 * - 전체 pool을 crypto random Fisher-Yates 로 shuffle 한 뒤 count(기본 10)개를
 *   중복 없이 반환한다(매 호출마다 다른 10문항).
 * - 난이도 혼합 출제 금지: difficulty 필터로 해당 난이도 문제만 반환.
 * - Entity/RLS/QuestionBank 데이터는 수정하지 않는다(읽기 전용).
 * - 채점/DTO 구조는 기존과 동일(correct_answer, accepted_answers 등)하게 유지.
 */
const GAME_TYPE = "verb_typing";
const LANGUAGE = "korean";
const DEFAULT_COUNT = 10;
const FALLBACK_BATCH_CODE = "verb_typing_korean_beginner__v1";
const ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function parsePayload(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** crypto.getRandomValues 기반 unbiased 정수 (0 이상 maxExclusive 미만). */
function cryptoRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 0) return 0;
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - (maxUint32 % maxExclusive);
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % maxExclusive;
  }
}

/** Fisher-Yates crypto shuffle (in-place). */
function secureShuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = cryptoRandomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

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
    if (!user) return json({ ok: false, error: "unauthenticated" }, 401);

    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const count = Math.max(1, Math.min(50, Math.trunc(Number(body.count)) || DEFAULT_COUNT));
    const difficulty = String(body.difficulty || "beginner").toLowerCase();
    if (!ALLOWED_DIFFICULTIES.has(difficulty)) {
      return json({ ok: false, error: "invalid_difficulty", allowed: [...ALLOWED_DIFFICULTIES] }, 400);
    }

    // 1) 해당 난이도의 active Batch 전체 찾기 (최신 version 우선, 모든 tense 포함)
    const activeBatches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: GAME_TYPE, language: LANGUAGE, difficulty, status: "active" },
      "-version",
      50,
      0,
      ["id", "batch_code", "material_code", "version", "status"]
    );

    const batchCodes: string[] = (activeBatches || []).map((b) => String((b as Record<string, unknown>).batch_code ?? ""));

    // 2) active Batch 들의 published QuestionBank 전체를 후보 pool 로 로드
    let records: Record<string, unknown>[] = [];
    if (batchCodes.length > 0) {
      records = (await base44.asServiceRole.entities.QuestionBank.filter(
        { source_batch_code: { $in: batchCodes }, game_type: GAME_TYPE, status: "published" },
        "question_code",
        1000,
        0,
        [
          "question_code",
          "public_payload_json",
          "secret_answer_payload_json",
          "source_batch_code",
        ]
      )) as Record<string, unknown>[];
    }

    // 3) beginner 전용: active Batch 가 비었으면 기존 sample batch 로 안전 폴백
    let sourceBatchCode = batchCodes[0] || "";
    let fallback = false;
    if ((!records || records.length === 0) && difficulty === "beginner") {
      fallback = true;
      sourceBatchCode = FALLBACK_BATCH_CODE;
      records = (await base44.asServiceRole.entities.QuestionBank.filter(
        { source_batch_code: FALLBACK_BATCH_CODE, game_type: GAME_TYPE },
        "question_code",
        50,
        0,
        [
          "question_code",
          "public_payload_json",
          "secret_answer_payload_json",
          "source_batch_code",
        ]
      )) as Record<string, unknown>[];
    }

    // 4) DTO 매핑 (기존 구조 유지 + source_batch_code 추가)
    const pool: Array<Record<string, unknown>> = [];
    for (const record of records || []) {
      const pub = parsePayload(record.public_payload_json);
      const sec = parsePayload(record.secret_answer_payload_json);
      if (!pub || !sec) continue;
      const correctAnswer = String(sec.correct_answer ?? "");
      if (!correctAnswer) continue;
      pool.push({
        question_code: String(record.question_code ?? ""),
        verb_prompt: String(pub.verb_prompt ?? ""),
        prompt_translation: String(pub.prompt_translation ?? ""),
        verb_base: String(pub.verb_base ?? ""),
        requested_form: String(pub.requested_form ?? ""),
        answer_translation: String(pub.answer_translation ?? ""),
        correct_answer: correctAnswer,
        accepted_answers: Array.isArray(sec.accepted_answers)
          ? (sec.accepted_answers as unknown[]).map((a) => String(a))
          : [],
        source_batch_code: String(record.source_batch_code ?? sourceBatchCode),
      });
    }

    const availableCount = pool.length;

    // 5) 전체 pool → crypto shuffle → count 개 중복 없이 선택
    secureShuffle(pool);
    const selected = pool.slice(0, Math.min(count, availableCount));

    return json({
      ok: true,
      questions: selected,
      availableCount,
      difficulty,
      sourceBatchCode,
      fallback,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}