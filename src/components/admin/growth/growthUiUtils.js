import { GAME_CATALOG, LEVEL_LABELS } from "@/lib/gameCatalog";
import { ISO_COUNTRIES } from "@/lib/isoCountries";

/**
 * 학습 성장 분석 공통 UI 유틸 (관리자/학생 공용).
 * 임계값 판정은 서버(shared/learningGrowth)가 내려준 status 문자열을 그대로 사용한다.
 */

export const GROWTH_STATUS_META = {
  big_improved: { label: "크게 향상", arrow: "↑", color: "text-emerald-600", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  improved: { label: "향상", arrow: "↑", color: "text-emerald-600", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  maintained: { label: "유지", arrow: "→", color: "text-slate-500", badge: "bg-slate-100 text-slate-600 border-slate-200" },
  declined: { label: "하락", arrow: "↓", color: "text-red-600", badge: "bg-red-50 text-red-600 border-red-200" },
  observing: { label: "성장 추세 관찰 중", arrow: "…", color: "text-blue-500", badge: "bg-blue-50 text-blue-600 border-blue-200" },
  insufficient: { label: "데이터 부족", arrow: "·", color: "text-slate-400", badge: "bg-slate-50 text-slate-400 border-slate-200" },
  high_performing: { label: "상위 수행 유지", arrow: "★", color: "text-indigo-600", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
};

// 관리자 분석 대상 필터 옵션
export const AUDIENCE_OPTIONS = [
  { value: "learner", label: "실제 학습자" },
  { value: "all", label: "전체" },
  { value: "internal", label: "테스트/내부" },
];

// 관리자 정보 Tooltip용 계산 방식 설명 (shared/learningGrowth V2와 동일한 규칙)
export const GROWTH_CALC_METHOD_TEXT =
  "성장 계산 방식 (V2 신뢰도 강화)\n" +
  "1) 같은 게임·같은 난이도의 완료 세션을 하나의 비교 그룹으로 묶습니다.\n" +
  "2) 그룹 10회 이상: 최초 5회(초기) vs 최근 5회(현재), 6~9회: 최초 3회 vs 최근 3회 평균을 비교합니다. 두 비교구간에는 같은 세션이 절대 중복 포함되지 않습니다.\n" +
  "3) 3~5회는 '성장 추세 관찰 중', 1~2회는 '데이터 부족'으로 표시하며 정식 성장값을 만들지 않습니다.\n" +
  "4) 학생 전체 성장값은 비교 가능한 그룹 성장값의 평균입니다(영역별 동등 가중 — 한 게임을 많이 학습해도 전체값을 지배하지 않습니다).\n" +
  "5) 초기 평균 90점 이상은 '초기 고득점(천장효과)'으로 보조 표시하며, 하락값 자체는 숨기지 않습니다.";

// 인과관계 오해 방지 안내 문구 (관리자 그래프 하단)
export const GROWTH_CAUSALITY_NOTE =
  "본 결과는 말문클릭 이용 기록에서 관찰된 게임 수행지표의 변화입니다. 학습 횟수와 성과 간 직접적인 인과관계를 의미하지 않습니다.";

export function gameDisplayName(code) {
  const g = GAME_CATALOG.find((x) => x.code === code);
  return g ? g.name : code;
}

export function difficultyDisplayName(code) {
  return LEVEL_LABELS?.[code] || code;
}

export function countryDisplayName(code) {
  if (!code) return "";
  const c = ISO_COUNTRIES.find((x) => x.code === code);
  return c ? c.ko : code;
}

export function fmtScore(v) {
  return v === null || v === undefined ? "-" : String(Math.round(v));
}

export function fmtAcc(v) {
  return v === null || v === undefined ? "-" : `${Math.round(v)}%`;
}

export function fmtChange(v, suffix = "") {
  if (v === null || v === undefined) return "-";
  const rounded = Math.round(v * 10) / 10;
  return `${rounded >= 0 ? "+" : ""}${rounded}${suffix}`;
}

export function fmtSec(v) {
  if (v === null || v === undefined) return "-";
  return `${(Math.round(v * 10) / 10).toFixed(1)}초`;
}

export function changeColor(v) {
  if (v === null || v === undefined) return "text-slate-400";
  if (v > 0) return "text-emerald-600";
  if (v < 0) return "text-red-600";
  return "text-slate-500";
}