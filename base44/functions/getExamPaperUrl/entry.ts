import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// 말문클릭 한국어 시험 — 문제지 서명 URL 재발급.
// - 비공개 저장소의 문제지 PDF는 서버에서 권한을 확인한 뒤 제한된 수명(1시간)의 서명 URL로만 제공한다.
// - 공개 시험이거나 이미 응시 기록이 있는 학습자(또는 관리자)에게만 발급한다.

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const payload = await req.json().catch(() => ({}));
    const examId = String(payload.exam_id || '').trim();
    if (!examId) return Response.json({ error: 'exam_id is required' }, { status: 400 });

    const svc = base44.asServiceRole;
    const exam = await svc.entities.Exam.get(examId).catch((e) =>
      e.status === 404 ? null : Promise.reject(e)
    );
    if (!exam) return Response.json({ error: 'Not found' }, { status: 404 });

    if (exam.status !== 'published' && user.role !== 'admin') {
      const mine = await svc.entities.ExamAttempt.count({
        exam_id: examId,
        owner_user_id: user.id,
      });
      if (!mine) return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    let pdfUrl = '';
    if (exam.pdf_file_uri) {
      const signed = await svc.integrations.Core.CreateFileSignedUrl({
        file_uri: exam.pdf_file_uri,
        expires_in: 3600,
      }).catch(() => null);
      pdfUrl = signed?.signed_url || '';
    }

    return Response.json({
      ok: true,
      pdf_url: pdfUrl,
      webzine_url: exam.webzine_url || '',
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}