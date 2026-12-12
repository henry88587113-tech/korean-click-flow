/**
 * 학습 성취 통계 및 학생증·수료증 준비 상태 계산 (shared 단일 원본)
 *
 * - React, DOM, Base44 Entity, SDK에 의존하지 않는 순수 함수
 * - 클라이언트와 Backend Function이 동일한 로직 사용
 * - 기존 LearningSession, LevelAssessment, UserProfile Entity를 재사용
 * - 새 Entity 생성 금지, 새 필드 추가 금지, 기존 기록 변경 금지
 *
 * 랭킹 자격과 학습 성취 자격 분리:
 * - ranking_eligible: 서버가 판정한 공식 게임 랭킹 포함 여부
 * - achievement_eligible: 학생증·수료증용 검증 가능한 학습기록 여부
 *
 * achievement_eligible 조건 (개별 기록 기준):
 * - completion_status = completed
 * - total_questions > 0
 * - correct_count + wrong_count = total_questions (전체 문제 정상 판정)
 * - 중복 attempt가 아님 (client_learning_session_id 기반 dedupe 후)
 *
 * achievement_eligible 조건 (소유자 기준, 옵션으로 전달):
 * - 로그인한 정상 학생 계정 (관리자 계정이 아님)
 * - 게스트가 아님 (게스트는 LearningSession에 저장하지 않으므로 암묵적 보장)
 *
 * ranking_eligible=false라는 이유만으로 정상 학습기록을
 * achievement 통계에서 무조건 제외하지 않습니다.
 */

export type ReadinessStatus =
  | "criteria_not_configured"
  | "tracking"
  | "review_ready"
  | "approved"
  | "rejected";

export const DEFAULT_TIMEZONE = "Asia/Seoul";

export interface AchievementConfig {
  studentCardCriteria?: unknown;
  certificateCriteria?: unknown;
}

export interface LearningSessionLike {
  id?: string;
  game_types?: string[];
  difficulty?: string;
  ranking_points?: number;
  accuracy_percent?: number;
  total_questions?: number;
  correct_count?: number;
  wrong_count?: number;
  answered_count?: number;
  skipped_count?: number;
  active_duration_seconds?: number;
  elapsed_duration_seconds?: number;
  started_at?: string;
  ended_at?: string;
  created_date?: string;
  completion_status?: string;
  ranking_eligible?: boolean;
  client_learning_session_id?: string;
  created_by_id?: string;
  session_mode?: string;
}

export interface LevelAssessmentLike {
  id?: string;
  completion_status?: string;
  final_level_code?: string;
  final_level_group?: string;
  created_date?: string;
  created_by_id?: string;
}

export interface BestRecord {
  rankingPoints: number;
  accuracyPercent: number;
  endedAt: string;
}

export interface AchievementStats {
  completedGames: number;
  totalAttempts: number;
  rankingEligibleCount: number;
  achievementEligibleCount: number;
  learningDays: number;
  currentStreak: number;
  totalActiveSeconds: number;
  totalQuestions: number;
  totalCorrect: number;
  totalWrong: number;
  averageAccuracy: number;
  countByGameType: Record<string, number>;
  countByDifficulty: Record<string, number>;
  bestByGameDifficulty: Record<string, BestRecord>;
  lastLearningAt: string | null;
  hasLevelAssessment: boolean;
  finalLevelCode: string | null;
  excludedCount: number;
  duplicateCount: number;
}

export interface AchievementOptions {
  isOwnerAdmin?: boolean;
}

function clampNonNegative(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function clampScore(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n > 1000) return 1000;
  return n;
}

function clampPercent(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

/**
 * timezone 유효성 검사.
 * 유효하지 않거나 없으면 DEFAULT_TIMEZONE(Asia/Seoul)로 fallback.
 * 오류를 발생시키지 않음.
 */
export function getValidTimezone(timezone?: string | null): string {
  if (!timezone || typeof timezone !== "string") return DEFAULT_TIMEZONE;
  try {
    Intl.DateTimeFormat("en-CA", { timeZone: timezone });
    return timezone;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/**
 * 개별 LearningSession 기록의 achievement_eligible 판정.
 *
 * ranking_eligible을 사용하지 않고 기록 자체의 속성으로 판정:
 * - completion_status = completed
 * - total_questions > 0
 * - correct_count + wrong_count = total_questions (전체 문제 정상 판정)
 *
 * 중복 제거는 이 함수 호출 전에 dedupeSessions로 처리됨.
 * 소유자 관리자 여부(isOwnerAdmin)는 computeAchievementStats 옵션으로 처리됨.
 */
export function isAchievementEligibleRecord(record: LearningSessionLike): boolean {
  if (!record) return false;
  if (record.completion_status !== "completed") return false;
  const totalQuestions = clampNonNegative(record.total_questions ?? 0);
  if (totalQuestions <= 0) return false;
  const correct = clampNonNegative(record.correct_count ?? 0);
  const wrong = clampNonNegative(record.wrong_count ?? 0);
  if (correct + wrong !== totalQuestions) return false;
  return true;
}

/**
 * ISO 날짜를 지정 timezone 기준 YYYY-MM-DD 문자열로 변환.
 * timezone이 없거나 유효하지 않으면 Asia/Seoul로 fallback.
 * en-CA locale → ISO 8601 날짜 형식(YYYY-MM-DD) 보장.
 */
export function toDateKey(iso: string, timezone: string = DEFAULT_TIMEZONE): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const validTz = getValidTimezone(timezone);
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: validTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return fmt.format(d);
  } catch {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: DEFAULT_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return fmt.format(d);
  }
}

/**
 * 중복 제거: 같은 client_learning_session_id 기록 중
 * completed 상태의 가장 빠른 created_date 기록 1개 사용.
 * client_learning_session_id가 없는 기록은 개별 취급.
 */
export function dedupeSessions(records: LearningSessionLike[]): LearningSessionLike[] {
  if (!Array.isArray(records)) return [];
  const byClientId = new Map<string, LearningSessionLike[]>();
  const noClientId: LearningSessionLike[] = [];

  for (const record of records) {
    const cid = record.client_learning_session_id;
    if (cid) {
      if (!byClientId.has(cid)) byClientId.set(cid, []);
      byClientId.get(cid)!.push(record);
    } else {
      noClientId.push(record);
    }
  }

  const result: LearningSessionLike[] = [];
  for (const [, group] of byClientId) {
    const completed = group.filter((r) => r.completion_status === "completed");
    const pool = completed.length > 0 ? completed : group;
    pool.sort((a, b) => {
      const aDate = new Date(a.created_date || 0).getTime();
      const bDate = new Date(b.created_date || 0).getTime();
      return aDate - bDate;
    });
    result.push(pool[0]);
  }

  return [...result, ...noClientId];
}

/**
 * 실제 학습일 수 및 연속 학습일 수 계산.
 * 완료된 세션의 started_at(또는 ended_at) 날짜를 timezone 기준으로 변환 후
 * 같은 날짜 중복 제거하여 unique 날짜 수 계산.
 *
 * 연속 학습일: 가장 최근 학습일부터 과거로 연속한 날짜 수.
 */
export function computeLearningDays(
  sessions: LearningSessionLike[],
  timezone: string = DEFAULT_TIMEZONE
): { learningDays: number; currentStreak: number; sortedDateKeys: string[] } {
  const validTz = getValidTimezone(timezone);
  const dateSet = new Set<string>();
  for (const s of sessions) {
    if (s.completion_status !== "completed") continue;
    const dateKey = toDateKey(
      s.started_at || s.ended_at || s.created_date || "",
      validTz
    );
    if (dateKey) dateSet.add(dateKey);
  }

  const sortedDateKeys = Array.from(dateSet).sort().reverse();

  let currentStreak = 0;
  if (sortedDateKeys.length > 0) {
    currentStreak = 1;
    for (let i = 1; i < sortedDateKeys.length; i++) {
      const prev = new Date(sortedDateKeys[i - 1] + "T00:00:00Z").getTime();
      const curr = new Date(sortedDateKeys[i] + "T00:00:00Z").getTime();
      const diffDays = Math.round((prev - curr) / (1000 * 60 * 60 * 24));
      if (diffDays === 1) {
        currentStreak++;
      } else {
        break;
      }
    }
  }

  return {
    learningDays: dateSet.size,
    currentStreak,
    sortedDateKeys,
  };
}

/**
 * LearningSession에서 실제 완료 게임 식별.
 *
 * 우선순위:
 * 1. game_types 배열에 값이 정확히 1개 → 해당 게임
 * 2. game_types 배열에 2개 이상 → "ambiguous" (임의로 첫 번째 사용 금지)
 * 3. game_types 누락/빈 배열 → "unknown"
 *
 * LearningSession에는 단일 primary_game_type 필드가 없으므로
 * game_types 배열 길이로만 판정합니다.
 * 릴레이 세션(2+ 게임)의 점수·문제 수는 여러 게임의 합계이므로
 * 특정 게임에 귀속하지 않고 ambiguous로 처리합니다.
 */
export function resolveGameType(session: LearningSessionLike): string {
  if (!session) return "unknown";
  if (!Array.isArray(session.game_types)) return "unknown";
  if (session.game_types.length === 1) {
    return session.game_types[0] || "unknown";
  }
  if (session.game_types.length === 0) return "unknown";
  return "ambiguous";
}

/**
 * 게임·난이도 키 추출 (rankingUtils.getRankingKey와 동일 규칙).
 * ambiguous 또는 unknown 게임은 특정 게임 최고점에서 제외 (null 반환).
 */
function getGameDifficultyKey(session: LearningSessionLike): string | null {
  if (!session) return null;
  const gameType = resolveGameType(session);
  if (gameType === "ambiguous" || gameType === "unknown") return null;
  const difficulty = session.difficulty;
  if (!difficulty) return null;
  return `${gameType}|${difficulty}`;
}

/**
 * 학습 성취 통계 계산.
 *
 * 처리 순서:
 * 1. 중복 제거 (client_learning_session_id)
 * 2. 완료 필터링 (completion_status === "completed")
 * 3. ranking_eligible: 서버 판정값 (공식 랭킹용)
 * 4. achievement_eligible: 기록 속성 기반 자체 판정 (학생증·수료증용)
 *    - isOwnerAdmin=true면 소유자가 관리자이므로 전부 제외
 *
 * 학습 통계(완료 게임 수, 학습일, 학습시간, 문제 수, 정확도, 최고점 등)는
 * achievement_eligible 기록 기준으로 계산합니다.
 * ranking_eligible=false라도 정상 완료된 비랭킹 연습 기록은
 * achievement_eligible에 포함될 수 있습니다.
 *
 * 개인정보 미포함: userId, email, full_name, created_by_id, client_session_id 등
 */
export function computeAchievementStats(
  rawSessions: LearningSessionLike[],
  assessments: LevelAssessmentLike[] = [],
  timezone: string = DEFAULT_TIMEZONE,
  options?: AchievementOptions
): AchievementStats {
  const isOwnerAdmin = options?.isOwnerAdmin === true;
  const validTimezone = getValidTimezone(timezone);
  const totalAttempts = Array.isArray(rawSessions) ? rawSessions.length : 0;
  const deduped = dedupeSessions(rawSessions);
  const duplicateCount = Math.max(0, totalAttempts - deduped.length);

  const completed = deduped.filter((r) => r.completion_status === "completed");

  // ranking_eligible: 서버 판정값 (공식 랭킹용, ranking_eligible === true)
  const rankingEligible = completed.filter((r) => r.ranking_eligible === true);

  // achievement_eligible: 기록 속성 기반 자체 판정 (학생증·수료증용)
  // isOwnerAdmin=true면 소유자가 관리자 → 전부 제외 (관리자 테스트 기록)
  // 게스트는 LearningSession에 저장하지 않으므로 암묵적으로 제외됨
  const achievementEligible: LearningSessionLike[] = isOwnerAdmin
    ? []
    : completed.filter(isAchievementEligibleRecord);

  // 학습 통계는 achievement_eligible 기록 기준
  let totalActiveSeconds = 0;
  let totalQuestions = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let lastLearningAt: number | null = null;

  const countByGameType: Record<string, number> = {};
  const countByDifficulty: Record<string, number> = {};

  for (const session of achievementEligible) {
    totalActiveSeconds += clampNonNegative(session.active_duration_seconds ?? 0);
    totalQuestions += clampNonNegative(session.total_questions ?? 0);
    totalCorrect += clampNonNegative(session.correct_count ?? 0);
    totalWrong += clampNonNegative(session.wrong_count ?? 0);

    const gameType = resolveGameType(session);
    countByGameType[gameType] = (countByGameType[gameType] || 0) + 1;

    const difficulty = session.difficulty || "unknown";
    countByDifficulty[difficulty] = (countByDifficulty[difficulty] || 0) + 1;

    const endedAtMs = session.ended_at ? new Date(session.ended_at).getTime() : null;
    if (endedAtMs !== null && !isNaN(endedAtMs)) {
      if (lastLearningAt === null || endedAtMs > lastLearningAt) {
        lastLearningAt = endedAtMs;
      }
    }
  }

  const averageAccuracy =
    totalQuestions > 0 ? clampPercent((totalCorrect / totalQuestions) * 100) : 0;

  // 게임별·난이도별 개인 최고점 (achievement_eligible 기준)
  const bestByGameDifficulty: Record<string, BestRecord> = {};
  for (const session of achievementEligible) {
    const key = getGameDifficultyKey(session);
    if (!key) continue;
    const points = clampScore(session.ranking_points ?? 0);
    const accuracy = clampPercent(session.accuracy_percent ?? 0);
    const endedAt = session.ended_at || "";
    const current = bestByGameDifficulty[key];
    if (
      !current ||
      points > current.rankingPoints ||
      (points === current.rankingPoints && accuracy > current.accuracyPercent)
    ) {
      bestByGameDifficulty[key] = { rankingPoints: points, accuracyPercent: accuracy, endedAt };
    }
  }

  // 레벨평가
  const safeAssessments = Array.isArray(assessments) ? assessments : [];
  const completedAssessments = safeAssessments.filter(
    (a) => a.completion_status === "completed"
  );
  const hasLevelAssessment = completedAssessments.length > 0;
  let finalLevelCode: string | null = null;
  if (hasLevelAssessment) {
    const sorted = [...completedAssessments].sort((a, b) => {
      const aDate = new Date(a.created_date || 0).getTime();
      const bDate = new Date(b.created_date || 0).getTime();
      return bDate - aDate;
    });
    finalLevelCode = sorted[0]?.final_level_code || null;
  }

  // 학습일 (achievement_eligible 기준)
  const { learningDays, currentStreak } = computeLearningDays(
    achievementEligible,
    validTimezone
  );

  // 제외 수: 전체 시도 - achievement_eligible 수
  // (중복 + 미완료 + 관리자 테스트 + 무효 기록 포함)
  const excludedCount = Math.max(0, totalAttempts - achievementEligible.length);

  return {
    completedGames: achievementEligible.length,
    totalAttempts,
    rankingEligibleCount: rankingEligible.length,
    achievementEligibleCount: achievementEligible.length,
    learningDays,
    currentStreak,
    totalActiveSeconds: Math.round(totalActiveSeconds),
    totalQuestions,
    totalCorrect,
    totalWrong,
    averageAccuracy: Math.round(averageAccuracy * 10) / 10,
    countByGameType,
    countByDifficulty,
    bestByGameDifficulty,
    lastLearningAt:
      lastLearningAt !== null ? new Date(lastLearningAt).toISOString() : null,
    hasLevelAssessment,
    finalLevelCode,
    excludedCount,
    duplicateCount,
  };
}

/**
 * 학생증 준비 상태.
 *
 * 현재 발급 기준이 정의되지 않았으므로 항상 criteria_not_configured.
 * 자동 approved 금지. 추후 기준 설정 시 tracking/review_ready로 전환.
 *
 * 학생증·수료증은 말문클릭 내부 학습 인증이며
 * 국가공인 자격증·공식 학위·공인 학생증이 아님.
 */
export function getStudentCardStatus(
  _stats?: AchievementStats | null,
  _config?: AchievementConfig
): ReadinessStatus {
  return "criteria_not_configured";
}

/**
 * 수료증 준비 상태.
 *
 * 현재 발급 기준이 정의되지 않았으므로 항상 criteria_not_configured.
 * 자동 approved 금지. 추후 기준 설정 시 tracking/review_ready로 전환.
 */
export function getCertificateStatus(
  _stats?: AchievementStats | null,
  _config?: AchievementConfig
): ReadinessStatus {
  return "criteria_not_configured";
}