const ISO3 = { KOR:'KR', MMR:'MM', IND:'IN', VNM:'VN', PHL:'PH', JPN:'JP', CHN:'CN', THA:'TH', IDN:'ID', MNG:'MN', USA:'US' };
const NAMES = { KOREA:'KR', 'SOUTH KOREA':'KR', MYANMAR:'MM', BURMA:'MM', INDIA:'IN', VIETNAM:'VN', PHILIPPINES:'PH', JAPAN:'JP', CHINA:'CN', THAILAND:'TH', INDONESIA:'ID', MONGOLIA:'MN', USA:'US', 'UNITED STATES':'US' };
export function normalizeCertificateCountry(value) {
  const raw=String(value||'').trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(raw)) return raw;
  if (/^[A-Z]{3}$/.test(raw)) return ISO3[raw]||null;
  return NAMES[raw]||null;
}
export function resolveCertificateFlagUrl(value, fallback='') {
  const iso=normalizeCertificateCountry(value);
  return iso ? `https://flagcdn.com/h240/${iso.toLowerCase()}.png` : fallback;
}
