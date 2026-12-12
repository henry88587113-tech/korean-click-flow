export { LEVEL_LABELS } from "@/lib/levelLabels";

export const PREMIUM_LABELS = {
  free: "무료",
  premium: "프리미엄",
  expired: "만료",
};

export const COMPLETION_LABELS = {
  completed: "완료",
  quit: "중단",
  timeout: "시간 초과",
  error: "오류",
};

export const GAME_TYPE_LABELS = {
  typing: "타이핑",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 나열",
  card_flip: "카드 뒤집기",
  spelling: "스펠링",
  image_click: "이미지 클릭",
  verb_typing: "동사 타이핑",
  tikitaka: "티키타카",
  word_rush: "단어 폭주",
  listening: "듣기",
  wrong_sentence: "틀린 문장 찾기",
  listening_dictation: "듣기 받아쓰기",
};

export function getDisplayName(member) {
  return (
    member?.profile?.english_name ||
    member?.profile?.nickname ||
    member?.user?.full_name ||
    member?.user?.email ||
    "이름 없음"
  );
}

/**
 * 회원 관리 기본 목록용 회원 구분 라벨.
 * premium_status 기준: premium → 유료회원, expired → 만료회원, 그 외 → 무료회원.
 * 무료교육 승인 여부 등 상세 정보는 상세보기(MemberDetailSheet)에서 유지된다.
 */
export function getMemberTypeLabel(member) {
  const s = member?.status?.premium_status;
  if (s === "premium") return "유료회원";
  if (s === "expired") return "만료회원";
  return "무료회원";
}

export function getMemberStatus(member) {
  if (!member?.profile) return "프로필 없음";
  if (!member?.status) return "계정 상태 확인 전";
  return "정상";
}

export function formatDuration(seconds) {
  const s = Number(seconds);
  if (!s || s <= 0 || isNaN(s)) return "기록 없음";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}시간 ${m}분`;
  if (m > 0) return `${m}분`;
  return `${Math.floor(s)}초`;
}

export function formatScore(avg) {
  if (avg === null || avg === undefined || isNaN(avg) || !isFinite(avg))
    return "기록 없음";
  return `${Math.round(avg)}점`;
}

export function formatDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function formatDateTime(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}