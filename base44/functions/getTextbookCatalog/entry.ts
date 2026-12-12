import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  selectCatalogTextbooks,
  sanitizeTextbookForCatalog,
} from "../../shared/textbookCatalog.ts";
import {
  getActiveListenRepeatBookMap,
  getActiveListenRepeatStepsFlat,
  summarizeStepsByBook,
  buildListenRepeatAvailability,
} from "../../shared/listenRepeatTextbook.ts";

/**
 * 공개 교재 카탈로그 Backend Function (비로그인 호출 가능).
 * - published 교재만 조회(asServiceRole)
 * - 필터(subject/level/book_type)·검색(search)·정렬(sort)을 서버에서 수행
 * - external_embed_url(외부 뷰어 URL)과 관리자 내부 필드는 절대 반환하지 않고
 *   sanitizeTextbookForCatalog가 통과시킨 공개 DTO만 반환한다.
 * - 이 함수는 조회수를 기록하지 않는다(열람 기록은 getTextbookReaderAccess만 수행).
 * - 듣기 연결 상태는 배치 2회(ListenRepeatBook + ListenRepeatStep)로 집계해
 *   listen_repeat_available / listen_repeat_book_id / listen_repeat_page_count만 추가한다(N+1 없음).
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const records = await base44.asServiceRole.entities.Textbook.filter(
      { is_published: true },
      "-created_date",
      500,
      0
    );

    const items = selectCatalogTextbooks(records, {
      subject: body?.subject,
      level: body?.level,
      book_type: body?.book_type,
      search: body?.search,
      sort: body?.sort,
    });

    // 일반교재 ↔ 듣기세트 연결 상태(배치 조회). 실패해도 카탈로그는 제공된다(듣기 배지만 숨김).
    let listenById = new Map<string, Record<string, unknown>>();
    try {
      const service = base44.asServiceRole;
      const bookMap = await getActiveListenRepeatBookMap(
        service,
        items.map((r: any) => r.id)
      );
      const steps = await getActiveListenRepeatStepsFlat(
        service,
        [...bookMap.values()].map((b: any) => b.id)
      );
      const stepSummary = summarizeStepsByBook(steps);
      for (const r of items) {
        const availability = buildListenRepeatAvailability(r.id, bookMap, stepSummary);
        if (Object.keys(availability).length) listenById.set(String(r.id), availability);
      }
    } catch {
      listenById = new Map();
    }

    return Response.json({
      ok: true,
      items: items.map((r: any) =>
        sanitizeTextbookForCatalog({ ...r, ...(listenById.get(String(r.id)) || {}) })
      ),
      total: items.length,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}