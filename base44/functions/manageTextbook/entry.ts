import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  TEXTBOOK_SUBJECTS,
  TEXTBOOK_LEVELS,
  TEXTBOOK_BOOK_TYPES,
  TEXTBOOK_ACCESS_TYPES,
  TEXTBOOK_VIEWER_TYPES,
  isValidTextbookSlug,
} from "../../shared/textbookCatalog.ts";
import { isHeyzineFlipbookUrl, fetchHeyzineCoverImage } from "../../shared/heyzineCover.ts";
import {
  getActiveListenRepeatStepsFlat,
  summarizeStepsByBook,
} from "../../shared/listenRepeatTextbook.ts";

/**
 * 관리자 전용 교재 관리 Backend Function.
 * 모든 action에서 base44.auth.me() + role === "admin"을 서버에서 검증하며,
 * Frontend AdminRoute만으로는 보장하지 않는다. 일반 사용자가 직접 호출하면 403.
 *
 * actions:
 *  - list:    교재 전체 목록(관리자용 전체 필드) + 교재별 로그인 회원 고유 열람자 수
 *  - create:  신규 교재 등록 (slug 중복 검사)
 *  - update:  교재 수정 (view_count는 클라이언트에서 수정 불가)
 *  - delete:  교재 삭제 + 관련 열람 기록 삭제
 *  - set_published: 공개/비공개 전환 (최초 공개 시 published_at 기록)
 *  - refresh_cover: Heyzine URL의 공식 oEmbed thumbnail로 표지 이미지를 다시 가져옴
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ ok: false, error: "forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || "");
    const service = base44.asServiceRole;

    if (action === "list") {
      const records = await service.entities.Textbook.list("-created_date", 500);
      const sorted = [...records].sort(
        (a: any, b: any) => Number(a.sort_order || 0) - Number(b.sort_order || 0)
      );
      // 교재별 로그인 회원 고유 열람자 수 (게스트 제외)
      let uniqueBy: Record<string, number> = {};
      try {
        const agg = await service.entities.TextbookView.aggregate({
          query: { owner_user_id: { $ne: "" } },
          groupBy: "textbook_id",
          countDistinct: "owner_user_id",
          limit: 1000,
        });
        const rows = agg?.rows || [];
        for (const row of rows) {
          const value = row.countDistinct_owner_user_id ?? row.distinct_owner_user_id ?? row.count ?? 0;
          uniqueBy[row.textbook_id] = Number(value) || 0;
        }
      } catch {
        uniqueBy = {};
      }
      // 🎧 일반교재 ↔ 듣기세트 연결 상태(관리자용). ListenRepeatBook.textbook_id가 Source of Truth.
      // 중복 active 연결은 삭제하지 않고 그대로 반환한다(UI에서 경고만 표시).
      let listenByTextbook: Record<string, any[]> = {};
      try {
        const allBooks = await service.entities.ListenRepeatBook.filter({}, "-created_date", 500, 0);
        const linked = allBooks.filter((b: any) => String(b.textbook_id || "").trim());
        const linkedIds = linked.map((b: any) => String(b.id));
        const steps = await getActiveListenRepeatStepsFlat(service, linkedIds);
        const stepSummary = summarizeStepsByBook(steps);
        for (const b of linked) {
          const tid = String(b.textbook_id);
          const stats = stepSummary.get(String(b.id)) || { page_count: 0, sentence_count: 0 };
          const entry = listenByTextbook[tid] || [];
          entry.push({
            id: String(b.id),
            title: String(b.title || ""),
            active: !!b.active,
            step_count: Number(b.step_count || 0),
            page_count: stats.page_count,
            sentence_count: stats.sentence_count,
            sort_order: Number(b.sort_order || 0),
          });
          listenByTextbook[tid] = entry;
        }
        for (const tid of Object.keys(listenByTextbook)) {
          listenByTextbook[tid].sort((a, b) => a.sort_order - b.sort_order);
        }
      } catch {
        listenByTextbook = {};
      }
      return Response.json({
        ok: true,
        items: sorted,
        unique_member_viewers: uniqueBy,
        listen_by_textbook: listenByTextbook,
      });
    }

    if (action === "create") {
      const data = normalizeTextbookInput(body?.data);
      const invalid = validateTextbookInput(data, true);
      if (invalid) return Response.json({ ok: false, error: invalid }, { status: 400 });

      const dup = await service.entities.Textbook.filter({ slug: data.slug }, "-created_date", 1, 0);
      if (dup.length > 0) return Response.json({ ok: false, error: "duplicate_slug" }, { status: 400 });

      // 표지 자동 추출: 관리자가 입력한 cover_image_url이 최우선이며, 비어 있고
      // Heyzine URL이 있으면 공식 oEmbed(thumbnail_url)로 자동 가져온다. 실패 시 빈 값 유지.
      if (!String(data.cover_image_url || "").trim() && isHeyzineFlipbookUrl(String(data.external_embed_url || ""))) {
        const autoCover = await fetchHeyzineCoverImage(String(data.external_embed_url));
        if (autoCover) data.cover_image_url = autoCover;
      }

      const now = new Date().toISOString();
      if (data.is_published && !data.published_at) data.published_at = now;
      const created = await service.entities.Textbook.create({ ...data, created_at: now });
      return Response.json({ ok: true, item: created });
    }

    if (action === "update" || action === "set_published") {
      const textbookId = String(body?.textbook_id || "");
      if (!textbookId) return Response.json({ ok: false, error: "textbook_id_required" }, { status: 400 });
      const existing = await service.entities.Textbook.get(textbookId);
      if (!existing) return Response.json({ ok: false, error: "not_found" }, { status: 404 });

      const patch: Record<string, unknown> = {};
      if (action === "set_published") {
        const published = body?.is_published === true;
        patch.is_published = published;
        if (published && !existing.published_at) patch.published_at = new Date().toISOString();
        if (!published) patch.published_at = null;
      } else {
        const data = normalizeTextbookInput(body?.data || {});
        const invalid = validateTextbookInput(data, false);
        if (invalid) return Response.json({ ok: false, error: invalid }, { status: 400 });
        for (const [key, value] of Object.entries(data)) {
          if (value !== undefined) patch[key] = value;
        }
        // view_count는 클라이언트 수정 불가(Backend 열람 집계 전용)
        delete patch.view_count;
        if (data.slug && data.slug !== existing.slug) {
          const dup = await service.entities.Textbook.filter({ slug: data.slug }, "-created_date", 5, 0);
          if (dup.some((r: any) => r.id !== textbookId)) {
            return Response.json({ ok: false, error: "duplicate_slug" }, { status: 400 });
          }
        }
        if (patch.is_published === true && !existing.published_at && !patch.published_at) {
          patch.published_at = new Date().toISOString();
        }
        // 표지 자동 추출(create와 동일 우선순위): 최종 cover가 비어 있고 Heyzine URL이 있을 때만
        const effectiveCover = String(patch.cover_image_url ?? existing.cover_image_url ?? "");
        if (!effectiveCover.trim()) {
          const embed = String(patch.external_embed_url ?? existing.external_embed_url ?? "");
          if (isHeyzineFlipbookUrl(embed)) {
            const autoCover = await fetchHeyzineCoverImage(embed);
            if (autoCover) patch.cover_image_url = autoCover;
          }
        }
      }

      const updated = await service.entities.Textbook.update(textbookId, patch);
      return Response.json({ ok: true, item: updated });
    }

    if (action === "delete") {
      const textbookId = String(body?.textbook_id || "");
      if (!textbookId) return Response.json({ ok: false, error: "textbook_id_required" }, { status: 400 });
      const existing = await service.entities.Textbook.get(textbookId);
      if (!existing) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
      await service.entities.TextbookView.deleteMany({ textbook_id: textbookId });
      await service.entities.Textbook.delete(textbookId);
      return Response.json({ ok: true });
    }

    if (action === "refresh_cover") {
      const textbookId = String(body?.textbook_id || "");
      if (!textbookId) return Response.json({ ok: false, error: "textbook_id_required" }, { status: 400 });
      const existing = await service.entities.Textbook.get(textbookId);
      if (!existing) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
      const embed = String(existing.external_embed_url || "");
      if (!isHeyzineFlipbookUrl(embed)) {
        return Response.json({ ok: false, error: "no_heyzine_url" }, { status: 400 });
      }
      const cover = await fetchHeyzineCoverImage(embed);
      if (!cover) {
        // 추출 실패 시에도 교재 자체는 손대지 않는다(등록/수정 실패 없음).
        return Response.json({ ok: false, error: "cover_fetch_failed" });
      }
      const updated = await service.entities.Textbook.update(textbookId, { cover_image_url: cover });
      return Response.json({ ok: true, cover_image_url: cover, item: updated });
    }

    return Response.json({ ok: false, error: "invalid_action" }, { status: 400 });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}

const ALLOWED_INPUT_FIELDS = [
  "slug",
  "title",
  "subtitle",
  "subject",
  "level",
  "level_label",
  "book_type",
  "series_name",
  "cover_image_url",
  "viewer_type",
  "external_embed_url",
  "access_type",
  "description",
  "page_count",
  "sort_order",
  "is_published",
  "published_at",
];

function normalizeTextbookInput(raw: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const key of ALLOWED_INPUT_FIELDS) {
    if (raw[key] === undefined) continue;
    if (key === "subtitle" || key === "level_label" || key === "series_name" || key === "cover_image_url" ||
        key === "external_embed_url" || key === "description") {
      out[key] = String(raw[key] ?? "").slice(0, 2000);
    } else if (key === "page_count" || key === "sort_order") {
      const n = Number(raw[key]);
      out[key] = Number.isFinite(n) ? n : key === "sort_order" ? 0 : undefined;
    } else {
      out[key] = raw[key];
    }
  }
  return out;
}

function validateTextbookInput(data: Record<string, unknown>, requireAll: boolean): string {
  if (requireAll) {
    if (!isValidTextbookSlug(String(data.slug || ""))) return "invalid_slug";
    if (!String(data.title || "").trim()) return "title_required";
    if (!TEXTBOOK_SUBJECTS.includes(String(data.subject))) return "invalid_subject";
    if (!TEXTBOOK_LEVELS.includes(String(data.level))) return "invalid_level";
    if (!TEXTBOOK_BOOK_TYPES.includes(String(data.book_type))) return "invalid_book_type";
    if (!TEXTBOOK_VIEWER_TYPES.includes(String(data.viewer_type))) return "invalid_viewer_type";
    if (!TEXTBOOK_ACCESS_TYPES.includes(String(data.access_type))) return "invalid_access_type";
    return "";
  }
  // update: 제공된 필드만 검증
  if ("slug" in data && data.slug !== undefined && !isValidTextbookSlug(String(data.slug))) return "invalid_slug";
  if ("subject" in data && data.subject !== undefined && !TEXTBOOK_SUBJECTS.includes(String(data.subject))) return "invalid_subject";
  if ("level" in data && data.level !== undefined && !TEXTBOOK_LEVELS.includes(String(data.level))) return "invalid_level";
  if ("book_type" in data && data.book_type !== undefined && !TEXTBOOK_BOOK_TYPES.includes(String(data.book_type))) return "invalid_book_type";
  if ("viewer_type" in data && data.viewer_type !== undefined && !TEXTBOOK_VIEWER_TYPES.includes(String(data.viewer_type))) return "invalid_viewer_type";
  if ("access_type" in data && data.access_type !== undefined && !TEXTBOOK_ACCESS_TYPES.includes(String(data.access_type))) return "invalid_access_type";
  return "";
}