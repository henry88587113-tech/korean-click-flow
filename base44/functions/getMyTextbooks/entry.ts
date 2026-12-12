import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { sanitizeTextbookForCatalog } from "../../shared/textbookCatalog.ts";
import { buildProgressDto } from "../../shared/textbookLearning.ts";
import {
  getListenSummaryByBookIds,
  mergeListenIntoTextbook,
} from "../../shared/listenRepeatTextbook.ts";

/**
 * 나의 교재 학습 데이터 조회(현재 로그인 사용자 전용, 1회 호출로 집계).
 * - recent: progress 기준 last_opened_at 최신순(최근 본 교재)
 * - bookmarked: 담아둔 교재
 * - liked: 기존 TextbookLike 데이터 재사용(새 Like 시스템 없음)
 * - completed: 학습 완료 교재(completed_at 최신순)
 * - 각 교재는 sanitized DTO만 사용하고 external_embed_url은 절대 반환하지 않는다.
 * - 다른 사용자의 데이터는 절대 포함되지 않는다.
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

    const service = base44.asServiceRole;
    const ownerUserId = String(user.id);
    const LIMIT = 100;

    const [bookmarks, likes, progresses] = await Promise.all([
      service.entities.TextbookBookmark.filter(
        { owner_user_id: ownerUserId },
        "-created_date",
        LIMIT,
        0
      ),
      service.entities.TextbookLike.filter({ owner_user_id: ownerUserId }, "-created_date", LIMIT, 0),
      service.entities.TextbookLearningProgress.filter(
        { owner_user_id: ownerUserId },
        "-last_opened_at",
        200,
        0
      ),
    ]);

    const idSet = new Set<string>();
    for (const b of bookmarks) idSet.add(String(b.textbook_id));
    for (const l of likes) idSet.add(String(l.textbook_id));
    for (const p of progresses) idSet.add(String(p.textbook_id));
    const ids = Array.from(idSet);

    const textbookMap = new Map<string, any>();
    if (ids.length > 0) {
      const textbooks = await service.entities.Textbook.filter(
        { id: { $in: ids } },
        "-created_date",
        300,
        0
      );
      for (const tb of textbooks) {
        if (tb && tb.is_published) textbookMap.set(String(tb.id), tb);
      }
    }

    const progressByBook = new Map<string, any>();
    for (const p of progresses) {
      const key = String(p.textbook_id);
      if (!progressByBook.has(key)) progressByBook.set(key, p);
    }

    // 🎧 듣고 따라 말하기 이력(교재 보기 이력과 별개 Entity, 새 Entity 없음).
    // ListenRepeatBook.textbook_id로 일반교재 학습과 듣기 학습을 연결한다.
    const listenByTextbook = new Map<string, any>();
    try {
      const listenProgresses = await service.entities.ListenRepeatProgress.filter(
        { owner_user_id: ownerUserId },
        "-last_studied_at",
        200,
        0
      );
      const listenBookIds = Array.from(
        new Set(listenProgresses.map((p: any) => String(p.book_id || "")).filter(Boolean))
      );
      if (listenBookIds.length > 0) {
        const listenBooks = await service.entities.ListenRepeatBook.filter(
          { id: { $in: listenBookIds } },
          "-created_date",
          200,
          0
        );
        const listenMap = await getListenSummaryByBookIds(service, ownerUserId, listenBookIds);
        for (const p of listenProgresses) {
          const book = listenBooks.find((b: any) => String(b.id) === String(p.book_id));
          const tid = String(p.textbook_id || book?.textbook_id || "");
          if (!tid) continue;
          const summary = listenMap.get(String(p.book_id));
          if (!summary) continue;
          listenByTextbook.set(tid, mergeListenIntoTextbook(listenByTextbook.get(tid), summary, book));
        }
      }
    } catch {
      // 듣기 이력 실패는 내 교재 목록을 막지 않는다
    }

    const buildItem = (textbookId: string) => {
      const tb = textbookMap.get(String(textbookId));
      if (!tb) return null;
      return {
        textbook: sanitizeTextbookForCatalog(tb),
        progress: buildProgressDto(progressByBook.get(String(textbookId)) || null),
        listen: listenByTextbook.get(String(textbookId)) || null,
      };
    };

    // 최근 본 교재: progress가 있는 교재, last_opened_at 최신순(이미 정렬된 필터 결과 사용).
    const recent: any[] = [];
    for (const p of progresses) {
      const item = buildItem(p.textbook_id);
      if (item) recent.push(item);
    }

    // 담아둔 교재: 담아두기 최신순.
    const bookmarked: any[] = [];
    for (const b of bookmarks) {
      const item = buildItem(b.textbook_id);
      if (item) bookmarked.push(item);
    }

    // 좋아요한 교재: 기존 TextbookLike 최신순.
    const liked: any[] = [];
    for (const l of likes) {
      const item = buildItem(l.textbook_id);
      if (item) liked.push(item);
    }

    // 완료한 교재: completed만, completed_at 최신순.
    const completed = progresses
      .filter((p: any) => p.status === "completed")
      .sort(
        (a: any, b: any) =>
          new Date(b.completed_at || b.last_opened_at || 0).getTime() -
          new Date(a.completed_at || a.last_opened_at || 0).getTime()
      )
      .map((p: any) => buildItem(p.textbook_id))
      .filter(Boolean);

    return Response.json({ ok: true, recent, bookmarked, liked, completed });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}