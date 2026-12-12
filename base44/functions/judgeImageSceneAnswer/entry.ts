import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { judgeSceneSemantic, type SemanticResult } from "../../shared/imageSceneSemanticJudge.ts";
import type { PriorSentence } from "../../shared/imageSceneMeaningGroups.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function parseJsonPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * 이미지 장면 문장 입력 판정 Backend Function (image_word_typing intermediate/advanced 전용).
 *
 * - 인증 사용자만 호출 가능 (게스트 차단). beginner는 이 함수를 사용하지 않는다.
 * - STEP 1: deterministic exact/alias 매칭 — 의미 후보/힌트만(자동 PASS 아님).
 * - STEP 2: scene_facts text semantic judge. exact match도 여기서 grounding 확인 후 PASS(Vision 없이).
 *   image_url + accepted_sentences/accepted_expressions(참고) + 이전 승인 의미 키를 context로 사용.
 * - DB WRITE 없음. QuestionBank status 변경 없음.
 * - testMode(true)일 때만 draft도 조회(검수 단계 isolated test용). 러너는 전송하지 않으므로 운영은 published-only 유지.
 * - 반환: { ok, scene_match, natural_korean, meaning_key, duplicate, detail_level, accepted, source, reason,
 *          valid, meaningGroup, detailScore, reasonCode } (하위호환 필드 포함)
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

    const questionCode = String(body?.questionCode || "").trim();
    const userAnswer = String(body?.userAnswer || "").trim();
    const requestedDifficulty = String(body?.difficulty || "").trim().toLowerCase();
    const testMode = body?.testMode === true;
    const priorMeaningKeys = Array.isArray(body?.priorMeaningKeys)
      ? (body.priorMeaningKeys as unknown[]).map((k) => String(k ?? "")).filter((k) => k.length > 0)
      : [];
    const priorSentences: PriorSentence[] = Array.isArray(body?.priorSentences)
      ? (body.priorSentences as unknown[])
          .map((p: any) => ({
            sentence: String(p?.sentence ?? "").trim(),
            meaningKey: String(p?.meaningKey ?? p?.meaning_key ?? "").trim(),
          }))
          .filter((p) => p.sentence && p.meaningKey)
      : [];

    if (!questionCode) return json({ ok: false, error: "question_code_required" }, 400);
    if (!userAnswer) {
      const empty: SemanticResult = { scene_match: false, natural_korean: false, meaning_key: null, duplicate: false, detail_level: 0, accepted: false, source: "exact" };
      return json({ ok: true, ...empty, reason: "empty", valid: false, meaningGroup: null, detailScore: 0, reasonCode: "empty", matchedPattern: null });
    }

    const statusFilter = testMode ? { $in: ["published", "draft"] } : "published";
    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_code: questionCode, status: statusFilter, game_type: "image_word_typing" },
      "-revision",
      5,
      0,
      ["question_code", "revision", "difficulty", "secret_answer_payload_json", "public_payload_json"]
    );
    const matches = Array.isArray(records) ? records : [];
    const record =
      matches.find((r: any) => String(r.difficulty || "").toLowerCase() === requestedDifficulty) || matches[0] || null;
    if (!record) {
      return json({ ok: false, error: "question_not_found" }, 404);
    }

    const difficulty = String(record.difficulty || requestedDifficulty || "").toLowerCase();
    if (difficulty !== "intermediate" && difficulty !== "advanced") {
      return json({ ok: true, scene_match: false, natural_korean: false, meaning_key: null, duplicate: false, detail_level: 0, accepted: false, source: "exact", reason: "invalid_difficulty", valid: false, meaningGroup: null, detailScore: 0, reasonCode: "invalid_difficulty", matchedPattern: null });
    }

    const secret = parseJsonPayload(record.secret_answer_payload_json) || {};
    const pub = parseJsonPayload(record.public_payload_json) || {};
    const imageUrl = String(pub.image_url || "").trim();
    if (!imageUrl) {
      return json({ ok: false, error: "image_url_missing" }, 400);
    }

    const sceneFacts = Array.isArray(secret.scene_facts) ? secret.scene_facts : [];

    let acceptedRef: any[];
    if (difficulty === "intermediate") {
      const raw = Array.isArray(secret.accepted_sentences) ? secret.accepted_sentences : [];
      acceptedRef = raw
        .map((a: any) => ({
          sentence: String(a?.sentence ?? "").trim(),
          aliases: Array.isArray(a?.aliases) ? a.aliases.map((x: any) => String(x ?? "").trim()).filter(Boolean) : [],
          group: String(a?.group ?? "").trim(),
        }))
        .filter((a) => a.sentence);
    } else {
      const raw = Array.isArray(secret.accepted_expressions) ? secret.accepted_expressions : [];
      acceptedRef = raw
        .map((a: any) => ({
          sentence: String(a?.sentence ?? "").trim(),
          aliases: Array.isArray(a?.aliases) ? a.aliases.map((x: any) => String(x ?? "").trim()).filter(Boolean) : [],
          group: String(a?.group ?? "").trim(),
          detail_score: Number(a?.detail_score) || 1,
        }))
        .filter((a) => a.sentence);
    }

    const results = await judgeSceneSemantic({
      base44,
      imageUrl,
      acceptedRef,
      sentences: [userAnswer],
      priorMeaningKeys,
      priorSentences,
      difficulty,
      sceneFacts,
    });
    const r = results[0];

    return json({
      ok: true,
      scene_match: r.scene_match,
      natural_korean: r.natural_korean,
      meaning_key: r.meaning_key,
      duplicate: r.duplicate,
      detail_level: r.detail_level,
      accepted: r.accepted,
      source: r.source,
      matched_fact_keys: Array.isArray(r.matched_fact_keys) ? r.matched_fact_keys : [],
      needs_vision: !!r.needs_vision,
      reason: r.source === "error" ? "semantic_error" : r.accepted ? "accepted" : r.duplicate ? "duplicate" : "no_match",
      // 하위호환
      valid: r.accepted,
      meaningGroup: r.meaning_key,
      detailScore: r.detail_level,
      reasonCode: r.source === "error" ? "semantic_error" : r.accepted ? "matched" : r.duplicate ? "duplicate_group" : "no_match",
      matchedPattern: null,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}