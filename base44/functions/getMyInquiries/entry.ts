import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/**
 * 학생 본인 문의 조회 및 읽음 처리 함수.
 * - list: 본인(requester_user_id === user.id) 문의만 반환. admin_note/answered_by_name 등 내부 정보 미포함.
 * - mark_viewed: 문의 student_last_viewed_at 갱신(본인 문의만).
 * - mark_answer_read: 관리자 답변 읽음 처리. answer_read_at + student_last_viewed_at 갱신 +
 *   연결된 답변 완료 알림(source_type=support_inquiry, source_id=inquiry_id)을 본인 NotificationRead로 읽음 처리.
 *   보안: 문의 소유자만 가능, 다른 학생 문의 접근 차단.
 */
export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    let user: any = null;
    try { user = await base44.auth.me(); } catch { return json({ ok: false, error: "unauthenticated" }, 401); }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    const b: any = await req.json().catch(() => ({}));

    if ((b.action || "list") === "list") {
      const rows = await base44.asServiceRole.entities.SupportInquiry.list("-created_date", 200);
      const all = Array.isArray(rows) ? rows : [];
      const mine = all.filter((x: any) => x.requester_user_id === String(user.id));
      return json({
        ok: true,
        inquiries: mine.map((x: any) => mapInquiryDto(x)),
      });
    }

    if (b.action === "mark_answer_read") {
      const id = clean(b.id, 100);
      if (!id) return json({ ok:false,error:"validation_error" },400);
      const found = await base44.asServiceRole.entities.SupportInquiry.filter(
        { id }, "-created_date", 1, 0,
        ["id","requester_user_id","admin_answer","answer_read_at"]
      );
      const inq = Array.isArray(found) && found.length > 0 ? (found[0] as any) : null;
      if (!inq) return json({ ok:false,error:"not_found" },404);
      if (String(inq.requester_user_id) !== String(user.id)) return json({ ok:false,error:"forbidden" },403);

      const now = new Date().toISOString();
      const updateData: any = { student_last_viewed_at: now };
      if (inq.admin_answer && !inq.answer_read_at) updateData.answer_read_at = now;
      await base44.asServiceRole.entities.SupportInquiry.update(id, updateData);

      // 연결된 답변 완료 알림 읽음 처리(본인 NotificationRead)
      try {
        const notifs = await base44.asServiceRole.entities.Notification.filter(
          { source_type: "support_inquiry", source_id: id, status: "sent" },
          "-created_date", 1, 0,
          ["id"]
        );
        const n = Array.isArray(notifs) && notifs.length > 0 ? (notifs[0] as any) : null;
        if (n) {
          const existingRead = await base44.entities.NotificationRead.filter(
            { notification_id: String(n.id) }, "-created_date", 1, 0
          );
          if (!Array.isArray(existingRead) || existingRead.length === 0) {
            await base44.entities.NotificationRead.create({
              notification_id: String(n.id),
              read_at: now,
            });
          }
        }
      } catch {
        // 알림 읽음 처리 실패해도 문의 읽음은 성공
      }
      return json({ ok:true });
    }

    if (b.action === "mark_viewed") {
      const id = clean(b.id, 100);
      if (!id) return json({ ok:false,error:"validation_error" },400);
      const found = await base44.asServiceRole.entities.SupportInquiry.filter(
        { id }, "-created_date", 1, 0,
        ["id","requester_user_id"]
      );
      const inq = Array.isArray(found) && found.length > 0 ? (found[0] as any) : null;
      if (!inq) return json({ ok:false,error:"not_found" },404);
      if (String(inq.requester_user_id) !== String(user.id)) return json({ ok:false,error:"forbidden" },403);
      await base44.asServiceRole.entities.SupportInquiry.update(id, { student_last_viewed_at: new Date().toISOString() });
      return json({ ok:true });
    }

    if (b.action === "get") {
      const id = clean(b.id, 100);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      const found = await base44.asServiceRole.entities.SupportInquiry.filter(
        { id }, "-created_date", 1, 0,
        ["id", "requester_user_id", "category", "subject", "message", "status", "source", "language_code", "admin_answer", "admin_answer_translated", "answered_at", "answer_read_at", "updated_date", "created_date"]
      );
      const inq = Array.isArray(found) && found.length > 0 ? (found[0] as any) : null;
      if (!inq) return json({ ok: false, error: "not_found" }, 404);
      if (String(inq.requester_user_id) !== String(user.id)) return json({ ok: false, error: "forbidden" }, 403);
      return json({ ok: true, inquiry: mapInquiryDto(inq) });
    }

    return json({ ok: false, error: "invalid_action" }, 400);
  } catch { return json({ ok: false, error: "internal_error" }, 500); }
}

function mapInquiryDto(x: any) {
  const sourceRaw = x.source || "";
  let source = sourceRaw;
  if (!source) {
    // 기존 데이터 호환: source 미저장 시 subject prefix로 추론
    source = String(x.subject || "").startsWith("[챗봇]") ? "faq_chatbot" : "other";
  }
  return {
    id: x.id,
    category: x.category,
    subject: x.subject,
    message: x.message,
    status: x.status,
    source,
    language_code: x.language_code || "",
    contact_email: x.contact_email || "",
    current_path: x.current_path || "",
    admin_answer: x.admin_answer || "",
    admin_answer_translated: x.admin_answer_translated || "",
    answered_at: x.answered_at || "",
    answer_read_at: x.answer_read_at || "",
    student_last_viewed_at: x.student_last_viewed_at || "",
    ai_answer: x.ai_answer || "",
    ai_confidence: x.ai_confidence ?? null,
    ai_matched_faq_ids_json: x.ai_matched_faq_ids_json || "",
    ai_resolved: x.ai_resolved,
    turned_to_admin_at: x.turned_to_admin_at || "",
    korean_translation: x.korean_translation || "",
    created_date: x.created_date,
    updated_date: x.updated_date,
  };
}