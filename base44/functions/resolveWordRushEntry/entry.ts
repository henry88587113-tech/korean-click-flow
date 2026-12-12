import { createClientFromRequest } from "npm:@base44/sdk";
import { lookupExactWord, type DictLookupFound } from "../../shared/stdDictionaryClient.ts";
import { getVerifiedDictionaryLookupCandidates } from "../../shared/wordRushDictionaryAliases.ts";
import { judgeFoodThemeDetailed, toMinimalSenses } from "../../shared/wordRushThemeJudge.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function safeParseSenses(raw: unknown): { definition: string; sense_order: number }[] {
  try {
    const parsed = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function lookupWithVerifiedAliases(value: unknown): Promise<{
  result: DictLookupFound | null;
  matchedWord: string;
  lookupError: string | null;
}> {
  const candidates = getVerifiedDictionaryLookupCandidates(value);
  let lookupError: string | null = null;

  for (const candidate of candidates) {
    const result = await lookupExactWord(candidate);
    if (result.status === "found") return { result, matchedWord: candidate, lookupError: null };
    if (result.status === "error") {
      lookupError = result.error;
      break;
    }
  }

  return { result: null, matchedWord: "", lookupError };
}

/**
 * 단어 폭주 단어별 실시간 사전 판정.
 * - 내부 승인에 없는 단어만 표준국어대사전을 조회한다.
 * - 모든 동음이의어·다의어 뜻을 음식 테마 판정에 사용한다.
 * - 순대국→순댓국처럼 검증된 별칭만 보조 검색하며 임의 오타 교정은 하지 않는다.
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
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_payload" }, 400);
    }

    const sessionId = String(body.session_id ?? "");
    const entryId = String(body.entry_id ?? "");
    const submissionId = String(body.submission_id ?? "");
    if (!sessionId || !entryId || !submissionId) return json({ ok: false, error: "invalid_request" }, 400);

    const sessions = await base44.asServiceRole.entities.WordRushSession.filter(
      { session_id: sessionId },
      "-created_date",
      5
    );
    if (!sessions?.length) return json({ ok: false, error: "session_not_found" }, 404);
    const session = sessions[0];
    if (String(session.owner_user_id || "") !== String(user.id)) {
      return json({ ok: false, error: "owner_mismatch" }, 403);
    }

    const entries = await base44.asServiceRole.entities.WordRushEntry.filter(
      { entry_id: entryId },
      "-created_date",
      5
    );
    if (!entries?.length) return json({ ok: false, error: "entry_not_found" }, 404);
    const entry = entries[0];

    if (String(entry.owner_user_id || "") !== String(user.id)) {
      return json({ ok: false, error: "owner_mismatch" }, 403);
    }
    if (String(entry.session_id || "") !== sessionId) return json({ ok: false, error: "session_mismatch" }, 400);
    if (String(entry.submission_id || "") !== submissionId) {
      return json({ ok: false, error: "submission_mismatch" }, 400);
    }
    if (String(entry.theme || "") !== String(session.theme || "")) {
      return json({ ok: false, error: "theme_mismatch" }, 400);
    }

    const currentStatus = String(entry.status || "");
    if (currentStatus === "resolved" || currentStatus === "failed") {
      return json({
        ok: true,
        idempotent: true,
        verdict: String(entry.verdict || ""),
        status: currentStatus,
        ambiguous: Boolean(entry.ambiguous),
        dictionary_match_count: Number(entry.dictionary_match_count || 0),
        senses: safeParseSenses(entry.dictionary_senses_json),
      });
    }

    if (String(entry.verdict || "") !== "checking" || currentStatus !== "pending") {
      return json({ ok: false, error: "entry_not_pending" }, 409);
    }

    const lookup = await lookupWithVerifiedAliases(entry.normalized_word);
    if (lookup.lookupError) {
      await base44.asServiceRole.entities.WordRushEntry.update(entry.id, {
        verdict: "check_failed",
        status: "failed",
        resolved_at: new Date().toISOString(),
        version: Number(entry.version || 1) + 1,
      });
      return json({
        ok: true,
        verdict: "check_failed",
        status: "failed",
        ambiguous: false,
        dictionary_match_count: 0,
        senses: [],
      });
    }

    if (!lookup.result) {
      await base44.asServiceRole.entities.WordRushEntry.update(entry.id, {
        verdict: "dictionary_not_found",
        status: "resolved",
        resolved_at: new Date().toISOString(),
        version: Number(entry.version || 1) + 1,
      });
      return json({
        ok: true,
        verdict: "dictionary_not_found",
        status: "resolved",
        ambiguous: false,
        dictionary_match_count: 0,
        senses: [],
      });
    }

    const decision = String(session.theme || "") === "음식과 요리"
      ? judgeFoodThemeDetailed(lookup.result.matches)
      : { verdict: "theme_uncertain" as const, confidence: "low" as const, evidence: [] };
    const senses = toMinimalSenses(lookup.result.matches);

    await base44.asServiceRole.entities.WordRushEntry.update(entry.id, {
      verdict: decision.verdict,
      status: "resolved",
      ambiguous: lookup.result.ambiguous,
      dictionary_match_count: lookup.result.exact_match_count,
      dictionary_senses_json: JSON.stringify(senses),
      resolved_at: new Date().toISOString(),
      version: Number(entry.version || 1) + 1,
    });

    return json({
      ok: true,
      verdict: decision.verdict,
      status: "resolved",
      ambiguous: lookup.result.ambiguous,
      dictionary_match_count: lookup.result.exact_match_count,
      senses,
      matched_dictionary_word: lookup.matchedWord,
      used_verified_alias: lookup.matchedWord !== String(entry.normalized_word || ""),
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}
