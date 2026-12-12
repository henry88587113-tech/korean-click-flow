/**
 * 말문클릭 공식 문제·문제세트 JSON 파싱·canonical 직렬화·SHA-256 해시 공통 모듈 V1
 *
 * 본 파일은 React, DOM, window, document, localStorage, Base44 SDK, Entity 호출에 의존하지 않는
 * 순수 TypeScript 모듈입니다.
 * 외부 패키지를 사용하지 않습니다.
 *
 * 향후 관리자 문제 등록 Backend, issueGameAttempt, verifyRankingScore가 공통으로 사용합니다.
 *
 * 보안 원칙:
 *  1. 모든 오류 메시지는 안전한 코드 또는 짧은 일반 문구만 반환
 *  2. 비밀 정답(secret_answer_payload_json, correct_answer, accepted_answers 등) 원문 미노출
 *  3. 전체 JSON 문자열, 내부 stack, 인증 정보, Entity 전체 객체 미노출
 *  4. content_hash는 서버에서만 계산, 클라이언트에서 제출 불가
 *
 * 사용 예정 (Backend Function):
 *   import {
 *     canonicalizeJson,
 *     sha256Hex,
 *     calculateQuestionContentHash,
 *     calculateQuestionSetContentHash
 *   } from "../../shared/officialContentUtils.ts";
 */

// ============================================================
// 1. 안전한 오류 코드
// ============================================================

/**
 * 오류 코드 상수.
 * 비밀 정보를 포함하지 않는 안전한 문자열만 사용합니다.
 */
export const CONTENT_ERROR_CODES = {
  INVALID_INPUT: "invalid_input",
  EXPECTED_STRING: "expected_string",
  EXPECTED_OBJECT: "expected_object",
  EXPECTED_ARRAY: "expected_array",
  EMPTY_INPUT: "empty_input",
  INVALID_JSON: "invalid_json",
  UNSUPPORTED_VALUE: "unsupported_value",
  CIRCULAR_REFERENCE: "circular_reference",
  CRYPTO_UNAVAILABLE: "crypto_unavailable",
  INVALID_REVISION: "invalid_revision",
  INVALID_QUESTION_CODE: "invalid_question_code",
} as const;

export type ContentErrorCode = (typeof CONTENT_ERROR_CODES)[keyof typeof CONTENT_ERROR_CODES];

// ============================================================
// 2. JSON 파싱 결과 타입
// ============================================================

export interface JsonObjectParseResult {
  valid: boolean;
  value?: Record<string, unknown>;
  errors: string[];
}

export interface JsonArrayParseResult {
  valid: boolean;
  value?: unknown[];
  errors: string[];
}

// ============================================================
// 3. 안전한 JSON 파싱
// ============================================================

/**
 * JSON 문자열을 객체로 파싱한다.
 *
 * 규칙:
 * - 문자열만 허용 (비문자열 → expected_string)
 * - 빈 문자열 거부 (empty_input)
 * - JSON.parse 실패 거부 (invalid_json, 원문 미노출)
 * - 배열 거부 (expected_object)
 * - null 거부 (expected_object)
 * - 객체만 허용
 * - 원문 JSON을 오류 메시지에 포함하지 않음
 */
export function parseJsonObject(value: unknown): JsonObjectParseResult {
  if (typeof value !== "string") {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_STRING] };
  }
  if (value.trim().length === 0) {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EMPTY_INPUT] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return { valid: false, errors: [CONTENT_ERROR_CODES.INVALID_JSON] };
  }

  if (parsed === null) {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_OBJECT] };
  }
  if (Array.isArray(parsed)) {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_OBJECT] };
  }
  if (typeof parsed !== "object") {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_OBJECT] };
  }

  return { valid: true, value: parsed as Record<string, unknown>, errors: [] };
}

/**
 * JSON 문자열을 배열로 파싱한다.
 *
 * 규칙:
 * - 문자열만 허용
 * - 빈 문자열 거부
 * - JSON.parse 실패 거부 (원문 미노출)
 * - 객체·null 거부 (expected_array)
 * - 배열만 허용
 * - 원문 JSON을 오류 메시지에 포함하지 않음
 */
export function parseJsonArray(value: unknown): JsonArrayParseResult {
  if (typeof value !== "string") {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_STRING] };
  }
  if (value.trim().length === 0) {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EMPTY_INPUT] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return { valid: false, errors: [CONTENT_ERROR_CODES.INVALID_JSON] };
  }

  if (parsed === null) {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_ARRAY] };
  }
  if (!Array.isArray(parsed)) {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_ARRAY] };
  }

  return { valid: true, value: parsed as unknown[], errors: [] };
}

// ============================================================
// 4. canonical JSON 직렬화
// ============================================================

/**
 * canonical 직렬화 불가 값 감지 오류.
 */
function canonicalizeError(message: string): Error {
  return new Error(message);
}

/**
 * 값을 canonical 형태로 직렬화한다.
 * (재귀적으로 object key를 사전순 정렬)
 *
 * 규칙:
 * - object key를 사전순(Unicode code point)으로 정렬
 * - 중첩 object도 재귀적으로 정렬
 * - array 순서는 변경하지 않음
 * - string, number, boolean, null 지원
 * - undefined는 object 속성에서 제외
 * - undefined array 항목은 null로 처리
 * - NaN, Infinity, -Infinity는 오류 (unsupported_value)
 * - Date, Map, Set, 함수, Symbol, BigInt 등은 오류 (unsupported_value)
 * - 순환 참조는 오류 (circular_reference)
 * - 입력 객체를 변경하지 않음
 *
 * 동일한 의미의 객체가 key 순서만 다른 경우 동일 문자열이 나와야 합니다.
 */
export function canonicalizeJson(value: unknown): string {
  const seen = new WeakSet<object>();

  function canonicalize(val: unknown, depth: number): string {
    if (depth > 100) {
      throw canonicalizeError(CONTENT_ERROR_CODES.CIRCULAR_REFERENCE);
    }

    // null
    if (val === null) return "null";

    // undefined → array 항목에서는 null로 처리
    if (val === undefined) return "null";

    const type = typeof val;

    if (type === "string") return JSON.stringify(val);
    if (type === "boolean") return val ? "true" : "false";

    if (type === "number") {
      if (Number.isNaN(val)) {
        throw canonicalizeError(CONTENT_ERROR_CODES.UNSUPPORTED_VALUE);
      }
      if (!Number.isFinite(val)) {
        throw canonicalizeError(CONTENT_ERROR_CODES.UNSUPPORTED_VALUE);
      }
      return String(val);
    }

    // BigInt, Symbol, Function
    if (type === "bigint") {
      throw canonicalizeError(CONTENT_ERROR_CODES.UNSUPPORTED_VALUE);
    }
    if (type === "symbol" || type === "function") {
      throw canonicalizeError(CONTENT_ERROR_CODES.UNSUPPORTED_VALUE);
    }

    // object 또는 array
    if (type === "object") {
      // Date, Map, Set 등 지원하지 않는 내장 객체
      if (val instanceof Date || val instanceof Map || val instanceof Set || val instanceof RegExp) {
        throw canonicalizeError(CONTENT_ERROR_CODES.UNSUPPORTED_VALUE);
      }

      const obj = val as object;
      if (seen.has(obj)) {
        throw canonicalizeError(CONTENT_ERROR_CODES.CIRCULAR_REFERENCE);
      }
      seen.add(obj);

      if (Array.isArray(val)) {
        const items = val.map((item) => canonicalize(item, depth + 1));
        seen.delete(obj);
        return "[" + items.join(",") + "]";
      }

      const record = val as Record<string, unknown>;
      const keys = Object.keys(record)
        .filter((k) => record[k] !== undefined)
        .sort((a, b) => {
          if (a < b) return -1;
          if (a > b) return 1;
          return 0;
        });

      const pairs = keys.map((k) => {
        const v = canonicalize(record[k], depth + 1);
        return JSON.stringify(k) + ":" + v;
      });
      seen.delete(obj);
      return "{" + pairs.join(",") + "}";
    }

    throw canonicalizeError(CONTENT_ERROR_CODES.UNSUPPORTED_VALUE);
  }

  return canonicalize(value, 0);
}

// ============================================================
// 5. SHA-256 (Web Crypto API)
// ============================================================

/**
 * 입력 문자열의 SHA-256 해시를 소문자 64자리 hex로 반환한다.
 *
 * 규칙:
 * - Web Crypto API의 crypto.subtle.digest 사용
 * - TextEncoder 사용
 * - SHA-256
 * - 결과는 소문자 64자리 hex 문자열
 * - 외부 패키지 사용 금지
 * - 입력 문자열이 아니면 오류
 *
 * 런타임에서 crypto.subtle이 없으면 안전한 오류를 발생시킵니다.
 *
 * 클라이언트 번들에서 실행하는 용도가 아니라
 * 향후 Backend Function에서 사용하는 도구입니다.
 * 모듈 자체는 브라우저 전용 전역에 의존하지 않고
 * 표준 Web Crypto 환경을 전제로 합니다.
 */
export async function sha256Hex(input: string): Promise<string> {
  if (typeof input !== "string") {
    throw new Error(CONTENT_ERROR_CODES.EXPECTED_STRING);
  }

  // Deno / Node.js 18+ / Browser 모두 crypto.globalThis를 가집니다.
  // 런타임에 따라 crypto.subtle 접근 방식이 다를 수 있으나,
  // 표준 Web Crypto API 환경을 전제로 합니다.
  const cryptoRef: Crypto | undefined =
    typeof globalThis !== "undefined"
      ? (globalThis as unknown as { crypto?: Crypto }).crypto
      : undefined;

  if (!cryptoRef || !cryptoRef.subtle || typeof cryptoRef.subtle.digest !== "function") {
    throw new Error(CONTENT_ERROR_CODES.CRYPTO_UNAVAILABLE);
  }

  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await cryptoRef.subtle.digest("SHA-256", data);

  const hashArray = new Uint8Array(hashBuffer);
  const hexParts: string[] = [];
  for (let i = 0; i < hashArray.length; i++) {
    hexParts.push(hashArray[i].toString(16).padStart(2, "0"));
  }
  return hexParts.join("");
}

// ============================================================
// 6. 공식 문제 해시 입력 (buildQuestionHashPayload)
// ============================================================

/**
 * 문제 해시 계산에 포함할 필드 키 목록.
 * content_hash, status, schema_version, created_at, published_at,
 * retired_at, source_batch_code, admin_note, 시스템 id, created_by_id,
 * updated_date는 제외합니다.
 */
const QUESTION_HASH_FIELDS = [
  "question_code",
  "revision",
  "game_type",
  "language",
  "difficulty",
  "public_payload",
  "secret_answer_payload",
  "scoring_policy",
] as const;

/**
 * 공식 문제(QuestionBank)에서 해시 계산용 payload를 추출한다.
 *
 * 포함 필드:
 * - question_code, revision, game_type, language, difficulty
 * - public_payload, secret_answer_payload, scoring_policy
 *
 * 제외 필드:
 * - content_hash, status, schema_version, created_at, published_at,
 *   retired_at, source_batch_code, admin_note, 시스템 id, created_by_id, updated_date
 *
 * 반환값은 canonicalizeJson에 전달할 새 객체입니다.
 * 원본 객체를 변경하지 않습니다.
 */
export function buildQuestionHashPayload(question: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of QUESTION_HASH_FIELDS) {
    if (field in question) {
      payload[field] = question[field];
    }
  }
  return payload;
}

// ============================================================
// 7. 공식 문제 해시 (calculateQuestionContentHash)
// ============================================================

/**
 * 공식 문제의 content_hash를 계산한다.
 *
 * 처리:
 * 1. buildQuestionHashPayload — 해시 대상 필드만 추출
 * 2. canonicalizeJson — key 사전순 정렬 직렬화
 * 3. sha256Hex — SHA-256 소문자 64자리 hex
 *
 * 반환: Promise<string> (64자리 소문자 hex)
 */
export async function calculateQuestionContentHash(
  question: Record<string, unknown>
): Promise<string> {
  const payload = buildQuestionHashPayload(question);
  const canonical = canonicalizeJson(payload);
  return sha256Hex(canonical);
}

// ============================================================
// 8. 공식 문제세트 해시 입력 (buildQuestionSetHashPayload)
// ============================================================

/**
 * 문제세트 해시 계산에 포함할 필드 키 목록.
 * content_hash, status, schema_version, created_at, published_at,
 * retired_at, source_batch_code, admin_note, 시스템 필드는 제외합니다.
 *
 * array 순서는 문제 출제 순서이므로 절대 정렬하지 않습니다.
 */
const QUESTION_SET_HASH_FIELDS = [
  "question_set_code",
  "version",
  "game_type",
  "language",
  "difficulty",
  "ordered_question_refs",
  "total_questions",
  "max_score",
] as const;

/**
 * 공식 문제세트(QuestionSet)에서 해시 계산용 payload를 추출한다.
 *
 * 포함 필드:
 * - question_set_code, version, game_type, language, difficulty
 * - ordered_question_refs, total_questions, max_score
 *
 * 제외 필드:
 * - content_hash, status, schema_version, created_at, published_at,
 *   retired_at, source_batch_code, admin_note, 시스템 필드
 *
 * ordered_question_refs의 array 순서는 문제 출제 순서이므로
 * 절대 정렬하지 않습니다.
 *
 * 반환값은 canonicalizeJson에 전달할 새 객체입니다.
 * 원본 객체를 변경하지 않습니다.
 */
export function buildQuestionSetHashPayload(
  questionSet: Record<string, unknown>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of QUESTION_SET_HASH_FIELDS) {
    if (field in questionSet) {
      payload[field] = questionSet[field];
    }
  }
  return payload;
}

// ============================================================
// 9. 공식 문제세트 해시 (calculateQuestionSetContentHash)
// ============================================================

/**
 * 공식 문제세트의 content_hash를 계산한다.
 *
 * 처리:
 * 1. buildQuestionSetHashPayload — 해시 대상 필드만 추출
 * 2. canonicalizeJson — key 사전순 정렬 직렬화 (array 순서 유지)
 * 3. sha256Hex — SHA-256 소문자 64자리 hex
 *
 * 반환: Promise<string> (64자리 소문자 hex)
 */
export async function calculateQuestionSetContentHash(
  questionSet: Record<string, unknown>
): Promise<string> {
  const payload = buildQuestionSetHashPayload(questionSet);
  const canonical = canonicalizeJson(payload);
  return sha256Hex(canonical);
}

// ============================================================
// 10. 복합키 생성
// ============================================================

/**
 * QuestionBank의 question_revision_key를 생성한다.
 *
 * 예: typing_korean_beginner_0001|1
 *
 * 규칙:
 * - questionCode 비어 있으면 오류
 * - revision은 1 이상의 정수
 * - questionCode 앞뒤 공백 제거
 * - 구분자는 |
 * - 임의로 소문자 변환하지 않음
 */
export function buildQuestionRevisionKey(questionCode: string, revision: number): string {
  if (typeof questionCode !== "string" || questionCode.trim().length === 0) {
    throw new Error(CONTENT_ERROR_CODES.INVALID_QUESTION_CODE);
  }
  if (typeof revision !== "number" || !Number.isInteger(revision) || revision < 1) {
    throw new Error(CONTENT_ERROR_CODES.INVALID_REVISION);
  }
  const trimmedCode = questionCode.trim();
  return `${trimmedCode}|${revision}`;
}

/**
 * QuestionSet의 question_set_version_key를 생성한다.
 *
 * 예: typing_korean_beginner_set_001|1
 *
 * 동일 규칙 적용:
 * - questionSetCode 비어 있으면 오류
 * - version은 1 이상의 정수
 * - questionSetCode 앞뒤 공백 제거
 * - 구분자는 |
 * - 임의로 소문자 변환하지 않음
 */
export function buildQuestionSetVersionKey(questionSetCode: string, version: number): string {
  if (typeof questionSetCode !== "string" || questionSetCode.trim().length === 0) {
    throw new Error(CONTENT_ERROR_CODES.INVALID_QUESTION_CODE);
  }
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) {
    throw new Error(CONTENT_ERROR_CODES.INVALID_REVISION);
  }
  const trimmedCode = questionSetCode.trim();
  return `${trimmedCode}|${version}`;
}

// ============================================================
// 11. public·secret JSON 변환
// ============================================================

/**
 * payload 객체를 canonical JSON 문자열로 변환한다.
 *
 * - canonical JSON 문자열 반환
 * - object만 허용
 * - 배열·null 거부
 */
export function stringifyPayloadJson(payload: unknown): { valid: boolean; value?: string; errors: string[] } {
  if (payload === null || payload === undefined) {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_OBJECT] };
  }
  if (typeof payload !== "object") {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_OBJECT] };
  }
  if (Array.isArray(payload)) {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_OBJECT] };
  }

  try {
    const canonical = canonicalizeJson(payload);
    return { valid: true, value: canonical, errors: [] };
  } catch (e) {
    const message = e instanceof Error ? e.message : CONTENT_ERROR_CODES.UNSUPPORTED_VALUE;
    return { valid: false, errors: [message] };
  }
}

// ============================================================
// 12. QuestionBank JSON 필드 파싱 결과
// ============================================================

export interface ParsedQuestionBank {
  question_code: string;
  revision: number;
  game_type: string;
  language: string;
  difficulty: string;
  public_payload: Record<string, unknown>;
  secret_answer_payload: Record<string, unknown>;
  scoring_policy: unknown;
  content_hash: string;
  status: string;
  schema_version: number;
  created_at: string;
  published_at: string | null;
}

export interface QuestionBankParseResult {
  valid: boolean;
  question?: ParsedQuestionBank;
  errors: string[];
}

/**
 * QuestionBank 레코드의 JSON 문자열 필드를 파싱한다.
 *
 * 파싱 대상:
 * - public_payload_json → public_payload (object)
 * - secret_answer_payload_json → secret_answer_payload (object)
 * - scoring_policy_json → scoring_policy (object)
 *
 * 반환값은 공식 계약(OfficialQuestionRecord) 형태로 변환된 객체입니다.
 * 원본 비밀 정답을 오류에 포함하지 않습니다.
 */
export function parseQuestionBankJsonFields(record: Record<string, unknown>): QuestionBankParseResult {
  if (!record || typeof record !== "object") {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_OBJECT] };
  }

  const errors: string[] = [];

  const publicResult = parseJsonObject(record.public_payload_json);
  if (!publicResult.valid || !publicResult.value) {
    errors.push(`public_payload_json: ${publicResult.errors.join(", ")}`);
  }

  const secretResult = parseJsonObject(record.secret_answer_payload_json);
  if (!secretResult.valid || !secretResult.value) {
    errors.push(`secret_answer_payload_json: ${secretResult.errors.join(", ")}`);
  }

  const scoringResult = parseJsonObject(record.scoring_policy_json);
  if (!scoringResult.valid || !scoringResult.value) {
    errors.push(`scoring_policy_json: ${scoringResult.errors.join(", ")}`);
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const question: ParsedQuestionBank = {
    question_code: String(record.question_code ?? ""),
    revision: Number(record.revision ?? 0),
    game_type: String(record.game_type ?? ""),
    language: String(record.language ?? ""),
    difficulty: String(record.difficulty ?? ""),
    public_payload: publicResult.value!,
    secret_answer_payload: secretResult.value!,
    scoring_policy: scoringResult.value!,
    content_hash: String(record.content_hash ?? ""),
    status: String(record.status ?? ""),
    schema_version: Number(record.schema_version ?? 0),
    created_at: String(record.created_at ?? ""),
    published_at: record.published_at ? String(record.published_at) : null,
  };

  return { valid: true, question, errors: [] };
}

// ============================================================
// 13. QuestionSet JSON 필드 파싱 결과
// ============================================================

export interface ParsedQuestionSet {
  question_set_code: string;
  version: number;
  game_type: string;
  language: string;
  difficulty: string;
  ordered_question_refs: unknown[];
  total_questions: number;
  max_score: number;
  content_hash: string;
  status: string;
  schema_version: number;
  created_at: string;
  published_at: string | null;
}

export interface QuestionSetParseResult {
  valid: boolean;
  questionSet?: ParsedQuestionSet;
  errors: string[];
}

/**
 * QuestionSet 레코드의 JSON 문자열 필드를 파싱한다.
 *
 * 파싱 대상:
 * - ordered_question_refs_json → ordered_question_refs (array)
 *
 * 반환값은 공식 계약(OfficialQuestionSetRecord) 형태로 변환된 객체입니다.
 */
export function parseQuestionSetJsonFields(record: Record<string, unknown>): QuestionSetParseResult {
  if (!record || typeof record !== "object") {
    return { valid: false, errors: [CONTENT_ERROR_CODES.EXPECTED_OBJECT] };
  }

  const refsResult = parseJsonArray(record.ordered_question_refs_json);
  if (!refsResult.valid || !refsResult.value) {
    return { valid: false, errors: [`ordered_question_refs_json: ${refsResult.errors.join(", ")}`] };
  }

  const questionSet: ParsedQuestionSet = {
    question_set_code: String(record.question_set_code ?? ""),
    version: Number(record.version ?? 0),
    game_type: String(record.game_type ?? ""),
    language: String(record.language ?? ""),
    difficulty: String(record.difficulty ?? ""),
    ordered_question_refs: refsResult.value,
    total_questions: Number(record.total_questions ?? 0),
    max_score: Number(record.max_score ?? 0),
    content_hash: String(record.content_hash ?? ""),
    status: String(record.status ?? ""),
    schema_version: Number(record.schema_version ?? 0),
    created_at: String(record.created_at ?? ""),
    published_at: record.published_at ? String(record.published_at) : null,
  };

  return { valid: true, questionSet, errors: [] };
}