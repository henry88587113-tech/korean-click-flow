import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { normalizeBugStatus } from "../../shared/bugStatusUtils.ts";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

const VALID_CATEGORIES = [
  "game", "score", "login", "payment", "student_card",
  "ranking", "chatbot", "page_display", "translation", "other",
  "screen", "account", "tournament",
];
const VALID_SEVERITY = ["low", "medium", "high", "critical"];
const VALID_SOURCES = ["support_center", "chatbot", "other"];

function detectDevice(userAgent: string) {
  const ua = String(userAgent || "").toLowerCase();
  let deviceType = "unknown";
  if (/mobile|iphone|ipod|android.*mobile|windows phone/i.test(ua)) deviceType = "mobile";
  else if (/ipad|tablet|android(?!.*mobile)/i.test(ua)) deviceType = "tablet";
  else if (/windows|macintosh|mac os x|linux/i.test(ua)) deviceType = "desktop";
  let browser = "Other";
  if (/edg/i.test(ua)) browser = "Edge";
  else if (/opr|opera/i.test(ua)) browser = "Opera";
  else if (/chrome|crios/i.test(ua)) browser = "Chrome";
  else if (/safari/i.test(ua)) browser = "Safari";
  else if (/firefox|fxios/i.test(ua)) browser = "Firefox";
  let os = "Other";
  if (/windows/i.test(ua)) os = "Windows";
  else if (/mac os x|macintosh/i.test(ua)) os = "macOS";
  else if (/android/i.test(ua)) os = "Android";
  else if (/iphone|ipad|ipod|ios/i.test(ua)) os = "iOS";
  else if (/linux/i.test(ua)) os = "Linux";
  return { deviceType, browser, os };
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    let user: any = null;
    try { user = await base44.auth.me(); } catch { user = null; }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    const b: any = await req.json().catch(() => ({}));
    const title = clean(b.title, 120);
    const description = clean(b.description, 3000);
    if (!title || title.length < 2) return json({ ok: false, error: "validation_error" }, 400);
    if (!description || description.length < 5) return json({ ok: false, error: "validation_error" }, 400);

    const category = VALID_CATEGORIES.includes(b.category) ? b.category : "other";
    const severity = VALID_SEVERITY.includes(b.severity) ? b.severity : "medium";
    const reproductionSteps = clean(b.reproduction_steps, 2000);
    const languageCode = clean(b.language_code, 12);
    const currentPath = clean(b.current_path, 200);
    const gameType = clean(b.game_type, 40);
    const difficulty = clean(b.difficulty, 30);
    const sessionMode = clean(b.session_mode, 20);
    const recentLearningSessionId = clean(b.recent_learning_session_id, 100);
    const source = VALID_SOURCES.includes(b.source) ? b.source : "support_center";

    // 이미지 URL 최대 3장 (http/https 만 허용)
    let imageUrls: string[] = [];
    if (Array.isArray(b.image_urls)) {
      imageUrls = b.image_urls
        .map((u: any) => clean(u, 500))
        .filter((u: string) => u.startsWith("http://") || u.startsWith("https://"))
        .slice(0, 3);
    }
    // 이미지 메타(원본 파일명/크기/mime) — url 매칭되는 것만
    let imageMeta: any[] = [];
    if (Array.isArray(b.image_meta)) {
      imageMeta = b.image_meta
        .map((m: any) => ({
          url: clean(m?.url, 500),
          filename: clean(m?.filename, 200),
          size: Number.isFinite(Number(m?.size)) ? Number(m.size) : 0,
          mime: clean(m?.mime, 100),
        }))
        .filter((m: any) => imageUrls.includes(m.url))
        .slice(0, 3);
    }

    const userAgent = req.headers.get("user-agent") || "";
    const { deviceType, browser, os } = detectDevice(userAgent);
    const appVersion = clean(req.headers.get("x-app-version") || req.headers.get("x-build-version") || b.app_version, 40);

    // 서버 고정: owner_user_id, owner_email, status, user_agent — 클라이언트 값 무시
    const created = await base44.asServiceRole.entities.BugReport.create({
      owner_user_id: String(user.id),
      owner_email: String(user.email || ""),
      language_code: languageCode,
      category, title, description,
      reproduction_steps: reproductionSteps, severity,
      image_urls_json: JSON.stringify(imageUrls),
      image_meta_json: imageMeta.length > 0 ? JSON.stringify(imageMeta) : "",
      current_path: currentPath, game_type: gameType, difficulty, session_mode: sessionMode,
      browser_name: browser, operating_system: os, device_type: deviceType,
      user_agent: userAgent.slice(0, 500),
      app_version: appVersion,
      source,
      recent_learning_session_id: recentLearningSessionId,
      status: "pending",
      admin_reply: "", admin_note: "",
      schema_version: 2,
    });
    return json({ ok: true, id: created?.id || null });
  } catch (err: any) {
    // 관리자 로그: 실제 오류(필드명 포함 Entity validation error 등) 기록
    const detail = err?.message || String(err) || "unknown";
    const field = err?.data?.field || err?.field || (typeof err?.data === "object" ? Object.keys(err.data).join(",") : "");
    console.error("[submitBugReport] failed:", { detail, field, stack: err?.stack?.split("\n").slice(0, 3).join(" | ") });
    return json({ ok: false, error: "internal_error" }, 500);
  }
}