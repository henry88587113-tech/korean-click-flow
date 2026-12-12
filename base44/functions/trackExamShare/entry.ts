import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  VALID_SHARE_EVENTS,
  kstDayKey,
  normalizeShareChannel,
} from '../../shared/examCommunity.ts';

// 시험 공유 버튼 사용/공유 링크 방문 집계.
// - 공개된 일반 시험만 대상(비공개·레벨테스트 차단).
// - 같은 사람(회원 ID·익명 방문 키) + 같은 시험 + 같은 이벤트 + 같은 날(KST)은 1건만 저장해
//   새로고침·반복 클릭으로 수치가 부풀지 않는다.
// - 개인정보(이름·이메일·IP 원문)는 저장하지 않고 익명 해시 키만 쓴다.
const json = (d: unknown, s = 200) => Response.json(d, { status: s });

async function fingerprint(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `v:${hex.slice(0, 24)}`;
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));

    const body = await req.json().catch(() => ({}));
    const examId = String(body.exam_id || '');
    const eventType = String(body.event_type || '');
    if (!examId) return json({ ok: false, error: 'exam_id_required' }, 400);
    if (!VALID_SHARE_EVENTS.includes(eventType)) return json({ ok: false, error: 'invalid_event_type' }, 400);
    const channel = normalizeShareChannel(body.channel);

    const svc = base44.asServiceRole;
    const exam = await svc.entities.Exam.get(examId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!exam) return json({ ok: false, error: 'exam_not_found' }, 404);
    if (exam.is_level_test === true) return json({ ok: false, error: 'level_test_not_shareable' }, 403);
    if (exam.status !== 'published') return json({ ok: false, error: 'exam_not_published' }, 403);

    const visitorKey = typeof body.visitor_key === 'string' ? body.visitor_key.slice(0, 80) : '';
    const actorKey = user?.id
      ? `u:${user.id}`
      : await fingerprint(visitorKey || `${req.headers.get('user-agent') || ''}|${req.headers.get('x-forwarded-for') || ''}`);

    const day = kstDayKey();
    const existing = await svc.entities.ExamShareEvent.filter(
      { exam_id: examId, event_type: eventType, actor_key: actorKey, dedupe_day: day },
      { sort: '-created_date', limit: 1 }
    );
    const already = (Array.isArray(existing) ? existing : existing?.items || []).length > 0;

    if (!already) {
      await svc.entities.ExamShareEvent.create({
        exam_id: examId,
        event_type: eventType,
        channel,
        actor_key: actorKey,
        dedupe_day: day,
        schema_version: 1,
      });
    }

    const [shareClicks, linkVisits] = await Promise.all([
      svc.entities.ExamShareEvent.count({ exam_id: examId, event_type: 'share_click' }).catch(() => 0),
      svc.entities.ExamShareEvent.count({ exam_id: examId, event_type: 'link_visit' }).catch(() => 0),
    ]);

    return json({ ok: true, counted: !already, share_clicks: shareClicks, link_visits: linkVisits });
  } catch (e) {
    return json({ ok: false, error: 'internal_error' }, 500);
  }
}