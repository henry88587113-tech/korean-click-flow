import { createClientFromRequest } from "npm:@base44/sdk";
import {
  normalizeWordRushWord,
  safeParseJsonArray,
  stringifyJsonArray,
  isPlausibleKoreanWordForm,
} from "../../shared/wordRushUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 단어 폭주 단어 판정(서버 권위).
 * - 클라이언트가 보내는 accepted_words/rejected_words/started_at/owner_user_id/score 미신뢰.
 * - 세션 진실 원본은 WordRushSession Entity. 소유권·status·만료는 서버 저장값으로 판정.
 * - 판정 순서: 입력 유효성 → 중복(accepted∪pending) → 내부 승인(QuestionBank 테마 정확 일치) → pending_review.
 * - 게임 중 외부 API(표준국어대사전) 호출 없음. pending_review는 종료 후 finishWordRushSession에서 일괄 검사.
 * - version 기반 낙관적 동시성 → 충돌 시 word_rush_retry_required.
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

    // 소유권 검증 — 클라이언트가 전달한 사용자 ID 무시, auth.me() 기준
    if (String(session.owner_user_id || "") !== String(user.id)) {
      return json({ ok: false, error: "owner_mismatch" }, 403);
    }

    // 상태 검증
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

    const target = normalizeWordRushWord(userWord);

    // submission_id 멱등성 — 이미 처리된 요청은 이전 판정 반환, 카운트 증가 없음
    const processedIds = safeParseJsonArray(session.processed_submission_ids_json).map((x) => String(x));
    if (processedIds.includes(submissionId)) {
      const attempts = safeParseJsonArray(session.attempts_json);
      const prev = attempts.find(
        (a) => String((a as Record<string, unknown>)?.submission_id) === submissionId
      );
      return json({
        ok: true,
        verdict: String((prev as Record<string, unknown>)?.verdict || "rejected"),
        idempotent: true,
      });
    }

    // 중복 판정 기준: accepted ∪ pending 정규화 단어
    const acceptedWords = safeParseJsonArray(session.accepted_words_json).map((x) => String(x));
    const pendingRaw = safeParseJsonArray(session.pending_words_json);
    const pendingNorms = pendingRaw
      .map((p) => String((p as Record<string, unknown>)?.normalized_word ?? ""))
      .filter(Boolean);
    const seenSet = new Set<string>([...acceptedWords, ...pendingNorms]);

    // 판정 순서: 유효성 → 중복 → 내부 승인 → pending_review
    let verdict: string;
    if (!isPlausibleKoreanWordForm(target)) {
      // 명백히 잘못된 입력(빈값/숫자만/기호만/한글 없음) → rejected
      verdict = "rejected";
    } else if (seenSet.has(target)) {
      verdict = "duplicate_word";
    } else {
      // 내부 승인 단어 검색(QuestionBank 테마 완전 일치)
      const activeBatches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
        { game_type: "word_rush", language: "korean", difficulty: session.difficulty, status: "active" },
        "-activated_at",
        5
      );
      const batchCodes = (activeBatches || []).map((b) => String(b.batch_code || "")).filter(Boolean);
      let matched = false;
      if (batchCodes.length > 0) {
        const candidates = await base44.asServiceRole.entities.QuestionBank.filter(
          {
            game_type: "word_rush",
            language: "korean",
            difficulty: session.difficulty,
            status: "published",
            source_batch_code: { $in: batchCodes },
          },
          "-created_date",
          500,
          0,
          ["public_payload_json", "secret_answer_payload_json"]
        );
        for (const q of candidates || []) {
          let pub: Record<string, unknown> = {};
          try {
            pub = JSON.parse(String(q.public_payload_json || "{}"));
          } catch {
            pub = {};
          }
          const pubTheme = String(pub?.theme ?? "").trim();
          if (!pubTheme || pubTheme !== String(session.theme || "")) continue;
          let secret: Record<string, unknown> = {};
          try {
            secret = JSON.parse(String(q.secret_answer_payload_json || "{}"));
          } catch {
            secret = {};
          }
          const answers = Array.isArray(secret?.accepted_answers)
            ? secret.accepted_answers
            : [secret?.correct_answer];
          for (const a of answers) {
            if (normalizeWordRushWord(a) === target) {
              matched = true;
              break;
            }
          }
          if (matched) break;
        }
      }
      // 게임 중 외부 API 호출 없음 — 내부 승인 아니면 정상 한국어 단어라도 pending_review
      verdict = matched ? "accepted" : "pending_review";
    }

    // 통계 갱신 — version 기반 낙관적 동시성
    const currentVersion = Number(session.version || 1);

    const newAccepted = [...acceptedWords];
    const newRejected = safeParseJsonArray(session.rejected_words_json).map((x) => String(x));
    const newDuplicates = safeParseJsonArray(session.duplicate_words_json).map((x) => String(x));
    const newPendingRaw = pendingRaw.slice();
    const newAttempts = safeParseJsonArray(session.attempts_json);
    const newProcessed = [...processedIds];

    let acceptedCount = Number(session.accepted_count || 0);
    let rejectedCount = Number(session.rejected_count || 0);
    let duplicateCount = Number(session.duplicate_count || 0);
    let pendingCount = Number(session.pending_count || 0);
    let currentCombo = Number(session.current_combo || 0);
    let maxCombo = Number(session.max_combo || 0);
    let totalResponseMs = Number(session.total_response_time_ms || 0);
    let judgedInputCount = Number(session.judged_input_count || 0);

    totalResponseMs += responseTimeMs;
    judgedInputCount += 1;

    if (verdict === "accepted") {
      newAccepted.push(target);
      acceptedCount += 1;
      currentCombo += 1;
      if (currentCombo > maxCombo) maxCombo = currentCombo;
    } else if (verdict === "duplicate_word") {
      newDuplicates.push(target);
      duplicateCount += 1;
      currentCombo = 0;
    } else if (verdict === "rejected") {
      newRejected.push(target);
      rejectedCount += 1;
      currentCombo = 0;
    } else {
      // pending_review — rejected_count 미증가, current_combo 변화 없음
      newPendingRaw.push({ original_word: userWord, normalized_word: target });
      pendingCount += 1;
    }

    const totalInputCount = acceptedCount + rejectedCount + duplicateCount + pendingCount;

    newAttempts.push({
      submission_id: submissionId,
      original_word: userWord,
      normalized_word: target,
      verdict,
      response_time_ms: responseTimeMs,
      submitted_at: new Date().toISOString(),
    });
    newProcessed.push(submissionId);

    const updatePayload = {
      accepted_count: acceptedCount,
      rejected_count: rejectedCount,
      duplicate_count: duplicateCount,
      total_input_count: totalInputCount,
      current_combo: currentCombo,
      max_combo: maxCombo,
      total_response_time_ms: totalResponseMs,
      judged_input_count: judgedInputCount,
      accepted_words_json: stringifyJsonArray(newAccepted),
      rejected_words_json: stringifyJsonArray(newRejected),
      duplicate_words_json: stringifyJsonArray(newDuplicates),
      pending_words_json: JSON.stringify(newPendingRaw),
      pending_count: pendingCount,
      processed_submission_ids_json: stringifyJsonArray(newProcessed),
      attempts_json: stringifyJsonArray(newAttempts),
      version: currentVersion + 1,
    };

    // 업데이트 직전 최신 재조회 → version 충돌 감지
    const latest = await base44.asServiceRole.entities.WordRushSession.filter(
      { session_id: sessionId },
      "-created_date",
      1
    );
    if (latest && latest.length > 0 && Number(latest[0].version || 0) !== currentVersion) {
      return json({ ok: false, error: "word_rush_retry_required" }, 409);
    }

    await base44.asServiceRole.entities.WordRushSession.update(session.id, updatePayload);

    const after = await base44.asServiceRole.entities.WordRushSession.filter(
      { session_id: sessionId },
      "-created_date",
      1
    );
    if (after && after.length > 0 && Number(after[0].version || 0) !== currentVersion + 1) {
      return json({ ok: false, error: "word_rush_retry_required" }, 409);
    }

    return json({
      ok: true,
      verdict,
      accepted_count: acceptedCount,
      rejected_count: rejectedCount,
      duplicate_count: duplicateCount,
      pending_count: pendingCount,
      current_combo: currentCombo,
      max_combo: maxCombo,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}