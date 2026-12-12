import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// 공개 공지사항 목록 조회 (서버 단 공개 판정).
// - isPublished === true 이고 publishAt 이 도달한 공지만 반환
// - 비공개/미래 예약 공지는 절대 반환하지 않음
// - 공개 필드만 DTO로 가공하여 반환 (비밀 정답 등 민감 필드 미포함)
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const limit = Math.max(1, Math.min(Number(body?.limit) || 50, 50));
    const svc = base44.asServiceRole;
    const list = await svc.entities.Notice.filter({}, "-created_date", 200).catch(() => []);
    const now = Date.now();
    const visible = (list || []).filter((n) => {
      if (!n || !n.isPublished) return false;
      if (n.status === "draft") return false;
      if (n.publishAt) {
        const t = new Date(n.publishAt).getTime();
        if (!Number.isNaN(t) && t > now) return false;
      }
      return true;
    });
    // 정렬 시각: publishAt 우선, 없으면 created_date (updated_date 미사용)
    const getSortTime = (n) => new Date(n.publishAt || n.created_date || 0).getTime() || 0;
    // 공개 가능한 전체를 최신순 정렬 후, 최신 1건을 첫 카드로 고정.
    // 최신 공지가 이미 pinned라면 중복 표시하지 않는다.
    const newestFirst = [...visible].sort((a, b) => getSortTime(b) - getSortTime(a));
    const newestNotice = newestFirst[0];
    const remaining = newestFirst.filter((n) => n.id !== newestNotice?.id);
    const pinned = remaining.filter((n) => n.isPinned);
    const normal = remaining.filter((n) => !n.isPinned);
    const sorted = newestNotice ? [newestNotice, ...pinned, ...normal] : [];
    const out = sorted.slice(0, limit).map((n) => ({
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
    }));
    return Response.json({ notices: out });
  } catch (error) {
    return Response.json({ error: error?.message || "internal error" }, { status: 500 });
  }
}