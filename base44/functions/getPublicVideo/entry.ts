import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { getYouTubeThumbnailUrl } from "../../shared/youtubeVideo.ts";

// 말문클릭 TV 공개 영상 단건 조회 + 관련 영상.
// - slug 기준 조회, is_published === true 영상만 반환 (비공개는 미존재 취급 → 404)
// - related: 같은 category 우선, 부족하면 최신 다른 카테고리로 채움. 최대 3개, 현재 영상 제외, published만.
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "method_not_allowed" }, { status: 405 });
    }
    const body = await req.json().catch(() => ({}));
    const slug = String(body?.slug || "").trim();
    if (!slug) {
      return Response.json({ video: null, related: [] });
    }

    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const list = await svc.entities.VideoPost.filter(
      { is_published: true },
      "-published_at",
      200
    ).catch(() => []);

    const toDto = (v) => ({
      id: v.id,
      title: v.title || "",
      slug: v.slug || "",
      category: v.category || "",
      description: v.description || "",
      youtube_video_id: v.youtube_video_id || "",
      thumbnail_url: v.custom_thumbnail_url || getYouTubeThumbnailUrl(v.youtube_video_id || ""),
      published_at: v.published_at || "",
      created_date: v.created_date || "",
      view_count: Number(v.view_count) || 0,
    });

    const current = (list || []).find((v) => v.slug === slug);
    if (!current) {
      return Response.json({ video: null, related: [] });
    }

    const others = (list || []).filter((v) => v.id !== current.id);
    const sameCategory = others.filter((v) => v.category === current.category);
    const rest = others
      .filter((v) => v.category !== current.category)
      .sort(
        (a, b) =>
          new Date(b.published_at || b.created_date || 0).getTime() -
          new Date(a.published_at || a.created_date || 0).getTime()
      );
    const related = [...sameCategory, ...rest]
      .slice(0, 3)
      .map(toDto);

    return Response.json({ video: toDto(current), related });
  } catch (error) {
    return Response.json(
      { error: error?.message || "internal_error" },
      { status: 500 }
    );
  }
}