import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// 공지사항 조회수 증가 (서버 단 공개 판정 포함).
// - 미존재/비공개/미래 예약 공지는 404 처리 (조회수 미증가)
// - 서버에서 기존 값에 1만 증가 (클라이언트가 전달한 viewCount 값은 무시)
// - 음수/임의 값 덮어쓰기 불가
// ※ 사용자/세션 단위 중복 증가 방지는 클라이언트(sessionStorage)에서 1차 처리한다.
//   익명 사용자의 서버 단 per-user 중복 방지는 신뢰 가능한 저장소가 없어 제한된다.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const noticeId = body?.noticeId;
    if (!noticeId || typeof noticeId !== "string") {
      return Response.json({ error: "noticeId is required" }, { status: 400 });
    }
    const svc = base44.asServiceRole;
    const notice = await svc.entities.Notice.get(noticeId).catch(() => null);
    if (!notice) return Response.json({ error: "not found" }, { status: 404 });
    // 비공개 또는 미래 예약 공지는 조회수 미증가
    if (!notice.isPublished) return Response.json({ error: "not found" }, { status: 404 });
    if (notice.publishAt) {
      const t = new Date(notice.publishAt).getTime();
      if (!Number.isNaN(t) && t > Date.now()) return Response.json({ error: "not found" }, { status: 404 });
    }
    // 서버에서 기존 값 + 1 만 증가 (클라이언트 값 무시, 음수/임의 값 차단)
    const next = (Number(notice.viewCount) || 0) + 1;
    await svc.entities.Notice.update(noticeId, { viewCount: next });
    return Response.json({ ok: true, viewCount: next });
  } catch (error) {
    return Response.json({ error: error?.message || "internal error" }, { status: 500 });
  }
}