// 회원가입 전환 Attribution 저장 (V1).
// ── 정책:
// (1) 회원 1명당 1레코드 — 중복 생성 금지.
// (2) 신규 가입 계정(생성 후 15분 이내)에만 저장 — 기존 회원의 로그인에는 기록하지 않는다.
// (3) 최초 유입 정보(UTM/랜딩페이지/최초방문시각)는 클라이언트 localStorage 최초 캡처 값을 사용한다.
// (4) 기존 회원(User)/방문자(VisitorSession)/학습 데이터는 전혀 변경하지 않는다.
// (5) UTM 값은 저장 전 정규화(cleaning)하며, signup_source는 서버에서 정규화해 저장한다.

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (data: unknown, status = 200) => Response.json(data, { status });
const clean = (v: unknown, max = 200) => String(v ?? "").trim().slice(0, max);
const NEW_SIGNUP_WINDOW_MS = 15 * 60 * 1000;
const VALID_DEVICES = new Set(["mobile", "tablet", "desktop"]);

// UTM source 정규화 — 관리자 분석용 표준 소스 코드로 변환
function normalizeSignupSource(utmSource: string): string {
  const s = String(utmSource || "").toLowerCase().trim();
  if (!s) return "direct";
  if (s === "meta" || s === "fb" || s === "ig" || s.includes("facebook") || s.includes("instagram") || s.includes("meta.")) return "meta";
  if (s.includes("google")) return "google";
  if (s.includes("naver")) return "naver";
  if (s.includes("tiktok")) return "tiktok";
  if (s.includes("youtube") || s === "yt") return "youtube";
  return "other_ads";
}

function deviceFromUA(ua: string): string {
  if (/iPhone|iPad|iPod|Android.*Mobile|Mobile/i.test(ua)) return "mobile";
  if (/Tablet|iPad/i.test(ua)) return "tablet";
  return "desktop";
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ ok: false, error: "unauthorized" }, 401);

    const userId = String(user.id || "");
    if (!userId) return json({ ok: false, error: "no_user_id" }, 400);

    // 신규 가입 계정 확인 — 생성 후 15분 이내만 저장(기존 회원 로그인 제외)
    const createdMs = new Date(user.created_date || "").getTime();
    if (!Number.isFinite(createdMs) || Date.now() - createdMs > NEW_SIGNUP_WINDOW_MS) {
      return json({ ok: true, skipped: "not_new_signup" });
    }

    // 중복 저장 방지 — 회원 1명당 1레코드
    const existing = await base44.asServiceRole.entities.UserSignupAttribution.filter(
      { owner_user_id: userId }, "-created_date", 1, 0,
    );
    if (Array.isArray(existing) && existing.length > 0) {
      return json({ ok: true, skipped: "already_saved" });
    }

    const body = await req.json().catch(() => ({} as any));
    const visitorKey = clean(body.visitor_key, 100);
    const device =
      VALID_DEVICES.has(body.signup_device) ? String(body.signup_device) : deviceFromUA(req.headers.get("user-agent") || "");

    const firstUtmSource = clean(body.first_utm_source, 100);
    const firstUtmCampaign = clean(body.first_utm_campaign, 100);
    const now = new Date().toISOString();

    const record = {
      owner_user_id: userId,
      user_email: clean(user.email || "", 200),
      user_name: clean(user.full_name || "", 120),
      visitor_key: visitorKey,
      first_utm_source: firstUtmSource,
      first_utm_medium: clean(body.first_utm_medium, 100),
      first_utm_campaign: firstUtmCampaign,
      first_utm_content: clean(body.first_utm_content, 100),
      first_landing_page: clean(body.first_landing_page, 200),
      first_visit_at: clean(body.first_visit_at, 40),
      signup_at: now,
      signup_source: normalizeSignupSource(firstUtmSource),
      signup_campaign: firstUtmCampaign,
      signup_device: device,
      game_played_before_signup: body.game_played_before_signup === true,
      first_game_type: clean(body.first_game_type, 60),
      created_at: now,
    };

    await base44.asServiceRole.entities.UserSignupAttribution.create(record);

    // 회원가입 완료 이벤트 1건 기록 — 회원 1명당 최초 1회만 생성된다.
    // (본 함수의 'not_new_signup'/'already_saved' 가드가 이미 통과된 시점이므로
    //  중복 가입 완료 이벤트가 발생할 수 없다. 클라이언트가 직접 이 이벤트를
    //  발송하는 경로는 trackAttributionEvent에서 차단된다.)
    if (visitorKey) {
      await base44.asServiceRole.entities.AttributionEvent.create({
        visitor_key: visitorKey,
        event_type: "signup_complete",
        utm_source: firstUtmSource,
        utm_medium: clean(body.first_utm_medium, 100),
        utm_campaign: firstUtmCampaign,
        utm_content: clean(body.first_utm_content, 100),
        page_path: clean(body.first_landing_page, 200),
        device_type: device,
        game_type: "",
        created_at: now,
      });
    }
    return json({ ok: true, saved: true });
  } catch {
    // stack trace 노출 금지
    return json({ ok: false, error: "internal_error" }, 500);
  }
}