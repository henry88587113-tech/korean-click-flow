// 광고 전환 퍼널용 클라이언트 이벤트 기록 (V1).
// ── 정책:
// (1) trackVisitorSession과 동일하게 비로그인 방문자(게스트)의 이벤트도 기록한다.
// (2) 클라이언트가 전달한 user_id는 저장하지 않는다 — visitor_key 기준으로만 집계한다.
// (3) 이벤트에는 클라이언트 최초 유입 UTM을 함께 저장해 캠페인별 퍼널에 사용한다.
// (4) 기존 VisitorSession/회원/학습 데이터는 전혀 변경하지 않는다.

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (data: unknown, status = 200) => Response.json(data, { status });
const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
// signup_complete는 클라이언트 발송 불가 — saveSignupAttribution이 회원당 최초 1회만 서버 생성
const VALID_EVENTS = new Set(["game_start", "game_complete", "signup_click", "signup_page_view", "signup_submit"]);
const VALID_DEVICES = new Set(["mobile", "tablet", "desktop"]);

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({} as any));

    const eventType = clean(body.event_type, 30);
    const visitorKey = clean(body.visitor_key, 100);
    if (!VALID_EVENTS.has(eventType)) return json({ ok: false, error: "invalid_event_type" }, 400);
    if (!visitorKey || !/^[a-zA-Z0-9_-]{16,100}$/.test(visitorKey))
      return json({ ok: false, error: "invalid_visitor_key" }, 400);

    const record = {
      visitor_key: visitorKey,
      event_type: eventType,
      utm_source: clean(body.utm_source, 100),
      utm_medium: clean(body.utm_medium, 100),
      utm_campaign: clean(body.utm_campaign, 100),
      utm_content: clean(body.utm_content, 100),
      page_path: clean(body.page_path, 200),
      device_type: VALID_DEVICES.has(body.device_type) ? String(body.device_type) : "unknown",
      game_type: clean(body.game_type, 60),
      created_at: new Date().toISOString(),
    };

    await base44.asServiceRole.entities.AttributionEvent.create(record);
    return json({ ok: true });
  } catch {
    // stack trace 노출 금지
    return json({ ok: false, error: "internal_error" }, 500);
  }
}