import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { judgeBeginnerWord } from "../../shared/beginnerWordJudge.ts";
import { isV5BeginnerLexiconEligible, mergeV5BeginnerLexicon } from "../../shared/imageWordV5BeginnerLexicon.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function parsePublicPayload(value: unknown): Record<string, unknown> | null {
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
 * image_word_typing beginner 런타임 판정 Backend Function.
 *
 * - 인증 사용자만 호출 가능(게스트 차단).
 * - 호환성용 서버 판정 endpoint. 현재 V5 beginner 런타임은 확장된 정적 pool로 즉시 판정하며
 *   Vision/LLM을 호출하지 않는다. 서버 권위 재채점도 같은 결정론적 pool 계약을 사용한다.
 * - DB WRITE 없음. QuestionBank status 변경 없음.
 * - intermediate/advanced는 judgeImageSceneAnswer를 사용하며 이 함수를 호출하지 않는다.
 *
 * 입력: { questionCode, userAnswer, alreadyFound: string[] }
 * 출력: { ok, result: "correct"|"duplicate"|"wrong", target: string|null, reason, source }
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
    const alreadyFound = Array.isArray(body?.alreadyFound)
      ? (body.alreadyFound as unknown[]).map((x) => String(x ?? "").trim()).filter((x) => x.length > 0)
      : [];

    if (!questionCode || !userAnswer) {
      return json({ ok: false, error: "missing_params" }, 400);
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_code: questionCode, status: "published", game_type: "image_word_typing", difficulty: "beginner" },
      "-revision",
      5,
      0,
      ["question_code", "public_payload_json", "source_batch_code"]
    );
    const rec = (records as Record<string, unknown>[] | undefined)?.[0];
    if (!rec) return json({ ok: false, error: "question_not_found" }, 404);

    const pub = parsePublicPayload(rec.public_payload_json) || {};
    const imageUrl = String(pub.image_url || "").trim();
    const basePoolWords = Array.isArray(pub.words)
      ? (pub.words as unknown[]).map((w) => String(w ?? "").trim()).filter((w: string) => w.length > 0)
      : [];
    const aliasesRaw = (pub.aliases && typeof pub.aliases === "object" && !Array.isArray(pub.aliases))
      ? (pub.aliases as Record<string, unknown>)
      : {};
    const aliases: Record<string, string[]> = {};
    for (const k of Object.keys(aliasesRaw)) {
      aliases[String(k)] = Array.isArray(aliasesRaw[k])
        ? (aliasesRaw[k] as unknown[]).map((a) => String(a ?? "").trim()).filter((a: string) => a.length > 0)
        : [];
    }
    const commonImageKey = String(pub.common_image_key || "").trim();
    const sourceBatchCode = String(rec.source_batch_code || "").trim();
    const isV5Beginner = isV5BeginnerLexiconEligible({
      commonImageKey,
      sourceBatchCode,
      questionCode: rec.question_code,
    });
    const expanded = isV5Beginner
      ? mergeV5BeginnerLexicon(commonImageKey, basePoolWords, aliases)
      : { words: basePoolWords, aliases };
    const poolWords = expanded.words;
    const mergedAliases = expanded.aliases;

    if (!imageUrl || poolWords.length === 0) {
      return json({ ok: false, error: "invalid_question" }, 400);
    }

    const result = await judgeBeginnerWord({
      base44,
      imageUrl,
      poolWords,
      aliases: mergedAliases,
      typed: userAnswer,
      alreadyFound,
    });

    return json({
      ok: true,
      result: result.result,
      target: result.target,
      reason: result.reason,
      source: result.source,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}