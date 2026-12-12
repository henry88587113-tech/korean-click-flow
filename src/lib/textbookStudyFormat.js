/**
 * 교재 학습관리 표시 헬퍼 (학생 UI 전용).
 * 기존 게임 시간 helper는 수정하지 않고 별도로 둔다.
 */

/** 초 → "45초" / "8분" / "1시간 12분" 형식. t는 i18n 번역 함수. */
export function formatStudySeconds(totalSeconds, t) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (s < 60) return t ? t("p2.myLearning.durationSec", { count: s }) : `${s}초`;
  const minutes = Math.floor(s / 60);
  const hours = Math.floor(minutes / 60);
  if (hours <= 0) return t ? t("p2.myLearning.durationMin", { count: minutes }) : `${minutes}분`;
  const rest = minutes % 60;
  if (rest <= 0) return t ? t("p2.myLearning.durationHour", { count: hours }) : `${hours}시간`;
  return t
    ? t("p2.myLearning.durationHourMin", { hours, minutes: rest })
    : `${hours}시간 ${rest}분`;
}

/** ISO datetime → "2026.10.11" (표시 불가 시 빈 문자열). */
export function formatStudyDate(iso) {
  if (!iso) return "";
  const ms = new Date(iso).getTime();
  if (isNaN(ms)) return "";
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}