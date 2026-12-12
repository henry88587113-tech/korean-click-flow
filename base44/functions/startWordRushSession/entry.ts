import { createClientFromRequest } from "npm:@base44/sdk";
import {
  WORD_RUSH_DURATION_SECONDS,
  WORD_RUSH_GRACE_SECONDS,
  WORD_RUSH_ALLOWED_THEMES,
  WORD_RUSH_ALLOWED_DIFFICULTIES,
  WORD_RUSH_ALLOWED_LANGUAGES,
  generateServerId,
} from "../../shared/wordRushUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function parsePublicPayload(raw: unknown): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(raw ?? "{}"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function hasActiveThemeWords(base44: any, difficulty: string, theme: string): Promise<boolean> {
  const activeBatches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
    { game_type: "word_rush", language: "korean", difficulty, status: "active" },
    "-activated_at",
    200,
    0,
    ["batch_code"]
  );
  const batchCodes = [...new Set((activeBatches || []).map((b: any) => String(b.batch_code || "")).filter(Boolean))];
  if (batchCodes.length === 0) return false;

  const pageSize = 500;
  for (const codeChunk of chunks(batchCodes, 25)) {
    for (let page = 0; page < 20; page += 1) {
      const candidates = await base44.asServiceRole.entities.QuestionBank.filter(
        {
          game_type: "word_rush",
          language: "korean",
          difficulty,
          status: "published",
          source_batch_code: { $in: codeChunk },
        },
        "-created_date",
        pageSize,
        page * pageSize,
        ["public_payload_json"]
      );

      for (const question of candidates || []) {
        const pubTheme = String(parsePublicPayload(question.public_payload_json).theme ?? "").trim();
        if (pubTheme === theme) return true;
      }
      if (!candidates || candidates.length < pageSize) break;
    }
  }
  return false;
}

/**
 * 단어 폭주 세션 시작.
 * 같은 사용자+client_start_id는 기존 세션을 반환하며 정답 목록은 클라이언트에 보내지 않는다.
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

    const clientStartId = String(body.client_start_id ?? "").trim();
    const theme = String(body.theme ?? "").trim();
    const difficulty = String(body.difficulty ?? "beginner").trim();
    const language = String(body.language ?? "korean").trim();

    if (!clientStartId) return json({ ok: false, error: "missing_client_start_id" }, 400);
    if (!WORD_RUSH_ALLOWED_LANGUAGES.has(language)) return json({ ok: false, error: "invalid_language" }, 400);
    if (!WORD_RUSH_ALLOWED_THEMES.includes(theme)) return json({ ok: false, error: "invalid_theme" }, 400);
    if (!WORD_RUSH_ALLOWED_DIFFICULTIES.has(difficulty)) return json({ ok: false, error: "invalid_difficulty" }, 400);

    // 재시도는 배치 재검사보다 먼저 기존 세션을 반환한다.
    const existing = await base44.asServiceRole.entities.WordRushSession.filter(
      { owner_user_id: user.id, client_start_id: clientStartId },
      "-created_date",
      5
    );
    if (existing?.length) {
      const session = existing[0];
      return json({
        ok: true,
        session_id: session.session_id,
        theme: session.theme,
        difficulty: session.difficulty,
        language: session.language,
        duration_seconds: session.duration_seconds,
        grace_seconds: session.grace_seconds,
        started_at: session.started_at,
        expires_at: session.expires_at,
      });
    }

    const hasWords = await hasActiveThemeWords(base44, difficulty, theme);
    if (!hasWords) {
      const anyActive = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
        { game_type: "word_rush", language: "korean", difficulty, status: "active" },
        "-activated_at",
        1
      );
      return json(
        { ok: false, error: anyActive?.length ? "no_theme_words" : "no_active_batch" },
        409
      );
    }

    const startedAt = new Date();
    const startedAtIso = startedAt.toISOString();
    const expiresAtIso = new Date(
      startedAt.getTime() + (WORD_RUSH_DURATION_SECONDS + WORD_RUSH_GRACE_SECONDS) * 1000
    ).toISOString();
    const sessionId = generateServerId("wrs");

    await base44.asServiceRole.entities.WordRushSession.create({
      session_id: sessionId,
      client_start_id: clientStartId,
      owner_user_id: user.id,
      language: "korean",
      difficulty,
      theme,
      status: "active",
      duration_seconds: WORD_RUSH_DURATION_SECONDS,
      grace_seconds: WORD_RUSH_GRACE_SECONDS,
      started_at: startedAtIso,
      expires_at: expiresAtIso,
      accepted_count: 0,
      rejected_count: 0,
      duplicate_count: 0,
      total_input_count: 0,
      current_combo: 0,
      max_combo: 0,
      total_response_time_ms: 0,
      judged_input_count: 0,
      accepted_words_json: "[]",
      rejected_words_json: "[]",
      duplicate_words_json: "[]",
      pending_words_json: "[]",
      pending_count: 0,
      dictionary_confirmed_words_json: "[]",
      dictionary_confirmed_count: 0,
      dictionary_not_found_words_json: "[]",
      dictionary_not_found_count: 0,
      dictionary_checked: false,
      processed_submission_ids_json: "[]",
      attempts_json: "[]",
      version: 1,
    });

    return json({
      ok: true,
      session_id: sessionId,
      theme,
      difficulty,
      language: "korean",
      duration_seconds: WORD_RUSH_DURATION_SECONDS,
      grace_seconds: WORD_RUSH_GRACE_SECONDS,
      started_at: startedAtIso,
      expires_at: expiresAtIso,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}
