import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  buildProgressKey,
  buildSessionUniqueKey,
  computeHeartbeatDeltaSeconds,
} from "../../shared/textbookLearning.ts";

/**
 * 교재 학습 세션 heartbeat(Backend 권위).
 * - 클라이언트가 "공부한 초"를 보낼 수 없다: Backend가 이전 heartbeat timestamp와
 *   현재 server timestamp의 차이를 계산하고, 비정상적으로 긴 gap은 cap(90초)한다.
 * - 이미 종료된 세션에는 시간을 더하지 않는다.
 * - 활성 시간은 세션(active_seconds)과 progress(total_active_seconds)에 동시 누적.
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
    // resume 모드: 시간을 더하지 않고 서버 학습시각만 리셋한다(숨김 구간 소급 가산 방지).
    const resumeMode = body?.resume === true;

    const service = base44.asServiceRole;
    const ownerUserId = String(user.id);
    const sessionUniqueKey = buildSessionUniqueKey(ownerUserId, "", sessionKey) as string;
    // owner+session_key로만 조회(textbook_id는 클라이언트가 임의로 지정할 수 없음).
    const sessions = await service.entities.TextbookStudySession.filter(
      { owner_user_id: ownerUserId, session_key: sessionKey },
      "-started_at",
      1,
      0
    );
    const session = sessions[0];
    if (!session) {
      return Response.json({ ok: false, error: "session_not_found" }, { status: 404 });
    }
    if (session.ended_at) {
      return Response.json({
        ok: true,
        ended: true,
        active_seconds: Number(session.active_seconds || 0),
        added_seconds: 0,
      });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    if (resumeMode) {
      await service.entities.TextbookStudySession.updateMany(
        { id: session.id },
        { $set: { last_heartbeat_at: nowIso } }
      );
      return Response.json({
        ok: true,
        ended: false,
        added_seconds: 0,
        active_seconds: Number(session.active_seconds || 0),
      });
    }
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
    } else {
      await service.entities.TextbookStudySession.updateMany(
        { id: session.id },
        { $set: { last_heartbeat_at: nowIso } }
      );
    }

    const updated = await service.entities.TextbookStudySession.get(session.id);
    return Response.json({
      ok: true,
      ended: false,
      added_seconds: delta,
      active_seconds: Number(updated?.active_seconds ?? (session.active_seconds || 0) + delta),
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}