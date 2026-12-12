// 말문클릭 SENTENCE CHAIN AI — 파일럿 시나리오 공개 DTO 발급. v1 (파일럿).
// =============================================================================
// - difficulty(intermediate | advanced) 필터링하여 해당 난이도 전체 시나리오 반환.
// - 클라이언트는 이 결과(공개 DTO)만 사용. reference_flow / scene_goal 미노출.
// - PILOT 비활성화 시 403.
// - DB 미사용(데이터는 shared 모듈에 단일 소스).
// =============================================================================

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  isSentenceChainPilotEnabled,
  getScenariosByDifficulty,
  toPublicScenarioDTO,
} from "../../shared/sentenceChainPilotData.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    if (!isSentenceChainPilotEnabled()) return json({ ok: false, error: "pilot_disabled" }, 403);

    const base44 = createClientFromRequest(req);
    try {
      const me = await base44.auth.me();
      if (!me || !me.id) return json({ ok: false, error: "unauthenticated" }, 401);
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }

    let body: any = {};
    try { body = await req.json(); } catch { /* body optional */ }
    const difficulty = String(body?.difficulty || "").trim().toLowerCase();
    if (difficulty !== "intermediate" && difficulty !== "advanced") {
      return json({ ok: false, error: "invalid_difficulty" }, 400);
    }

    const scenarios = getScenariosByDifficulty(difficulty);
    if (!scenarios.length) return json({ ok: false, error: "no_scenarios" }, 503);

    // 매 시작마다 순서를 섞어 다양한 시나리오 노출(파일럿 10개 풀).
    const shuffled = [...scenarios];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const r = new Uint32Array(1);
      crypto.getRandomValues(r);
      const j = r[0] % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    return json({
      ok: true,
      enabled: true,
      difficulty,
      total: shuffled.length,
      scenarios: shuffled.map(toPublicScenarioDTO),
    });
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}