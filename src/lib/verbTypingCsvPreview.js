/**
 * 동사 타이핑(verb_typing) CSV 읽기 전용 검사 모듈.
 *
 * 정책(VERB_TYPING_SAMPLE_PREVIEW_IMPLEMENTATION_V1):
 * - game_type은 verb_typing 고정.
 * - 시제(tense)는 base/present/past/future 만 허용.
 * - level_group(beginner | intermediate_advanced) 또는 difficulty(beginner|intermediate|advanced) 중 하나 필수.
 * - intermediate_advanced는 미리보기에서는 허용하되, 실제 업로드 전 intermediate/advanced 선택이 필요하다는 경고를 표시.
 * - Entity/Backend/Firebase 쓰기, 데이터 업로드, Publish는 일절 하지 않는 순수 함수.
 * - 기존 typing 게임의 코드·데이터에 영향을 주지 않는다.
 *
 * 저장 매핑(참고용, 이 모듈에서는 쓰지 않음):
 *   tense            → public_payload_json.requested_form
 *   verb_base        → public_payload_json.verb_base
 *   prompt_translation → public_payload_json.prompt_translation
 *   answer_translation  → public_payload_json.answer_translation
 *   level_group      → 저장하지 않고 difficulty 사용
 */
import { parseCsvText, normalizeCsvValue } from "@/lib/questionCsvUtils";

export const VERB_TYPING_REQUIRED_HEADERS = [
  "game_type",
  "language",
  "tense",
  "prompt",
  "answer",
  "verb_base",
  "is_active",
];

export const VERB_TYPING_TENSE_OPTIONS = ["base", "present", "past", "future"];
export const VERB_TYPING_LANGUAGE_OPTIONS = ["korean", "english"];
export const VERB_TYPING_LEVEL_GROUP_OPTIONS = ["beginner", "intermediate_advanced"];
export const VERB_TYPING_DIFFICULTY_OPTIONS = ["beginner", "intermediate", "advanced"];

const TRUTHY_ACTIVE = ["true", "1", "yes", "y"];

const ALLOWED_HEADERS = new Set([
  ...VERB_TYPING_REQUIRED_HEADERS,
  "level_group",
  "difficulty",
  "prompt_translation",
  "answer_translation",
  "accepted_answers",
  "set_no",
  "id",
]);

export function parseAcceptedAnswersCellVerbTyping(value) {
  return String(value ?? "")
    .split("||")
    .map((s) => s.normalize("NFKC").trim())
    .filter((s) => s.length > 0);
}

function displayLevel(row, hasLevelGroup, hasDifficulty) {
  const difficulty = hasDifficulty ? normalizeCsvValue(row.difficulty).toLowerCase() : "";
  const levelGroup = hasLevelGroup ? normalizeCsvValue(row.level_group).toLowerCase() : "";
  if (difficulty) return difficulty;
  if (levelGroup === "intermediate_advanced") return "intermediate_advanced";
  if (levelGroup === "beginner") return "beginner";
  return "";
}

/**
 * 동사 타이핑 CSV 텍스트를 읽기 전용으로 검사한다.
 * @returns 검사 결과 객체(순수, 부작용 없음)
 */
export function inspectVerbTypingCsvText(text) {
  const parsed = parseCsvText(text);
  if (!parsed.ok) {
    return {
      ok: false,
      totalRows: 0,
      validRows: 0,
      errorRows: 0,
      errors: parsed.errors,
      warnings: [],
      rows: [],
      hasIntermediateAdvancedWarning: false,
      stats: { totalRows: 0, validRows: 0, errorRows: 0 },
    };
  }

  const headerSet = new Set(parsed.headers);
  const errors = [];
  const warnings = [];

  for (const h of VERB_TYPING_REQUIRED_HEADERS) {
    if (!headerSet.has(h)) {
      errors.push({ row: 1, message: `필수 헤더 ${h}이 없습니다.` });
    }
  }

  const hasLevelGroup = headerSet.has("level_group");
  const hasDifficulty = headerSet.has("difficulty");
  if (!hasLevelGroup && !hasDifficulty) {
    errors.push({ row: 1, message: "level_group 또는 difficulty 헤더 중 하나가 필요합니다." });
  }

  const unknown = parsed.headers.filter((h) => !ALLOWED_HEADERS.has(h));
  if (unknown.length > 0) warnings.push(`알 수 없는 헤더: ${unknown.join(", ")}`);

  const previewRows = [];
  let hasIntermediateAdvancedWarning = false;
  let validRowCount = 0;
  let errorRowCount = 0;

  parsed.rows.forEach((rawRow) => {
    const rowNumber = rawRow.__rowNumber;
    const rowErrors = [];

    const gameType = normalizeCsvValue(rawRow.game_type).toLowerCase();
    const language = normalizeCsvValue(rawRow.language).toLowerCase();
    const tense = normalizeCsvValue(rawRow.tense).toLowerCase();
    const prompt = normalizeCsvValue(rawRow.prompt);
    const answer = normalizeCsvValue(rawRow.answer);
    const verbBase = normalizeCsvValue(rawRow.verb_base);
    const isActive = normalizeCsvValue(rawRow.is_active).toLowerCase();
    const levelGroup = hasLevelGroup ? normalizeCsvValue(rawRow.level_group).toLowerCase() : "";
    const difficulty = hasDifficulty ? normalizeCsvValue(rawRow.difficulty).toLowerCase() : "";

    if (gameType !== "verb_typing") {
      rowErrors.push(`game_type이 verb_typing이 아닙니다(${gameType || "빈 값"}).`);
    }
    if (!VERB_TYPING_LANGUAGE_OPTIONS.includes(language)) {
      rowErrors.push(`language가 올바르지 않습니다(${language || "빈 값"}).`);
    }
    if (!VERB_TYPING_TENSE_OPTIONS.includes(tense)) {
      rowErrors.push(`tense가 올바르지 않습니다(${tense || "빈 값"}). 허용: base, present, past, future.`);
    }
    if (!prompt) rowErrors.push("prompt가 비어 있습니다.");
    if (!answer) rowErrors.push("answer가 비어 있습니다.");
    if (!verbBase) rowErrors.push("verb_base가 비어 있습니다.");
    if (!TRUTHY_ACTIVE.includes(isActive)) {
      rowErrors.push("is_active가 true가 아닙니다.");
    }
    if (levelGroup && !VERB_TYPING_LEVEL_GROUP_OPTIONS.includes(levelGroup)) {
      rowErrors.push(`level_group이 올바르지 않습니다(${levelGroup}).`);
    }
    if (difficulty && !VERB_TYPING_DIFFICULTY_OPTIONS.includes(difficulty)) {
      rowErrors.push(`difficulty가 올바르지 않습니다(${difficulty}).`);
    }

    const isIntermediateAdvanced = levelGroup === "intermediate_advanced" && !difficulty;
    if (isIntermediateAdvanced) hasIntermediateAdvancedWarning = true;

    if (rowErrors.length > 0) {
      errorRowCount += 1;
      rowErrors.forEach((m) => errors.push({ row: rowNumber, message: m }));
    } else {
      validRowCount += 1;
    }

    previewRows.push({
      rowNumber,
      language,
      level: displayLevel(rawRow, hasLevelGroup, hasDifficulty),
      levelGroup,
      difficulty,
      tense,
      prompt,
      answer,
      verbBase,
      acceptedAnswers: parseAcceptedAnswersCellVerbTyping(rawRow.accepted_answers),
      isIntermediateAdvanced,
      ok: rowErrors.length === 0,
    });
  });

  return {
    ok: errors.length === 0,
    totalRows: parsed.rows.length,
    validRows: validRowCount,
    errorRows: errorRowCount,
    errors,
    warnings,
    rows: previewRows,
    hasIntermediateAdvancedWarning,
    stats: {
      totalRows: parsed.rows.length,
      validRows: validRowCount,
      errorRows: errorRowCount,
    },
  };
}

/**
 * 동사 타이핑 CSV 파일을 읽기 전용으로 검사한다(브라우저 File 입력용).
 */
export async function inspectVerbTypingCsvFile(file) {
  const text = await file.text();
  const result = inspectVerbTypingCsvText(text);
  return { ...result, fileName: file.name };
}