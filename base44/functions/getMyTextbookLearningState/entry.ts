import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { buildProgressDto } from "../../shared/textbookLearning.ts";

/**
 * 교재 학습 상태 조회(현재 로그인 사용자 전용).
 * - Card/Library에서 N+1 호출을 피하기 위해 교재 ID 최대 50개를 한 번에 조회한다.
 * - slug 단건 모드는 Reader에서 사용한다.
 * - 게스트는 authenticated=false로 반환(오류로 취급하지 않는다).
 * - 응답에는 external_embed_url이 절대 포함되지 않는다.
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
      return Response.json({ ok: true, authenticated: false, states: {} });
    }

    const body = await req.json().catch(() => ({}));
    const service = base44.asServiceRole;
    const ownerUserId = String(user.id);

    let ids: string[] = [];
    let singleTextbook: any = null;
    if (body?.slug) {
      const found = await service.entities.Textbook.filter(
        { slug: String(body.slug) },
        "-created_date",
        5,
        0
      );
      singleTextbook = found[0] || null;
      if (!singleTextbook || !singleTextbook.is_published) {
        return Response.json({ ok: false, error: "not_found" }, { status: 404 });
      }
      ids = [String(singleTextbook.id)];
    } else {
      const raw = Array.isArray(body?.textbook_ids) ? body.textbook_ids : [];
      ids = raw.map((v: any) => String(v || "")).filter(Boolean).slice(0, 50);
      if (ids.length === 0) {
        return Response.json({ ok: false, error: "textbook_ids_required" }, { status: 400 });
      }
    }

    const bookmarks = await service.entities.TextbookBookmark.filter(
      { owner_user_id: ownerUserId, textbook_id: { $in: ids } },
      "-created_date",
      100,
      0
    );
    const progresses = await service.entities.TextbookLearningProgress.filter(
      { owner_user_id: ownerUserId, textbook_id: { $in: ids } },
      "-last_opened_at",
      100,
      0
    );
    const bookmarkedIds = new Set(bookmarks.map((b: any) => String(b.textbook_id)));
    const progressByBook = new Map<string, any>();
    for (const p of progresses) {
      const key = String(p.textbook_id);
      if (!progressByBook.has(key)) progressByBook.set(key, p);
    }

    if (singleTextbook) {
      const id = String(singleTextbook.id);
      return Response.json({
        ok: true,
        authenticated: true,
        textbook_id: id,
        state: {
          bookmarked: bookmarkedIds.has(id),
          progress: buildProgressDto(progressByBook.get(id) || null),
        },
      });
    }

    const states: Record<string, any> = {};
    for (const id of ids) {
      states[id] = {
        bookmarked: bookmarkedIds.has(id),
        progress: buildProgressDto(progressByBook.get(id) || null),
      };
    }
    return Response.json({ ok: true, authenticated: true, states });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}