import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  TV_CATEGORIES,
  isValidTvCategory,
  parseYouTubeVideoId,
  getYouTubeThumbnailUrl,
} from "../../shared/youtubeVideo.ts";

// 말문클릭 TV 관리자 전용 영상 관리 Backend Function.
// 모든 action에서 base44.auth.me() + role === "admin"을 서버에서 검증한다 (Frontend AdminRoute만으로는 불충분).
//
// actions:
//  - list:    전체 영상 목록 (관리자용, 비공개 포함)
//  - create:  신규 영상 등록 (YouTube URL 서버 검증 → 영상 ID 서버 추출, slug 자동 생성·중복 검사)
//  - update:  영상 수정 (slug는 유지, YouTube URL 변경 시 영상 ID 재추출)
//  - delete:  영상 삭제 (VideoPost만 삭제, 다른 Entity cascade 삭제 없음)
//  - set_published: 공개/비공개 전환 (최초 공개 시 published_at 기록)
//
// 보안 정책:
//  - DB에는 raw iframe/HTML을 저장하지 않고 youtube_url + youtube_video_id만 저장한다.
//  - 허용 도메인(youtube.com / www.youtube.com / m.youtube.com / youtu.be) 외 저장을 거부한다.

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 2000;

function isValidHttpUrl(raw) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    new URL(trimmed);
    return true;
  } catch {
    return false;
  }
}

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
      const records = await service.entities.VideoPost.list("-created_date", 500);
      const sorted = [...(records || [])].sort(
        (a: any, b: any) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0)
      );
      return Response.json({
        ok: true,
        videos: sorted.map((v: any) => ({ ...v })),
      });
    }

    // 공통 필드 검증 (create / update)
    const validateFields = (input: any, { requireUrl = true } = {}) => {
      const errors: string[] = [];
      const title = String(input?.title ?? "").trim();
      const category = String(input?.category ?? "").trim();
      const description = String(input?.description ?? "").trim();
      const youtubeUrl = String(input?.youtube_url ?? "").trim();
      const customThumb = String(input?.custom_thumbnail_url ?? "").trim();
      const sortOrder = Number(input?.sort_order ?? 0);

      if (!title || title.length > MAX_TITLE) errors.push("invalid_title");
      if (!isValidTvCategory(category)) errors.push("invalid_category");
      if (description.length > MAX_DESCRIPTION) errors.push("invalid_description");
      if (requireUrl && !youtubeUrl) errors.push("missing_youtube_url");
      if (youtubeUrl) {
        const videoId = parseYouTubeVideoId(youtubeUrl);
        if (!videoId) errors.push("invalid_youtube_url");
      }
      if (customThumb && !isValidHttpUrl(customThumb)) errors.push("invalid_thumbnail_url");
      if (!Number.isFinite(sortOrder) || sortOrder < 0 || sortOrder > 99999) errors.push("invalid_sort_order");

      return {
        errors,
        title,
        category,
        description,
        youtubeUrl,
        customThumb: customThumb || null,
        sortOrder: Number.isFinite(sortOrder) ? Math.floor(sortOrder) : 0,
      };
    };

    const buildSlug = async (category: string, videoId: string) => {
      const base = `${category}-${videoId}`.toLowerCase();
      const existing = await service.entities.VideoPost.filter(
        { slug: base },
        undefined,
        1
      ).catch(() => []);
      if (!existing || existing.length === 0) return base;
      let n = 2;
      for (;;) {
        const candidate = `${base}-${n}`;
        const dup = await service.entities.VideoPost.filter(
          { slug: candidate },
          undefined,
          1
        ).catch(() => []);
        if (!dup || dup.length === 0) return candidate;
        n += 1;
        if (n > 50) return `${base}-${Date.now()}`;
      }
    };

    if (action === "create") {
      const v = validateFields(body?.data || {}, { requireUrl: true });
      if (v.errors.length > 0) {
        return Response.json({ ok: false, error: v.errors[0] }, { status: 400 });
      }
      const videoId = parseYouTubeVideoId(v.youtubeUrl) as string;
      const isPublished = !!body?.data?.is_published;
      const slug = await buildSlug(v.category, videoId);
      const record = await service.entities.VideoPost.create({
        title: v.title,
        slug,
        category: v.category,
        description: v.description,
        youtube_url: v.youtubeUrl,
        youtube_video_id: videoId,
        custom_thumbnail_url: v.customThumb,
        is_published: isPublished,
        published_at: isPublished ? new Date().toISOString() : null,
        sort_order: v.sortOrder,
        view_count: 0,
      });
      return Response.json({ ok: true, video: record });
    }

    if (action === "update") {
      const id = String(body?.id || "");
      if (!id) return Response.json({ ok: false, error: "missing_id" }, { status: 400 });
      const existing = await service.entities.VideoPost.get(id);
      if (!existing) return Response.json({ ok: false, error: "not_found" }, { status: 404 });

      const v = validateFields(body?.data || {}, { requireUrl: true });
      if (v.errors.length > 0) {
        return Response.json({ ok: false, error: v.errors[0] }, { status: 400 });
      }
      const videoId = parseYouTubeVideoId(v.youtubeUrl) as string;
      const wasPublished = !!existing.is_published;
      const isPublished = body?.data?.is_published === undefined ? wasPublished : !!body?.data?.is_published;

      await service.entities.VideoPost.update(id, {
        title: v.title,
        category: v.category,
        description: v.description,
        youtube_url: v.youtubeUrl,
        youtube_video_id: videoId,
        custom_thumbnail_url: v.customThumb,
        is_published: isPublished,
        published_at:
          !wasPublished && isPublished ? new Date().toISOString() : existing.published_at || null,
        sort_order: v.sortOrder,
      });
      return Response.json({ ok: true });
    }

    if (action === "delete") {
      const id = String(body?.id || "");
      if (!id) return Response.json({ ok: false, error: "missing_id" }, { status: 400 });
      // VideoPost만 삭제 — 다른 Entity cascade 삭제 없음
      await service.entities.VideoPost.delete(id);
      return Response.json({ ok: true });
    }

    if (action === "set_published") {
      const id = String(body?.id || "");
      const published = !!body?.published;
      if (!id) return Response.json({ ok: false, error: "missing_id" }, { status: 400 });
      const existing = await service.entities.VideoPost.get(id);
      if (!existing) return Response.json({ ok: false, error: "not_found" }, { status: 404 });
      await service.entities.VideoPost.update(id, {
        is_published: published,
        published_at:
          published && !existing.published_at ? new Date().toISOString() : existing.published_at || null,
      });
      return Response.json({ ok: true });
    }

    return Response.json({ ok: false, error: "unknown_action" }, { status: 400 });
  } catch (error) {
    return Response.json(
      { ok: false, error: error?.message || "internal_error" },
      { status: 500 }
    );
  }
}