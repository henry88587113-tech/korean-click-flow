import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { sanitizeTextbookForCatalog } from "../../shared/textbookCatalog.ts";
import { buildProgressDto, computeCompletionRate, maskEmail } from "../../shared/textbookLearning.ts";
import {
  getListenSummaryByBookIds,
  mergeListenIntoTextbook,
} from "../../shared/listenRepeatTextbook.ts";

/**
 * 관리자용 교재 학습 이력 통계(Backend 권위).
 * - 반드시 user.role === "admin" 검증. 일반 사용자 호출 시 403.
 * - 모드 1: 학생 목록 summary(페이지네이션) — aggregate 기반, 무제한 조회 없음.
 * - 모드 2: student_id 지정 시 해당 학생의 교재별 이력.
 * - 완료율 = completed / started * 100. started 0이면 null(UI에서 "-").
 * - 개인정보는 닉네임/이름 수준만 사용한다.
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
    if (user.role !== "admin") {
      return Response.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const service = base44.asServiceRole;

    // ── 모드 2: 학생 상세 ─────────────────────────────────────
    const studentId = String(body?.student_id || "").trim();
    if (studentId) {
      const [progresses, profiles, users] = await Promise.all([
        service.entities.TextbookLearningProgress.filter(
          { owner_user_id: studentId },
          "-last_opened_at",
          200,
          0
        ),
        service.entities.UserProfile.filter({ owner_user_id: studentId }, "-created_date", 5, 0),
        service.entities.User.filter({ id: { $in: [studentId] } }, "-created_date", 5, 0),
      ]);

      const ids = Array.from(new Set(progresses.map((p: any) => String(p.textbook_id))));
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

      const user = users[0] || null;
      const profile = profiles[0] || null;
      const displayName =
        profile?.nickname || user?.full_name || (user?.email ? maskEmail(user.email) : "알 수 없음");

      // 🎧 듣고 따라 말하기 이력(ListenRepeatBook.textbook_id 연결, 새 Entity 없음)
      const listenByTextbook = new Map<string, any>();
      try {
        const listenProgresses = await service.entities.ListenRepeatProgress.filter(
          { owner_user_id: studentId },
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
          const listenMap = await getListenSummaryByBookIds(service, studentId, listenBookIds);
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
        // 듣기 이력 실패는 교재 보기 이력을 막지 않는다
      }

      const items = progresses
        .map((p: any) => {
          const tb = textbookMap.get(String(p.textbook_id));
          if (!tb) return null;
          return {
            textbook: sanitizeTextbookForCatalog(tb),
            progress: buildProgressDto(p),
            listen: listenByTextbook.get(String(p.textbook_id)) || null,
          };
        })
        .filter(Boolean);

      const completedCount = items.filter((i: any) => i.progress?.status === "completed").length;
      return Response.json({
        ok: true,
        mode: "student_detail",
        student: {
          id: studentId,
          display_name: displayName,
          nickname: profile?.nickname || "",
        },
        items,
        summary: {
          started_count: items.length,
          completed_count: completedCount,
          completion_rate: computeCompletionRate(completedCount, items.length),
        },
      });
    }

    // ── 모드 1: 학생 목록 summary(페이지네이션) ────────────────
    const page = Math.max(1, Number(body?.page || 1));
    const pageSize = Math.min(50, Math.max(1, Number(body?.page_size || 20)));

    const aggAll = await service.entities.TextbookLearningProgress.aggregate({
      groupBy: "owner_user_id",
      sum: ["open_count", "total_active_seconds"],
      max: ["last_opened_at"],
      limit: 1000,
    });
    const aggCompleted = await service.entities.TextbookLearningProgress.aggregate({
      query: { status: "completed" },
      groupBy: "owner_user_id",
      limit: 1000,
    });

    const completedByUser = new Map<string, number>();
    for (const row of aggCompleted.rows || []) {
      completedByUser.set(String(row.owner_user_id), Number(row.count || 0));
    }

    const rows = (aggAll.rows || [])
      .map((row: any) => {
        const started = Number(row.count || 0);
        const completed = completedByUser.get(String(row.owner_user_id)) || 0;
        return {
          owner_user_id: String(row.owner_user_id),
          started_count: started,
          completed_count: completed,
          completion_rate: computeCompletionRate(completed, started),
          total_open_count: Number(row.sum_open_count || 0),
          total_active_seconds: Number(row.sum_total_active_seconds || 0),
          last_study_at: row.max_last_opened_at || null,
        };
      })
      .sort(
        (a: any, b: any) =>
          new Date(b.last_study_at || 0).getTime() - new Date(a.last_study_at || 0).getTime()
      );

    const total = rows.length;
    const start = (page - 1) * pageSize;
    const pageRows = rows.slice(start, start + pageSize);

    // 표시명(닉네임 우선) — 페이지 대상만 조회.
    const pageUserIds = pageRows.map((r: any) => r.owner_user_id);
    const nameByUser = new Map<string, string>();
    if (pageUserIds.length > 0) {
      try {
        const profiles = await service.entities.UserProfile.filter(
          { owner_user_id: { $in: pageUserIds } },
          "-created_date",
          200,
          0
        );
        for (const p of profiles) {
          if (p?.nickname) nameByUser.set(String(p.owner_user_id), p.nickname);
        }
        const users = await service.entities.User.filter(
          { id: { $in: pageUserIds } },
          "-created_date",
          200,
          0
        );
        for (const u of users) {
          if (!nameByUser.has(String(u.id))) {
            nameByUser.set(String(u.id), u?.full_name || (u?.email ? maskEmail(u.email) : "알 수 없음"));
          }
        }
      } catch {
        // 표시명 조회 실패 시 ID 앞부분으로 표시.
      }
    }

    return Response.json({
      ok: true,
      mode: "summary",
      page,
      page_size: pageSize,
      total,
      rows: pageRows.map((r: any) => ({
        ...r,
        display_name: nameByUser.get(r.owner_user_id) || r.owner_user_id.slice(0, 8),
      })),
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}