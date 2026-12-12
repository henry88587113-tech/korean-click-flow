import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { buildProgressKey, buildProgressDto } from "../../shared/textbookLearning.ts";
import { judgeTextbookAccess } from "../../shared/textbookCatalog.ts";

/**
 * 교재 학습 완료 처리(Backend 권위, 학생 수동 완료).
 * - 로그인 학생만 가능. status=completed, completed_at=server time.
 * - 정확한 page 정보를 지원하지 않는 교재도 수동 완료 시 progress_percent=100,
 *   progress_source=manual_completion으로 처리한다(학생이 직접 완료했음을 구분).
 * - 이미 completed면 기존 완료 기록을 유지하고 그대로 반환(멱등).
 * - "교재를 열었다"를 자동으로 완료로 바꾸지 않는다(자동 완료 없음).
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

    // 접근권한 재검증 — 클라이언트 요청값을 신뢰하지 않는다.
    // 기존 access gate(judgeTextbookAccess)를 그대로 재사용한다(로직 복제 금지).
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
    const progressKey = buildProgressKey(ownerUserId, textbookId);

    let progresses = await service.entities.TextbookLearningProgress.filter(
      { progress_key: progressKey },
      "created_date",
      10,
      0
    );
    // 중복 정리(오래된 1개만 유지).
    if (progresses.length > 1) {
      for (let i = 1; i < progresses.length; i++) {
        try {
          await service.entities.TextbookLearningProgress.delete(progresses[i].id);
        } catch {
          // 무시
        }
      }
      progresses = [progresses[0]];
    }
    let progress = progresses[0] || null;

    if (progress && progress.status === "completed") {
      return Response.json({ ok: true, progress: buildProgressDto(progress), already_completed: true });
    }

    if (!progress) {
      try {
        progress = await service.entities.TextbookLearningProgress.create({
          textbook_id: textbookId,
          textbook_slug: textbook.slug,
          owner_user_id: ownerUserId,
          progress_key: progressKey,
          status: "completed",
          first_opened_at: nowIso,
          last_opened_at: nowIso,
          open_count: 1,
          total_active_seconds: 0,
          completed_at: nowIso,
          progress_percent: 100,
          progress_source: "manual_completion",
        });
      } catch {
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
        {
          $set: {
            status: "completed",
            completed_at: nowIso,
            last_opened_at: nowIso,
            progress_percent: 100,
            progress_source: "manual_completion",
          },
        }
      );
      progress = (await service.entities.TextbookLearningProgress.get(progress.id)) || progress;
    }

    return Response.json({ ok: true, progress: buildProgressDto(progress) });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}