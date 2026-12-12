import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const VALID_LANGS = ["ko","en","my","ar","hi","vi","zh-CN","ja","th","id","fil"];
const VALID_CATEGORIES = ["general","student_card","game","ranking","payment","pricing","review","tournament","battlelingo","account","bug","privacy"];
const VALID_STATUS = ["active","draft","archived"];
const VALID_SOURCES = ["manual","csv","admin_promoted"];

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    let user: any = null;
    try { user = await base44.auth.me(); } catch { user = null; }
    const b: any = await req.json().catch(() => ({}));
    const action = b.action || "search";

    // 공개 검색: active 상태만
    if (action === "search") {
      const lang = clean(b.language_code, 12);
      const keyword = clean(b.keyword, 200).toLowerCase();
      const category = clean(b.category, 30);
      let rows = await base44.asServiceRole.entities.FaqKnowledge.filter({ status: "active" });
      let items = Array.isArray(rows) ? rows : [];
      if (lang) items = items.filter((r: any) => r.language_code === lang);
      if (category) items = items.filter((r: any) => r.category === category);
      if (keyword) {
        items = items.filter((r: any) => {
          const hay = [r.question, r.answer, r.keywords, r.synonyms, r.subcategory]
            .filter(Boolean).join(" ").toLowerCase();
          return hay.includes(keyword);
        });
      }
      items.sort((a: any, b: any) => (b.priority || 100) - (a.priority || 100));
      const limit = Math.min(Number(b.limit) || 10, 20);
      return json({ ok: true, items: items.slice(0, limit).map((r: any) => ({
        id: r.id, faq_group_id: r.faq_group_id, language_code: r.language_code,
        category: r.category, subcategory: r.subcategory, question: r.question,
        answer: r.answer, action_label: r.action_label, action_path: r.action_path,
        keywords: r.keywords, priority: r.priority,
      })) });
    }

    // 관리자 전용
    if (user?.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    if (action === "list") {
      const rows = await base44.asServiceRole.entities.FaqKnowledge.list("-updated_date", 500);
      return json({ ok: true, items: Array.isArray(rows) ? rows : [] });
    }

    if (action === "create") {
      const faqGroupId = clean(b.faq_group_id, 120);
      const languageCode = clean(b.language_code, 12);
      const category = clean(b.category, 30);
      const question = clean(b.question, 500);
      const answer = clean(b.answer, 4000);
      const status = VALID_STATUS.includes(b.status) ? b.status : "draft";
      if (!faqGroupId || !languageCode || !category || !question || !answer)
        return json({ ok: false, error: "validation_error" }, 400);
      if (!VALID_LANGS.includes(languageCode))
        return json({ ok: false, error: "invalid_language" }, 400);
      if (!VALID_CATEGORIES.includes(category))
        return json({ ok: false, error: "invalid_category" }, 400);
      // 중복 검사
      const existing = await base44.asServiceRole.entities.FaqKnowledge.filter({ faq_group_id: faqGroupId, language_code: languageCode });
      if (Array.isArray(existing) && existing.length > 0)
        return json({ ok: false, error: "duplicate_faq_group_language" }, 409);
      const now = new Date().toISOString();
      const created = await base44.asServiceRole.entities.FaqKnowledge.create({
        faq_group_id: faqGroupId, language_code: languageCode, category,
        subcategory: clean(b.subcategory, 120), question,
        keywords: clean(b.keywords, 500), synonyms: clean(b.synonyms, 500),
        answer, action_label: clean(b.action_label, 60),
        action_path: clean(b.action_path, 200), status,
        priority: Number(b.priority) || 100, version: Number(b.version) || 1,
        admin_note: clean(b.admin_note, 1000), source_type: "manual",
        created_at: now, updated_at: now,
        created_by: String(user.id), updated_by: String(user.id), schema_version: 1,
      });
      return json({ ok: true, id: created?.id || null });
    }

    if (action === "update") {
      const id = clean(b.id, 100);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      const update: any = { updated_at: new Date().toISOString(), updated_by: String(user.id) };
      if (b.question !== undefined) update.question = clean(b.question, 500);
      if (b.answer !== undefined) update.answer = clean(b.answer, 4000);
      if (b.keywords !== undefined) update.keywords = clean(b.keywords, 500);
      if (b.synonyms !== undefined) update.synonyms = clean(b.synonyms, 500);
      if (b.subcategory !== undefined) update.subcategory = clean(b.subcategory, 120);
      if (b.category !== undefined && VALID_CATEGORIES.includes(b.category)) update.category = b.category;
      if (b.status !== undefined && VALID_STATUS.includes(b.status)) update.status = b.status;
      if (b.priority !== undefined) update.priority = Number(b.priority) || 100;
      if (b.action_label !== undefined) update.action_label = clean(b.action_label, 60);
      if (b.action_path !== undefined) update.action_path = clean(b.action_path, 200);
      if (b.version !== undefined) update.version = Number(b.version) || 1;
      if (b.admin_note !== undefined) update.admin_note = clean(b.admin_note, 1000);
      await base44.asServiceRole.entities.FaqKnowledge.update(id, update);
      return json({ ok: true });
    }

    if (action === "archive") {
      const id = clean(b.id, 100);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      await base44.asServiceRole.entities.FaqKnowledge.update(id, {
        status: "archived", updated_at: new Date().toISOString(), updated_by: String(user.id),
      });
      return json({ ok: true });
    }

    if (action === "promote_from_inquiry") {
      // AI 미해결 문의를 FAQ draft로 승격
      const inquiryId = clean(b.inquiry_id, 100);
      const faqGroupId = clean(b.faq_group_id, 120);
      const languageCode = clean(b.language_code, 12) || "ko";
      const category = clean(b.category, 30) || "general";
      const question = clean(b.question, 500);
      const answer = clean(b.answer, 4000);
      if (!inquiryId || !faqGroupId || !question || !answer)
        return json({ ok: false, error: "validation_error" }, 400);
      if (!VALID_LANGS.includes(languageCode))
        return json({ ok: false, error: "invalid_language" }, 400);
      const existing = await base44.asServiceRole.entities.FaqKnowledge.filter({ faq_group_id: faqGroupId, language_code: languageCode });
      if (Array.isArray(existing) && existing.length > 0)
        return json({ ok: false, error: "duplicate_faq_group_language" }, 409);
      const now = new Date().toISOString();
      const created = await base44.asServiceRole.entities.FaqKnowledge.create({
        faq_group_id: faqGroupId, language_code: languageCode, category,
        question, answer, status: "draft", priority: 100,
        source_type: "admin_promoted", source_inquiry_id: inquiryId,
        created_at: now, updated_at: now,
        created_by: String(user.id), updated_by: String(user.id), schema_version: 1,
      });
      // 문의에 승격 FAQ ID 기록
      await base44.asServiceRole.entities.SupportInquiry.update(inquiryId, { promoted_to_faq_id: created?.id || "" });
      return json({ ok: true, id: created?.id || null });
    }

    return json({ ok: false, error: "invalid_action" }, 400);
  } catch {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}