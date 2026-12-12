import { createClientFromRequest } from "npm:@base44/sdk";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function safeParseSenses(raw: unknown): unknown[] {
  try {
    const parsed = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * 단어 폭주 세션 종료 및 최종 결과 반환.
 * - 단어별 판정 진실 원본은 WordRushEntry. 본 함수는 session_id로 entry를 조회해 서버 데이터만으로 집계한다.
 * - 클라이언트 카운트·판정 결과를 신뢰하지 않는다.
 * - active 세션이 만료 시간 이전이면 retry_after_ms 와 함께 409 반환(게임 시작 오류 화면 아님).
 * - 외부 API를 다시 호출하지 않는다. status=pending(사전 확인 중) entry는 unresolved 로 분류되어
 *   공식 기록·오답 계산에서 제외된다.
 * - 멱등: entry는 변경되지 않으므로 재호출 시 동일 결과. 이미 completed/expired 여도 동일 결과 반환.
 * - 100점 만점 사용 안 함. 학습 이력·랭킹·saveGameResult 호출 없음(테스트 버전).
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
    if (!sessionId) return json({ ok: false, error: "missing_session_id" }, 400);

    const sessions = await base44.asServiceRole.entities.WordRushSession.filter(
      { session_id: sessionId },
      "-created_date",
      5
    );
    if (!sessions || sessions.length === 0) return json({ ok: false, error: "session_not_found" }, 404);
    let session = sessions[0];

    if (String(session.owner_user_id || "") !== String(user.id)) {
      return json({ ok: false, error: "owner_mismatch" }, 403);
    }

    const now = Date.now();
    const expiresAtMs = Date.parse(String(session.expires_at || ""));

    // active 세션이 만료 전이면 종료 불가 — retry_after_ms 반환(게임 시작 오류 화면 아님)
    if (session.status === "active") {
      if (Number.isFinite(expiresAtMs) && now < expiresAtMs) {
        const retryAfterMs = Math.min(3000, Math.max(500, expiresAtMs - now + 250));
        return json({ ok: false, error: "session_still_active", retry_after_ms: Math.round(retryAfterMs) }, 409);
      }
      const finalStatus = Number.isFinite(expiresAtMs) && now > expiresAtMs ? "expired" : "completed";
      await base44.asServiceRole.entities.WordRushSession.update(session.id, {
        status: finalStatus,
        completed_at: new Date().toISOString(),
        version: Number(session.version || 1) + 1,
      });
      const refreshed = await base44.asServiceRole.entities.WordRushSession.filter(
        { session_id: sessionId },
        "-created_date",
        1
      );
      session = (refreshed && refreshed[0]) || session;
    }

    // WordRushEntry 를 session_id로 시간순 조회(진실 원본)
    const entries = (await base44.asServiceRole.entities.WordRushEntry.filter(
      { session_id: sessionId },
      "created_date",
      1000
    )) as Array<Record<string, unknown>>;

    return buildResult(session, entries || []);
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}

interface EntryItem {
  original_word: string;
  normalized_word: string;
  ambiguous: boolean;
  senses: unknown[];
}

function buildResult(session: Record<string, unknown>, entries: Array<Record<string, unknown>>): Response {
  const accepted: EntryItem[] = [];
  const themeAccepted: EntryItem[] = [];
  const themeRejected: EntryItem[] = [];
  const themeUncertain: EntryItem[] = [];
  const notFound: EntryItem[] = [];
  const duplicates: EntryItem[] = [];
  const rejected: EntryItem[] = [];
  const checkFailed: EntryItem[] = [];
  const unresolved: EntryItem[] = [];

  let combo = 0;
  let maxCombo = 0;
  let totalResponseMs = 0;

  for (const e of entries) {
    const v = String(e.verdict || "");
    const item: EntryItem = {
      original_word: String(e.original_word || ""),
      normalized_word: String(e.normalized_word || ""),
      ambiguous: Boolean(e.ambiguous),
      senses: safeParseSenses(e.dictionary_senses_json),
    };
    totalResponseMs += Number(e.response_time_ms || 0);

    if (v === "accepted") {
      accepted.push(item);
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
    } else if (v === "theme_accepted") {
      themeAccepted.push(item);
      combo += 1;
      if (combo > maxCombo) maxCombo = combo;
    } else if (v === "theme_rejected") {
      themeRejected.push(item);
      combo = 0;
    } else if (v === "theme_uncertain") {
      themeUncertain.push(item);
      combo = 0;
    } else if (v === "dictionary_not_found") {
      notFound.push(item);
      combo = 0;
    } else if (v === "duplicate_word") {
      duplicates.push(item);
      combo = 0;
    } else if (v === "rejected") {
      rejected.push(item);
      combo = 0;
    } else if (v === "check_failed") {
      checkFailed.push(item);
      combo = 0;
    } else if (v === "checking") {
      unresolved.push(item);
      combo = 0;
    } else {
      combo = 0;
    }
  }

  const acceptedCount = accepted.length;
  const themeAcceptedCount = themeAccepted.length;
  const officialCount = acceptedCount + themeAcceptedCount;
  const totalInput = entries.length;

  // 공식 정확도: (accepted + theme_accepted) / (accepted + theme_accepted + theme_rejected + dictionary_not_found + duplicate_word + rejected) × 100
  // checking · theme_uncertain · check_failed · unresolved 제외. 0으로 나누면 0.
  const denom = officialCount + themeRejected.length + notFound.length + duplicates.length + rejected.length;
  const accuracy = denom > 0 ? Math.round((officialCount / denom) * 100) : 0;

  const avgResponseMs = entries.length > 0 ? Math.round(totalResponseMs / entries.length) : 0;

  return json({
    ok: true,
    status: String(session.status || ""),
    official_count: officialCount,
    accepted_count: acceptedCount,
    theme_accepted_count: themeAcceptedCount,
    theme_rejected_count: themeRejected.length,
    theme_uncertain_count: themeUncertain.length,
    dictionary_not_found_count: notFound.length,
    duplicate_count: duplicates.length,
    rejected_count: rejected.length,
    check_failed_count: checkFailed.length,
    unresolved_count: unresolved.length,
    total_input_count: totalInput,
    accuracy,
    max_combo: maxCombo,
    average_response_time_ms: avgResponseMs,
    duration_seconds: Number(session.duration_seconds || 0),
    accepted_words: accepted,
    theme_accepted_words: themeAccepted,
    theme_rejected_words: themeRejected,
    theme_uncertain_words: themeUncertain,
    dictionary_not_found_words: notFound,
    duplicate_words: duplicates,
    rejected_words: rejected,
    check_failed_words: checkFailed,
    unresolved_words: unresolved,
    started_at: session.started_at,
    completed_at: session.completed_at || null,
  });
}