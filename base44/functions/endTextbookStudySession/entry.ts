import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  buildProgressKey,
  buildSessionUniqueKey,
  computeHeartbeatDeltaSeconds,
} from "../../shared/textbookLearning.ts";

/**
 * 교재 학습 세션 종료(Backend 권위, best effort).
 * - Reader 정상 종료/navigation 시 호출. 브라우저 close에서는 요청이 보장되지 않으므로
 *   학습시간 정확성은 heartbeat 기반을 우선한다.
 * - 종료 시 마지막 heartbeat 이후 잔여 시간도 동일 cap 규칙으로 반영한다.
 * - 실패해도 Reader UX를 막지 않는다(클라이언트가 오류를 무시).
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    let user: any = null;
    try {
      user = await base44.auth.me();
    } catch {
      user = null;
    }
    if (!user || !user.id) {
      return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const sessionKey = String(body?.session_key || "").trim();
    if (!sessionKey) {
      return Response.json({ ok: false, error: "session_key_required" }, { status: 400 });
    }

    const service = base44.asServiceRole;
    const ownerUserId = String(user.id);
    const sessions = await service.entities.TextbookStudySession.filter(
      { owner_user_id: ownerUserId, session_key: sessionKey },
      "-started_at",
      1,
      0
    );
    const session = sessions[0];
    if (!session) {
      return Response.json({ ok: true, ended: true, session_not_found: true });
    }
    if (session.ended_at) {
      return Response.json({ ok: true, ended: true });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const delta = computeHeartbeatDeltaSeconds(session.last_heartbeat_at, nowIso);
    if (delta > 0) {
      await service.entities.TextbookStudySession.updateMany(
        { id: session.id },
        { $set: { last_heartbeat_at: nowIso }, $inc: { active_seconds: delta } }
      );
      await service.entities.TextbookLearningProgress.updateMany(
        { progress_key: buildProgressKey(ownerUserId, String(session.textbook_id)) },
        { $inc: { total_active_seconds: delta } }
      );
    }
    await service.entities.TextbookStudySession.updateMany(
      { id: session.id },
      { $set: { ended_at: nowIso } }
    );

    return Response.json({ ok: true, ended: true, added_seconds: delta });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}