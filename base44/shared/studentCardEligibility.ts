/**
 * 학생증 발급 자격 계산 엔진 (shared 단일 원본) — V1 (student_card_v1_2026).
 *
 * - React, DOM, Base44 Entity, SDK에 의존하지 않는 순수 함수.
 * - 클라이언트 훅(useStudentCardEligibility)과 Backend Function(submit/approve/issue)이 동일 로직 사용.
 * - 기존 LearningSession, LevelAssessment, UserProfile, UserAccountStatus를 읽기 전용으로만 사용.
 * - 릴레이/LearningSession 쓰기/랭킹/학습이력 구조는 건드리지 않는다.
 * - achievementStats.ts의 dedupeSessions/isAchievementEligibleRecord/toDateKey/resolveGameType/getValidTimezone 재사용(수정 없음).
 *
 * V1 정책:
 * - 평가 기간: 최근 180일. 최근 30일 정확도 별도 집계.
 * - 대상 자격 게이트: (premium_status === "premium" OR free_education_student === true) AND !관리자.
 * - 인정 세션: completion_status=completed, active_duration_seconds>0 && <=14400,
 *   total_questions>0, correct_count+wrong_count===total_questions.
 *   client_learning_session_id 기준 중복 제거(릴레이 최종 LearningSession 1건만 인정).
 *   ranking_eligible 여부는 학생증 자격과 무관.
 * - 실제 학습일: 인정 세션이 1건 이상 있는 날짜(하루 최소 기준 없음).
 * - 일일 인정 상한(누적 합계에만 적용, 원본 데이터 수정 없음):
 *   학습시간 90분(5400초) / 완료 게임 10회 / 문제 100문제.
 * - 레벨은 누적점수가 아닌 공식 레벨평가(LevelAssessment) 완료 결과만 인정.
 */
import {
  LearningSessionLike,
  LevelAssessmentLike,
  dedupeSessions,
  isAchievementEligibleRecord,
  toDateKey,
  getValidTimezone,
  resolveGameType,
} from "./achievementStats.ts";

export const STUDENT_CARD_CONFIG = {
  windowDays: 180,
  recentDays: 30,
  signupDays: 60,
  dailyCapSeconds: 5400,
  dailyCapGames: 10,
  dailyCapQuestions: 100,
  maxActiveDurationSeconds: 14400,
  reqLearningDays180: 30,
  reqLearningDays30: 10,
  reqTotalSeconds: 72000,
  reqCompletedGames: 120,
  reqTotalQuestions: 1200,
  reqAvgAccuracy: 70,
  reqRecentAccuracy: 65,
  reqGameTypes: 6,
  // 5게임 릴레이 미션(표시 전용, 게이트 미관여)
  reqRelayCompleted: 10,
  reqRelayQuestions: 500,
  reqRelayAccuracy: 70,
  reqRelayDays: 5,
  relayDailyCap: 2,
  // 난이도별 판정 최소 표본
  diffMinQuestions: 30,
  // 자동 레벨 인증 정확도 기준
  levelCertThresholds: { beginner: 60, intermediate: 65, advanced: 75 },
  levelMinQuestions: 50,
};

export const ELIGIBILITY_VERSION = "student_card_v1_2026";

export type StudentCardStatus =
  | "not_eligible"
  | "gate_locked"
  | "learning_in_progress"
  | "eligible"
  | "application_submitted"
  | "under_review"
  | "issued"
  | "expired"
  | "revoked";

export interface RequirementItem {
  key: string;
  label: string;
  met: boolean;
  current: number | string | boolean | null;
  target: number | string | boolean;
  unit?: string;
}

export interface RelayMission {
  completedRelays: number;
  targetCompleted: number;
  relayQuestions: number;
  targetQuestions: number;
  relayAccuracy: number;
  targetAccuracy: number;
  relayDays: number;
  targetDays: number;
  met: boolean;
  missing: string[];
}

export interface DifficultyStat {
  accuracy: number;
  questions: number;
  correct: number;
  games: number;
  days: number;
  insufficient: boolean;
}

export interface DifficultyBreakdown {
  beginner: DifficultyStat;
  intermediate: DifficultyStat;
  advanced: DifficultyStat;
}

export interface AutoLevelGuide {
  currentLevel: string | null;
  currentLevelCode: string | null;
  highestDifficulty: string | null;
  nextLevelCandidate: string | null;
  nextLevelCode: string | null;
  missingForNext: string[];
  certificationTestReady: boolean;
}

export interface DailyCaps {
  seconds: number;
  games: number;
  questions: number;
}

export interface StudentCardEligibility {
  gatePassed: boolean;
  premiumActive: boolean;
  freeEducationApproved: boolean;
  isOwnerAdmin: boolean;
  requirements: RequirementItem[];
  allRequirementsMet: boolean;
  metCount: number;
  totalRequirements: number;
  missingRequirements: RequirementItem[];
  metrics: {
    actualLearningDays180: number;
    actualLearningDays30: number;
    totalCappedSeconds: number;
    completedGames: number;
    totalCappedQuestions: number;
    avgAccuracy: number;
    recentAccuracy: number;
    gameTypeCount: number;
    signupDays: number | null;
    profileCompleted: boolean;
    hasLevel: boolean;
  };
  dailyCaps: DailyCaps;
  relayMission: RelayMission;
  difficultyBreakdown: DifficultyBreakdown;
  autoLevelGuide: AutoLevelGuide;
  status: StudentCardStatus;
  computedAt: string;
  eligibilityVersion: string;
  rawPremiumStatus: string | null;
  rawFreeEducationStudent: boolean | null;
  timezonePolicy: string;
}

export interface EligibilityInput {
  sessions: LearningSessionLike[];
  assessments: LevelAssessmentLike[];
  profile: { profile_completed?: boolean; timezone?: string } | null;
  accountStatus: {
    premium_status?: string;
    free_education_student?: boolean;
    current_level?: string;
  } | null;
  userCreatedAt?: string;
  isOwnerAdmin?: boolean;
  now?: Date;
  existingState?: {
    applicationStatus?: string | null;
    cardStatus?: string | null;
    cardExpiresAt?: string | null;
  };
}

function num(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

interface DayAgg {
  seconds: number;
  questions: number;
  games: number;
  correct: number;
}

/**
 * 학생증 인정 세션 판정. isAchievementEligibleRecord에 active_duration 규칙 추가.
 * - active_duration_seconds > 0
 * - active_duration_seconds <= 14400 (4시간 초과는 비정상)
 */
function isStudentCardRecognized(record: LearningSessionLike): boolean {
  if (!isAchievementEligibleRecord(record)) return false;
  const sec = num(record.active_duration_seconds);
  if (sec <= 0) return false;
  if (sec > STUDENT_CARD_CONFIG.maxActiveDurationSeconds) return false;
  return true;
}

export function computeStudentCardEligibility(input: EligibilityInput): StudentCardEligibility {
  const now = input.now || new Date();
  const isOwnerAdmin = !!input.isOwnerAdmin;
  const premiumActive = input.accountStatus?.premium_status === "premium";
  const freeEducationApproved = !!input.accountStatus?.free_education_student;
  const gatePassed = !isOwnerAdmin && (premiumActive || freeEducationApproved);

  const timezone = getValidTimezone(input.profile?.timezone);
  const windowStartMs = now.getTime() - STUDENT_CARD_CONFIG.windowDays * 86400000;
  const recentStartMs = now.getTime() - STUDENT_CARD_CONFIG.recentDays * 86400000;
  const recentStartDayKey = toDateKey(new Date(recentStartMs).toISOString(), timezone);

  const deduped = dedupeSessions(input.sessions || []);
  const recognized = deduped.filter(isStudentCardRecognized);

  const byDay = new Map<string, DayAgg>();
  const gameTypeSet = new Set<string>();
  let totalRawCorrect = 0;
  let totalRawQuestions = 0;
  let recentRawCorrect = 0;
  let recentRawQuestions = 0;

  for (const s of recognized) {
    const dateStr = s.ended_at || s.created_date || "";
    const t = dateStr ? new Date(dateStr).getTime() : 0;
    if (!t || t < windowStartMs) continue;
    const gt = resolveGameType(s);
    if (gt !== "ambiguous" && gt !== "unknown") gameTypeSet.add(gt);
    const sec = num(s.active_duration_seconds);
    const q = num(s.total_questions);
    const correct = num(s.correct_count);
    totalRawCorrect += correct;
    totalRawQuestions += q;
    if (t >= recentStartMs) {
      recentRawCorrect += correct;
      recentRawQuestions += q;
    }
    const day = toDateKey(dateStr, timezone);
    if (!day) continue;
    const agg: DayAgg = byDay.get(day) || { seconds: 0, questions: 0, games: 0, correct: 0 };
    agg.seconds += sec;
    agg.questions += q;
    agg.games += 1;
    agg.correct += correct;
    byDay.set(day, agg);
  }

  let totalCappedSeconds = 0;
  let totalCappedQuestions = 0;
  let completedGames = 0;
  let actualLearningDays180 = 0;
  let actualLearningDays30 = 0;

  for (const [day, agg] of byDay) {
    totalCappedSeconds += Math.min(agg.seconds, STUDENT_CARD_CONFIG.dailyCapSeconds);
    totalCappedQuestions += Math.min(agg.questions, STUDENT_CARD_CONFIG.dailyCapQuestions);
    completedGames += Math.min(agg.games, STUDENT_CARD_CONFIG.dailyCapGames);
    // 실제 학습일 = 인정 세션이 1건 이상 있는 날짜
    actualLearningDays180 += 1;
    if (day >= recentStartDayKey) actualLearningDays30 += 1;
  }

  const avgAccuracy =
    totalRawQuestions > 0 ? Math.round((totalRawCorrect / totalRawQuestions) * 1000) / 10 : 0;
  const recentAccuracy =
    recentRawQuestions > 0 ? Math.round((recentRawCorrect / recentRawQuestions) * 1000) / 10 : 0;
  const gameTypeCount = gameTypeSet.size;

  const signupDays: number | null = input.userCreatedAt
    ? Math.floor((now.getTime() - new Date(input.userCreatedAt).getTime()) / 86400000)
    : null;

  const profileCompleted = !!input.profile?.profile_completed;
  const hasLevelAssessment = (input.assessments || []).some(
    (a) => a.completion_status === "completed"
  );
  const hasLevel = hasLevelAssessment || !!input.accountStatus?.current_level;

  const learningRequirements: RequirementItem[] = [
    { key: "signup", label: "가입 기간", met: signupDays !== null && signupDays >= STUDENT_CARD_CONFIG.signupDays, current: signupDays, target: STUDENT_CARD_CONFIG.signupDays, unit: "일" },
    { key: "days180", label: "실제 학습일 (180일)", met: actualLearningDays180 >= STUDENT_CARD_CONFIG.reqLearningDays180, current: actualLearningDays180, target: STUDENT_CARD_CONFIG.reqLearningDays180, unit: "일" },
    { key: "days30", label: "최근 30일 학습일", met: actualLearningDays30 >= STUDENT_CARD_CONFIG.reqLearningDays30, current: actualLearningDays30, target: STUDENT_CARD_CONFIG.reqLearningDays30, unit: "일" },
    { key: "seconds", label: "인정 학습시간", met: totalCappedSeconds >= STUDENT_CARD_CONFIG.reqTotalSeconds, current: Math.round(totalCappedSeconds / 3600), target: Math.round(STUDENT_CARD_CONFIG.reqTotalSeconds / 3600), unit: "시간" },
    { key: "games", label: "완료 게임", met: completedGames >= STUDENT_CARD_CONFIG.reqCompletedGames, current: completedGames, target: STUDENT_CARD_CONFIG.reqCompletedGames, unit: "회" },
    { key: "questions", label: "완료 문제", met: totalCappedQuestions >= STUDENT_CARD_CONFIG.reqTotalQuestions, current: totalCappedQuestions, target: STUDENT_CARD_CONFIG.reqTotalQuestions, unit: "문제" },
    { key: "accuracy", label: "전체 정확도", met: avgAccuracy >= STUDENT_CARD_CONFIG.reqAvgAccuracy, current: avgAccuracy, target: STUDENT_CARD_CONFIG.reqAvgAccuracy, unit: "%" },
    { key: "recentAccuracy", label: "최근 30일 정확도", met: recentAccuracy >= STUDENT_CARD_CONFIG.reqRecentAccuracy, current: recentAccuracy, target: STUDENT_CARD_CONFIG.reqRecentAccuracy, unit: "%" },
    { key: "gameTypes", label: "경험 게임", met: gameTypeCount >= STUDENT_CARD_CONFIG.reqGameTypes, current: gameTypeCount, target: STUDENT_CARD_CONFIG.reqGameTypes, unit: "종" },
    { key: "profile", label: "프로필 작성 여부", met: profileCompleted, current: profileCompleted, target: true },
    { key: "level", label: "레벨평가 완료 여부", met: hasLevelAssessment, current: hasLevelAssessment, target: true },
  ];

  const gateRequirement: RequirementItem = {
    key: "gate",
    label: "프리미엄 또는 무료교육 승인",
    met: gatePassed,
    current: gatePassed ? "충족" : "미충족",
    target: true,
  };

  const requirements: RequirementItem[] = [gateRequirement, ...learningRequirements];
  const allRequirementsMet = learningRequirements.every((r) => r.met);
  const metCount = requirements.filter((r) => r.met).length;
  const totalRequirements = requirements.length;
  const missingRequirements = requirements.filter((r) => !r.met);

  let baseStatus: StudentCardStatus;
  if (isOwnerAdmin) baseStatus = "not_eligible";
  else if (!gatePassed) baseStatus = "gate_locked";
  else if (!allRequirementsMet) baseStatus = "learning_in_progress";
  else baseStatus = "eligible";

  let status = baseStatus;
  const ex = input.existingState;
  if (ex) {
    if (ex.cardStatus === "active") {
      const expired = ex.cardExpiresAt
        ? new Date(ex.cardExpiresAt).getTime() < now.getTime()
        : false;
      status = expired ? "expired" : "issued";
    } else if (ex.cardStatus === "expired") {
      status = "expired";
    } else if (ex.cardStatus === "revoked") {
      status = "revoked";
    } else if (ex.applicationStatus === "submitted") {
      status = "application_submitted";
    } else if (ex.applicationStatus === "under_review" || ex.applicationStatus === "approved") {
      status = "under_review";
    }
  }

  // === 5게임 릴레이 미션(표시 전용, 게이트 미관여) ===
  const relaySessions = recognized.filter(
    (s) => s.session_mode === "relay" && Array.isArray(s.game_types) && s.game_types.length === 5
  );
  const relayByDayMap = new Map<string, LearningSessionLike[]>();
  for (const s of relaySessions) {
    const day = toDateKey(s.ended_at || s.created_date || "", timezone);
    if (!day) continue;
    const arr = relayByDayMap.get(day) || [];
    arr.push(s);
    relayByDayMap.set(day, arr);
  }
  let relayCompleted = 0;
  let relayQuestions = 0;
  let relayCorrect = 0;
  const relayDaySet = new Set<string>();
  for (const [day, arr] of relayByDayMap) {
    relayDaySet.add(day);
    arr.sort((a, b) => new Date(a.created_date || 0).getTime() - new Date(b.created_date || 0).getTime());
    const capped = arr.slice(0, STUDENT_CARD_CONFIG.relayDailyCap);
    relayCompleted += capped.length;
    for (const s of capped) {
      relayQuestions += num(s.total_questions);
      relayCorrect += num(s.correct_count);
    }
  }
  const relayDaysCount = relayDaySet.size;
  const relayAccuracy = relayQuestions > 0 ? Math.round((relayCorrect / relayQuestions) * 1000) / 10 : 0;
  const relayMissing: string[] = [];
  if (relayCompleted < STUDENT_CARD_CONFIG.reqRelayCompleted) relayMissing.push("완주 횟수");
  if (relayQuestions < STUDENT_CARD_CONFIG.reqRelayQuestions) relayMissing.push("릴레이 문제 수");
  if (relayAccuracy < STUDENT_CARD_CONFIG.reqRelayAccuracy) relayMissing.push("릴레이 정확도");
  if (relayDaysCount < STUDENT_CARD_CONFIG.reqRelayDays) relayMissing.push("릴레이 학습일");
  const relayMission: RelayMission = {
    completedRelays: relayCompleted,
    targetCompleted: STUDENT_CARD_CONFIG.reqRelayCompleted,
    relayQuestions,
    targetQuestions: STUDENT_CARD_CONFIG.reqRelayQuestions,
    relayAccuracy,
    targetAccuracy: STUDENT_CARD_CONFIG.reqRelayAccuracy,
    relayDays: relayDaysCount,
    targetDays: STUDENT_CARD_CONFIG.reqRelayDays,
    met: relayMissing.length === 0,
    missing: relayMissing,
  };

  // === 난이도별 정확도 분해(표시 전용) ===
  const diffAgg: Record<string, { questions: number; correct: number; games: number; daySet: Set<string> }> = {
    beginner: { questions: 0, correct: 0, games: 0, daySet: new Set() },
    intermediate: { questions: 0, correct: 0, games: 0, daySet: new Set() },
    advanced: { questions: 0, correct: 0, games: 0, daySet: new Set() },
  };
  for (const s of recognized) {
    const d = s.difficulty;
    if (d !== "beginner" && d !== "intermediate" && d !== "advanced") continue;
    diffAgg[d].questions += num(s.total_questions);
    diffAgg[d].correct += num(s.correct_count);
    diffAgg[d].games += 1;
    const day = toDateKey(s.ended_at || s.created_date || "", timezone);
    if (day) diffAgg[d].daySet.add(day);
  }
  const makeDiffStat = (agg: { questions: number; correct: number; games: number; daySet: Set<string> }): DifficultyStat => ({
    accuracy: agg.questions > 0 ? Math.round((agg.correct / agg.questions) * 1000) / 10 : 0,
    questions: agg.questions,
    correct: agg.correct,
    games: agg.games,
    days: agg.daySet.size,
    insufficient: agg.questions < STUDENT_CARD_CONFIG.diffMinQuestions,
  });
  const difficultyBreakdown: DifficultyBreakdown = {
    beginner: makeDiffStat(diffAgg.beginner),
    intermediate: makeDiffStat(diffAgg.intermediate),
    advanced: makeDiffStat(diffAgg.advanced),
  };

  // === 자동 한국어 레벨 안내(표시 전용) ===
  const CERT = STUDENT_CARD_CONFIG.levelCertThresholds;
  const MIN_Q = STUDENT_CARD_CONFIG.levelMinQuestions;
  const LEVEL_LABELS: Record<string, string[]> = {
    beginner: ["BEGINNER 1", "BEGINNER 2", "BEGINNER 3"],
    intermediate: ["INTERMEDIATE 1", "INTERMEDIATE 2", "INTERMEDIATE 3"],
    advanced: ["ADVANCED 1", "ADVANCED 2", "ADVANCED 3"],
  };
  const LEVEL_CODES: Record<string, string[]> = {
    beginner: ["beginner_1", "beginner_2", "beginner_3"],
    intermediate: ["intermediate_1", "intermediate_2", "intermediate_3"],
    advanced: ["advanced_1", "advanced_2", "advanced_3"],
  };
  const DIFF_ORDER = ["beginner", "intermediate", "advanced"];
  let currentDiffIdx = -1;
  let currentSubLevel = 0;
  for (let i = 0; i < DIFF_ORDER.length; i++) {
    const d = DIFF_ORDER[i];
    const stat = difficultyBreakdown[d];
    if (stat.questions >= MIN_Q && stat.accuracy >= CERT[d]) {
      currentDiffIdx = i;
      const excess = stat.accuracy - CERT[d];
      currentSubLevel = excess >= 20 ? 2 : excess >= 10 ? 1 : 0;
    }
  }
  let currentLevel: string | null = null;
  let currentLevelCode: string | null = null;
  if (currentDiffIdx >= 0) {
    const d = DIFF_ORDER[currentDiffIdx];
    currentLevel = LEVEL_LABELS[d][currentSubLevel];
    currentLevelCode = LEVEL_CODES[d][currentSubLevel];
  }
  const highestDifficulty =
    difficultyBreakdown.advanced.games > 0
      ? "advanced"
      : difficultyBreakdown.intermediate.games > 0
      ? "intermediate"
      : difficultyBreakdown.beginner.games > 0
      ? "beginner"
      : null;
  let nextLevelCandidate: string | null = null;
  let nextLevelCode: string | null = null;
  const missingForNext: string[] = [];
  if (currentDiffIdx < 0) {
    nextLevelCandidate = LEVEL_LABELS.beginner[0];
    nextLevelCode = LEVEL_CODES.beginner[0];
    const b = difficultyBreakdown.beginner;
    if (b.questions < MIN_Q) missingForNext.push(`초급 문제 ${MIN_Q}개`);
    if (b.accuracy < CERT.beginner) missingForNext.push(`초급 정확도 ${CERT.beginner}%`);
  } else if (currentDiffIdx < 2) {
    const d = DIFF_ORDER[currentDiffIdx];
    if (currentSubLevel < 2) {
      nextLevelCandidate = LEVEL_LABELS[d][currentSubLevel + 1];
      nextLevelCode = LEVEL_CODES[d][currentSubLevel + 1];
      const need = CERT[d] + (currentSubLevel + 1) * 10;
      if (difficultyBreakdown[d].accuracy < need) missingForNext.push(`${d === "beginner" ? "초급" : d === "intermediate" ? "중급" : "고급"} 정확도 ${need}%`);
    } else {
      const nd = DIFF_ORDER[currentDiffIdx + 1];
      nextLevelCandidate = LEVEL_LABELS[nd][0];
      nextLevelCode = LEVEL_CODES[nd][0];
      const ns = difficultyBreakdown[nd];
      if (ns.questions < MIN_Q) missingForNext.push(`${nd === "intermediate" ? "중급" : "고급"} 문제 ${MIN_Q}개`);
      if (ns.accuracy < CERT[nd]) missingForNext.push(`${nd === "intermediate" ? "중급" : "고급"} 정확도 ${CERT[nd]}%`);
    }
  } else {
    if (currentSubLevel < 2) {
      nextLevelCandidate = LEVEL_LABELS.advanced[currentSubLevel + 1];
      nextLevelCode = LEVEL_CODES.advanced[currentSubLevel + 1];
      const need = CERT.advanced + (currentSubLevel + 1) * 10;
      if (difficultyBreakdown.advanced.accuracy < need) missingForNext.push(`고급 정확도 ${need}%`);
    } else {
      nextLevelCandidate = "최고 레벨";
      nextLevelCode = null;
    }
  }
  missingForNext.push("학생증 인증시험(준비 중)");
  const autoLevelGuide: AutoLevelGuide = {
    currentLevel,
    currentLevelCode,
    highestDifficulty,
    nextLevelCandidate,
    nextLevelCode,
    missingForNext,
    certificationTestReady: false,
  };

  const dailyCaps: DailyCaps = {
    seconds: STUDENT_CARD_CONFIG.dailyCapSeconds,
    games: STUDENT_CARD_CONFIG.dailyCapGames,
    questions: STUDENT_CARD_CONFIG.dailyCapQuestions,
  };

  return {
    gatePassed,
    premiumActive,
    freeEducationApproved,
    isOwnerAdmin,
    requirements,
    allRequirementsMet,
    metCount,
    totalRequirements,
    missingRequirements,
    metrics: {
      actualLearningDays180,
      actualLearningDays30,
      totalCappedSeconds,
      completedGames,
      totalCappedQuestions,
      avgAccuracy,
      recentAccuracy,
      gameTypeCount,
      signupDays,
      profileCompleted,
      hasLevel,
    },
    dailyCaps,
    relayMission,
    difficultyBreakdown,
    autoLevelGuide,
    status,
    computedAt: now.toISOString(),
    eligibilityVersion: ELIGIBILITY_VERSION,
    rawPremiumStatus: input.accountStatus?.premium_status ?? null,
    rawFreeEducationStudent:
      typeof input.accountStatus?.free_education_student === "boolean"
        ? input.accountStatus.free_education_student
        : null,
    timezonePolicy: timezone,
  };
}