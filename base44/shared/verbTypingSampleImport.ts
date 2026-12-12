/**
 * 동사 타이핑(verb_typing) 한국어 초급 샘플 Import 공통 모듈.
 *
 * 정책(VERB_TYPING_KOREAN_BEGINNER_SAMPLE_IMPORT_V1):
 * - game_type = verb_typing, language = korean, difficulty = beginner, tense = base 고정 샘플.
 * - 기존 일반 typing 게임 문제와 섞지 않고, 기존 beginnerTypingPool은 수정하지 않는다.
 * - 신규 Entity 없이 QuestionBank / QuestionSet / QuestionMaterialBatch 를 재사용.
 * - content_hash는 서버(Backend)에서만 계산한다. 클라이언트는 이 모듈의 빌더로
 *   public/secret/scoring 구조만 구성하고, 해시 계산은 Backend가 수행한다.
 *
 * 필드 매핑:
 *   prompt            → public_payload.verb_prompt
 *   prompt_translation→ public_payload.prompt_translation
 *   verb_base         → public_payload.verb_base
 *   tense             → public_payload.requested_form
 *   answer_translation→ public_payload.answer_translation
 *   answer            → secret_answer_payload.correct_answer
 *   accepted_answers  → secret_answer_payload.accepted_answers
 *
 * 채점 정책:
 *   normalization_policy = "text_nfkc_ignore_spaces" (앞뒤 공백 제거, 연속 공백 정규화,
 *   한국어 띄어쓰기 무시). 글자 누락/추가/오타는 오답. 1문제 1회 판정.
 *
 * 이 모듈은 React/DOM/Base44 SDK에 의존하지 않는 순수 TypeScript다.
 * Backend Function과 Vitest가 동일 로직을 사용한다.
 */
import { canonicalizeJson, sha256Hex } from "./officialContentUtils.ts";

export const VERB_TYPING_SAMPLE_MATERIAL_CODE = "verb_typing_korean_beginner";
export const VERB_TYPING_TENSE_OPTIONS = ["base", "present", "past", "future"] as const;

const TRUTHY_ACTIVE = ["true", "1", "yes", "y"];

export interface VerbTypingNormalizedRow {
  game_type: string;
  language: string;
  difficulty: string;
  level_group: string;
  tense: string;
  prompt: string;
  prompt_translation: string;
  answer: string;
  answer_translation: string;
  verb_base: string;
  accepted_answers: string[];
  is_active: string;
  set_no: string;
  id: string;
}

export interface VerbTypingQuestionRecord {
  question_revision_key: string;
  question_code: string;
  revision: number;
  game_type: string;
  language: string;
  difficulty: string;
  public_payload: Record<string, unknown>;
  secret_answer_payload: Record<string, unknown>;
  scoring_policy: string;
  hashRecord: Record<string, unknown>;
  content_hash?: string;
}

export interface VerbTypingQuestionSetRecord {
  question_set_code: string;
  version: number;
  game_type: string;
  language: string;
  difficulty: string;
  ordered_question_refs: Array<{
    question_code: string;
    revision: number;
    position: number;
    max_points: number;
  }>;
  total_questions: number;
  max_score: number;
  hashRecord: Record<string, unknown>;
  content_hash?: string;
}

function norm(value: unknown): string {
  return String(value ?? "").normalize("NFKC").trim();
}

function isTruthyActive(value: unknown): boolean {
  return TRUTHY_ACTIVE.includes(norm(value).toLowerCase());
}

function parseAccepted(value: unknown): string[] {
  return String(value ?? "")
    .split("||")
    .map((s) => s.normalize("NFKC").trim())
    .filter((s) => s.length > 0);
}

export function validateVerbTypingRows(
  rows: unknown,
  expected: { language: string; difficulty: string },
  options?: { maxRows?: number }
): {
  valid: boolean;
  errors: Array<{ row: number; message: string }>;
  errorRows: number;
  normalized: VerbTypingNormalizedRow[];
} {
  const maxRows = options?.maxRows ?? 100;
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > maxRows) {
    return {
      valid: false,
      errors: [{ row: 0, message: `행 수는 1~${maxRows}개여야 합니다.` }],
      errorRows: 0,
      normalized: [],
    };
  }

  const errors: Array<{ row: number; message: string }> = [];
  const normalized: VerbTypingNormalizedRow[] = [];
  let errorRows = 0;

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    const rowErrors: string[] = [];

    if (!rawRow || typeof rawRow !== "object" || Array.isArray(rawRow)) {
      errors.push({ row: rowNumber, message: "행 데이터가 객체가 아닙니다." });
      errorRows += 1;
      return;
    }

    const r = rawRow as Record<string, unknown>;
    const gameType = norm(r.game_type).toLowerCase();
    const language = norm(r.language).toLowerCase();
    const levelGroup = norm(r.level_group).toLowerCase();
    let difficulty = norm(r.difficulty).toLowerCase();
    if (!difficulty && levelGroup === "beginner") difficulty = "beginner";
    const tense = norm(r.tense).toLowerCase();
    const prompt = norm(r.prompt);
    const answer = norm(r.answer);
    const verbBase = norm(r.verb_base);
    const isActive = isTruthyActive(r.is_active);

    if (gameType !== "verb_typing") {
      rowErrors.push(`game_type이 verb_typing이 아닙니다(${gameType || "빈 값"}).`);
    }
    if (language !== expected.language) {
      rowErrors.push(`language가 ${expected.language}이 아닙니다(${language || "빈 값"}).`);
    }
    if (difficulty !== expected.difficulty) {
      rowErrors.push(`difficulty가 ${expected.difficulty}이 아닙니다(${difficulty || "빈 값"}).`);
    }
    if (!VERB_TYPING_TENSE_OPTIONS.includes(tense as never)) {
      rowErrors.push(`tense가 올바르지 않습니다(${tense || "빈 값"}). 허용: base, present, past, future.`);
    }
    if (!prompt) rowErrors.push("prompt가 비어 있습니다.");
    if (!answer) rowErrors.push("answer가 비어 있습니다.");
    if (!verbBase) rowErrors.push("verb_base가 비어 있습니다.");
    if (!isActive) rowErrors.push("is_active가 true가 아닙니다.");

    if (rowErrors.length > 0) {
      errorRows += 1;
      rowErrors.forEach((m) => errors.push({ row: rowNumber, message: m }));
    }

    normalized.push({
      game_type: gameType,
      language,
      difficulty,
      level_group: levelGroup,
      tense,
      prompt,
      prompt_translation: norm(r.prompt_translation),
      answer,
      answer_translation: norm(r.answer_translation),
      verb_base: verbBase,
      accepted_answers: parseAccepted(r.accepted_answers),
      is_active: "true",
      set_no: norm(r.set_no),
      id: norm(r.id),
    });
  });

  return { valid: errors.length === 0, errors, errorRows, normalized };
}

export function buildVerbTypingQuestionRecords(
  rows: VerbTypingNormalizedRow[],
  ctx: { materialCode: string; version: number }
): VerbTypingQuestionRecord[] {
  return rows.map((row, index) => {
    const questionCode = `${ctx.materialCode}_${String(index + 1).padStart(4, "0")}`;
    const accepted = Array.from(
      new Set([row.answer, ...row.accepted_answers].filter((s) => s.length > 0))
    );
    const publicPayload: Record<string, unknown> = {
      verb_prompt: row.prompt,
      prompt_translation: row.prompt_translation || undefined,
      verb_base: row.verb_base,
      requested_form: row.tense,
      answer_translation: row.answer_translation || undefined,
      display_instruction: "화면에 나온 동사 표현을 그대로 입력하세요.",
    };
    const secretPayload: Record<string, unknown> = {
      correct_answer: row.answer,
      accepted_answers: accepted,
      normalization_policy: "text_nfkc_ignore_spaces",
    };
    const scoringPolicy = "text_normalize";
    return {
      question_revision_key: `${questionCode}|${ctx.version}`,
      question_code: questionCode,
      revision: ctx.version,
      game_type: "verb_typing",
      language: row.language,
      difficulty: row.difficulty,
      public_payload: publicPayload,
      secret_answer_payload: secretPayload,
      scoring_policy: scoringPolicy,
      hashRecord: {
        question_code: questionCode,
        revision: ctx.version,
        game_type: "verb_typing",
        language: row.language,
        difficulty: row.difficulty,
        public_payload: publicPayload,
        secret_answer_payload: secretPayload,
        scoring_policy: scoringPolicy,
      },
    };
  });
}

export function buildVerbTypingQuestionSetRecord(
  questionRecords: Array<{ question_code: string; revision: number }>,
  ctx: { materialCode: string; version: number; language: string; difficulty: string }
): VerbTypingQuestionSetRecord {
  const questionSetCode = `${ctx.materialCode}_set_001`;
  const ordered_question_refs = questionRecords.map((rec, index) => ({
    question_code: rec.question_code,
    revision: rec.revision,
    position: index + 1,
    max_points: 100,
  }));
  const total_questions = questionRecords.length;
  const max_score = total_questions * 100;
  return {
    question_set_code: questionSetCode,
    version: ctx.version,
    game_type: "verb_typing",
    language: ctx.language,
    difficulty: ctx.difficulty,
    ordered_question_refs,
    total_questions,
    max_score,
    hashRecord: {
      question_set_code: questionSetCode,
      version: ctx.version,
      game_type: "verb_typing",
      language: ctx.language,
      difficulty: ctx.difficulty,
      ordered_question_refs,
      total_questions,
      max_score,
    },
  };
}

/**
 * QuestionMaterialBatch.file_checksum 용 배치 해시.
 * 정규화된 행 배열을 canonical JSON으로 직렬화 후 SHA-256.
 */
export async function computeBatchChecksum(rows: VerbTypingNormalizedRow[]): Promise<string> {
  const projection = rows.map((r) => ({
    game_type: r.game_type,
    language: r.language,
    difficulty: r.difficulty,
    tense: r.tense,
    prompt: r.prompt,
    prompt_translation: r.prompt_translation,
    answer: r.answer,
    answer_translation: r.answer_translation,
    verb_base: r.verb_base,
    accepted_answers: r.accepted_answers,
    is_active: r.is_active,
    set_no: r.set_no,
    id: r.id,
  }));
  return sha256Hex(canonicalizeJson(projection));
}