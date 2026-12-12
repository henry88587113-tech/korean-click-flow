import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import { fetchHeyzineCoverImage } from "../../shared/heyzineCover.ts";

// 🎧 공식 듣기교재 표지(썸네일) 해석 — 학생 카드/상단 표지용.
// 우선순위: 연결 교재 표지(textbook_cover_url) → 책 thumbnail_url 캐시 →
// Webzine(heyzine) oEmbed 대표 이미지를 서버에서 확인 후 thumbnail_url에 저장(캐시).
// 오직 active=true(공개) 책만 대상으로 하며, 표지 URL 외의 필드는 반환하지 않는다.
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const books = await svc.entities.ListenRepeatBook
      .filter({ active: true }, "sort_order", 100)
      .catch(() => []);

    let body = null;
    try {
      body = await req.json();
    } catch {
      body = null;
    }
    let wanted = books || [];
    const covers = {};
    const ids = Array.isArray(body?.book_ids)
      ? body.book_ids.filter((v) => typeof v === "string")
      : null;
    if (ids && ids.length) {
      wanted = wanted.filter((b) => ids.includes(b.id));
    }

    // 표지가 아직 없고 Webzine이 연결된 책만 oEmbed 확인(6개씩 병렬).
    const needFetch = wanted.filter(
      (b) => !(b.textbook_cover_url || b.thumbnail_url) && b.webzine_url
    );
    for (let i = 0; i < needFetch.length; i += 6) {
      const batch = needFetch.slice(i, i + 6);
      const results = await Promise.allSettled(
        batch.map((b) => fetchHeyzineCoverImage(String(b.webzine_url)))
      );
      for (let j = 0; j < batch.length; j++) {
        const url =
          results[j].status === "fulfilled" ? results[j].value || "" : "";
        if (!url) continue;
        covers[batch[j].id] = url;
        // 부분 업데이트로 캐시 저장 — 나머지 필드는 건드리지 않는다.
        await svc.entities.ListenRepeatBook
          .update(batch[j].id, { thumbnail_url: url })
          .catch(() => {});
      }
    }

    for (const b of wanted) {
      const url = b.textbook_cover_url || b.thumbnail_url || "";
      if (url) covers[b.id] = url;
    }
    // 이번에 oEmbed로 방금 확인된 표지도 응답에 포함(첫 방문 즉시 표시).
    return Response.json({ covers });
  } catch {
    return Response.json({ error: "cover_resolution_failed" }, { status: 500 });
  }
}