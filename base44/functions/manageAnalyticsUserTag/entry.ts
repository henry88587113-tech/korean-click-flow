// 관리자 전용: 학습 성장 분석 계정 분류(실제 학습자 / 테스트·내부) 지정·해제.
// - action="set": { target_user_id, user_type: "learner" | "internal" } → 태그 upsert
// - action="clear": { target_user_id } → 태그 삭제(자동 분류 귀속)
// 분류는 언제든 변경 가능하며, 어떤 학습 데이터도 삭제하지 않는다.

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const VALID_USER_TYPES = new Set(["learner", "internal"]);

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me();
    if (!me) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    if (me.role !== "admin") return Response.json({ ok: false, error: "forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");
    const targetId = String(body?.target_user_id || "");
    if (!targetId) {
      return Response.json({ ok: false, error: "missing_target_user_id" }, { status: 400 });
    }

    const svc = base44.asServiceRole;

    if (action === "clear") {
      const found = await svc.entities.AnalyticsUserTag.filter(
        { owner_user_id: targetId },
        "created_date",
        10,
        0
      );
      for (const tag of Array.isArray(found) ? found : []) {
        await svc.entities.AnalyticsUserTag.delete(tag.id);
      }
      return Response.json({ ok: true, cleared: (Array.isArray(found) ? found : []).length });
    }

    if (action === "set") {
      const userType = String(body?.user_type || "");
      if (!VALID_USER_TYPES.has(userType)) {
        return Response.json({ ok: false, error: "invalid_user_type" }, { status: 400 });
      }
      const foundUsers = await svc.entities.User.filter({ id: targetId }, "created_date", 1, 0);
      const target = Array.isArray(foundUsers) && foundUsers[0] ? foundUsers[0] : null;
      const payload = {
        owner_user_id: targetId,
        user_type: userType,
        target_email: target?.email || "",
        updated_by_name: me.full_name || me.email || "",
        updated_at: new Date().toISOString(),
      };
      const existing = await svc.entities.AnalyticsUserTag.filter(
        { owner_user_id: targetId },
        "created_date",
        10,
        0
      );
      if (Array.isArray(existing) && existing.length > 0) {
        await svc.entities.AnalyticsUserTag.update(existing[0].id, payload);
      } else {
        await svc.entities.AnalyticsUserTag.create(payload);
      }
      return Response.json({ ok: true, user_type: userType });
    }

    return Response.json({ ok: false, error: "invalid_action" }, { status: 400 });
  } catch (error) {
    return Response.json(
      { ok: false, error: error?.message || "internal_error" },
      { status: 500 }
    );
  }
}