import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  kstDateString,
  weekStartTsMs,
  streakFromDates,
  kstPeriodStartMs,
  normalizePeriodKind,
  sessionActivityTsMs,
} from "../../shared/listenRepeatLearning.ts";

/**
 * 관리자 듣고 따라 말하기 분석(관리자 전용).
 *  - mode 기본: 기간별(오늘/7일/30일/전체) 전체 현황 + 회원별 목록
 *  - member_id 지정: 회원 상세(요약 + 공식 교재별 진도 + 최근 세션)
 * 개인 업로드 세션은 "내 이미지로 듣기" 통계만 제공한다(파일명/원문 금지).
 *
 * 기간 기준(한국시간 달력일, 롤링 시간 아님):
 *  - 오늘: KST 오늘 00:00 ~ 현재
 *  - 최근 7일/30일: 오늘을 포함한 KST 달력일 7일/30일
 *  - 전체: 전체 기록
 * 세션 귀속 규칙: 세션은 분할하지 않고 "마지막 활동 시각(ended_at)" 하루에 전액 귀속한다.
 * (자정을 넘긴 장기 세션의 시간을 날짜별로 임의 배분하지 않는다)
 */
const PAGE_SIZE = 500;
const MAX_PAGES = 40;
const KST_MS = 9 * 60 * 60 * 1000;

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
    if (!user || user.role !== "admin") {
      return Response.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const period = normalizePeriodKind(body?.period);
    const memberId = String(body?.member_id || "").trim();

    const service = base44.asServiceRole;
    const now = Date.now();
    // KST 달력일 경계(오늘/7일/30일). 전체는 제한 없음.
    const periodStartMs = kstPeriodStartMs(now, period);

    // 세션 로드(페이지네이션 루프)
    const sessions: any[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const batch = await service.entities.ListenRepeatLearningSession.filter(
        {},
        "-created_date",
        PAGE_SIZE,
        page * PAGE_SIZE
      );
      const safe = Array.isArray(batch) ? batch : [];
      sessions.push(...safe);
      if (safe.length < PAGE_SIZE) break;
    }
    const filtered = periodStartMs > 0
      ? sessions.filter((s) => sessionActivityTsMs(s) >= periodStartMs)
      : sessions;

    // 회원 상세 모드
    if (memberId) {
      const own = sessions.filter((s) => s.owner_user_id === memberId);
      const studied = own.filter((s) => (Number(s.sentence_play_count) || 0) > 0);
      const studyDateSet = new Set(studied.map((s) => kstDateString(sessionActivityTsMs(s))));
      const studyDates = [...studyDateSet];
      const todayKst = kstDateString(now);
      const weekStart = weekStartTsMs(now);
      const recent7 = own.filter((s) => sessionActivityTsMs(s) >= kstPeriodStartMs(now, "7d"));
      const sum = (arr: any[], key: string) => arr.reduce((acc, s) => acc + (Number(s[key]) || 0), 0);

      // 공식 교재별 진도
      const progresses = (await service.entities.ListenRepeatProgress.filter(
        { owner_user_id: memberId },
        "created_date",
        100,
        0
      ).catch(() => [])) as any[];
      const books: any[] = [];
      for (const p of progresses || []) {
        const book = await service.entities.ListenRepeatBook.get(p.book_id).catch(() => null);
        if (!book || book.active === false) continue;
        const steps = (await service.entities.ListenRepeatStep.filter(
          { book_id: p.book_id, active: true },
          "created_date",
          200,
          0
        ).catch(() => [])) as any[];
        const totalPages = steps.length;
        const totalSentences = steps.reduce(
          (acc: number, s: any) => acc + (Array.isArray(s.sentences) ? s.sentences.filter(Boolean).length : 0),
          0
        );
        const completedPages = Array.isArray(p.completed_pages) ? p.completed_pages.length : 0;
        books.push({
          book_id: p.book_id,
          title: book.title || "",
          total_pages: totalPages,
          total_sentences: totalSentences,
          completed_pages: completedPages,
          completed_sentences: Number(p.studied_unique_sentence_count) || 0,
          progress_percent: totalPages > 0
            ? Math.min(100, Math.round((completedPages / totalPages) * 100))
            : 0,
          last_studied_at: p.last_studied_at || null,
        });
      }
      books.sort((a, b) => String(b.last_studied_at || "").localeCompare(String(a.last_studied_at || "")));

      let member: any = null;
      try {
        member = await service.entities.User.get(memberId);
      } catch {
        member = null;
      }

      return Response.json({
        ok: true,
        period,
        detail: {
          member: member
            ? { id: member.id, email: member.email || "", full_name: member.full_name || "" }
            : { id: memberId, email: "", full_name: "" },
          summary: {
            total_seconds: sum(own, "listened_seconds"),
            last_7d_seconds: sum(recent7, "listened_seconds"),
            total_sessions: own.length,
            total_plays: sum(own, "sentence_play_count"),
            unique_total: sum(own, "unique_sentence_count"),
            study_days_total: studyDates.length,
            streak_days: streakFromDates(studyDates, todayKst),
            last_study_date: studyDates.sort().slice(-1)[0] || null,
            this_week_days: studyDates.filter((d) => {
              const ts = Date.parse(d + "T00:00:00Z") - KST_MS + 12 * 60 * 60 * 1000;
              return ts >= weekStart;
            }).length,
          },
          books,
          recent: [...own]
            .sort((a, b) => sessionActivityTsMs(b) - sessionActivityTsMs(a))
            .slice(0, 20)
            .map((s) => ({
              id: s.id,
              started_at: s.started_at,
              source_type: s.source_type,
              book_title: s.source_type === "official_book" ? s.book_title || "" : "",
              page_numbers: Array.isArray(s.page_numbers) ? s.page_numbers : [],
              set_numbers: Array.isArray(s.set_numbers) ? s.set_numbers : [],
              listened_seconds: Number(s.listened_seconds) || 0,
              source_count: Number(s.source_count) || 0,
              sentence_play_count: Number(s.sentence_play_count) || 0,
              repeat_setting: s.repeat_setting || "",
            })),
        },
      });
    }

    // 전체 현황 + 회원별 목록
    const byOwner = new Map<string, any[]>();
    for (const s of filtered) {
      if (!byOwner.has(s.owner_user_id)) byOwner.set(s.owner_user_id, []);
      byOwner.get(s.owner_user_id)!.push(s);
    }
    const sum = (arr: any[], key: string) => arr.reduce((acc, s) => acc + (Number(s[key]) || 0), 0);
    const active7 = new Set(
      sessions
        .filter((s) => sessionActivityTsMs(s) >= kstPeriodStartMs(now, "7d"))
        .map((s) => s.owner_user_id)
    );
    const summary = {
      period,
      member_count: byOwner.size,
      total_sessions: filtered.length,
      total_seconds: sum(filtered, "listened_seconds"),
      total_plays: sum(filtered, "sentence_play_count"),
      active_7d_members: active7.size,
    };

    // 회원 이름/이메일 (skip 페이지네이션 — 같은 페이지를 반복 조회하지 않는다)
    const userMap = new Map<string, any>();
    for (let page = 0; page < 10; page++) {
      const batch = (await service.entities.User.list(
        "-created_date",
        PAGE_SIZE,
        page * PAGE_SIZE
      )) as any[];
      const safe = Array.isArray(batch) ? batch : [];
      for (const u of safe) userMap.set(u.id, u);
      if (safe.length < PAGE_SIZE) break;
    }

    // 공식 교재 진도 라벨(회원별 최근 학습 교재)
    const progresses = (await service.entities.ListenRepeatProgress.filter(
      {},
      "created_date",
      500,
      0
    ).catch(() => [])) as any[];
    const latestProgressByOwner = new Map<string, any>();
    for (const p of progresses || []) {
      const prev = latestProgressByOwner.get(p.owner_user_id);
      if (!prev || String(p.last_studied_at || "") > String(prev.last_studied_at || "")) {
        latestProgressByOwner.set(p.owner_user_id, p);
      }
    }
    const bookTitleMap = new Map<string, string>();
    for (const p of latestProgressByOwner.values()) {
      if (bookTitleMap.has(p.book_id)) continue;
      const book = await service.entities.ListenRepeatBook.get(p.book_id).catch(() => null);
      bookTitleMap.set(p.book_id, book ? book.title || "" : "");
    }

    const rows: any[] = [];
    for (const [owner, list] of byOwner) {
      const dates = new Set(
        list
          .filter((s) => (Number(s.sentence_play_count) || 0) > 0)
          .map((s) => kstDateString(sessionActivityTsMs(s)))
      );
      const lastActivityMs = list.reduce((acc, s) => Math.max(acc, sessionActivityTsMs(s)), 0);
      const lastStudied = lastActivityMs > 0 ? new Date(lastActivityMs).toISOString() : null;
      const p = latestProgressByOwner.get(owner);
      let progressLabel = "";
      let progressPercent = 0;
      if (p) {
        const steps = (await service.entities.ListenRepeatStep.filter(
          { book_id: p.book_id, active: true },
          "created_date",
          200,
          0
        ).catch(() => [])) as any[];
        const totalPages = steps.length;
        const completed = Array.isArray(p.completed_pages) ? p.completed_pages.length : 0;
        progressPercent = totalPages > 0 ? Math.min(100, Math.round((completed / totalPages) * 100)) : 0;
        progressLabel = bookTitleMap.get(p.book_id) || "";
      }
      const u = userMap.get(owner);
      rows.push({
        owner_user_id: owner,
        email: u?.email || "",
        full_name: u?.full_name || "",
        total_seconds: sum(list, "listened_seconds"),
        total_sessions: list.length,
        total_plays: sum(list, "sentence_play_count"),
        study_days: dates.size,
        last_studied_at: lastStudied,
        progress_label: progressLabel,
        progress_percent: progressPercent,
      });
    }
    rows.sort((a, b) => String(b.last_studied_at || "").localeCompare(String(a.last_studied_at || "")));

    return Response.json({ ok: true, period, summary, rows });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}