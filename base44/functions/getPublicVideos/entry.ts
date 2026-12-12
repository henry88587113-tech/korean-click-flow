import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import { getYouTubeThumbnailUrl } from "../../shared/youtubeVideo.ts";

// 말문클릭 TV 공개 영상 목록 조회 (서버 단 공개 판정).
// - is_published === true 영상만 반환 (비공개 영상은 절대 반환하지 않음)
// - 공개 필드만 DTO로 가공 (Entity 직접 read는 관리자 전용)
// - 정렬: sort_order 오름차순 → published_at 내림차순
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const list = await svc.entities.VideoPost.filter(
      { is_published: true },
      "-published_at",
      200
    ).catch(() => []);

    const sorted = [...(list || [])].sort((a, b) => {
      const so = (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0);
      if (so !== 0) return so;
      return (
        new Date(b.published_at || b.created_date || 0).getTime() -
        new Date(a.published_at || a.created_date || 0).getTime()
      );
    });

    const videos = sorted.map((v) => ({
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
    }));

    return Response.json({ videos });
  } catch (error) {
    return Response.json(
      { error: error?.message || "internal_error" },
      { status: 500 }
    );
  }
}