import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { judgeTextbookAccess } from "../../shared/textbookCatalog.ts";

/**
 * 공식 듣고 따라 말하기 콘텐츠 조회(서버 권위).
 * - 학생은 ListenRepeatStep을 직접 읽을 수 없다(RLS admin 전용) — 문장은 이 함수 경로로만 제공.
 * - ListenRepeatBook이 일반교재(Textbook)에 연결된 경우 Textbook 접근권한(public/member/premium)을
 *   서버에서 재판정한다(judgeTextbookAccess 재사용 — 클라이언트 role/premium 값 신뢰 금지).
 *   직접 URL(/listen-and-repeat?mode=official&bookId=..., /listen-repeat-books/:id) 우회도 이 함수가 차단.
 * - 문장 원문은 관리자가 저장한 ListenRepeatStep.sentences만 사용한다(OCR 금지, Webzine은 시각 교재).
 * - 반환은 sanitized 단계 데이터뿐이다(관리자 내부 URL/메타 금지).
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
    const stepId = String(body?.step_id || "").trim();
    const bookId = String(body?.book_id || "").trim();
    if (!stepId && !bookId) {
      return Response.json({ ok: false, error: "book_or_step_required" }, { status: 400 });
    }

    const service = base44.asServiceRole;

    // 1) 책/단계 확인(서비스 역할 — RLS 직접 읽기 차단 보완)
    let book: any = null;
    let step: any = null;
    if (stepId) {
      step = await service.entities.ListenRepeatStep.get(stepId).catch(() => null);
      if (!step || step.active === false) {
        return Response.json({ ok: true, allowed: false, reason: "NOT_FOUND" });
      }
      book = await service.entities.ListenRepeatBook.get(step.book_id).catch(() => null);
    } else {
      book = await service.entities.ListenRepeatBook.get(bookId).catch(() => null);
    }
    if (!book || book.active === false) {
      return Response.json({ ok: true, allowed: false, reason: "NOT_FOUND" });
    }

    // 2) 연결 교재 접근권한 재판정(연결된 교재가 있을 때만)
    if (String(book.textbook_id || "").trim()) {
      const textbook = await service.entities.Textbook.get(book.textbook_id).catch(() => null);
      if (!textbook || textbook.is_published === false) {
        return Response.json({ ok: true, allowed: false, reason: "NOT_FOUND" });
      }
      const statuses = await service.entities.UserAccountStatus.filter(
        { owner_user_id: user.id },
        "-created_date",
        1,
        0
      );
      const decision = judgeTextbookAccess(textbook, { user, accountStatus: statuses[0] || null });
      if (!decision.allowed) {
        return Response.json({
          ok: true,
          allowed: false,
          reason: decision.reason,
          access_type: textbook.access_type,
        });
      }
    }

    // 3) sanitized 단계 데이터(문장 원문은 저장된 sentences만)
    // 번역은 sentences와 같은 인덱스로만 제공한다(빈 문장 제거 시 어긋남 방지 = 쌍으로 필터).
    const sanitizeStep = (s: any) => {
      const rawSentences = Array.isArray(s.sentences) ? s.sentences : [];
      const rawTranslations = Array.isArray(s.sentence_translations) ? s.sentence_translations : [];
      const pairs = rawSentences
        .map((x: any, i: number) => ({
          text: String(x || ""),
          translation: String(rawTranslations[i] || ""),
        }))
        .filter((p: any) => p.text.trim());
      return {
        id: String(s.id || ""),
        step_number: Number(s.step_number) || 0,
        title: String(s.title || ""),
        description: String(s.description || ""),
        set_number: Number(s.set_number) || 0,
        set_title: String(s.set_title || ""),
        language: s.language === "en" ? "en" : "ko",
        sentences: pairs.map((p: any) => p.text),
        sentence_translations: pairs.map((p: any) => p.translation),
      };
    };

    let pages: any[] = [];
    if (stepId) {
      pages = [sanitizeStep(step)];
    } else {
      // SDK filter 응답은 배열 또는 {items:[...]} 두 형태 모두 가능하므로 공용 unwrap.
      const stepPage = await service.entities.ListenRepeatStep.filter(
        { book_id: book.id, active: true },
        { sort: "step_number", limit: 200 }
      );
      let list = (Array.isArray(stepPage) ? stepPage : stepPage?.items || []).sort(
        (a: any, b: any) => (Number(a.step_number) || 0) - (Number(b.step_number) || 0)
      );
      const pagesParam = String(body?.pages || "").trim();
      if (pagesParam) {
        const wanted = new Set(
          pagesParam
            .split(",")
            .map((n) => Number(n.trim()))
            .filter((n) => Number.isFinite(n) && n > 0)
        );
        if (!wanted.size) {
          return Response.json({ ok: false, error: "invalid_pages" }, { status: 400 });
        }
        list = list.filter((s: any) => wanted.has(Number(s.step_number) || 0));
      }
      pages = list.map(sanitizeStep);
    }

    return Response.json({
      ok: true,
      allowed: true,
      book: {
        id: String(book.id || ""),
        title: String(book.title || ""),
        english_title: String(book.english_title || ""),
        textbook_id: String(book.textbook_id || ""),
        textbook_title: String(book.textbook_title || ""),
        // 교재별 예외 설정 — true면 학생 화면에서 1페이지부터 음성 사용(기본 false = 1~2페이지 차단).
        enable_from_first_page: book.enable_from_first_page === true,
      },
      pages,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}