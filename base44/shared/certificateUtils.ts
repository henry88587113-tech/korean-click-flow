/**
 * 수료증 공용 유틸 — verification_code 생성, 발급 조건 평가, 이름 마스킹, 기본 합성 좌표.
 * 클라이언트와 Backend Function(asServiceRole)이 동일 단일 원본 사용.
 * 기존 학습 결과 저장/랭킹/학생증 자격 엔진을 수정하지 않는다.
 */

import { computeStudentCardEligibility } from "./studentCardEligibility.ts";
import { dedupeSessions, isAchievementEligibleRecord, resolveGameType } from "./achievementStats.ts";

export const CERTIFICATE_DESIGN_VERSION = "certificate_v1_2026";

/** 공개 검증용 고유 코드 생성. 예: MCERT-AB12CD34 / SC-XY9Z8K7 */
export function generateVerificationCode(prefix = "MCERT"): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 혼동 문자 제외
  const seg = (n: number) => {
    let s = "";
    for (let i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  };
  return `${prefix}-${seg(4)}${seg(4)}`;
}

/** 발급번호 생성(연도별). MCERT-YYYY-NNNNNN */
export function generateCertificateNumber(seq: number): string {
  const year = new Date().getFullYear();
  return `MCERT-${year}-${String(seq).padStart(6, "0")}`;
}

export interface CertMetrics {
  completedGames: number;
  totalQuestions: number;
  avgAccuracy: number;
  learningDays: number;
  totalSeconds: number;
  hasLevelAssessment: boolean;
  gameTypeSet: string[];
  totalScore: number;
}

export interface CertConditionResult {
  met: boolean;
  missing: string[];
  details: { key: string; label: string; met: boolean; current: number | string | boolean; target: number | string | boolean }[];
}

/**
 * 템플릿 발급 조건 평가. 클라이언트 표시용과 서버 재계산 모두에서 사용.
 * metrics는 computeStudentCardEligibility의 metrics 또는 별도 집산 결과.
 */
export function evaluateCertificateConditions(template: any, metrics: CertMetrics): CertConditionResult {
  const details: CertConditionResult["details"] = [];
  const missing: string[] = [];
  const add = (key: string, label: string, met: boolean, current: number | string | boolean, target: number | string | boolean) => {
    details.push({ key, label, met, current, target });
    if (!met) missing.push(label);
  };

  if ((template?.minCompletedGames || 0) > 0)
    add("games", `완료 게임 ${template.minCompletedGames}회 이상`, metrics.completedGames >= template.minCompletedGames, metrics.completedGames, template.minCompletedGames);
  if ((template?.minTotalQuestions || 0) > 0)
    add("questions", `완료 문제 ${template.minTotalQuestions}개 이상`, metrics.totalQuestions >= template.minTotalQuestions, metrics.totalQuestions, template.minTotalQuestions);
  if ((template?.minAccuracy || 0) > 0)
    add("accuracy", `평균 정확도 ${template.minAccuracy}% 이상`, metrics.avgAccuracy >= template.minAccuracy, metrics.avgAccuracy, template.minAccuracy);
  if ((template?.minLearningDays || 0) > 0)
    add("days", `학습일 ${template.minLearningDays}일 이상`, metrics.learningDays >= template.minLearningDays, metrics.learningDays, template.minLearningDays);
  if ((template?.minLearningSeconds || 0) > 0)
    add("seconds", `학습시간 ${Math.round(template.minLearningSeconds / 3600)}시간 이상`, metrics.totalSeconds >= template.minLearningSeconds, Math.round(metrics.totalSeconds / 3600), Math.round(template.minLearningSeconds / 3600));
  if ((template?.minScore || 0) > 0)
    add("score", `누적 점수 ${template.minScore}점 이상`, metrics.totalScore >= template.minScore, metrics.totalScore, template.minScore);
  if (Array.isArray(template?.requiredGameTypes) && template.requiredGameTypes.length > 0) {
    const set = new Set(metrics.gameTypeSet);
    const has = template.requiredGameTypes.every((g: string) => set.has(g));
    add("gameTypes", `필수 게임(${template.requiredGameTypes.join(", ")})`, has, metrics.gameTypeSet.filter((g) => template.requiredGameTypes.includes(g)).length, template.requiredGameTypes.length);
  }
  if (template?.requiredLevelAssessment)
    add("level", "공식 레벨평가 완료", metrics.hasLevelAssessment, metrics.hasLevelAssessment, true);

  return { met: missing.length === 0, missing, details };
}

/** 공개 검증 페이지용 이름 마스킹. 예: 홍길동 → 홍*동, Kim Minseo → K** M***** */
export function maskName(name: string | null | undefined): string {
  if (!name) return "—";
  const n = String(name).trim();
  if (!n) return "—";
  if (n.length <= 1) return n;
  if (n.length === 2) return n[0] + "*";
  // 3자 이상: 첫/끝保留, 중간 *
  return n[0] + "*".repeat(Math.max(1, n.length - 2)) + n[n.length - 1];
}

/** A4 가로/세로 기본 합성 좌표(비율 기반 0~1). 관리자가 coordinatesJson 으로 덮어쓰기 가능. */
export const DEFAULT_CERTIFICATE_COORDINATES = {
  landscape: {
    name: { x: 0.5, y: 0.42, fontSize: 0.04, align: "center" },
    englishName: { x: 0.5, y: 0.48, fontSize: 0.025, align: "center" },
    course: { x: 0.5, y: 0.32, fontSize: 0.035, align: "center" },
    grade: { x: 0.5, y: 0.56, fontSize: 0.03, align: "center" },
    date: { x: 0.5, y: 0.72, fontSize: 0.022, align: "center" },
    code: { x: 0.5, y: 0.82, fontSize: 0.018, align: "center" },
    qr: { x: 0.82, y: 0.66, size: 0.16 },
    stats: { x: 0.18, y: 0.78, fontSize: 0.014 },
  },
  portrait: {
    level: { x: 0.187, y: 0.109, fontSize: 0.034, align: "center", maxW: 85 },
    title: { x: 0.50, y: 0.172, fontSize: 0.042, align: "center", maxW: 300 },
    number: { x: 0.17, y: 0.295, fontSize: 0.018, align: "left", maxW: 300 },
    affiliation: { x: 0.17, y: 0.335, fontSize: 0.018, align: "left", maxW: 300 },
    name: { x: 0.17, y: 0.375, fontSize: 0.021, align: "left", maxW: 300 },
    nationality: { x: 0.17, y: 0.415, fontSize: 0.018, align: "left", maxW: 300 },
    course: { x: 0.17, y: 0.455, fontSize: 0.018, align: "left", maxW: 300 },
    period: { x: 0.17, y: 0.495, fontSize: 0.018, align: "left", maxW: 300 },
    flag: { x: 0.70, y: 0.34, w: 0.20, h: 0.10 },
    issueDate: { x: 0.50, y: 0.688, fontSize: 0.020, align: "center", maxW: 300 },
    qr: { x: 0.80, y: 0.78, size: 0.13 },
    qrLabel: { x: 0.86, y: 0.885, fontSize: 0.013, align: "center", maxW: 120 },
  },
};

export function resolveCoordinates(template: any): any {
  if (template?.coordinatesJson) {
    try {
      const parsed = JSON.parse(template.coordinatesJson);
      if (parsed && typeof parsed === "object") return parsed;
    } catch {}
  }
  return DEFAULT_CERTIFICATE_COORDINATES[(template?.orientation as "landscape" | "portrait") || "landscape"];
}

/** 발급 등급 산정(간단 가중). 정확도 기준. */
export function deriveGrade(metrics: CertMetrics): string {
  const acc = metrics.avgAccuracy || 0;
  if (acc >= 90) return "최우수";
  if (acc >= 80) return "우수";
  return "수료";
}

/**
 * 학습 세션 기반 수료증 메트릭 산출. 기존 학생증 자격 엔진(computeStudentCardEligibility)의
 * capped metrics를 재사용하고, 필수 게임 유형 판정을 위해 gameTypeSet을 별도 추출한다.
 * 학습 결과 저장/랭킹/자격 엔진 자체는 수정하지 않는다.
 */
export function computeCertMetrics(input: {
  sessions: any[];
  assessments: any[];
  profile: any;
  accountStatus: any;
  userCreatedAt?: string;
  isOwnerAdmin?: boolean;
  now?: Date;
}): CertMetrics {
  const elig = computeStudentCardEligibility({
    sessions: input.sessions || [],
    assessments: input.assessments || [],
    profile: input.profile,
    accountStatus: input.accountStatus,
    userCreatedAt: input.userCreatedAt,
    isOwnerAdmin: input.isOwnerAdmin,
    now: input.now,
  });
  const now = input.now || new Date();
  const windowMs = now.getTime() - 180 * 86400000;
  const deduped = dedupeSessions(input.sessions || []);
  const recognized = deduped.filter((s: any) => {
    if (!isAchievementEligibleRecord(s)) return false;
    const sec = Number(s.active_duration_seconds);
    if (!Number.isFinite(sec) || sec <= 0) return false;
    if (sec > 14400) return false;
    return true;
  });
  const set = new Set<string>();
  for (const s of recognized) {
    const t = s.ended_at || s.created_date ? new Date(s.ended_at || s.created_date).getTime() : 0;
    if (!t || t < windowMs) continue;
    const gt = resolveGameType(s);
    if (gt !== "ambiguous" && gt !== "unknown") set.add(gt);
  }
  return {
    completedGames: elig.metrics.completedGames,
    totalQuestions: elig.metrics.totalCappedQuestions,
    avgAccuracy: elig.metrics.avgAccuracy,
    learningDays: elig.metrics.actualLearningDays180,
    totalSeconds: elig.metrics.totalCappedSeconds,
    hasLevelAssessment: elig.metrics.hasLevel,
    gameTypeSet: Array.from(set),
    totalScore: 0,
  };
}

/** 템플릿 활성/기간 유효 여부 */
export function isTemplateUsable(template: any, now: Date = new Date()): boolean {
  if (!template) return false;
  if (template.status !== "active") return false;
  if (!template.fileUrl) return false;
  const t = now.getTime();
  if (template.startAt && new Date(template.startAt).getTime() > t) return false;
  if (template.endAt && new Date(template.endAt).getTime() < t) return false;
  return true;
}

/**
 * 수료증 프리미엄 회원 자격 게이트.
 * 수료증은 프리미엄 회원 혜택이며, 무료교육 승인만으로는 발급할 수 없다.
 * 관리자는 테스트·운영을 위해 예외적으로 허용.
 */
export function isCertificatePremiumEligible(accountStatus: any, isOwnerAdmin: boolean): boolean {
  return !!isOwnerAdmin || accountStatus?.premium_status === "premium";
}