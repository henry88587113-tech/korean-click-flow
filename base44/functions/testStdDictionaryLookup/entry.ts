import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";
import { lookupExactWord } from "../../shared/stdDictionaryClient.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 표준국어대사전 정확 일치 검색(관리자 테스트용 엔드포인트).
 * 공유 stdDictionaryClient.lookupExactWord 를 사용한다. 키·원본 전체 응답은 미노출.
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
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_payload" }, 400);
    }

    const query = String(body?.query ?? "").trim();
    if (!query) return json({ ok: false, error: "stdict_invalid_query" }, 400);

    const result = await lookupExactWord(query);

    if (result.status === "error") {
      const status =
        result.error === "stdict_timeout" ? 504
        : result.error === "stdict_api_key_missing" ? 500
        : result.error === "stdict_invalid_query" ? 400
        : 502;
      return json({ ok: false, error: result.error }, status);
    }

    if (result.status === "not_found") {
      return json({
        ok: true,
        query,
        found: false,
        exact_match_count: 0,
        sense_count: 0,
        ambiguous: false,
        matches: [],
      });
    }

    return json({
      ok: true,
      query,
      found: true,
      exact_match_count: result.exact_match_count,
      sense_count: result.sense_count,
      ambiguous: result.ambiguous,
      matches: result.matches,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}