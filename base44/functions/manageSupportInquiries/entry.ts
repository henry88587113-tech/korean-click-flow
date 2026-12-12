import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const VALID_INQ_STATUS = ["pending", "in_progress", "answered", "closed"];
const ADMIN_ANSWER_MAX = 3000;

/**
 * 관리자 문의 관리 함수.
 * - list: 전체 문의 목록(관리자 전용)
 * - answer: 답변 저장(status=answered, admin_answer, translated_answer, answered_at, answered_by_*)
 *   + 문의 소유자에게 답변 완료 알림 1건 생성(중복 방지: source_type=support_inquiry + source_id=inquiry_id)
 *   V1 정책: 이미 답변 알림이 있으면 수정 시 중복 알림 생성 안 함.
 * - close: 종료 처리(status=closed)
 */
export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    let user: any;
    try { user = await base44.auth.me(); } catch { return json({ ok:false,error:"unauthenticated"},401); }
    if (user?.role !== "admin") return json({ ok:false,error:"forbidden"},403);
    const b: any = await req.json().catch(() => ({}));

    if ((b.action || "list") === "list") {
      const rows = await base44.asServiceRole.entities.SupportInquiry.list("-created_date", 300);
      return json({ ok:true, inquiries: Array.isArray(rows) ? rows : [] });
    }

    if (b.action === "answer") {
      const id = clean(b.id, 100);
      const answer = clean(b.answer, ADMIN_ANSWER_MAX);
      const translated = clean(b.answer_translated, ADMIN_ANSWER_MAX);
      if (!id) return json({ ok:false,error:"validation_error" },400);
      if (answer.length < 2) return json({ ok:false,error:"answer_empty" },400);

      // 기존 문의 조회(소유자 식별용)
      const found = await base44.asServiceRole.entities.SupportInquiry.filter(
        { id }, "-created_date", 1, 0,
        ["id", "requester_user_id", "subject", "category", "status", "admin_answer"]
      );
      const inq = Array.isArray(found) && found.length > 0 ? (found[0] as any) : null;
      if (!inq) return json({ ok:false,error:"not_found" },404);

      const now = new Date().toISOString();
      const adminName = clean(user.full_name || user.email, 120);

      const updateData: any = {
        status: "answered",
        admin_answer: answer,
        answered_at: now,
        answered_by: String(user.email || user.id),
        answered_by_user_id: String(user.id),
        answered_by_name: adminName,
      };
      if (translated) updateData.admin_answer_translated = translated;

      await base44.asServiceRole.entities.SupportInquiry.update(id, updateData);

      // 답변 완료 알림 생성 (중복 방지)
      // 동일 source_type=support_inquiry + source_id=inquiry_id 알림이 이미 있으면 생성 안 함 (V1 수정 시 중복 금지)
      const ownerUserId = inq.requester_user_id ? String(inq.requester_user_id) : "";
      if (ownerUserId) {
        try {
          const existingNotif = await base44.asServiceRole.entities.Notification.filter(
            { source_type: "support_inquiry", source_id: id },
            "-created_date", 1, 0,
            ["id"]
          );
          const hasNotif = Array.isArray(existingNotif) && existingNotif.length > 0;
          if (!hasNotif) {
            const shortId = id.length > 8 ? id.slice(-8) : id;
            await base44.asServiceRole.entities.Notification.create({
              type: "support_inquiry_answered",
              title: "문의에 새로운 답변이 도착했습니다",
              message: `회원님의 문의에 관리자가 답변했습니다. (문의번호 ${shortId})`,
              target_type: "individual",
              target_user_ids: [ownerUserId],
              link_url: `/support?tab=mine&inquiry=${id}`,
              source_type: "support_inquiry",
              source_id: id,
              status: "sent",
              sent_at: now,
              created_by_name: adminName,
            });
          }
        } catch {
          // 알림 생성 실패해도 답변 저장은 성공으로 처리
        }
      }

      return json({ ok:true, id });
    }

    if (b.action === "close") {
      const id = clean(b.id,100); if (!id) return json({ok:false,error:"validation_error"},400);
      await base44.asServiceRole.entities.SupportInquiry.update(id,{status:"closed"}); return json({ok:true});
    }

    if (b.action === "status") {
      const id = clean(b.id, 100);
      const status = clean(b.status, 30);
      if (!id || !VALID_INQ_STATUS.includes(status)) return json({ ok:false,error:"validation_error" },400);
      await base44.asServiceRole.entities.SupportInquiry.update(id, { status });
      return json({ ok:true });
    }

    return json({ok:false,error:"invalid_action"},400);
  } catch { return json({ok:false,error:"internal_error"},500); }
}