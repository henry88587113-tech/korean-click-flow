import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const VALID_LANGS = ["ko","en","my","ar","hi","vi","zh-CN","ja","th","id","fil"];
const VALID_CATEGORIES = ["general","student_card","game","ranking","payment","pricing","review","tournament","battlelingo","account","bug","privacy"];
const VALID_STATUS = ["active","draft","archived"];
const FAQ_CSV_HEADERS = [
  "faq_group_id","language_code","category","subcategory","question",
  "keywords","synonyms","answer","action_label","action_path","priority","status","version","last_updated","admin_note",
];

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    let user: any;
    try { user = await base44.auth.me(); } catch { return json({ ok: false, error: "unauthenticated" }, 401); }
    if (user?.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    const b: any = await req.json().catch(() => ({}));
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length === 0) return json({ ok: false, error: "empty_rows" }, 400);

    // 서버 측 1차 검증
    const errors: any[] = [];
    const validRows: any[] = [];
    const seenGroupLang = new Map<string, number>();

    rows.forEach((raw: any, index: number) => {
      const rowNumber = Number(raw.__rowNumber) || index + 2;
      const faqGroupId = clean(raw.faq_group_id, 120);
      const languageCode = clean(raw.language_code, 12);
      const category = clean(raw.category, 30);
      const question = clean(raw.question, 500);
      const answer = clean(raw.answer, 4000);
      const status = VALID_STATUS.includes(raw.status) ? raw.status : "draft";
      const priorityNum = Number(raw.priority);
      const priority = (!isNaN(priorityNum) && priorityNum >= 1 && priorityNum <= 100) ? Math.round(priorityNum) : 100;
      const versionNum = Number(raw.version);
      const version = (!isNaN(versionNum) && versionNum >= 1) ? Math.round(versionNum) : 1;
      const lastUpdatedRaw = clean(raw.last_updated, 40);
      const lastUpdated = lastUpdatedRaw ? new Date(lastUpdatedRaw).toISOString() : "";
      const adminNote = clean(raw.admin_note, 1000);
      const keywords = clean(raw.keywords, 500);
      const synonyms = clean(raw.synonyms, 500);
      const subcategory = clean(raw.subcategory, 120);
      const actionLabel = clean(raw.action_label, 60);
      const actionPath = clean(raw.action_path, 200);

      if (!faqGroupId) { errors.push({ row: rowNumber, field: "faq_group_id", message: "faq_group_id 누락" }); return; }
      if (!languageCode || !VALID_LANGS.includes(languageCode)) { errors.push({ row: rowNumber, field: "language_code", message: "지원하지 않는 언어" }); return; }
      if (!category || !VALID_CATEGORIES.includes(category)) { errors.push({ row: rowNumber, field: "category", message: "잘못된 카테고리" }); return; }
      if (!question) { errors.push({ row: rowNumber, field: "question", message: "question 누락" }); return; }
      if (!answer) { errors.push({ row: rowNumber, field: "answer", message: "answer 누락" }); return; }
      if (raw.priority !== undefined && raw.priority !== "" && (isNaN(priorityNum) || priorityNum < 1 || priorityNum > 100)) {
        errors.push({ row: rowNumber, field: "priority", message: "priority는 1~100 사이여야 합니다." }); return;
      }
      const key = `${faqGroupId}|${languageCode}`;
      if (seenGroupLang.has(key)) { errors.push({ row: rowNumber, field: "faq_group_id", message: `CSV 내부 ${seenGroupLang.get(key)}행과 중복` }); return; }
      seenGroupLang.set(key, rowNumber);
      validRows.push({ faqGroupId, languageCode, category, subcategory, question, keywords, synonyms, answer, actionLabel, actionPath, status, priority, version, lastUpdated, adminNote, rowNumber });
    });

    if (errors.length > 0) {
      return json({ ok: false, error: "validation_failed", errors, imported: 0 }, 400);
    }

    // DB 중복 검사
    const allExisting = await base44.asServiceRole.entities.FaqKnowledge.list("-created_date", 1000);
    const existingKeys = new Set<string>();
    (Array.isArray(allExisting) ? allExisting : []).forEach((r: any) => {
      if (r.faq_group_id && r.language_code) existingKeys.add(`${r.faq_group_id}|${r.language_code}`);
    });

    const dbErrors: any[] = [];
    const toCreate: any[] = [];
    const now = new Date().toISOString();

    for (const row of validRows) {
      const key = `${row.faqGroupId}|${row.languageCode}`;
      if (existingKeys.has(key)) {
        dbErrors.push({ row: row.rowNumber, field: "faq_group_id", message: `DB에 이미 존재: ${row.faqGroupId} / ${row.languageCode}` });
      } else {
        existingKeys.add(key);
        toCreate.push({
          faq_group_id: row.faqGroupId, language_code: row.languageCode, category: row.category,
          subcategory: row.subcategory, question: row.question, keywords: row.keywords, synonyms: row.synonyms,
          answer: row.answer, action_label: row.actionLabel, action_path: row.actionPath,
          status: row.status, priority: row.priority, version: row.version,
          admin_note: row.adminNote, source_type: "csv",
          created_at: now, updated_at: row.lastUpdated || now,
          created_by: String(user.id), updated_by: String(user.id), schema_version: 1,
        });
      }
    }

    if (dbErrors.length > 0) {
      return json({ ok: false, error: "duplicate_in_db", errors: dbErrors, imported: 0 }, 409);
    }

    // 일괄 생성
    if (toCreate.length > 0) {
      await base44.asServiceRole.entities.FaqKnowledge.bulkCreate(toCreate);
    }

    return json({ ok: true, imported: toCreate.length, errors: [] });
  } catch {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}