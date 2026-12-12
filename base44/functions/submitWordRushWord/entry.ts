import { createClientFromRequest } from "npm:@base44/sdk";
import {
  normalizeWordRushWord,
  isPlausibleKoreanWordForm,
  generateServerId,
} from "../../shared/wordRushUtils.ts";
import { searchInternalApprovedWord } from "../../shared/wordRushInternalSearch.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 단어 폭주 실시간 제출 판정(서버 권위).
 * - 클라이언트가 보내는 owner_user_id/accepted_words/판정 결과를 신뢰하지 않는다.
 * - 세션 진실 원본은 WordRushSession, 단어별 판정 진실 원본은 WordRushEntry.
 * - 즉시 판정: validation → duplicate → 내부 승인 → checking.
 * - checking 은 외부 API 호출 없이 즉시 응답(파란색). 사전 판정은 resolveWordRushEntry에서 비동기 처리.
 * - submission_id 멱등: 같은 session+submission_id 는 기존 entry 반환.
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

    const sessionId = String(body?.session_id ?? "");
    const submissionId = String(body?.submission_id ?? "");
    const userWord = String(body?.user_word ?? "");
    const responseTimeMs = Math.max(0, Math.floor(Number(body?.response_time_ms ?? 0)));
    if (!sessionId || !submissionId) return json({ ok: false, error: "invalid_request" }, 400);

    // 세션 조회
    const sessions = await base44.asServiceRole.entities.WordRushSession.filter(
      { session_id: sessionId },
      "-created_date",
      5
    );
    if (!sessions || sessions.length === 0) return json({ ok: false, error: "session_not_found" }, 404);
    const session = sessions[0];

    // 소유권 검증 — 클라이언트 전달 사용자 ID 무시, auth.me() 기준
    if (String(session.owner_user_id || "") !== String(user.id)) {
      return json({ ok: false, error: "owner_mismatch" }, 403);
    }
    if (session.status !== "active") {
      return json({ ok: true, verdict: "session_closed", reason: String(session.status || "closed") });
    }

    // 시간 검증(서버 시간 기준)
    const now = Date.now();
    const expiresAtMs = Date.parse(String(session.expires_at || ""));
    if (!Number.isFinite(expiresAtMs)) return json({ ok: false, error: "invalid_session" }, 400);
    if (now > expiresAtMs) {
      await base44.asServiceRole.entities.WordRushSession.update(session.id, {
        status: "expired",
        completed_at: new Date().toISOString(),
        version: Number(session.version || 1) + 1,
      });
      return json({ ok: true, verdict: "time_expired", error: "word_rush_time_expired" });
    }

    // submission_id 멱등 — 기존 entry 반환, 카운트 증가 없음
    const existing = await base44.asServiceRole.entities.WordRushEntry.filter(
      { session_id: sessionId, submission_id: submissionId },
      "-created_date",
      5
    );
    if (existing && existing.length > 0) {
      const e = existing[0];
      return json({
        ok: true,
        idempotent: true,
        verdict: String(e.verdict || "rejected"),
        source: String(e.source || ""),
        status: String(e.status || ""),
        entry_id: String(e.entry_id || ""),
      });
    }

    const target = normalizeWordRushWord(userWord);
    const theme = String(session.theme || "");
    const nowIso = new Date().toISOString();

    // 1) validation — 빈값/숫자만/기호만/한글 없음 → rejected
    if (!isPlausibleKoreanWordForm(target)) {
      const entryId = generateServerId("wre");
      await base44.asServiceRole.entities.WordRushEntry.create({
        entry_id: entryId,
        session_id: sessionId,
        owner_user_id: user.id,
        submission_id: submissionId,
        theme,
        original_word: userWord,
        normalized_word: target,
        verdict: "rejected",
        source: "validation",
        status: "resolved",
        response_time_ms: responseTimeMs,
        ambiguous: false,
        dictionary_match_count: 0,
        dictionary_senses_json: "[]",
        created_at: nowIso,
        resolved_at: nowIso,
        version: 1,
      });
      return json({ ok: true, verdict: "rejected", source: "validation", status: "resolved", entry_id: entryId });
    }

    // 2) duplicate — 같은 세션의 동일 normalized_word 존재 여부
    const dups = await base44.asServiceRole.entities.WordRushEntry.filter(
      { session_id: sessionId, normalized_word: target },
      "-created_date",
      5
    );
    if (dups && dups.length > 0) {
      const entryId = generateServerId("wre");
      await base44.asServiceRole.entities.WordRushEntry.create({
        entry_id: entryId,
        session_id: sessionId,
        owner_user_id: user.id,
        submission_id: submissionId,
        theme,
        original_word: userWord,
        normalized_word: target,
        verdict: "duplicate_word",
        source: "duplicate",
        status: "resolved",
        response_time_ms: responseTimeMs,
        ambiguous: false,
        dictionary_match_count: 0,
        dictionary_senses_json: "[]",
        created_at: nowIso,
        resolved_at: nowIso,
        version: 1,
      });
      return json({ ok: true, verdict: "duplicate_word", source: "duplicate", status: "resolved", entry_id: entryId });
    }

    // 3) 내부 승인 단어 검색(테마 완전 일치, 난이도 필터 제외)
    const matched = await searchInternalApprovedWord(base44, theme, target);
    if (matched) {
      const entryId = generateServerId("wre");
      await base44.asServiceRole.entities.WordRushEntry.create({
        entry_id: entryId,
        session_id: sessionId,
        owner_user_id: user.id,
        submission_id: submissionId,
        theme,
        original_word: userWord,
        normalized_word: target,
        verdict: "accepted",
        source: "internal_approved",
        status: "resolved",
        response_time_ms: responseTimeMs,
        ambiguous: false,
        dictionary_match_count: 0,
        dictionary_senses_json: "[]",
        created_at: nowIso,
        resolved_at: nowIso,
        version: 1,
      });
      return json({ ok: true, verdict: "accepted", source: "internal_approved", status: "resolved", entry_id: entryId });
    }

    // 4) checking — 정상 한국어 단어이나 내부 승인에 없음. 외부 API 호출 없이 즉시 응답.
    const entryId = generateServerId("wre");
    await base44.asServiceRole.entities.WordRushEntry.create({
      entry_id: entryId,
      session_id: sessionId,
      owner_user_id: user.id,
      submission_id: submissionId,
      theme,
      original_word: userWord,
      normalized_word: target,
      verdict: "checking",
      source: "stdict",
      status: "pending",
      response_time_ms: responseTimeMs,
      ambiguous: false,
      dictionary_match_count: 0,
      dictionary_senses_json: "[]",
      created_at: nowIso,
      version: 1,
    });
    return json({ ok: true, verdict: "checking", source: "stdict", status: "pending", entry_id: entryId });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}