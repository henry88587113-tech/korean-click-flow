/**
 * 일반교재(Textbook) ↔ 듣고 따라 말하기(ListenRepeatBook) 연결 공통 로직 (Backend 전용).
 * - 연결 판정: ListenRepeatBook.textbook_id가 Source of Truth(중복 Entity 생성 금지).
 * - 듣기 사용 가능 = active ListenRepeatBook 존재 + 그 안에 active ListenRepeatStep 1개 이상.
 *   book.step_count 스냅샷 숫자는 신뢰하지 않고 실제 활성 STEP 데이터로 판정한다.
 * - 카탈로그/Reader에는 sanitized 공개 필드만 노출한다(문장 원문·내부 URL 금지).
 * - 학습이력은 기존 ListenRepeatLearningSession / ListenRepeatProgress를 그대로 재사용한다.
 */

/** Base44 Entity filter 응답은 호출 형태/SDK 버전에 따라 배열 또는 {items:[...]}일 수 있다. */
function unwrapEntityList(result: any): any[] {
  if (Array.isArray(result)) return result;
  if (result && Array.isArray(result.items)) return result.items;
  return [];
}

/** textbook_id 목록 → 교재당 1개(active 중 sort_order 최소) ListenRepeatBook 맵. 1회 배치 조회(N+1 없음). */
export async function getActiveListenRepeatBookMap(
  service: any,
  textbookIds: string[]
): Promise<Map<string, any>> {
  const ids = (textbookIds || []).map(String).filter(Boolean);
  const map = new Map<string, any>();
  if (!ids.length) return map;
  const books = unwrapEntityList(
    await service.entities.ListenRepeatBook.filter(
      { textbook_id: { $in: ids }, active: true },
      "-created_date",
      500,
      0
    )
  );
  for (const book of books) {
    const tid = String(book?.textbook_id || "");
    if (!tid) continue;
    const prev = map.get(tid);
    if (!prev || Number(book.sort_order || 0) < Number(prev.sort_order || 0)) {
      map.set(tid, book);
    }
  }
  return map;
}

/** book_id 목록 → active ListenRepeatStep 평탄 배열(1회 배치 조회). 문장 원문 포함 — 학생 노출용 아님. */
export async function getActiveListenRepeatStepsFlat(
  service: any,
  bookIds: string[],
  maxSteps = 2000
): Promise<any[]> {
  const ids = (bookIds || []).map(String).filter(Boolean);
  if (!ids.length) return [];
  // ⚠️ SDK filter 응답은 배열 또는 {items:[...]} 두 형태 모두 가능하므로 공용 unwrap으로 정규화한다.
  return unwrapEntityList(
    await service.entities.ListenRepeatStep.filter(
      { book_id: { $in: ids }, active: true },
      { sort: "-created_date", limit: maxSteps }
    )
  );
}

/** 활성 STEP 배열 → book_id별 { page_count, sentence_count } 맵. */
export function summarizeStepsByBook(steps: any[]): Map<string, { page_count: number; sentence_count: number }> {
  const map = new Map<string, { page_count: number; sentence_count: number }>();
  for (const step of steps || []) {
    const bookId = String(step?.book_id || "");
    if (!bookId) continue;
    const entry = map.get(bookId) || { page_count: 0, sentence_count: 0 };
    entry.page_count += 1;
    entry.sentence_count += (Array.isArray(step.sentences) ? step.sentences : []).filter(
      (s: any) => String(s || "").trim()
    ).length;
    map.set(bookId, entry);
  }
  return map;
}

/**
 * 카탈로그/Reader 공개 DTO용 듣기 가능 필드.
 * 활성 STEP이 0이면 듣기 불가로 판정한다(가짜 진도/빈 학습 방지).
 */
export function buildListenRepeatAvailability(
  textbookId: string,
  bookMap: Map<string, any>,
  stepSummary: Map<string, { page_count: number; sentence_count: number }>
): Record<string, unknown> {
  const book = bookMap.get(String(textbookId));
  if (!book) return {};
  const stats = stepSummary.get(String(book.id));
  if (!stats || stats.page_count <= 0) return {};
  return {
    listen_repeat_available: true,
    listen_repeat_book_id: String(book.id),
    listen_repeat_page_count: stats.page_count,
  };
}

/**
 * 학생 + book_id 목록 → 듣기 학습 요약 맵(교재 보기 이력과 합치지 않는다).
 * - 학습시간/재생: ListenRepeatLearningSession 합계(실제 TTS playing 기록만 포함)
 * - 진도: ListenRepeatProgress(completed refs/pages) + 실제 활성 STEP 집계 기준
 * - 개인 업로드(book 없는 세션)는 textbook 연결이 없어 교재 이력에 포함되지 않는다.
 */
export async function getListenSummaryByBookIds(
  service: any,
  ownerUserId: string,
  bookIds: string[]
): Promise<Map<string, any>> {
  const ids = (bookIds || []).map(String).filter(Boolean);
  const result = new Map<string, any>();
  if (!ids.length) return result;

  const [sessionAgg, progresses, steps] = await Promise.all([
    service.entities.ListenRepeatLearningSession.aggregate({
      query: { owner_user_id: ownerUserId, book_id: { $in: ids } },
      groupBy: "book_id",
      sum: ["listened_seconds", "sentence_play_count", "completed_play_count"],
      limit: 500,
    }),
    service.entities.ListenRepeatProgress.filter(
      { owner_user_id: ownerUserId, book_id: { $in: ids } },
      "-last_studied_at",
      200,
      0
    ),
    getActiveListenRepeatStepsFlat(service, ids),
  ]);

  const stepSummary = summarizeStepsByBook(steps);

  for (const row of sessionAgg?.rows || []) {
    const bookId = String(row.book_id || "");
    if (!bookId) continue;
    result.set(bookId, {
      book_id: bookId,
      session_count: Number(row.count ?? 0) || 0,
      listened_seconds: Number(row.sum_listened_seconds ?? 0) || 0,
      sentence_play_count: Number(row.sum_sentence_play_count ?? 0) || 0,
      completed_play_count: Number(row.sum_completed_play_count ?? 0) || 0,
      studied_unique_sentence_count: 0,
      completed_page_count: 0,
      page_count: stepSummary.get(bookId)?.page_count || 0,
      total_sentence_count: stepSummary.get(bookId)?.sentence_count || 0,
      last_studied_at: null,
      first_studied_at: null,
    });
  }

  for (const p of progresses || []) {
    const bookId = String(p.book_id || "");
    const existing = result.get(bookId) || {
      book_id: bookId,
      session_count: 0,
      listened_seconds: 0,
      sentence_play_count: 0,
      completed_play_count: 0,
      studied_unique_sentence_count: 0,
      completed_page_count: 0,
      page_count: stepSummary.get(bookId)?.page_count || 0,
      total_sentence_count: stepSummary.get(bookId)?.sentence_count || 0,
      last_studied_at: null,
      first_studied_at: null,
    };
    existing.studied_unique_sentence_count += Array.isArray(p.completed_sentence_refs)
      ? p.completed_sentence_refs.length
      : 0;
    existing.completed_page_count += Array.isArray(p.completed_pages) ? p.completed_pages.length : 0;
    existing.page_count = Math.max(existing.page_count, stepSummary.get(bookId)?.page_count || 0);
    existing.total_sentence_count = Math.max(
      existing.total_sentence_count,
      stepSummary.get(bookId)?.sentence_count || 0
    );
    if (p.last_studied_at && (!existing.last_studied_at || p.last_studied_at > existing.last_studied_at)) {
      existing.last_studied_at = p.last_studied_at;
    }
    if (p.first_studied_at && (!existing.first_studied_at || p.first_studied_at < existing.first_studied_at)) {
      existing.first_studied_at = p.first_studied_at;
    }
    result.set(bookId, existing);
  }

  return result;
}

/** book_id 단위 요약 → 교재(textbook_id) 단위 요약으로 병합(교재당 여러 book 데이터 합산). */
export function mergeListenIntoTextbook(
  prev: any,
  summary: any,
  book: any
): any {
  if (!summary) return prev || null;
  const merged = prev
    ? {
        ...prev,
        session_count: Number(prev.session_count || 0) + Number(summary.session_count || 0),
        listened_seconds: Number(prev.listened_seconds || 0) + Number(summary.listened_seconds || 0),
        sentence_play_count:
          Number(prev.sentence_play_count || 0) + Number(summary.sentence_play_count || 0),
        completed_play_count:
          Number(prev.completed_play_count || 0) + Number(summary.completed_play_count || 0),
        studied_unique_sentence_count:
          Number(prev.studied_unique_sentence_count || 0) +
          Number(summary.studied_unique_sentence_count || 0),
        completed_page_count:
          Number(prev.completed_page_count || 0) + Number(summary.completed_page_count || 0),
        page_count: Number(prev.page_count || 0) + Number(summary.page_count || 0),
        total_sentence_count:
          Number(prev.total_sentence_count || 0) + Number(summary.total_sentence_count || 0),
        last_studied_at:
          prev.last_studied_at && summary.last_studied_at
            ? prev.last_studied_at > summary.last_studied_at
              ? prev.last_studied_at
              : summary.last_studied_at
            : prev.last_studied_at || summary.last_studied_at || null,
        first_studied_at:
          prev.first_studied_at && summary.first_studied_at
            ? prev.first_studied_at < summary.first_studied_at
              ? prev.first_studied_at
              : summary.first_studied_at
            : prev.first_studied_at || summary.first_studied_at || null,
      }
    : { ...summary };
  if (!merged.book_title && book?.title) merged.book_title = String(book.title);
  return merged;
}