/**
 * 회원 자격별 알림 발송 대상 — UI 라벨(클라이언트 전용).
 * 서버 분류 로직은 base44/shared/notificationSegmentUtils.ts 의 단일 원본을 사용한다.
 * 이 파일은 라벨/설명만 보관하며 분류 로직을 중복하지 않는다.
 */

export const SEGMENT_OPTIONS = [
  {
    value: "premium",
    label: "프리미엄 회원",
    desc: "현재 활성 프리미엄 구독 회원. 만료일이 이후면 활성으로 판단.",
  },
  {
    value: "free_education",
    label: "무료교육 승인 회원",
    desc: "무료교육 승인(free_education_student)이 true인 회원.",
  },
  {
    value: "free",
    label: "일반 무료회원",
    desc: "프리미엄·무료교육 승인 모두 아닌 회원. 관리자 제외.",
  },
  {
    value: "premium_or_free_education",
    label: "프리미엄 또는 무료교육 승인 회원",
    desc: "프리미엄 활성 또는 무료교육 승인 회원. 중복 사용자는 1명으로 집계.",
  },
  {
    value: "non_premium",
    label: "프리미엄이 아닌 회원",
    desc: "프리미엄 비활성 회원. 무료교육 승인 회원 포함.",
  },
  {
    value: "expiring_subscription",
    label: "구독 만료 예정 회원",
    desc: "만료일까지 7일 이하이면서 아직 활성인 프리미엄 회원. 만료일 없는 회원 제외.",
  },
  {
    value: "expired_subscription",
    label: "구독 만료 회원",
    desc: "구독 만료일이 현재보다 이전이고 활성 구독이 없는 회원.",
  },
];

export const SEGMENT_LABEL_BY_VALUE = Object.fromEntries(
  SEGMENT_OPTIONS.map((s) => [s.value, s.label])
);

export function getSegmentLabel(value) {
  return SEGMENT_LABEL_BY_VALUE[value] || value || "";
}

export function getSegmentDesc(value) {
  const found = SEGMENT_OPTIONS.find((s) => s.value === value);
  return found ? found.desc : "";
}