// Student Partner 시스템 공용 유틸리티.
// 파트너 코드: 국가 코드(ISO alpha-2) 2자리 + 4자리 일련번호. 예: MM0001, IN0001, VN0001.
// 알 수 없는 국가(XX) fallback은 금지한다. 승인 전에 유효 국가코드가 반드시 확정되어야 한다.

export function normalizePartnerCode(value: unknown): string {
  const code = String(value || '').trim().toUpperCase();
  return /^[A-Z]{2}\d{4}$/.test(code) ? code : '';
}

export function nextPartnerCode(prefix: string, existingCodes: string[]): string {
  const p = String(prefix || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(p) || p === 'XX') {
    throw new Error('invalid_partner_country_prefix');
  }

  let max = 0;
  for (const rawCode of existingCodes) {
    const code = normalizePartnerCode(rawCode);
    if (!code || !code.startsWith(p)) continue;
    const num = parseInt(code.slice(2), 10);
    if (!Number.isNaN(num) && num > max) max = num;
  }
  return `${p}${String(max + 1).padStart(4, '0')}`;
}