/**
 * constants.js — 가맹점 시스템에서 공통으로 쓰는 이름표·기본값
 */
import { GAME_CATALOG } from '@/lib/gameCatalog';

export const APPLY_STATUS = {
  pending: { label: '승인 대기', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  approved: { label: '승인 완료', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: '반려', tone: 'bg-slate-100 text-slate-500 border-slate-200' },
};

export const ACADEMY_STATUS = {
  active: { label: '운영 중', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  paused: { label: '휴원', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  closed: { label: '종료', tone: 'bg-slate-100 text-slate-500 border-slate-200' },
};

export const LEVELS = ['초급', '중급', '고급'];

export const LEVEL_TONE = {
  초급: 'bg-sky-50 text-sky-700 border-sky-200',
  중급: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  고급: 'bg-violet-50 text-violet-700 border-violet-200',
};

export const ATTENDANCE_STATUS = {
  present: { label: '출석', tone: 'bg-emerald-500 text-white', mark: 'O' },
  late: { label: '지각', tone: 'bg-amber-400 text-white', mark: '△' },
  absent: { label: '결석', tone: 'bg-rose-500 text-white', mark: 'X' },
  none: { label: '미체크', tone: 'bg-white text-slate-300 border border-slate-200', mark: '' },
};

/** 숙제로 낼 수 있는 게임(지금 바로 플레이 가능한 것만) */
export const HOMEWORK_GAMES = GAME_CATALOG.filter((g) => g.status === 'available').map((g) => ({
  code: g.code,
  name: g.name,
  levels: g.levels,
  area: (g.areas || [])[0] || '단어',
}));

/** AI 아바타 '하늘' 대화 주제 — /ai-tutor 화면의 시나리오와 같은 값 */
export const AI_SCENARIOS = [
  { id: 'intro', label: '첫 만남 · 자기소개' },
  { id: 'cafe', label: '카페에서 주문하기' },
  { id: 'direction', label: '길 묻고 찾아가기' },
  { id: 'daily', label: '오늘 하루 이야기' },
  { id: 'topik', label: 'TOPIK 말하기 연습' },
];

/** 방탈출 코스 — /escape 화면과 같은 값 */
export const ESCAPE_COURSES = [
  { id: '입문', label: '입문', desc: '밝은 미로 · 잠긴 문 3개' },
  { id: '초급', label: '초급', desc: '갈림길 미로 · 잠긴 문 5개' },
  { id: '중급', label: '중급', desc: '손전등 시야 · 잠긴 문 7개' },
  { id: 'TOPIK', label: 'TOPIK', desc: '손전등 · 잠긴 문 9개' },
];

/**
 * 가맹 기본 조건 — 본사가 가맹점마다 바꿀 수 있는 "예시 값"이다.
 * (금액은 확정된 계약 조건이 아니라 화면에서 직접 수정하는 기본값)
 */
export const DEFAULT_PLAN = {
  franchise_fee: 3000000,
  monthly_fee: 100000,
  royalty_per_student: 3000,
};

export const HQ_SESSION_KEY = 'kmc.hq.session.v1';
export const HQ_SESSION_HOURS = 12;
export const ACADEMY_SESSION_KEY = 'kmc.academy.session.v1';

export const REGIONS_KR = [
  '서울', '경기', '인천', '부산', '대구', '대전', '광주', '울산', '세종',
  '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주',
];

export const OVERSEAS_REGIONS = [
  '베트남', '중국', '일본', '태국', '인도네시아', '필리핀', '말레이시아',
  '우즈베키스탄', '몽골', '러시아', '미국', '호주', '기타 해외',
];

/** 가맹점 코드: KMC-001 형식 */
export function nextAcademyCode(academies) {
  let max = 0;
  for (const a of academies || []) {
    const m = /KMC-(\d+)/.exec(String(a.code || ''));
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `KMC-${String(max + 1).padStart(3, '0')}`;
}

/** 가맹점 전용 링크 (승인 시 발급) */
export function academyLink(code) {
  if (typeof window === 'undefined') return `#/academy/join/${encodeURIComponent(code || '')}`;
  // pathname 이 /index.html 로 끝나도 깔끔한 주소가 나오도록 정리한다.
  const path = window.location.pathname.replace(/index\.html$/i, '');
  const base = `${window.location.origin}${path}`;
  return `${base}#/academy/join/${encodeURIComponent(code || '')}`;
}
