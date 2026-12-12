import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  kstDateString,
  weekStartTsMs,
  streakFromDates,
} from "../../shared/listenRepeatLearning.ts";

/**
 * 나의 듣고 따라 말하기 학습 통계(로그인 사용자 전용, 서버 집계).
 * 요약(학습량/반복/꾸준함) + 공식 교재별 진도(실제 DB 문장 수 기준) + 최근 학습 이력.
 * 문장 원문·파일 정보는 절대 반환하지 않는다.
 */
const PAGE_SIZE = 500;
const MAX_PAGES = 20;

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
      return Response.json({ ok: true, authenticated: false, summary: null });
    }
    const service = base44.asServiceRole;
    const owner = String(user.id);
    const now = Date.now();
    const todayKst = kstDateString(now);
    const thisWeekStart = weekStartTsMs(now);
    const lastWeekStart = thisWeekStart - 7 * 24 * 60 * 60 * 1000;

    // 세션 로드(페이지네이션 루프)
    const sessions: any[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const batch = await service.entities.ListenRepeatLearningSession.filter(
        { owner_user_id: owner },
        "-created_date",
        PAGE_SIZE,
        page * PAGE_SIZE
      );
      const safe = Array.isArray(batch) ? batch : [];
      sessions.push(...safe);
      if (safe.length < PAGE_SIZE) break;
    }

    const sum = (arr: any[], key: string) =>
      arr.reduce((acc, s) => acc + (Number(s[key]) || 0), 0);

    const studied = sessions.filter((s) => (Number(s.sentence_play_count) || 0) > 0);
    const totalSeconds = sum(sessions, "listened_seconds");
    const totalPlays = sum(sessions, "sentence_play_count");
    const uniqueTotal = sum(sessions, "unique_sentence_count");

    // 학습일(KST, 하루 1문장 이상 끝까지 들은 날)
    const studyDateSet = new Set(studied.map((s) => kstDateString(Date.parse(s.started_at))));
    const studyDates = [...studyDateSet];
    const inRange = (startMs: number, endMs = now) =>
      studyDates.filter((d) => {
        const ts = Date.parse(d + "T00:00:00Z") - 9 * 60 * 60 * 1000 + 12 * 60 * 60 * 1000;
        return ts >= startMs && ts < endMs;
      }).length;

    const weekBucket = (startMs: number, endMs: number) => {
      const rows = sessions.filter((s) => {
        const ts = Date.parse(s.started_at);
        return ts >= startMs && ts < endMs;
      });
      return {
        seconds: sum(rows, "listened_seconds"),
        days: new Set(
          rows
            .filter((s) => (Number(s.sentence_play_count) || 0) > 0)
            .map((s) => kstDateString(Date.parse(s.started_at)))
        ).size,
        plays: sum(rows, "sentence_play_count"),
      };
    };

    const summary = {
      total_seconds: totalSeconds,
      // 전체 듣기 세션(재생 0회 포함) / 실제 재생 세션(재생 1회 이상)을 구분해 내려준다.
      total_sessions: sessions.length,
      played_sessions: studied.length,
      zero_play_sessions: sessions.length - studied.length,
      total_plays: totalPlays,
      unique_total: uniqueTotal,
      study_days_total: studyDates.length,
      this_week_seconds: weekBucket(thisWeekStart, now).seconds,
      this_week_days: inRange(thisWeekStart),
      last_7d_days: inRange(now - 7 * 24 * 60 * 60 * 1000),
      last_30d_days: inRange(now - 30 * 24 * 60 * 60 * 1000),
      streak_days: streakFromDates(studyDates, todayKst),
      last_study_date: studyDates.sort().slice(-1)[0] || null,
    };

    const weekly = {
      this_week: weekBucket(thisWeekStart, now),
      last_week: weekBucket(lastWeekStart, thisWeekStart),
    };

    // 공식 교재별 진도(실제 DB 문장 수 기준)
    const progresses = await service.entities.ListenRepeatProgress.filter(
      { owner_user_id: owner },
      "created_date",
      100,
      0
    ).catch(() => []);
    const books: any[] = [];
    const seenBooks = new Set<string>();
    for (const p of progresses || []) {
      if (!p.book_id || seenBooks.has(p.book_id)) continue;
      seenBooks.add(p.book_id);
      const book = await service.entities.ListenRepeatBook.get(p.book_id).catch(() => null);
      if (!book || book.active === false) continue;
      const steps = await service.entities.ListenRepeatStep.filter(
        { book_id: p.book_id, active: true },
        "created_date",
        200,
        0
      ).catch(() => []);
      const totalPages = (steps || []).length;
      const totalSentences = (steps || []).reduce(
        (acc: number, s: any) => acc + (Array.isArray(s.sentences) ? s.sentences.filter(Boolean).length : 0),
        0
      );
      const completedPages = Array.isArray(p.completed_pages) ? p.completed_pages.length : 0;
      const completedSentences = Number(p.studied_unique_sentence_count) || 0;
      const percent = totalPages > 0
        ? Math.min(100, Math.round((completedPages / totalPages) * 100))
        : 0;
      books.push({
        book_id: p.book_id,
        title: book.title || "",
        total_pages: totalPages,
        total_sentences: totalSentences,
        completed_pages: completedPages,
        completed_sentences: completedSentences,
        progress_percent: percent,
        last_studied_at: p.last_studied_at || null,
      });
    }
    books.sort((a, b) => String(b.last_studied_at || "").localeCompare(String(a.last_studied_at || "")));

    // 최근 학습 이력(원문/파일 정보 없음)
    const recent = [...sessions]
      .sort((a, b) => String(b.started_at || "").localeCompare(String(a.started_at || "")))
      .slice(0, 10)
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
        unique_sentence_count: Number(s.unique_sentence_count) || 0,
      }));

    return Response.json({
      ok: true,
      authenticated: true,
      summary,
      weekly,
      books,
      recent,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}