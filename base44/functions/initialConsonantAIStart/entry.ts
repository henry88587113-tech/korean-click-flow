// 초성 AI 게임 — 파일럿 문제 공개 DTO 발급(정답 미포함). v2.
// - difficulty(BEGINNER | ADVANCED_COMBINED) 필터링하여 10문제 반환.
// - 클라이언트는 이 결과(question_code, initial_consonants, category, difficulty)만 사용.
// - 정답/사실 정보는 서버 shared 모듈에만 존재.
// - INITIAL_CONSONANT_AI_PILOT_ENABLED = false 이면 403.

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { DIFFICULTY_LEVELS, INITIAL_CONSONANT_AI_PILOT_ENABLED } from "../../shared/initialConsonantAI/pilotConfig.ts";
import {
  getActiveWordsByLevel,
  buildSessionQuestions,
  type CsvDifficulty,
} from "../../shared/initialConsonantAI/csvDictionary.ts";

const QUESTION_COUNT = 10;

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    if (!INITIAL_CONSONANT_AI_PILOT_ENABLED) return json({ ok: false, error: "pilot_disabled" }, 403);

    const base44 = createClientFromRequest(req);
    try {
      const me = await base44.auth.me();
      if (!me || !me.id) return json({ ok: false, error: "unauthenticated" }, 401);
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }

    let body: any = {};
    try { body = await req.json(); } catch { /* body optional */ }
    const difficulty = String(body?.difficulty || "").trim();

    if (difficulty && !(DIFFICULTY_LEVELS as readonly string[]).includes(difficulty)) {
      return json({ ok: false, error: "invalid_difficulty" }, 400);
    }

    const level = (difficulty || "BEGINNER") as CsvDifficulty;
    const rows = await getActiveWordsByLevel(base44.asServiceRole, level);
    if (!rows.length) return json({ ok: false, error: "no_active_words" }, 503);
    const questions = buildSessionQuestions(rows, QUESTION_COUNT);
    return json({
      ok: true,
      enabled: true,
      difficulty: level,
      total: questions.length,
      questions,
    });
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}