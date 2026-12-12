import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { maskName } from '../../shared/certificateUtils.ts';

/**
 * 학생증 공개 진위 확인(비인증 공개).
 * - verification_code 또는 card_serial 로 조회.
 * - 소유자 개인정보는 이름 일부 마스킹만 노출, photo/이메일 미노출.
 * - 유효/만료/취소 여부와 발급·만료일, 발급기관, 등급만 반환.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const url = new URL(req.url);
    const code = (body?.code || url.searchParams.get('code') || '').trim();
    if (!code) return Response.json({ valid: false, reason: 'no_code' });

    // verification_code 우선, 없으면 card_serial
    let card = null;
    try {
      const byCode = await svc.entities.StudentCard.filter({ verification_code: code });
      card = (Array.isArray(byCode) ? byCode : [])[0] || null;
    } catch {}
    if (!card) {
      try {
        const bySerial = await svc.entities.StudentCard.filter({ card_serial: code });
        card = (Array.isArray(bySerial) ? bySerial : [])[0] || null;
      } catch {}
    }

    if (!card) return Response.json({ valid: false, reason: 'not_found' });

    let status = card.status;
    let valid = status === 'active';
    if (status === 'active' && card.expires_at) {
      if (new Date(card.expires_at).getTime() < Date.now()) { status = 'expired'; valid = false; }
    }

    return Response.json({
      valid,
      type: 'student_card',
      status,
      holder_name_masked: maskName(card.holder_name),
      card_serial: card.card_serial || '',
      level_label: card.level_label || '',
      nationality_label: card.nationality_label || '',
      issued_at: card.issued_at || '',
      expires_at: card.expires_at || '',
      revoked_at: card.revoked_at || null,
      issuer: '코리언클릭 국제교육원',
    });
  } catch (error) {
    return Response.json({ valid: false, reason: 'error', error: (error as Error).message });
  }
}