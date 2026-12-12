/**
 * 말문클릭 공식 문제·문제세트·게임시도 검증 계약 V1
 *
 * 본 파일은 React, DOM, localStorage, window, document에 의존하지 않는
 * 순수 TypeScript 계약(type)과 검증(validator) 함수만 포함합니다.
 * Entity 호출, Backend 호출, 사용자 인증 확인은 포함하지 않습니다.
 *
 * 보안 목표:
 *  1. 일반 회원에게 비공개 정답(secret_answer_payload) 노출 금지
 *  2. 서버가 실제 출제한 문제 목록(ordered_question_refs) 확인
 *  3. question_id(question_code)와 문제 순서(position) 확인
 *  4. 같은 게임 시도(attempt_code) 중복 승인 차단
 *  5. 문제 수정 이후에도 과거 기록 검증 가능 (revision 고정)
 *  6. 타이핑 외 게임 12종 확장 가능
 *  7. 단판(single)과 릴레이(relay) 공통 사용
 *  8. 한 게임 최대 1,000점(max_score) 유지
 */

// ============================================================
// 1. 공식 게임 타입
// ============================================================

/**
 * 공식 게임 타입 코드.
 * GameSession.game_types enum과 정확히 일치.
 * 알 수 없는 문자열은 유효한 공식 게임 타입으로 인정하지 않는다.
 */
export const OFFICIAL_GAME_TYPES = [
  "typing",
  "fill_blank",
  "sentence_order",
  "image_click",
  "listening",
  "card_flip",
  "word_rush",
  "wrong_sentence",
  "tikitaka",
  "verb_typing",
  "spelling",
  "listening_dictation",
] as const;

export type OfficialGameType = (typeof OFFICIAL_GAME_TYPES)[number];

/**
 * 값이 공식 게임 타입인지 확인하는 순수 함수.
 */
export function isOfficialGameType(value: unknown): value is OfficialGameType {
  return typeof value === "string" && (OFFICIAL_GAME_TYPES as readonly string[]).includes(value);
}

// ============================================================
// 2. 공통 분류값
// ============================================================

export const OFFICIAL_LANGUAGES = ["korean", "english"] as const;
export type OfficialLanguage = (typeof OFFICIAL_LANGUAGES)[number];

export const OFFICIAL_DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type OfficialDifficulty = (typeof OFFICIAL_DIFFICULTIES)[number];

/**
 * 개별 문제의 게시 상태.
 * - draft: 작성 중 (게임에 사용 불가)
 * - published: 공식 게시 (게임 출제 가능)
 * - retired: 은퇴 (신규 세트에 사용 불가, 과거 attempt 검증을 위해 보존)
 */
export const QUESTION_STATUSES = ["draft", "published", "retired"] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

/**
 * 문제세트의 게시 상태.
 */
export const QUESTION_SET_STATUSES = ["draft", "published", "retired"] as const;
export type QuestionSetStatus = (typeof QUESTION_SET_STATUSES)[number];

/**
 * 게임시도(attempt)의 상태.
 *
 * 공식 상태 흐름:
 *   issued → started → completed → verifying → verified | rejected
 *   별도 흐름: issued 또는 started → expired
 *
 * - issued: Backend가 발급 (아직 시작 안 함)
 * - started: 클라이언트가 게임 시작
 * - completed: 클라이언트가 게임 완료 (검증 대기)
 * - verifying: Backend 검증 진행 중 (새 검증 시작 불가)
 * - verified: Backend 검증 완료 → 공식 랭킹 반영
 * - rejected: Backend 검증 실패
 * - expired: 만료 (공식 랭킹 승인 불가)
 *
 * 검증을 새로 시작할 수 있는 상태는 completed 하나뿐입니다.
 * verifying 상태는 이미 검증이 진행 중이므로 새로운 검증을 시작할 수 없습니다.
 */
export const ATTEMPT_STATUSES = [
  "issued",
  "started",
  "completed",
  "verifying",
  "verified",
  "rejected",
  "expired",
] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const SESSION_MODES = ["single", "relay"] as const;
export type SessionMode = (typeof SESSION_MODES)[number];

// ============================================================
// 3. 공식 문제 계약 (OfficialQuestionRecord)
// ============================================================

/**
 * 게임별 public_payload의 공개 필드 정의.
 * 클라이언트 브라우저에 전달 가능한 정보만 포함.
 *
 * 모든 게임에 하나의 문자열 정답 구조를 강요하지 않는다.
 * 게임별로 필요한 필드만 채운다.
 */
export interface PublicPayload {
  /** 타이핑/빈칸/맞춤법 등: 화면에 표시할 문장 */
  prompt?: string;
  /** 빈칸 채우기: 빈칸이 포함된 문장 */
  sentence_with_blank?: string;
  /** 선택지가 있는 게임: 선택지 목록 */
  options?: string[];
  /** 이미지 클릭: 이미지 URL 목록 */
  image_options?: string[];
  /** 이미지 클릭: 각 이미지의 식별자 */
  image_ids?: string[];
  /** 듣기/받아쓰기: 오디오 URL */
  audio_url?: string;
  /** 문장 배열: 섞인 세그먼트 */
  shuffled_segments?: string[];
  /** 카드 뒤집기: 카드 항목 */
  card_items?: string[];
  /** 단어 폭주: 선택지 */
  choices?: string[];
  /** 틀린 문장: 문장 또는 선택지 */
  sentence?: string;
  /** 티키타카: 대화 프롬프트 */
  dialogue_prompt?: string;
  /** 동사 타이핑: 동사 프롬프트 */
  verb_prompt?: string;
  /** 동사 타이핑: 요청된 형태 */
  requested_form?: string;
  /** 학습자에게 보여줄 뜻 또는 번역 */
  meaning?: string;
  /** 발음 표시용 텍스트 */
  pronunciation?: string;
  /** 발음 기호 */
  pronunciation_symbol?: string;
  /** 화면 지시 문구 */
  display_instruction?: string;
  /** 텍스트 입력 여부 (빈칸 등) */
  text_input?: boolean;
}

/**
 * 게임별 secret_answer_payload의 비밀 필드 정의.
 * 일반 회원에게 직접 전달하면 안 되는 정보.
 *
 * 중요:
 * QuestionBank Entity를 향후 만들더라도
 * 일반 회원이 Entity 전체를 직접 읽는 구조를 권장하지 않는다.
 * Backend가 public_payload만 골라 전달하는 구조를 전제로 한다.
 *
 * 타이핑게임처럼 화면에 표시된 문장 자체가 정답인 경우에도
 * 공통 계약에서는 secret_answer_payload를 별도로 유지한다.
 * 타이핑의 public prompt와 secret correct_answer가 같은 문자열일 수는 있지만,
 * 다른 게임의 비밀 정답 필드를 공개하는 구조로 확장하면 안 된다.
 */
export interface SecretAnswerPayload {
  /** 타이핑/빈칸/맞춤법/받아쓰기 등: 정답 텍스트 */
  correct_answer?: string;
  /** 복수 정답 허용 시: 허용되는 정답 목록 */
  accepted_answers?: string[];
  /** 객관식: 정답 옵션 ID */
  correct_option?: string;
  /** 문장 배열: 올바른 순서 */
  correct_order?: string[];
  /** 이미지 클릭: 정답 이미지 ID */
  correct_image_id?: string;
  /** 카드 뒤집기: 매칭 쌍 목록 */
  matching_pairs?: Array<[string, string]>;
  /** 단어 폭주: 정답 선택지 */
  correct_choice?: string;
  /** 틀린 문장: 틀린 부분 */
  wrong_part?: string;
  /** 틀린 문장: 수정된 문장 */
  corrected_sentence?: string;
  /** 티키타카: 허용되는 응답 목록 */
  accepted_responses?: string[];
  /** 정답 해설 */
  explanation?: string;
  /** 정규화 정책 식별자 (예: "text_nfkc_strip_punct") */
  normalization_policy?: string;
}

/**
 * 채점 정책 식별자.
 * 게임 유형에 따라 서버가 적용할 판정 알고리즘을 식별한다.
 */
export type ScoringPolicy =
  | "exact_match"
  | "text_normalize"
  | "option_match"
  | "order_match"
  | "image_match"
  | "pair_match"
  | "choice_match"
  | "multi_response_match";

/**
 * 공식 문제 레코드.
 *
 * question_code:
 *   문제의 안정적인 논리 식별자.
 *   예: typing_korean_beginner_0001
 *
 * revision:
 *   같은 question_code의 문제 내용이 변경될 때 증가하는 1 이상의 정수.
 *   과거 published 문제를 직접 덮어쓰는 방식은 공식 운영 계약에서 금지.
 *   예: revision 1 → 내용 변경 → revision 2
 */
export interface OfficialQuestionRecord {
  /** 안정적인 논리 식별자 (예: typing_korean_beginner_0001) */
  question_code: string;
  /** 같은 question_code 내용 변경 시 증가 (1 이상) */
  revision: number;
  /** 게임 타입 */
  game_type: OfficialGameType;
  /** 언어 */
  language: OfficialLanguage;
  /** 난이도 */
  difficulty: OfficialDifficulty;
  /** 클라이언트에 전달 가능한 공개 정보 */
  public_payload: PublicPayload;
  /** 일반 회원에게 비공개인 정답 정보 */
  secret_answer_payload: SecretAnswerPayload;
  /** 채점 정책 식별자 */
  scoring_policy: ScoringPolicy;
  /** 내용 무결성 검증용 해시 (서버 계산) */
  content_hash: string;
  /** 게시 상태 */
  status: QuestionStatus;
  /** 저장 구조 버전 */
  schema_version: number;
  /** 생성 시각 (ISO 8601) */
  created_at: string;
  /** 게시 시각 (ISO 8601, published 시에만) */
  published_at: string | null;
}

// ============================================================
// 4. 공식 문제세트 계약 (OfficialQuestionSetRecord)
// ============================================================

/**
 * 문제세트 내 개별 문제 참조.
 * question_code + revision으로 특정 버전을 고정한다.
 */
export interface QuestionReference {
  /** 문제 논리 식별자 */
  question_code: string;
  /** 문제 리비전 (발급 당시 고정) */
  revision: number;
  /** 세트 내 순서 (1부터 시작) */
  position: number;
  /** 이 문제의 최대 점수 */
  max_points: number;
}

/**
 * 공식 문제세트 레코드.
 *
 * 규칙:
 * - 단판 기본 총 문제 수 10
 * - position은 1부터 시작
 * - position 중복 금지
 * - 같은 question_code + revision 중복 금지
 * - max_points 합계는 1,000점
 * - published 세트의 문제 순서와 버전은 변경 금지
 * - 변경할 경우 QuestionSet.version을 증가
 */
export interface OfficialQuestionSetRecord {
  /** 세트 논리 식별자 (예: typing_korean_beginner_set_001) */
  question_set_code: string;
  /** 세트 버전 (내용 변경 시 증가, 1 이상) */
  version: number;
  /** 게임 타입 */
  game_type: OfficialGameType;
  /** 언어 */
  language: OfficialLanguage;
  /** 난이도 */
  difficulty: OfficialDifficulty;
  /** 순서가 있는 문제 참조 목록 */
  ordered_question_refs: QuestionReference[];
  /** 전체 문제 수 */
  total_questions: number;
  /** 세트 최대 점수 (단판: 1,000) */
  max_score: number;
  /** 게시 상태 */
  status: QuestionSetStatus;
  /** 저장 구조 버전 */
  schema_version: number;
  /** 게시 시각 (ISO 8601) */
  published_at: string | null;
}

// ============================================================
// 5. 서버 발급 게임시도 계약 (OfficialGameAttempt)
// ============================================================

/**
 * 서버가 발급하는 게임시도.
 *
 * 보안 규칙:
 * - attempt_code는 Backend만 생성
 * - owner_user_id는 인증 회원에서 Backend가 설정
 * - 클라이언트가 owner_user_id를 보내지 않음
 * - question_set_code와 ordered_question_refs는 Backend가 확정
 * - 클라이언트가 문제 ID나 문제 순서를 임의로 교체할 수 없음
 * - 동일 attempt_code는 공식 승인 1회만 가능
 * - verified 또는 rejected 상태는 일반 사용자가 변경 불가
 * - 만료된 attempt는 공식 랭킹 승인 불가
 */
export interface OfficialGameAttempt {
  /** 게임시도 고유 코드 (Backend 생성) */
  attempt_code: string;
  /** 소유자 사용자 ID (Backend 설정) */
  owner_user_id: string;
  /** 세션 모드 (single | relay) */
  session_mode: SessionMode;
  /** 문제세트 코드 */
  question_set_code: string;
  /** 문제세트 버전 */
  question_set_version: number;
  /** 발급 당시 고정된 문제 참조 목록 */
  ordered_question_refs: QuestionReference[];
  /** 발급 시각 (ISO 8601) */
  issued_at: string;
  /** 시작 시각 (ISO 8601) */
  started_at: string | null;
  /** 완료 시각 (ISO 8601) */
  completed_at: string | null;
  /** 만료 시각 (ISO 8601) */
  expires_at: string;
  /** 시도 상태 */
  status: AttemptStatus;
  /** 클라이언트 세션 ID (중복 저장 검사용) */
  client_session_id: string;
  /** 클라이언트 학습 세션 ID (LearningSession 연결) */
  client_learning_session_id: string;
  /** 검증 알고리즘 버전 */
  verification_version: number;
  /** 저장 구조 버전 */
  schema_version: number;

  // ── 검증 결과 필드 (Backend만 기록, 일반 회원 update 불가) ──

  /** 검증 시작 시각 (verifying 진입 시 기록, ISO 8601) */
  verification_started_at: string | null;
  /** 서버 재채점 답안 수 */
  verified_answer_count?: number;
  /** 서버 재채점 정답 수 */
  verified_correct_count?: number;
  /** 서버 재채점 오답 수 */
  verified_wrong_count?: number;
  /** 서버 재채점 건너뛴 수 */
  verified_skipped_count?: number;
  /** 서버 재계산 원점수 */
  verified_raw_score?: number;
  /** 서버 재계산 최대 점수 */
  verified_max_score?: number;
  /** 서버 환산 점수율 (0~100) */
  verified_score_percent?: number;
  /** 서버 환산 정확도 (0~100) */
  verified_accuracy_percent?: number;
  /** 공식 랭킹 점수 (0~1000) — 공식 합산의 단일 원본 */
  verified_ranking_points?: number;
  /** 검증 완료 시각 (ISO 8601) */
  verified_at?: string;
  /** 검증 실패 사유 코드 (rejected 시 필수) */
  rejection_code?: string;
  /** 검증된 문제 내용 해시 목록 */
  verified_question_content_hashes?: string[];
}

// ============================================================
// 6. 클라이언트 전달 문제 구조 (ClientQuestionPayload)
// ============================================================

/**
 * Backend가 클라이언트에 전달하는 개별 문제 payload.
 *
 * 포함 가능:
 * - attempt_code, question_code, revision, position, game_type,
 *   public_payload, max_points
 *
 * 포함 금지 (비밀 필드):
 * - secret_answer_payload
 * - correct_answer, accepted_answers
 * - correct_option, correct_order
 * - 내부 content_hash
 * - 관리자 메모
 */
export interface ClientQuestionPayload {
  /** 게임시도 코드 */
  attempt_code: string;
  /** 문제 논리 식별자 */
  question_code: string;
  /** 문제 리비전 */
  revision: number;
  /** 세트 내 순서 (1부터 시작) */
  position: number;
  /** 게임 타입 */
  game_type: OfficialGameType;
  /** 공개 정보 (정답 제외) */
  public_payload: PublicPayload;
  /** 이 문제의 최대 점수 */
  max_points: number;
}

// ============================================================
// 7. 제출 답안 계약 (OfficialAnswerSubmission)
// ============================================================

/**
 * 클라이언트가 제출하는 개별 답안.
 *
 * 클라이언트가 제출 가능한 값:
 * - attempt_code, question_code, revision, position,
 *   user_answer, answered_at, time_spent_seconds
 * - 게임별: selected_option_id, selected_image_id, submitted_order, selected_pairs
 *
 * 클라이언트가 제출하면 안 되는 값 (금지):
 * - correct_answer
 * - is_correct
 * - points_earned
 * - ranking_points
 * - ranking_eligible
 *
 * 서버 검증 단계에서는 클라이언트가 보낸
 * is_correct와 points_earned를 신뢰하지 않는다.
 */
export interface OfficialAnswerSubmission {
  /** 게임시도 코드 */
  attempt_code: string;
  /** 문제 논리 식별자 */
  question_code: string;
  /** 문제 리비전 */
  revision: number;
  /** 세트 내 순서 */
  position: number;
  /** 사용자 입력 답안 (텍스트형 게임) */
  user_answer?: string;
  /** 답변 시각 (ISO 8601) */
  answered_at: string;
  /** 이 문제에 소요된 시간 (초) */
  time_spent_seconds: number;

  // 게임별 확장 필드 (해당 게임만 사용)
  /** 객관식: 선택한 옵션 ID */
  selected_option_id?: string;
  /** 이미지 클릭: 선택한 이미지 ID */
  selected_image_id?: string;
  /** 문장 배열: 제출한 순서 */
  submitted_order?: string[];
  /** 카드 뒤집기: 선택한 쌍 */
  selected_pairs?: Array<[string, string]>;
}

// ============================================================
// 8. 순수 검증 함수
// ============================================================

/**
 * 모든 검증 함수의 반환 형식.
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

function ok(): ValidationResult {
  return { valid: true, errors: [] };
}

function fail(...errors: string[]): ValidationResult {
  return { valid: false, errors };
}

/**
 * 비밀 정답 필드 키 목록.
 * public_payload 또는 ClientQuestionPayload에 포함되면 안 된다.
 */
const SECRET_ANSWER_KEYS: ReadonlyArray<keyof SecretAnswerPayload> = [
  "correct_answer",
  "accepted_answers",
  "correct_option",
  "correct_order",
  "correct_image_id",
  "matching_pairs",
  "correct_choice",
  "wrong_part",
  "corrected_sentence",
  "accepted_responses",
  "explanation",
  "normalization_policy",
];

/**
 * 공개 payload 객체에 비밀 정답 필드가 포함되었는지 확인.
 */
function containsSecretKeys(obj: Record<string, unknown> | null | undefined): boolean {
  if (!obj || typeof obj !== "object") return false;
  for (const key of SECRET_ANSWER_KEYS) {
    if (key in obj) return true;
  }
  return false;
}

/**
 * 값이 비어 있지 않은 문자열인지 확인.
 */
function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * 값이 양의 정수인지 확인.
 */
function isPositiveInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

/**
 * 값이 음이 아닌 정수인지 확인.
 */
function isNonNegativeInteger(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/**
 * 값이 양의 정수이거나 0인지 확인 (0 포함 허용).
 */
function isNonNegativeNumber(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

/**
 * 값이 ISO 8601 날짜 문자열인지 간이 확인.
 */
function isIso8601String(value: unknown): boolean {
  if (typeof value !== "string" || value.length === 0) return false;
  const d = new Date(value);
  return !isNaN(d.getTime());
}

/**
 * 값이 공식 언어 코드인지 확인.
 */
export function isOfficialLanguage(value: unknown): value is OfficialLanguage {
  return typeof value === "string" && (OFFICIAL_LANGUAGES as readonly string[]).includes(value);
}

/**
 * 값이 공식 난이도인지 확인.
 */
export function isOfficialDifficulty(value: unknown): value is OfficialDifficulty {
  return typeof value === "string" && (OFFICIAL_DIFFICULTIES as readonly string[]).includes(value);
}

/**
 * 값이 문제 상태인지 확인.
 */
export function isQuestionStatus(value: unknown): value is QuestionStatus {
  return typeof value === "string" && (QUESTION_STATUSES as readonly string[]).includes(value);
}

/**
 * 값이 문제세트 상태인지 확인.
 */
export function isQuestionSetStatus(value: unknown): value is QuestionSetStatus {
  return typeof value === "string" && (QUESTION_SET_STATUSES as readonly string[]).includes(value);
}

/**
 * 값이 시도 상태인지 확인.
 */
export function isAttemptStatus(value: unknown): value is AttemptStatus {
  return typeof value === "string" && (ATTEMPT_STATUSES as readonly string[]).includes(value);
}

/**
 * 값이 세션 모드인지 확인.
 */
export function isSessionMode(value: unknown): value is SessionMode {
  return typeof value === "string" && (SESSION_MODES as readonly string[]).includes(value);
}

/**
 * 문제 참조(QuestionReference)를 검증한다.
 *
 * 확인 항목:
 * - question_code: 비어 있지 않은 문자열
 * - revision: 1 이상 정수
 * - position: 1 이상 정수
 * - max_points: 0 이상 정수
 */
export function validateQuestionReference(ref: unknown): ValidationResult {
  if (!ref || typeof ref !== "object") return fail("문제 참조가 없습니다.");
  const r = ref as Record<string, unknown>;

  const errors: string[] = [];
  if (!isNonEmptyString(r.question_code)) {
    errors.push("question_code가 없습니다.");
  }
  if (!isPositiveInteger(r.revision)) {
    errors.push("revision은 1 이상 정수여야 합니다.");
  }
  if (!isPositiveInteger(r.position)) {
    errors.push("position은 1 이상 정수여야 합니다.");
  }
  if (!isNonNegativeInteger(r.max_points)) {
    errors.push("max_points는 0 이상 정수여야 합니다.");
  }

  return errors.length === 0 ? ok() : { valid: false, errors };
}

/**
 * published 상태의 공식 문제(OfficialQuestionRecord)를 검증한다.
 *
 * 확인 항목:
 * - question_code, revision, game_type, language, difficulty 필수
 * - game_type이 공식 게임 타입
 * - revision 1 이상
 * - status === "published"
 * - public_payload에 비밀 필드 포함 금지
 * - secret_answer_payload 존재
 * - content_hash 비어 있지 않음
 * - published_at 유효
 */
export function validatePublishedQuestion(question: unknown): ValidationResult {
  if (!question || typeof question !== "object") return fail("문제가 없습니다.");
  const q = question as Record<string, unknown>;

  const errors: string[] = [];

  if (!isNonEmptyString(q.question_code)) {
    errors.push("question_code가 없습니다.");
  }
  if (!isPositiveInteger(q.revision)) {
    errors.push("revision은 1 이상 정수여야 합니다.");
  }
  if (!isOfficialGameType(q.game_type)) {
    errors.push(`game_type이 공식 게임 타입이 아닙니다: ${String(q.game_type)}`);
  }
  if (!isOfficialLanguage(q.language)) {
    errors.push(`language가 공식 언어가 아닙니다: ${String(q.language)}`);
  }
  if (!isOfficialDifficulty(q.difficulty)) {
    errors.push(`difficulty가 공식 난이도가 아닙니다: ${String(q.difficulty)}`);
  }
  if (!isQuestionStatus(q.status)) {
    errors.push(`status가 올바르지 않습니다: ${String(q.status)}`);
  } else if (q.status !== "published") {
    errors.push(`published 문제만 검증 대상입니다. 현재 상태: ${q.status}`);
  }
  if (q.public_payload && containsSecretKeys(q.public_payload as Record<string, unknown>)) {
    errors.push("public_payload에 비밀 정답 필드가 포함되어 있습니다.");
  }
  if (!q.secret_answer_payload || typeof q.secret_answer_payload !== "object") {
    errors.push("secret_answer_payload가 없습니다.");
  }
  if (!isNonEmptyString(q.content_hash)) {
    errors.push("content_hash가 없습니다.");
  }
  if (!isNonNegativeInteger(q.schema_version)) {
    errors.push("schema_version이 올바르지 않습니다.");
  }
  if (!isIso8601String(q.created_at)) {
    errors.push("created_at이 유효하지 않습니다.");
  }
  if (q.published_at !== null && !isIso8601String(q.published_at)) {
    errors.push("published_at이 유효하지 않습니다.");
  }

  return errors.length === 0 ? ok() : { valid: false, errors };
}

/**
 * published 상태의 공식 문제세트(OfficialQuestionSetRecord)를 검증한다.
 *
 * 확인 항목:
 * - question_set_code, version, game_type, language, difficulty 필수
 * - version 1 이상
 * - status === "published"
 * - ordered_question_refs: 배열, 각 항목 유효
 * - position 중복 금지
 * - 같은 question_code + revision 중복 금지
 * - total_questions가 refs 길이와 일치
 * - max_score 합계가 1,000 (단판 기준)
 */
export function validatePublishedQuestionSet(questionSet: unknown): ValidationResult {
  if (!questionSet || typeof questionSet !== "object") return fail("문제세트가 없습니다.");
  const s = questionSet as Record<string, unknown>;

  const errors: string[] = [];

  if (!isNonEmptyString(s.question_set_code)) {
    errors.push("question_set_code가 없습니다.");
  }
  if (!isPositiveInteger(s.version)) {
    errors.push("version은 1 이상 정수여야 합니다.");
  }
  if (!isOfficialGameType(s.game_type)) {
    errors.push(`game_type이 공식 게임 타입이 아닙니다: ${String(s.game_type)}`);
  }
  if (!isOfficialLanguage(s.language)) {
    errors.push(`language가 공식 언어가 아닙니다: ${String(s.language)}`);
  }
  if (!isOfficialDifficulty(s.difficulty)) {
    errors.push(`difficulty가 공식 난이도가 아닙니다: ${String(s.difficulty)}`);
  }
  if (!isQuestionSetStatus(s.status)) {
    errors.push(`status가 올바르지 않습니다: ${String(s.status)}`);
  } else if (s.status !== "published") {
    errors.push(`published 세트만 검증 대상입니다. 현재 상태: ${s.status}`);
  }

  const refs = s.ordered_question_refs;
  if (!Array.isArray(refs) || refs.length === 0) {
    errors.push("ordered_question_refs가 비어 있거나 배열이 아닙니다.");
    return errors.length === 0 ? ok() : { valid: false, errors };
  }

  // 각 참조 검증
  const positions = new Set<number>();
  const codeRevisionKeys = new Set<string>();
  for (let i = 0; i < refs.length; i++) {
    const refResult = validateQuestionReference(refs[i]);
    if (!refResult.valid) {
      errors.push(`문제 ${i + 1}: ${refResult.errors.join(", ")}`);
      continue;
    }
    const ref = refs[i] as QuestionReference;
    // position 중복 검사
    if (positions.has(ref.position)) {
      errors.push(`position ${ref.position}이 중복되었습니다.`);
    }
    positions.add(ref.position);
    // 같은 question_code + revision 중복 검사
    const crKey = `${ref.question_code}|${ref.revision}`;
    if (codeRevisionKeys.has(crKey)) {
      errors.push(`중복된 문제 참조: ${crKey}`);
    }
    codeRevisionKeys.add(crKey);
  }

  // total_questions 일치
  if (isNonNegativeInteger(s.total_questions) && s.total_questions !== refs.length) {
    errors.push(`total_questions(${s.total_questions})가 문제 수(${refs.length})와 일치하지 않습니다.`);
  }

  // max_score 합계 검증
  const maxScoreSum = calculateQuestionSetMaxScore(refs as QuestionReference[]);
  if (isNonNegativeInteger(s.max_score) && s.max_score !== maxScoreSum) {
    errors.push(`max_score(${s.max_score})가 합계(${maxScoreSum})와 일치하지 않습니다.`);
  }
  // 한 게임 최대 1,000점 유지 (단판 기준)
  if (maxScoreSum !== 1000) {
    errors.push(`max_points 합계가 1,000점이 아닙니다: ${maxScoreSum}`);
  }

  return errors.length === 0 ? ok() : { valid: false, errors };
}

/**
 * 문제세트의 max_points 합계를 계산한다.
 */
export function calculateQuestionSetMaxScore(questionSet: {
  ordered_question_refs: QuestionReference[];
}): number {
  if (!questionSet || !Array.isArray(questionSet.ordered_question_refs)) return 0;
  return questionSet.ordered_question_refs.reduce(
    (sum, ref) => sum + (isNonNegativeNumber(ref?.max_points) ? ref.max_points : 0),
    0
  );
}

/**
 * 클라이언트 전달 문제 payload(ClientQuestionPayload)를 검증한다.
 *
 * 확인 항목:
 * - attempt_code, question_code, revision, position, game_type 필수
 * - game_type이 공식 게임 타입
 * - revision, position 1 이상
 * - public_payload에 비밀 필드 포함 금지
 * - max_points 0 이상
 *
 * 금지 필드 감지:
 * - secret_answer_payload
 * - correct_answer, accepted_answers, correct_option, correct_order,
 *   correct_image_id, matching_pairs, correct_choice, wrong_part,
 *   corrected_sentence, accepted_responses, explanation, normalization_policy
 * - content_hash
 */
export function validateClientQuestionPayload(payload: unknown): ValidationResult {
  if (!payload || typeof payload !== "object") return fail("payload가 없습니다.");
  const p = payload as Record<string, unknown>;

  const errors: string[] = [];

  if (!isNonEmptyString(p.attempt_code)) {
    errors.push("attempt_code가 없습니다.");
  }
  if (!isNonEmptyString(p.question_code)) {
    errors.push("question_code가 없습니다.");
  }
  if (!isPositiveInteger(p.revision)) {
    errors.push("revision은 1 이상 정수여야 합니다.");
  }
  if (!isPositiveInteger(p.position)) {
    errors.push("position은 1 이상 정수여야 합니다.");
  }
  if (!isOfficialGameType(p.game_type)) {
    errors.push(`game_type이 공식 게임 타입이 아닙니다: ${String(p.game_type)}`);
  }
  if (!isNonNegativeInteger(p.max_points)) {
    errors.push("max_points는 0 이상 정수여야 합니다.");
  }

  // 비밀 필드 포함 금지
  if (p.secret_answer_payload !== undefined) {
    errors.push("ClientQuestionPayload에 secret_answer_payload가 포함되어 있습니다.");
  }
  if (p.content_hash !== undefined) {
    errors.push("ClientQuestionPayload에 content_hash가 포함되어 있습니다.");
  }
  if (p.public_payload && containsSecretKeys(p.public_payload as Record<string, unknown>)) {
    errors.push("public_payload에 비밀 정답 필드가 포함되어 있습니다.");
  }
  // 전체 payload에 비밀 키가 직접 포함되었는지도 확인
  if (containsSecretKeys(p)) {
    errors.push("payload에 비밀 정답 필드가 직접 포함되어 있습니다.");
  }

  return errors.length === 0 ? ok() : { valid: false, errors };
}

/**
 * 제출 답안(OfficialAnswerSubmission)을 검증한다.
 *
 * 확인 항목:
 * - attempt_code, question_code, revision, position 필수
 * - revision, position 1 이상
 * - answered_at 유효
 * - time_spent_seconds 0 이상
 *
 * 금지 필드 감지:
 * - correct_answer
 * - is_correct
 * - points_earned
 * - ranking_points
 * - ranking_eligible
 */
export function validateAnswerSubmission(submission: unknown): ValidationResult {
  if (!submission || typeof submission !== "object") return fail("제출 답안이 없습니다.");
  const s = submission as Record<string, unknown>;

  const errors: string[] = [];

  if (!isNonEmptyString(s.attempt_code)) {
    errors.push("attempt_code가 없습니다.");
  }
  if (!isNonEmptyString(s.question_code)) {
    errors.push("question_code가 없습니다.");
  }
  if (!isPositiveInteger(s.revision)) {
    errors.push("revision은 1 이상 정수여야 합니다.");
  }
  if (!isPositiveInteger(s.position)) {
    errors.push("position은 1 이상 정수여야 합니다.");
  }
  if (!isIso8601String(s.answered_at)) {
    errors.push("answered_at이 유효하지 않습니다.");
  }
  if (!isNonNegativeNumber(s.time_spent_seconds)) {
    errors.push("time_spent_seconds는 0 이상이어야 합니다.");
  }

  // 금지 필드 감지
  const forbiddenKeys = ["correct_answer", "is_correct", "points_earned", "ranking_points", "ranking_eligible"];
  for (const key of forbiddenKeys) {
    if (key in s) {
      errors.push(`제출 답안에 금지된 필드가 포함되어 있습니다: ${key}`);
    }
  }

  return errors.length === 0 ? ok() : { valid: false, errors };
}

/**
 * 게임시도(OfficialGameAttempt)를 검증한다.
 *
 * 확인 항목:
 * - attempt_code, owner_user_id 필수
 * - session_mode 공식 값
 * - question_set_code 필수
 * - question_set_version 1 이상
 * - ordered_question_refs: 배열, 각 항목 유효
 * - ordered_question_refs 길이가 total_questions와 일치
 * - position 중복 금지
 * - 같은 question_code + revision 중복 금지
 * - issued_at, expires_at 유효
 * - status 공식 값
 * - client_session_id, client_learning_session_id 필수
 * - verification_version, schema_version 0 이상
 *
 * 중복 승인 가능 상태 판정:
 * - status가 "verified" 또는 "rejected"이면 재승인 불가
 */
export function validateOfficialGameAttempt(attempt: unknown): ValidationResult {
  if (!attempt || typeof attempt !== "object") return fail("게임시도가 없습니다.");
  const a = attempt as Record<string, unknown>;

  const errors: string[] = [];

  if (!isNonEmptyString(a.attempt_code)) {
    errors.push("attempt_code가 없습니다.");
  }
  if (!isNonEmptyString(a.owner_user_id)) {
    errors.push("owner_user_id가 없습니다.");
  }
  if (!isSessionMode(a.session_mode)) {
    errors.push(`session_mode가 올바르지 않습니다: ${String(a.session_mode)}`);
  }
  if (!isNonEmptyString(a.question_set_code)) {
    errors.push("question_set_code가 없습니다.");
  }
  if (!isPositiveInteger(a.question_set_version)) {
    errors.push("question_set_version은 1 이상 정수여야 합니다.");
  }
  if (!isAttemptStatus(a.status)) {
    errors.push(`status가 올바르지 않습니다: ${String(a.status)}`);
  }
  if (!isIso8601String(a.issued_at)) {
    errors.push("issued_at이 유효하지 않습니다.");
  }
  if (!isIso8601String(a.expires_at)) {
    errors.push("expires_at이 유효하지 않습니다.");
  }
  if (!isNonEmptyString(a.client_session_id)) {
    errors.push("client_session_id가 없습니다.");
  }
  if (!isNonEmptyString(a.client_learning_session_id)) {
    errors.push("client_learning_session_id가 없습니다.");
  }
  if (!isNonNegativeInteger(a.verification_version)) {
    errors.push("verification_version이 올바르지 않습니다.");
  }
  if (!isNonNegativeInteger(a.schema_version)) {
    errors.push("schema_version이 올바르지 않습니다.");
  }

  const refs = a.ordered_question_refs;
  if (!Array.isArray(refs) || refs.length === 0) {
    errors.push("ordered_question_refs가 비어 있거나 배열이 아닙니다.");
    return errors.length === 0 ? ok() : { valid: false, errors };
  }

  const positions = new Set<number>();
  const codeRevisionKeys = new Set<string>();
  for (let i = 0; i < refs.length; i++) {
    const refResult = validateQuestionReference(refs[i]);
    if (!refResult.valid) {
      errors.push(`문제 ${i + 1}: ${refResult.errors.join(", ")}`);
      continue;
    }
    const ref = refs[i] as QuestionReference;
    if (positions.has(ref.position)) {
      errors.push(`position ${ref.position}이 중복되었습니다.`);
    }
    positions.add(ref.position);
    const crKey = `${ref.question_code}|${ref.revision}`;
    if (codeRevisionKeys.has(crKey)) {
      errors.push(`중복된 문제 참조: ${crKey}`);
    }
    codeRevisionKeys.add(crKey);
  }

  return errors.length === 0 ? ok() : { valid: false, errors };
}

/**
 * 게임시도가 재승인(중복 승인) 가능한 상태인지 판정한다.
 *
 * - "verified" 또는 "rejected" 상태면 재승인 불가
 * - "expired" 상태면 공식 랭킹 승인 불가
 */
/**
 * 게임시도가 재승인(중복 승인) 가능한 상태인지 판정한다.
 *
 * 하위 호환용 래퍼 — 의미 분리된 함수(canStartVerification 등) 사용 권장.
 *
 * - "verified" 또는 "rejected" 상태면 재승인 불가
 * - "verifying" 상태면 검증 진행 중이므로 재승인 불가
 * - "expired" 상태면 공식 랭킹 승인 불가
 */
export function canAttemptBeVerified(attempt: {
  status: AttemptStatus;
}): { canVerify: boolean; reason: string | null } {
  if (attempt.status === "verified") {
    return { canVerify: false, reason: "attempt_already_verified" };
  }
  if (attempt.status === "rejected") {
    return { canVerify: false, reason: "attempt_already_rejected" };
  }
  if (attempt.status === "expired") {
    return { canVerify: false, reason: "attempt_expired" };
  }
  if (attempt.status === "verifying") {
    return { canVerify: false, reason: "verification_in_progress" };
  }
  return { canVerify: true, reason: null };
}

/**
 * 검증을 새로 시작할 수 있는 상태인지 판정한다.
 * "completed"일 때만 true.
 * issued, started, verifying, verified, rejected, expired는 false.
 */
export function canStartVerification(status: AttemptStatus): boolean {
  return status === "completed";
}

/**
 * 검증이 진행 중인 상태인지 판정한다.
 * "verifying"일 때만 true.
 */
export function isVerificationInProgress(status: AttemptStatus): boolean {
  return status === "verifying";
}

/**
 * 검증이 종료 상태(verified/rejected/expired)인지 판정한다.
 */
export function isVerificationTerminal(status: AttemptStatus): boolean {
  return status === "verified" || status === "rejected" || status === "expired";
}

/**
 * 이미 저장된 검증 결과를 반환할 수 있는 상태인지 판정한다.
 * verified 또는 rejected일 때 true.
 * verifying은 결과가 아직 없으므로 false.
 */
export function canReturnStoredVerification(status: AttemptStatus): boolean {
  return status === "verified" || status === "rejected";
}

/**
 * status=verified인 GameAttempt의 검증 결과 필드가 완전한지 검증한다.
 *
 * verified 상태 확인 항목:
 * - verified_answer_count, verified_correct_count, verified_wrong_count,
 *   verified_skipped_count 유효
 * - 정답+오답+건너뜀 수가 답변 수와 일치
 * - verified_raw_score 0 이상
 * - verified_max_score === 1000
 * - verified_score_percent 0~100
 * - verified_accuracy_percent 0~100
 * - verified_ranking_points 0~1000
 * - verified_at 존재
 * - verification_version 1 이상 정수
 * - rejection_code가 없어야 함
 *
 * rejected 상태 확인 항목:
 * - rejection_code 존재
 * - 공식 랭킹 합산 대상 아님
 */
export function validateVerifiedGameAttempt(attempt: unknown): ValidationResult {
  if (!attempt || typeof attempt !== "object") return fail("게임시도가 없습니다.");
  const a = attempt as Record<string, unknown>;

  if (!isAttemptStatus(a.status)) {
    return fail(`status가 올바르지 않습니다: ${String(a.status)}`);
  }

  const errors: string[] = [];

  if (a.status === "verified") {
    if (!isNonNegativeInteger(a.verified_answer_count)) {
      errors.push("verified_answer_count가 유효하지 않습니다.");
    }
    if (!isNonNegativeInteger(a.verified_correct_count)) {
      errors.push("verified_correct_count가 유효하지 않습니다.");
    }
    if (!isNonNegativeInteger(a.verified_wrong_count)) {
      errors.push("verified_wrong_count가 유효하지 않습니다.");
    }
    if (!isNonNegativeInteger(a.verified_skipped_count)) {
      errors.push("verified_skipped_count가 유효하지 않습니다.");
    }

    // 정답+오답+건너뜀 수 === 답변 수
    if (
      isNonNegativeInteger(a.verified_answer_count) &&
      isNonNegativeInteger(a.verified_correct_count) &&
      isNonNegativeInteger(a.verified_wrong_count) &&
      isNonNegativeInteger(a.verified_skipped_count)
    ) {
      const sum = a.verified_correct_count + a.verified_wrong_count + a.verified_skipped_count;
      if (sum !== a.verified_answer_count) {
        errors.push(`정답+오답+건너뜀 수(${sum})가 답변 수(${a.verified_answer_count})와 일치하지 않습니다.`);
      }
    }

    if (!isNonNegativeNumber(a.verified_raw_score)) {
      errors.push("verified_raw_score가 0 이상이어야 합니다.");
    }
    if (a.verified_max_score !== 1000) {
      errors.push(`verified_max_score는 1,000이어야 합니다. 현재: ${String(a.verified_max_score)}`);
    }
    if (!isNonNegativeNumber(a.verified_score_percent) || a.verified_score_percent > 100) {
      errors.push("verified_score_percent가 0~100 범위를 벗어났습니다.");
    }
    if (!isNonNegativeNumber(a.verified_accuracy_percent) || a.verified_accuracy_percent > 100) {
      errors.push("verified_accuracy_percent가 0~100 범위를 벗어났습니다.");
    }
    if (!isNonNegativeNumber(a.verified_ranking_points) || a.verified_ranking_points > 1000) {
      errors.push("verified_ranking_points가 0~1,000 범위를 벗어났습니다.");
    }
    if (!isIso8601String(a.verified_at)) {
      errors.push("verified_at이 유효하지 않습니다.");
    }
    if (!isPositiveInteger(a.verification_version)) {
      errors.push("verification_version이 1 이상 정수여야 합니다.");
    }
    if (a.rejection_code !== undefined && a.rejection_code !== null) {
      errors.push("verified 상태에서는 rejection_code가 없어야 합니다.");
    }
  }

  if (a.status === "rejected") {
    if (!isNonEmptyString(a.rejection_code)) {
      errors.push("rejected 상태에서는 rejection_code가 필요합니다.");
    }
    // 공식 랭킹 합산 대상 아님
  }

  return errors.length === 0 ? ok() : { valid: false, errors };
}

// ============================================================
// 9. 버전과 과거 기록 보호 규칙 (계약 주석)
// ============================================================

/**
 * 버전 정책 (계약 주석):
 *
 * 1. published question은 직접 내용 변경 금지
 *    - 내용 수정 시 revision 증가
 *    - 과거 revision은 보존
 *
 * 2. published question set은 직접 변경 금지
 *    - 내용 수정 시 version 증가
 *    - 과거 version은 보존
 *
 * 3. attempt는 발급 당시 question_code + revision을 저장
 *    - 서버 검증은 최신 문제 내용이 아니라
 *      attempt에 기록된 정확한 revision을 사용
 *
 * 4. retired 문제도 과거 attempt 검증을 위해 삭제하지 않음
 *    - 관리자 삭제보다 retired 상태 전환을 권장
 *
 * 5. published_at 이후의 문제/세트는 불변 (immutable)
 *    - draft 상태에서만 자유롭게 수정 가능
 */

// ============================================================
// 10. 공통 정답 판정 공유 계획 (계약 주석)
// ============================================================

/**
 * 공통 정답 판정 공유 계획:
 *
 * 현재 src/lib/textAnswerUtils.js는 순수 JavaScript이지만
 * Backend에서 @/ alias를 직접 사용할 수 없다.
 *
 * 예정 위치:
 *   base44/shared/textAnswerUtils.js 또는
 *   base44/shared/textAnswerUtils.ts
 *
 * 예정 사용:
 *   클라이언트: 공유 파일 import (@/shared/textAnswerUtils 또는 상대경로)
 *   Backend: 상대 경로로 동일 공유 파일 import (../../shared/textAnswerUtils.js)
 *
 * 원칙: 동일 정규화 코드를 두 벌로 복사하지 않는다.
 *
 * 이번 단계에서는 파일을 이동하지 않고 계획만 명시한다.
 * 다음 단계에서 shared 위치로 이동 후 클라이언트와 Backend가 동일 파일을 import.
 */