import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const VALID_LANGS = ["ko","en","my","ar","hi","vi","zh-CN","ja","th","id","fil"];
const VALID_SOURCES = ["faq_chatbot","support_center","other"];

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const b: any = await req.json().catch(() => ({}));
    let user: any = null; try { user = await base44.auth.me(); } catch { user = null; }
    const category = ["account","payment","game","learning","certificate","other"].includes(b.category) ? b.category : "other";
    let subject = clean(b.subject, 120);
    const message = clean(b.message, 3000);
    const email = clean(b.contact_email || user?.email, 160).toLowerCase();

    // 출처(source) 정규화
    let source = VALID_SOURCES.includes(b.source) ? b.source : "other";
    // 챗봇 자동 전환: subject prefix로 관리자 식별
    if (source === "faq_chatbot" && !subject.startsWith("[챗봇]")) {
      subject = clean("[챗봇] " + subject, 120);
    }

    if (subject.length < 2 || message.length < 5 || !emailOk(email)) return json({ ok: false, error: "validation_error" }, 400);

    const languageCode = VALID_LANGS.includes(b.language_code) ? b.language_code : "";
    const currentPath = clean(b.current_path, 200);
    const aiAnswer = clean(b.ai_answer, 4000);
    const aiConfidenceRaw = Number(b.ai_confidence);
    const aiConfidence = isNaN(aiConfidenceRaw) ? 0 : Math.max(0, Math.min(1, aiConfidenceRaw));
    const aiMatchedIds = Array.isArray(b.ai_matched_faq_ids) ? b.ai_matched_faq_ids.slice(0, 20).map((x:any)=>String(x).slice(0,100)) : [];
    const isChatbot = source === "faq_chatbot";

    const saved = await base44.asServiceRole.entities.SupportInquiry.create({
      category, subject, message, contact_email: email,
      requester_user_id: user?.id ? String(user.id) : "",
      requester_name: clean(user?.full_name || user?.email, 120),
      source,
      status: "pending", admin_answer: "", schema_version: 2,
      language_code: languageCode,
      current_path: currentPath,
      ai_answer: isChatbot ? aiAnswer : "",
      ai_confidence: isChatbot ? aiConfidence : 0,
      ai_matched_faq_ids_json: isChatbot && aiMatchedIds.length > 0 ? JSON.stringify(aiMatchedIds) : "",
      ai_resolved: false,
      ai_evaluated_at: isChatbot ? new Date().toISOString() : "",
      turned_to_admin_at: isChatbot ? new Date().toISOString() : "",
    });
    return json({ ok: true, id: saved?.id || null });
  } catch { return json({ ok: false, error: "internal_error" }, 500); }
}