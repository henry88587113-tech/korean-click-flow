import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { judgeTextbookAccess } from "../../shared/textbookCatalog.ts";
import {
  buildProgressKey,
  buildProgressDto,
  buildSessionUniqueKey,
  isValidSessionKey,
} from "../../shared/textbookLearning.ts";

/**
 * 교재 학습 세션 시작(Backend 권위).
 * 1) 로그인 사용자만(게스트 401)
 * 2) slug/textbook_id로 published 교재 조회
 * 3) 기존 access gate(judgeTextbookAccess)를 재사용 — Premium/member gate 우회 금지
 * 4) 동일 session_key로 재요청 시 기존 세션 재사용(멱등, open_count 미증가)
 * 5) LearningProgress가 없으면 생성, 있으면 last_opened_at 갱신 + open_count +1(새 session_key일 때만)
 *
 * 중요: 이 function은 Textbook.view_count를 증가시키지 않는다.
 * 교재 전체 조회수는 기존 getTextbookReaderAccess(기록 흐름)만 관리한다.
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
    const slug = String(body?.slug || "").trim();
    const textbookIdInput = String(body?.textbook_id || "").trim();
    const sessionKey = String(body?.session_key || "").trim();
    if (!isValidSessionKey(sessionKey)) {
      return Response.json({ ok: false, error: "session_key_required" }, { status: 400 });
    }
    if (!slug && !textbookIdInput) {
      return Response.json({ ok: false, error: "textbook_required" }, { status: 400 });
    }

    const service = base44.asServiceRole;
    let textbook: any = null;
    if (slug) {
      const found = await service.entities.Textbook.filter({ slug }, "-created_date", 5, 0);
      textbook = found[0] || null;
    } else {
      textbook = await service.entities.Textbook.get(textbookIdInput);
    }
    if (!textbook || !textbook.is_published) {
      return Response.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    let accountStatus: any = null;
    try {
      const statuses = await service.entities.UserAccountStatus.filter(
        { owner_user_id: user.id },
        "-created_date",
        1,
        0
      );
      accountStatus = statuses[0] || null;
    } catch {
      accountStatus = null;
    }

    const decision = judgeTextbookAccess(textbook, { user, accountStatus });
    if (!decision.allowed) {
      return Response.json(
        { ok: false, error: "access_denied", reason: decision.reason },
        { status: 403 }
      );
    }

    const ownerUserId = String(user.id);
    const textbookId = String(textbook.id);
    const nowIso = new Date().toISOString();
    const sessionUniqueKey = buildSessionUniqueKey(ownerUserId, textbookId, sessionKey);

    // 멱등: 동일 session_key 재요청은 기존 세션을 그대로 반환(중복 생성·open_count 증가 없음).
    const existingSessions = await service.entities.TextbookStudySession.filter(
      { session_unique_key: sessionUniqueKey },
      "-started_at",
      1,
      0
    );
    let session = existingSessions[0] || null;
    if (!session) {
      session = await service.entities.TextbookStudySession.create({
        textbook_id: textbookId,
        textbook_slug: textbook.slug,
        owner_user_id: ownerUserId,
        session_key: sessionKey,
        session_unique_key: sessionUniqueKey,
        started_at: nowIso,
        last_heartbeat_at: nowIso,
        active_seconds: 0,
      });
    }

    // Progress aggregate(학생+교재당 1개). 중복이 있으면 오래된 것 1개만 남긴다.
    const progressKey = buildProgressKey(ownerUserId, textbookId);
    let progresses = await service.entities.TextbookLearningProgress.filter(
      { progress_key: progressKey },
      "created_date",
      10,
      0
    );
    if (progresses.length > 1) {
      const keep = progresses[0];
      for (let i = 1; i < progresses.length; i++) {
        try {
          await service.entities.TextbookLearningProgress.delete(progresses[i].id);
        } catch {
          // 정리 실패는 무시(읽기 시 첫 레코드만 사용).
        }
      }
    }
    let progress = progresses[0] || null;
    if (!progress) {
      try {
        progress = await service.entities.TextbookLearningProgress.create({
          textbook_id: textbookId,
          textbook_slug: textbook.slug,
          owner_user_id: ownerUserId,
          progress_key: progressKey,
          status: "in_progress",
          first_opened_at: nowIso,
          last_opened_at: nowIso,
          open_count: 1,
          total_active_seconds: 0,
          progress_source: "unavailable",
        });
      } catch {
        // 동시 요청 경합으로 생성 실패 시 재조회한다.
        progresses = await service.entities.TextbookLearningProgress.filter(
          { progress_key: progressKey },
          "created_date",
          5,
          0
        );
        progress = progresses[0] || null;
      }
    } else {
      await service.entities.TextbookLearningProgress.updateMany(
        { id: progress.id },
        { $set: { last_opened_at: nowIso }, $inc: { open_count: 1 } }
      );
      progress = (await service.entities.TextbookLearningProgress.get(progress.id)) || progress;
    }

    return Response.json({
      ok: true,
      session: {
        session_key: sessionKey,
        started_at: session.started_at || nowIso,
        active_seconds: Number(session.active_seconds || 0),
      },
      progress: buildProgressDto(progress),
      textbook: {
        id: textbookId,
        slug: textbook.slug,
        title: textbook.title,
        page_count: textbook.page_count === undefined || textbook.page_count === null ? null : Number(textbook.page_count),
      },
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}