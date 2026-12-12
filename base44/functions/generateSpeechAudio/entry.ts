// 공용 TTS 오디오 생성 — 브라우저 speechSynthesis fallback용 서버 TTS.
// =============================================================================
// - 프론트엔드에서 직접 API key를 다루지 않고 Base44 backend function 경유.
// - Core.GenerateSpeech 내장 integration을 사용(별도 secret 불필요).
// - 같은 텍스트 반복 재생 시 프론트가 url을 캐시하므로 매번 새 음성을 만들지 않는다.
// - 인증 사용자만 호출 가능(게스트 남용 방지).
// =============================================================================

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    try {
      const me = await base44.auth.me();
      if (!me || !me.id) return json({ ok: false, error: "unauthenticated" }, 401);
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    const text = String(body?.text || "").trim().slice(0, 5000);
    if (!text) return json({ ok: false, error: "missing_text" }, 400);

    const languageCode = String(body?.language_code || "").trim().slice(0, 8) || undefined;
    const voice = String(body?.voice || "").trim().slice(0, 16) || undefined;

    try {
      const res: any = await base44.integrations.Core.GenerateSpeech({
        text,
        ...(languageCode ? { language_code: languageCode } : {}),
        ...(voice ? { voice } : {}),
      });
      const url = res?.url;
      if (!url) return json({ ok: false, error: "tts_no_url" }, 502);
      return json({ ok: true, url });
    } catch (error) {
      return json(
        { ok: false, error: "tts_failed", message: error instanceof Error ? error.message : "unknown" },
        502,
      );
    }
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500,
    );
  }
}