/**
 * 말문클릭 공식 랭킹 검증 계약 V1
 *
 * 본 파일은 React, DOM, localStorage, window, document에 의존하지 않는
 * 순수 TypeScript 계약(type)과 검증(validator) 함수만 포함합니다.
 * Entity 호출, Backend 호출, 사용자 인증 확인은 포함하지 않습니다.
 *
 * 본 파일은 officialQuestionContract.ts의 타입을 확장하여
 * 랭킹 검증 결과와 누적 점수 정책을 정의한다.
 */

import type {
  OfficialGameAttempt,
  AttemptStatus,
  QuestionReference,
} from "./officialQuestionContract";

// ============================================================
// 1. 공식 검증 결과 계약 (OfficialVerificationResult)
// ============================================================

/**
 * Backend 검증 완료 후 반환되는 결과.
 *
 * 사용자 화면에는 내부 원문 오류를 그대로 표시하지 않는다.
 * rejection_code는 사용자 친화적 메시지로 변환하여 표시한다.
 * (예: "score_mismatch" → "점수 재계산 결과가 일치하지 않습니다.")
 */
export interface OfficialVerificationResult {
  /** 검증 성공 여부 */
  valid: boolean;
  /** 검증 대상 게임시도 코드 */
  attempt_code: string;
  /** 검증된 답안 수 */
  verified_answer_count: number;
  /** 정답 수 */
  correct_count: number;
  /** 오답 수 */
  wrong_count: number;
  /** 건너뛴/시간초과 수 */
  skipped_count: number;
  /** 원래 점수 (문제별 points_earned 합계) */
  raw_score: number;
  /** 최대 점수 (문제별 max_points 합계) */
  max_score: number;
  /** 0~100 환산 점수 */
  score_percent: number;
  /** 0~100 정확도 */
  accuracy_percent: number;
  /** 공식 랭킹 점수 (최대 1,000) */
  ranking_points: number;
  /** 검증 실패 시 거부 사유 코드 (성공 시 null) */
  rejection_code: RejectionCode | null;
  /** 검증 완료 시각 (ISO 8601) */
  verified_at: string;
  /** 검증 알고리즘 버전 */
  verification_version: number;
}

/**
 * 검증 실패 사유 코드.
 *
 * 사용자 화면에는 내부 원문 오류를 그대로 표시하지 않는다.
 * 각 코드는 사용자 친화적 메시지로 변환하여 표시한다.
 */
export type RejectionCode =
  | "unauthenticated" // 인증되지 않은 사용자
  | "owner_mismatch" // 소유자 불일치
  | "attempt_not_found" // 게임시도를 찾을 수 없음
  | "attempt_expired" // 만료된 게임시도
  | "attempt_already_verified" // 이미 검증 완료됨
  | "attempt_already_rejected" // 이미 거부됨
  | "question_set_not_found" // 문제세트를 찾을 수 없음
  | "question_version_not_found" // 문제 리비전을 찾을 수 없음
  | "answer_count_mismatch" // 답안 수 불일치
  | "duplicate_question" // 중복 문제
  | "invalid_question_order" // 잘못된 문제 순서
  | "invalid_answer_payload" // 잘못된 답안 payload
  | "score_mismatch" // 점수 재계산 불일치
  | "duplicate_session" // 중복 세션
  | "unsupported_game_type" // 지원하지 않는 게임 타입
  | "internal_error" // 내부 오류
  | "verification_in_progress" // 검증 진행 중
  | "verification_lock_timeout" // 검증 잠금 시간 초과
  | "verification_state_conflict" // 검증 상태 충돌
  | "duplicate_attempt_conflict" // 동일 attempt_code 검증 결과 충돌
  | "verified_payload_incomplete"; // 검증 결과 필드 불완전

// ============================================================
// 2. 공식 랭킹 원본 정책 (계약 주석)
// ============================================================

/**
 * 공식 랭킹의 단일 신뢰 원본 정책:
 *
 * ── 개인 누적 학습점수 ──
 *   - 원본: LearningSession
 *   - 정상 완료된 개인 LearningSession 점수 합산
 *   - ranking_eligible=false 기록도 개인 점수에는 포함 가능
 *   - 사용자에게 학습 동기 부여용으로 표시
 *   - 공식 랭킹과는 분리됨
 *
 * ── 공식 랭킹점수 ──
 *   - 원본: GameAttempt (단일 신뢰 원본)
 *   - 조건:
 *     • status === "verified"
 *     • 유효한 verified_ranking_points (0~1,000)
 *     • 고유한 attempt_code (중복 시 dedupe 또는 충돌 제외)
 *     • Backend 검증 결과
 *   - 공식 점수는 verified_ranking_points 필드만 사용
 *   - 클라이언트 제출값과 완전 분리
 *
 * ── LearningSession.ranking_eligible ──
 *   - 공식 검증 상태를 화면에 보여주기 위한 미러 값
 *   - 공식 랭킹 계산의 단일 원본이 아님
 *   - LearningSession만 읽어서 공식 랭킹을 계산하면 안 됨
 *
 * ── VerificationAudit ──
 *   - 감사 기록 (불변)
 *   - 공식 점수 합산 원본이 아님
 *   - 중복 Audit이 존재해도 공식 점수에 영향을 주면 안 됨
 *
 * ── 동일 attempt_code 중복 처리 ──
 *
 * A. verified 기록이 정확히 1개
 *    → 해당 verified_ranking_points를 한 번 합산
 *
 * B. verified 기록이 2개 이상이고 검증 결과가 모두 동일
 *    (owner_user_id, question_set_code, question_set_version,
 *     verified_ranking_points, verified_raw_score, verified_max_score,
 *     verified_correct_count, verified_wrong_count,
 *     verified_question_content_hashes, verification_version)
 *    → 동일 시도의 중복 레코드로 판단 → 한 번만 합산
 *    → 대표 기록 선택 규칙:
 *      1. verified_at이 가장 빠른 기록
 *      2. verified_at도 같으면 issued_at이 가장 빠른 기록
 *      3. 그래도 같으면 Entity id 오름차순 (구현 단계에서 id 사용)
 *      → 점수 합산 결과는 어떤 대표를 선택해도 동일
 *
 * C. verified 기록이 2개 이상이고 검증 결과 중 하나라도 다름
 *    → duplicate_attempt_conflict
 *    → 해당 attempt_code의 모든 기록을 공식 랭킹에서 제외
 *    → 관리자 검토 대상으로 분류
 *
 * 단순히 배열의 첫 번째 기록이나 가장 높은 점수를 선택하면 안 됩니다.
 *
 * ── 새로운 시도 합산 ──
 * 새로운 정상 시도를 다시 완료하면 새 attempt_code이므로
 * 공식 점수에 추가 합산할 수 있다.
 *
 * 같은 attempt_code의 중복 제출·재시도는
 * 한 번만 공식 점수로 인정한다.
 *
 * 이번 계약에서는 일일 횟수 제한이나 점수 상한을
 * 임의로 추가하지 않는다.
 *
 * 향후 운영 정책으로 추가 가능하다는 주석:
 * - 일일 시도 횟수 제한 (예: 하루 10회)
 * - 주간/월간 점수 상한
 * - 난이도별 가중치
 * - 시즌제 랭킹 리셋
 * 위 항목들은 향후 운영 정책으로 추가할 수 있으나
 * 본 계약 V1에서는 정의하지 않는다.
 */

// ============================================================
// 2-1. updateMany CAS 신뢰 수준 (계약 주석)
// ============================================================

/**
 * updateMany 조건부 상태 변경 (CAS 후보) 신뢰 수준:
 *
 * - updateMany(query, data)의 query에 현재 status를 포함하여
 *   조건부 상태 변경의 CAS 후보로 사용
 * - completed → verifying 전환 시:
 *   • updateMany({ attempt_code, status: "completed" },
 *       { $set: { status: "verifying", verification_started_at: now } })
 *   • updated === 1인 요청만 검증 진행
 *   • updated === 0이면 다른 요청이 이미 상태를 변경했으므로 검증 진행 불가
 * - 실제 서버 원자성은 런타임 격리 테스트 전에는 확정하지 않음
 * - SDK 구조만으로 MongoDB 원자성을 확정된 사실처럼 작성하지 않음
 * - 런타임 검증 실패 시 공식 랭킹 기능을 활성화하지 않음
 */

// ============================================================
// 2-2. verifying 복구 정책 (계약 주석)
// ============================================================

/**
 * verifying 상태 복구 정책:
 *
 * - verification_started_at 필드 필수 (verifying 진입 시 기록)
 * - 일정 시간 이상 verifying이 지속되면 stale 상태로 판단 가능
 *   (정확한 시간은 운영 설정에서 결정)
 * - 일반 사용자가 직접 복구하지 못함
 * - 관리자 또는 전용 Backend 복구 함수만 처리
 * - 자동으로 verified 처리 금지
 * - 검증 결과가 저장되지 않았다면:
 *   • completed로 되돌리거나 rejected 처리
 * - 복구 정책의 정확한 시간은 운영 설정에서 결정
 *
 * 본 계약에서는 복구 Backend를 정의하지 않는다.
 */

// ============================================================
// 3. 점수 계산 순수 함수
// ============================================================

/**
 * 문제세트의 max_points 합계를 계산한다.
 * (officialQuestionContract.calculateQuestionSetMaxScore와 동일 로직)
 */
export function calculateMaxScore(refs: QuestionReference[]): number {
  if (!Array.isArray(refs)) return 0;
  return refs.reduce((sum, ref) => {
    const mp = typeof ref?.max_points === "number" && Number.isFinite(ref.max_points) && ref.max_points >= 0
      ? ref.max_points
      : 0;
    return sum + mp;
  }, 0);
}

/**
 * ranking_points를 계산한다.
 *
 * 규칙 (gameResultPayloadUtils.js buildLearningSessionPayload와 동일):
 *   ranking_points = min(1000, round(score_percent * 10))
 *
 * 한 게임 최대 1,000점을 유지한다.
 */
export function calculateRankingPoints(scorePercent: number): number {
  if (!Number.isFinite(scorePercent) || scorePercent < 0) return 0;
  const clamped = Math.min(100, scorePercent);
  return Math.min(1000, Math.round(clamped * 10));
}

/**
 * score_percent를 계산한다.
 *   score_percent = round(raw_score / max_score * 100)
 *   0~100 범위
 */
export function calculateScorePercent(rawScore: number, maxScore: number): number {
  if (!Number.isFinite(rawScore) || rawScore < 0) return 0;
  if (!Number.isFinite(maxScore) || maxScore <= 0) return 0;
  const pct = (rawScore / maxScore) * 100;
  return Math.min(100, Math.max(0, pct));
}

/**
 * accuracy_percent를 계산한다.
 *   accuracy_percent = round(correct_count / total_questions * 100)
 *   0~100 범위
 */
export function calculateAccuracyPercent(correctCount: number, totalQuestions: number): number {
  if (!Number.isFinite(correctCount) || correctCount < 0) return 0;
  if (!Number.isFinite(totalQuestions) || totalQuestions <= 0) return 0;
  const pct = (correctCount / totalQuestions) * 100;
  return Math.min(100, Math.max(0, pct));
}

// ============================================================
// 4. 검증 결과 판정 함수
// ============================================================

/**
 * 시도 상태가 공식 랭킹 승인 가능한지 판정한다.
 *
 * - "verified": 이미 승인됨 → 중복 승인 불가
 * - "rejected": 이미 거부됨 → 재승인 불가
 * - "expired": 만료됨 → 공식 랭킹 승인 불가
 * - "verifying": 검증 진행 중 → 새 검증 시작 불가
 * - "issued", "started", "completed": 승인 가능 상태
 */
export function isAttemptVerifiable(status: AttemptStatus): {
  canVerify: boolean;
  rejectionCode: RejectionCode | null;
} {
  switch (status) {
    case "verified":
      return { canVerify: false, rejectionCode: "attempt_already_verified" };
    case "rejected":
      return { canVerify: false, rejectionCode: "attempt_already_rejected" };
    case "expired":
      return { canVerify: false, rejectionCode: "attempt_expired" };
    case "verifying":
      return { canVerify: false, rejectionCode: "verification_in_progress" };
    default:
      return { canVerify: true, rejectionCode: null };
  }
}

/**
 * 성공 검증 결과를 생성한다.
 */
export function buildSuccessResult(params: {
  attemptCode: string;
  verifiedAnswerCount: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  rawScore: number;
  maxScore: number;
  verificationVersion: number;
}): OfficialVerificationResult {
  const scorePercent = calculateScorePercent(params.rawScore, params.maxScore);
  const accuracyPercent = calculateAccuracyPercent(
    params.correctCount,
    params.verifiedAnswerCount
  );
  const rankingPoints = calculateRankingPoints(scorePercent);

  return {
    valid: true,
    attempt_code: params.attemptCode,
    verified_answer_count: params.verifiedAnswerCount,
    correct_count: params.correctCount,
    wrong_count: params.wrongCount,
    skipped_count: params.skippedCount,
    raw_score: params.rawScore,
    max_score: params.maxScore,
    score_percent: scorePercent,
    accuracy_percent: accuracyPercent,
    ranking_points: rankingPoints,
    rejection_code: null,
    verified_at: new Date().toISOString(),
    verification_version: params.verificationVersion,
  };
}

/**
 * 실패 검증 결과를 생성한다.
 */
export function buildFailureResult(params: {
  attemptCode: string;
  rejectionCode: RejectionCode;
  verificationVersion: number;
}): OfficialVerificationResult {
  return {
    valid: false,
    attempt_code: params.attemptCode,
    verified_answer_count: 0,
    correct_count: 0,
    wrong_count: 0,
    skipped_count: 0,
    raw_score: 0,
    max_score: 0,
    score_percent: 0,
    accuracy_percent: 0,
    ranking_points: 0,
    rejection_code: params.rejectionCode,
    verified_at: new Date().toISOString(),
    verification_version: params.verificationVersion,
  };
}

// ============================================================
// 5. 점수 일치 검증 (순수 함수)
// ============================================================

/**
 * 클라이언트 제출 점수와 서버 재계산 점수가 일치하는지 검증한다.
 *
 * 허용 오차: 없음 (정확히 일치해야 함)
 *
 * @returns 일치 시 null, 불일치 시 거부 사유 코드
 */
export function verifyScoreConsistency(params: {
  clientRawScore: number;
  clientMaxScore: number;
  serverRawScore: number;
  serverMaxScore: number;
}): RejectionCode | null {
  const { clientRawScore, clientMaxScore, serverRawScore, serverMaxScore } = params;

  // 음수 또는 비정상 점수
  if (!Number.isFinite(clientRawScore) || clientRawScore < 0) return "score_mismatch";
  if (!Number.isFinite(serverRawScore) || serverRawScore < 0) return "score_mismatch";

  // max_score 일치
  if (clientMaxScore !== serverMaxScore) return "score_mismatch";

  // raw_score 일치
  if (clientRawScore !== serverRawScore) return "score_mismatch";

  // max_score가 1,000을 초과하지 않는지 (단판 기준)
  if (serverMaxScore > 1000) return "score_mismatch";

  return null;
}

// ============================================================
// 6. 중복 세션 검증 (순수 함수)
// ============================================================

/**
 * 동일 client_session_id 또는 client_learning_session_id가
 * 이미 검증된 기록에 존재하는지 확인한다.
 *
 * 본 함수는 순수 함수이므로, 중복 목록을 인자로 전달받아 판정만 수행한다.
 * 실제 Entity 조회는 Backend Function에서 수행한다.
 */
export function checkDuplicateSession(params: {
  existingClientSessionIds: string[];
  existingClientLearningSessionIds: string[];
  newClientSessionId: string;
  newClientLearningSessionId: string;
}): RejectionCode | null {
  const {
    existingClientSessionIds,
    existingClientLearningSessionIds,
    newClientSessionId,
    newClientLearningSessionId,
  } = params;

  if (
    existingClientSessionIds.includes(newClientSessionId) ||
    existingClientLearningSessionIds.includes(newClientLearningSessionId)
  ) {
    return "duplicate_session";
  }

  return null;
}

// ============================================================
// 7. 공식 랭킹 후보 선택 (순수 함수)
// ============================================================

/**
 * 두 verified GameAttempt의 검증 결과가 완전히 동일한지 비교한다.
 *
 * 비교 필드:
 * - owner_user_id
 * - question_set_code
 * - question_set_version
 * - verified_ranking_points
 * - verified_raw_score
 * - verified_max_score
 * - verified_correct_count
 * - verified_wrong_count
 * - verified_question_content_hashes
 * - verification_version
 */
function areVerificationResultsIdentical(
  a: OfficialGameAttempt,
  b: OfficialGameAttempt
): boolean {
  return (
    a.owner_user_id === b.owner_user_id &&
    a.question_set_code === b.question_set_code &&
    a.question_set_version === b.question_set_version &&
    a.verified_ranking_points === b.verified_ranking_points &&
    a.verified_raw_score === b.verified_raw_score &&
    a.verified_max_score === b.verified_max_score &&
    a.verified_correct_count === b.verified_correct_count &&
    a.verified_wrong_count === b.verified_wrong_count &&
    arraysEqualUnordered(
      a.verified_question_content_hashes ?? [],
      b.verified_question_content_hashes ?? []
    ) &&
    a.verification_version === b.verification_version
  );
}

/**
 * 두 문자열 배열이 같은 요소를 가지는지 순서 무관으로 비교한다.
 */
function arraysEqualUnordered(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((v, i) => v === sortedB[i]);
}

/**
 * 중복 동일 검증 결과 그룹에서 대표 기록을 결정적으로 선택한다.
 *
 * 선택 순서:
 * 1. verified_at이 가장 빠른 기록
 * 2. verified_at도 같으면 issued_at이 가장 빠른 기록
 * 3. 그래도 같으면 Entity id 오름차순 (구현 단계에서 id 사용)
 *    — 현재 계약 타입에 시스템 id가 없으므로 구현 단계 주석으로 남김
 *
 * 점수 합산 결과는 어떤 대표 기록을 선택해도 동일해야 한다.
 */
function selectRepresentativeAttempt(group: OfficialGameAttempt[]): OfficialGameAttempt {
  const sorted = [...group].sort((a, b) => {
    const va = a.verified_at ?? "";
    const vb = b.verified_at ?? "";
    if (va !== vb) return va < vb ? -1 : 1;
    const ia = a.issued_at ?? "";
    const ib = b.issued_at ?? "";
    if (ia !== ib) return ia < ib ? -1 : 1;
    // 구현 단계: Entity id 오름차순으로 최종 결정
    // (현재 계약 타입에 id가 없으므로 동일한 verified_at + issued_at이면
    //  검증 결과가 동일하므로 어떤 것을 선택해도 점수 동일)
    return 0;
  });
  return sorted[0];
}

/**
 * 공식 랭킹 후보를 선택한다.
 *
 * 규칙:
 * - status === "verified"만 후보
 * - attempt_code 기준 그룹화
 * - 동일 검증 결과는 한 번만 포함 (대표 기록 선택)
 * - 결과가 충돌하면 해당 attempt_code의 모든 기록을 제외
 * - 원본 배열을 직접 변경하지 않음
 *
 * 반환:
 * - validAttempts: 공식 랭킹 합산 대표 기록
 * - excludedAttempts: 충돌로 제외된 기록
 * - conflicts: 충돌 발생 attempt_code 목록
 */
export function selectOfficialRankingAttempts(
  attempts: OfficialGameAttempt[]
): {
  validAttempts: OfficialGameAttempt[];
  excludedAttempts: OfficialGameAttempt[];
  conflicts: { attempt_code: string; reason: "duplicate_attempt_conflict" }[];
} {
  const verifiedAttempts = attempts.filter((a) => a.status === "verified");

  // attempt_code 기준 그룹화
  const groups = new Map<string, OfficialGameAttempt[]>();
  for (const attempt of verifiedAttempts) {
    const group = groups.get(attempt.attempt_code) ?? [];
    group.push(attempt);
    groups.set(attempt.attempt_code, group);
  }

  const validAttempts: OfficialGameAttempt[] = [];
  const excludedAttempts: OfficialGameAttempt[] = [];
  const conflicts: { attempt_code: string; reason: "duplicate_attempt_conflict" }[] = [];

  for (const [attemptCode, group] of groups) {
    if (group.length === 1) {
      // A. verified 기록이 정확히 1개
      validAttempts.push(group[0]);
    } else {
      // B or C: verified 기록이 2개 이상
      const allIdentical = group.every((_, i) => {
        if (i === 0) return true;
        return areVerificationResultsIdentical(group[0], group[i]);
      });

      if (allIdentical) {
        // B. 동일 시도의 중복 레코드 → 대표 1개만 포함
        validAttempts.push(selectRepresentativeAttempt(group));
      } else {
        // C. 결과 충돌 → 모두 제외
        excludedAttempts.push(...group);
        conflicts.push({ attempt_code: attemptCode, reason: "duplicate_attempt_conflict" });
      }
    }
  }

  return { validAttempts, excludedAttempts, conflicts };
}

// ============================================================
// 8. VerificationAudit 저장 경계 (순수 함수)
// ============================================================

/**
 * VerificationAudit을 생성할 수 있는 시점의 컨텍스트.
 *
 * VerificationAudit은 인증과 GameAttempt 소유자 확인이 끝난
 * 검증 과정 이후부터 저장할 수 있다.
 *
 * Entity 호출이나 인증 API 호출은 포함하지 않는다.
 */
export interface VerificationAuditContext {
  /** 인증된 사용자 ID */
  authenticated_user_id: string;
  /** 게임시도 코드 */
  attempt_code: string;
  /** 검증 대상 회원 ID (GameAttempt.owner_user_id에서 복사) */
  owner_user_id: string;
  /** GameSession 연결 코드 */
  client_session_id: string;
  /** LearningSession 또는 릴레이 연결 코드 */
  client_learning_session_id: string;
  /** QuestionSet 논리 식별자 */
  question_set_code: string;
  /** QuestionSet 버전 */
  question_set_version: number;
  /** QuestionSet 검색용 복합키 */
  question_set_version_key: string;
  /** QuestionSet content hash */
  question_set_content_hash: string;
}

/**
 * VerificationAudit 레코드를 생성해도 안전한지 판정한다.
 *
 * 저장 가능 조건 (모두 만족해야 valid):
 * - authenticated_user_id가 비어 있지 않은 문자열
 * - attempt_code가 비어 있지 않은 문자열
 * - owner_user_id가 비어 있지 않은 문자열
 * - client_session_id가 비어 있지 않은 문자열
 * - client_learning_session_id가 비어 있지 않은 문자열
 * - question_set_code가 비어 있지 않은 문자열
 * - question_set_version이 1 이상 정수
 * - question_set_version_key가 비어 있지 않은 문자열
 * - question_set_content_hash가 비어 있지 않은 문자열
 * - authenticated_user_id === owner_user_id
 *
 * Entity 호출이나 인증 API 호출은 포함하지 않는다.
 */
export function canPersistVerificationAudit(context: unknown): {
  valid: boolean;
  errors: string[];
} {
  if (!context || typeof context !== "object") {
    return { valid: false, errors: ["컨텍스트가 없습니다."] };
  }
  const c = context as Record<string, unknown>;

  const errors: string[] = [];

  if (typeof c.authenticated_user_id !== "string" || c.authenticated_user_id.trim().length === 0) {
    errors.push("authenticated_user_id가 없습니다.");
  }
  if (typeof c.attempt_code !== "string" || c.attempt_code.trim().length === 0) {
    errors.push("attempt_code가 없습니다.");
  }
  if (typeof c.owner_user_id !== "string" || c.owner_user_id.trim().length === 0) {
    errors.push("owner_user_id가 없습니다.");
  }
  if (typeof c.client_session_id !== "string" || c.client_session_id.trim().length === 0) {
    errors.push("client_session_id가 없습니다.");
  }
  if (typeof c.client_learning_session_id !== "string" || c.client_learning_session_id.trim().length === 0) {
    errors.push("client_learning_session_id가 없습니다.");
  }
  if (typeof c.question_set_code !== "string" || c.question_set_code.trim().length === 0) {
    errors.push("question_set_code가 없습니다.");
  }
  if (typeof c.question_set_version !== "number" || !Number.isInteger(c.question_set_version) || c.question_set_version < 1) {
    errors.push("question_set_version은 1 이상 정수여야 합니다.");
  }
  if (typeof c.question_set_version_key !== "string" || c.question_set_version_key.trim().length === 0) {
    errors.push("question_set_version_key가 없습니다.");
  }
  if (typeof c.question_set_content_hash !== "string" || c.question_set_content_hash.trim().length === 0) {
    errors.push("question_set_content_hash가 없습니다.");
  }

  // 소유자 일치 검사 (두 값이 모두 문자열일 때만 수행)
  if (
    typeof c.authenticated_user_id === "string" &&
    typeof c.owner_user_id === "string" &&
    c.authenticated_user_id !== c.owner_user_id
  ) {
    errors.push("authenticated_user_id와 owner_user_id가 일치하지 않습니다.");
  }

  return errors.length === 0 ? { valid: true, errors: [] } : { valid: false, errors };
}

// ============================================================
// 9. 사전 컨텍스트 오류 분류 (순수 함수)
// ============================================================

/**
 * 인증·시도 조회·소유자 확인 이전에 발생한 사전 오류 코드인지 판정한다.
 *
 * 사전 오류 (true):
 * - unauthenticated
 * - attempt_not_found
 * - owner_mismatch
 *
 * 이 3개는 VerificationAudit의 필수 GameAttempt 메타데이터를
 * 안전하게 확보할 수 없으므로 일반적으로 Audit에 저장하지 않는다.
 *
 * 중요:
 * false라고 해서 무조건 Audit을 생성하는 것은 아니다.
 * canPersistVerificationAudit(context)도 반드시 통과해야 한다.
 */
export function isPreAuditRejectionCode(code: string): boolean {
  return (
    code === "unauthenticated" ||
    code === "attempt_not_found" ||
    code === "owner_mismatch"
  );
}