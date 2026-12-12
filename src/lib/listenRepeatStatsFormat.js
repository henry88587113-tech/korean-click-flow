// 🎧 듣고 따라 말하기 학습이력 포맷/집계 유틸(순수 함수, 클라이언트 전용).

// 초 → "32분" / "4시간 18분" 형태
export function formatStudySeconds(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (s < 60) return s > 0 ? `${s}초` : "0분";
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  if (hours > 0) return minutes > 0 ? `${hours}시간 ${minutes}분` : `${hours}시간`;
  return `${minutes}분`;
}

// KST 날짜(YYYY-MM-DD). 한국은 DST가 없으므로 고정 +9h 오프셋.
export function localDateString(iso) {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

// "10월 21일" 표시
export function formatDateLabel(iso) {
  const d = localDateString(iso);
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return `${m}월 ${day}일`;
}

// KST 기준 주 시작(월요일 00:00) UTC ms
export function weekStartTsMs(nowMs = Date.now()) {
  const d = localDateString(new Date(nowMs).toISOString());
  const [y, m, day] = d.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  const back = (dow + 6) % 7;
  return Date.UTC(y, m - 1, d - back) - 9 * 60 * 60 * 1000;
}

// 이번 주 vs 지난 주 비교
export function compareWeeks(thisWeek, lastWeek) {
  const diffSeconds = (thisWeek.seconds || 0) - (lastWeek.seconds || 0);
  const sign = diffSeconds > 0 ? "+" : diffSeconds < 0 ? "-" : "";
  return {
    secondsDiff: diffSeconds,
    secondsDiffLabel: diffSeconds === 0 ? "같아요" : `${sign}${Math.abs(Math.round(diffSeconds / 60))}분`,
    playsDiff: (thisWeek.plays || 0) - (lastWeek.plays || 0),
    daysDiff: (thisWeek.days || 0) - (lastWeek.days || 0),
  };
}

// 최근 이력 한 줄 라벨: "SET 2 · PAGE 3~4" / "3~4페이지"
export function rangeLabelFromNumbers(numbers) {
  const sorted = [...(numbers || [])].map(Number).filter((n) => n > 0).sort((a, b) => a - b);
  if (!sorted.length) return "";
  const parts = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i <= sorted.length; i++) {
    const cur = sorted[i];
    if (cur !== prev + 1) {
      parts.push(start === prev ? `${start}` : `${start}~${prev}`);
      start = cur;
    }
    prev = cur;
  }
  return `${parts.join(", ")}페이지`;
}