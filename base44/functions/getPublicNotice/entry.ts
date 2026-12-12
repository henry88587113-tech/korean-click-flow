import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// 공개 공지사항 단건 조회 (서버 단 공개 판정).
// - isPublished === true 이고 publishAt 도달 시만 반환, 그 외·미존재는 404
// - 공개 필드만 DTO로 가공하여 반환
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const id = body?.id;
    if (!id || typeof id !== "string") {
      return Response.json({ error: "id is required" }, { status: 400 });
    }
    const svc = base44.asServiceRole;
    const n = await svc.entities.Notice.get(id).catch(() => null);
    if (!n) return Response.json({ error: "not found" }, { status: 404 });
    const now = Date.now();
    if (!n.isPublished) return Response.json({ error: "not found" }, { status: 404 });
    if (n.status === "draft") return Response.json({ error: "not found" }, { status: 404 });
    if (n.publishAt) {
      const t = new Date(n.publishAt).getTime();
      if (!Number.isNaN(t) && t > now) return Response.json({ error: "not found" }, { status: 404 });
    }
    return Response.json({
      notice: {
        id: n.id,
        title: n.title || "",
        content: n.content || "",
        category: n.category || "공지",
        imageUrls: Array.isArray(n.imageUrls) ? n.imageUrls : [],
        youtubeUrl: n.youtubeUrl || "",
        embedUrl: n.embedUrl || "",
        isPinned: !!n.isPinned,
        publishAt: n.publishAt || "",
        eventStartAt: n.eventStartAt || "",
        eventEndAt: n.eventEndAt || "",
        viewCount: Number(n.viewCount) || 0,
        created_date: n.created_date || "",
        updated_date: n.updated_date || ""
      }
    });
  } catch (error) {
    return Response.json({ error: error?.message || "internal error" }, { status: 500 });
  }
}