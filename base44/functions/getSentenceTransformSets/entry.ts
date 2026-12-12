import { createClientFromRequest } from "npm:@base44/sdk";
import {
  normalizeSentenceTransform,
  SENTENCE_TRANSFORM_FORM_KEYS,
  SENTENCE_TRANSFORM_ROUND_TYPES,
} from "../../shared/sentenceTransformUtils.ts";

/**
 * 문장 변신(sentence_transform) 출제 Backend Function.
 * - 활성(active) 배치 + 게시(published)된 문장 세트에서 서로 다른 10세트를 랜덤 반환한다.
 * - 각 세트에 변신 목표(round_type)를 current/past/future/negative_an/negative_mot 중 랜덤 1개로 지정한다.
 * - 문장 세트의 5개 형태는 QuestionBank secret_answer_payload에만 저장되며,
 *   본 함수가 DTO로 구성해 클라이언트에 전달한다(클라이언트의 QuestionBank 직접 조회 없음).
 * - 한국어 전용. 난이도: beginner | intermediate_advanced (중·고급 통합).
 */

const ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate_advanced"]);
const SETS_PER_GAME = 10;

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const swapIndex = random[0] % (index + 1);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function pickRandomRoundType(): string {
  const random = new Uint32Array(1);
  crypto.getRandomValues(random);
  return SENTENCE_TRANSFORM_ROUND_TYPES[random[0] % SENTENCE_TRANSFORM_ROUND_TYPES.length];
}

function parsePayload(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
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

    const difficulty = String(body.difficulty || "beginner").toLowerCase();
    if (!ALLOWED_DIFFICULTIES.has(difficulty)) {
      return json({ ok: false, error: "invalid_metadata" }, 400);
    }

    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "sentence_transform", language: "korean", difficulty, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => String(b.batch_code || ""))
      .filter(Boolean);
    if (batchCodes.length === 0) {
      return json({ ok: true, sets: [], availableCount: 0, error: "no_active_questions" });
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        game_type: "sentence_transform",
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

    const pool: Array<Record<string, unknown>> = [];
    const seenCodes = new Set<string>();
    for (const record of records as Record<string, unknown>[]) {
      const pub = parsePayload(record.public_payload_json);
      const sec = parsePayload(record.secret_answer_payload_json);
      if (!pub || !sec) continue;
      const code = String(record.question_code ?? "");
      const base = String(pub.base ?? "").trim();
      const setId = String(pub.set_id ?? "").trim();
      const forms: Record<string, string> = {};
      let formsComplete = base && setId;
      for (const key of SENTENCE_TRANSFORM_FORM_KEYS) {
        forms[key] = String(sec[key] ?? "").trim();
        if (!forms[key]) formsComplete = false;
      }
      if (!code || !formsComplete) continue;
      // 방어 검증: 정규화 후 5개 형태가 서로 달라야 5지선다가 성립한다.
      const normalizedForms = SENTENCE_TRANSFORM_FORM_KEYS.map((key) => normalizeSentenceTransform(forms[key]));
      let hasDuplicateForm = false;
      for (let i = 0; i < normalizedForms.length; i += 1) {
        for (let j = i + 1; j < normalizedForms.length; j += 1) {
          if (normalizedForms[i] === normalizedForms[j]) hasDuplicateForm = true;
        }
      }
      if (hasDuplicateForm) continue;
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      pool.push({
        question_code: code,
        set_id: setId,
        base,
        // 영어 번역(optional) — 기존 beginner 데이터에는 없어도 빈 문자열로 반환되어 게임에 영향 없음.
        base_en: String(pub.base_en ?? "").trim(),
        current: forms.current,
        current_en: String(pub.current_en ?? "").trim(),
        past: forms.past,
        past_en: String(pub.past_en ?? "").trim(),
        future: forms.future,
        future_en: String(pub.future_en ?? "").trim(),
        negative_an: forms.negative_an,
        negative_an_en: String(pub.negative_an_en ?? "").trim(),
        negative_mot: forms.negative_mot,
        negative_mot_en: String(pub.negative_mot_en ?? "").trim(),
        source_batch_code: String(record.source_batch_code ?? ""),
      });
    }

    if (pool.length < SETS_PER_GAME) {
      return json({
        ok: true,
        sets: [],
        availableCount: pool.length,
        error: pool.length === 0 ? "no_active_questions" : "not_enough_active_questions",
      });
    }

    // Fisher-Yates shuffle로 전체 풀에서 서로 다른 10세트를 랜덤 추출하고,
    // 각 세트의 변신 목표(round_type)를 5종 중 랜덤 1개로 지정한다.
    const selected = shuffle(pool).slice(0, SETS_PER_GAME).map((set) => ({
      ...set,
      round_type: pickRandomRoundType(),
    }));
    return json({ ok: true, sets: selected, availableCount: pool.length });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}