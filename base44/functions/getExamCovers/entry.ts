import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { fetchHeyzineCoverImage } from '../../shared/heyzineCover.ts';

// 말문클릭 한국어 시험 — 카드 표지(썸네일) 해석 전용 함수.
// 표지는 새로 만들거나 저장하지 않는다. 이미 등록된 문제지 정보를 그대로 재사용한다.
//   우선순위: 웹진(Heyzine) 대표 이미지(= 실제 인쇄 표지) → 등록된 PDF 첫 페이지(서명 URL) → 없음
// 접근 규칙은 시험 목록과 동일하다: 비관리자는 공개(published) 시험의 표지만 받고,
// 레벨테스트 세트(is_level_test=true)는 어떤 경우에도 반환하지 않는다.
const THUMB_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_IDS = 60;
const thumbCache = new Map<string, { url: string; at: number }>();

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== 'POST') {
      return Response.json({ error: 'method_not_allowed' }, { status: 405 });
    }

    const base44 = createClientFromRequest(req);
    // 비회원(401)은 공개 시험 표지만 볼 수 있으므로 로그인 없이도 호출을 허용한다.
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    const body = await req.json().catch(() => ({}));
    const ids = Array.isArray(body?.exam_ids)
      ? body.exam_ids.filter((v: unknown) => typeof v === 'string').slice(0, MAX_IDS)
      : [];

    const svc = base44.asServiceRole;
    const isAdmin = user?.role === 'admin';
    const page = await svc.entities.Exam.list({ sort: 'sort_order', limit: 300 });
    const all = Array.isArray(page) ? page : page.items || [];
    const visible = all.filter(
      (e: any) => e.is_level_test !== true && (isAdmin || e.status === 'published')
    );
    const wanted = ids.length ? visible.filter((e: any) => ids.includes(e.id)) : visible;

    // 1) 웹진 대표 이미지 — 아직 확인하지 않았거나 캐시가 만료된 항목만 6개씩 병렬 확인
    const now = Date.now();
    const needThumb = wanted.filter((e: any) => {
      if (!e.webzine_url) return false;
      const hit = thumbCache.get(String(e.webzine_url));
      return !hit || now - hit.at > THUMB_TTL_MS;
    });
    for (let i = 0; i < needThumb.length; i += 6) {
      const batch = needThumb.slice(i, i + 6);
      const results = await Promise.allSettled(
        batch.map((e: any) => fetchHeyzineCoverImage(String(e.webzine_url)))
      );
      results.forEach((r, j) => {
        const url = r.status === 'fulfilled' ? r.value || '' : '';
        thumbCache.set(String(batch[j].webzine_url), { url, at: Date.now() });
      });
    }

    const covers: Record<string, { kind: string; url: string }> = {};
    for (const e of wanted) {
      const hit = e.webzine_url ? thumbCache.get(String(e.webzine_url)) : null;
      if (hit?.url && Date.now() - hit.at <= THUMB_TTL_MS) {
        covers[e.id] = { kind: 'webzine', url: hit.url };
        continue;
      }
      // 2) PDF만 등록된 시험 → 첫 페이지를 표지로 쓰도록 제한 수명 서명 URL만 내려준다.
      if (e.pdf_file_uri) {
        const signed = await svc.integrations.Core.CreateFileSignedUrl({
          file_uri: e.pdf_file_uri,
          expires_in: 3600,
        }).catch(() => null);
        if (signed?.signed_url) {
          covers[e.id] = { kind: 'pdf', url: signed.signed_url };
          continue;
        }
      }
      covers[e.id] = { kind: 'none', url: '' };
    }

    return Response.json({ covers });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}