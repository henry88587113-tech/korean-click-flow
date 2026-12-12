// Partner Dashboard V2 공용 유틸 (프론트엔드 전용, 백엔드 로직 미관여)

export function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? "—" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// 이메일 로컬파트 마스킹: henry7923@naver.com → h****@naver.com
export function maskEmail(email) {
  if (!email || email === "—") return "—";
  const at = email.indexOf("@");
  if (at < 1) return email;
  return `${email.slice(0, 1)}****${email.slice(at)}`;
}

// ISO 시각이 현재 연·월에 해당하는지 (이번달 신규/전환 집계용)
export function isThisMonth(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

// 최근 7일(오늘 포함) 가입 일별 카운트. 가입 데이터만 사용(클릭은 별도).
export function last7DaySignupCounts(referrals) {
  const days = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    days.push({ date: d, label: `${d.getMonth() + 1}/${d.getDate()}`, count: 0 });
  }
  for (const r of (Array.isArray(referrals) ? referrals : [])) {
    const rd = new Date(r.signup_at);
    if (isNaN(rd.getTime())) continue;
    rd.setHours(0, 0, 0, 0);
    const m = days.find((d) => d.date.getTime() === rd.getTime());
    if (m) m.count++;
  }
  return days;
}