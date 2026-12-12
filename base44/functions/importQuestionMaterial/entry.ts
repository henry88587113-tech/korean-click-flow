import { createClientFromRequest } from "npm:@base44/sdk";
import {
  calculateQuestionContentHash,
  canonicalizeJson,
  sha256Hex,
} from "../../shared/officialContentUtils.ts";
import {
  parsePiecesFromQuestion,
  findCorrectOrderFromAnswer,
  isShuffledDifferentFromCorrect,
  normalizeForJudge,
  parseAcceptedAnswersCell,
  normalizeAcceptedAnswers,
  canBuildFromPieces,
} from "../../shared/sentenceOrderUtils.ts";
import {
  normalizeSentenceTransform,
  SENTENCE_TRANSFORM_FORM_KEYS,
} from "../../shared/sentenceTransformUtils.ts";
import { buildWordMatchPayloads } from "../../shared/wordMatchJudge.ts";
import {
  validateWordPuzzleGroups,
  WORD_PUZZLE_ALLOWED_LEVELS,
} from "../../shared/wordPuzzleUtils.ts";

const ALLOWED_GAMES = new Set(["typing", "verb_typing", "fill_blank", "sentence_order", "tikitaka", "listening", "listening_dictation", "word_rush", "image_word_typing", "wrong_sentence", "sentence_transform", "word_match", "word_puzzle"]);
const ALLOWED_LANGUAGES = new Set(["korean", "english"]);
const ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced", "intermediate_advanced"]);
const REQUIRED_COLUMNS = [
  "language_type",
  "level",
  "game_type",
  "usage_type",
  "question",
  "answer",
  "meaning",
  "pronunciation",
  "is_active",
];
const MAX_ROWS = 1000;

const LEARNING_META_GAMES = new Set([
  "typing",
  "verb_typing",
  "fill_blank",
  "sentence_order",
  "tikitaka",
  "listening",
  "listening_dictation",
  "wrong_sentence",
]);

function containsHangul(value: string): boolean {
  return /[가-힣ㄱ-ㅎㅏ-ㅣ]/u.test(value);
}

function containsLatinOrIpa(value: string): boolean {
  return /[A-Za-z\u0250-\u02AF]/u.test(value);
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function normalizeText(value: unknown): string {
  return String(value ?? "").normalize("NFKC").trim();
}

function normalizeGameType(value: unknown): string {
  const raw = normalizeText(value).toLowerCase();
  if (raw === "general_typing") return "typing";
  if (raw === "wrong_sentence_finder") return "wrong_sentence";
  return raw;
}

function safeCode(value: unknown): string {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 120);
}

function isTruthyActive(value: unknown): boolean {
  const raw = normalizeText(value).toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes" || raw === "y";
}

/**
 * 문장 변신(sentence_transform) 전용 CSV 검증.
 * CSV 헤더: id, level, base, current, past, future, negative_an, negative_mot (1행 = 1 Sentence Set).
 * - 7개 필드 모두 존재해야 MVP 플레이 가능(1 set = 5 rounds).
 * - id 중복, 정규화 후 전체 세트 중복, 정규화 후 5개 형태 중 동일 값 존재(5지선다 생성 불가)를 오류 처리한다.
 * 기존 17-column parser 검증 경로는 전혀 변경하지 않는다(격리된 전용 분기).
 */
function validateSentenceTransformRows(
  rows: unknown,
  expected: { gameType: string; language: string; difficulty: string }
): { valid: boolean; errors: Array<{ row: number; message: string }>; normalized: Record<string, string>[] } {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_ROWS) {
    return {
      valid: false,
      errors: [{ row: 0, message: `CSV 행 수는 1~${MAX_ROWS}개여야 합니다.` }],
      normalized: [],
    };
  }

  const errors: Array<{ row: number; message: string }> = [];
  const normalized: Record<string, string>[] = [];
  const seenIds = new Map<string, number>();
  const seenSets = new Map<string, number>();

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    if (!rawRow || typeof rawRow !== "object" || Array.isArray(rawRow)) {
      errors.push({ row: rowNumber, message: "행 데이터가 객체가 아닙니다." });
      return;
    }
    const record = { ...(rawRow as Record<string, unknown>) };
    const setId = normalizeText(record.id);
    const level = normalizeText(record.level).toLowerCase();
    const base = normalizeText(record.base);
    const forms: Record<string, string> = {};
    for (const key of SENTENCE_TRANSFORM_FORM_KEYS) forms[key] = normalizeText(record[key]);
    // 영어 번역 컬럼(base_en, {form}_en 6종) — optional. 누락되어도 검증 오류가 아니다(기존 beginner CSV 호환).
    const baseEn = normalizeText(record.base_en);
    const formsEn: Record<string, string> = {};
    for (const key of SENTENCE_TRANSFORM_FORM_KEYS) formsEn[`${key}_en`] = normalizeText(record[`${key}_en`]);

    if (!setId) errors.push({ row: rowNumber, message: "id가 비어 있습니다." });
    if (!base) errors.push({ row: rowNumber, message: "base가 비어 있습니다." });
    for (const key of SENTENCE_TRANSFORM_FORM_KEYS) {
      if (!forms[key]) errors.push({ row: rowNumber, message: `${key}이(가) 비어 있습니다.` });
    }
    if (level !== expected.difficulty) {
      errors.push({ row: rowNumber, message: `선택한 난이도(${expected.difficulty})와 CSV level(${level || "빈 값"})이 다릅니다.` });
    }

    if (setId) {
      if (seenIds.has(setId)) errors.push({ row: rowNumber, message: `${seenIds.get(setId)}행과 중복 id입니다.` });
      else seenIds.set(setId, rowNumber);
    }

    // 정규화 후 5개 형태가 서로 동일하면 초급 5지선다 생성이 불가 → 업로드 ERROR
    const normalizedForms: Record<string, string> = {};
    for (const key of SENTENCE_TRANSFORM_FORM_KEYS) {
      normalizedForms[key] = normalizeSentenceTransform(forms[key]);
    }
    for (let i = 0; i < SENTENCE_TRANSFORM_FORM_KEYS.length; i += 1) {
      for (let j = i + 1; j < SENTENCE_TRANSFORM_FORM_KEYS.length; j += 1) {
        const a = SENTENCE_TRANSFORM_FORM_KEYS[i];
        const b = SENTENCE_TRANSFORM_FORM_KEYS[j];
        if (normalizedForms[a] && normalizedForms[a] === normalizedForms[b]) {
          errors.push({ row: rowNumber, message: `${a} == ${b} after normalization (5지선다 생성 불가)` });
        }
      }
    }

    // 정규화 후 전체 세트 중복 검사
    const setKey = [base, ...SENTENCE_TRANSFORM_FORM_KEYS.map((k) => forms[k])]
      .map((v) => normalizeSentenceTransform(v))
      .join("|");
    if (setKey.replace(/\|/g, "") !== "") {
      if (seenSets.has(setKey)) errors.push({ row: rowNumber, message: `${seenSets.get(setKey)}행과 중복 문장 세트입니다.` });
      else seenSets.set(setKey, rowNumber);
    }

    normalized.push({ set_id: setId, level, base, ...forms, base_en: baseEn, ...formsEn });
  });

  return { valid: errors.length === 0, errors, normalized };
}

/**
 * 단어 매칭(word_match) 전용 CSV 검증.
 * CSV 헤더: id, level, category, english1, korean1, ..., english5, korean5 (1행 = 1문제, 5쌍).
 * - 13개 필드 모두 존재·비어 있지 않아야 한다.
 * - id 중복, 행 내 정규화 영어/한국어 중복, 행 간 중복 세트를 오류 처리한다.
 * 기존 검증 경로는 전혀 변경하지 않는다(격리된 전용 분기).
 */
function validateWordMatchRows(
  rows: unknown,
  expected: { gameType: string; language: string; difficulty: string }
): { valid: boolean; errors: Array<{ row: number; message: string }>; normalized: Record<string, string>[] } {
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_ROWS) {
    return {
      valid: false,
      errors: [{ row: 0, message: `CSV 행 수는 1~${MAX_ROWS}개여야 합니다.` }],
      normalized: [],
    };
  }

  const errors: Array<{ row: number; message: string }> = [];
  const normalized: Record<string, string>[] = [];
  const seenIds = new Map<string, number>();
  const seenSets = new Map<string, number>();
  const pairFields: string[] = [];
  for (let i = 1; i <= 5; i += 1) pairFields.push(`english${i}`, `korean${i}`);

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    if (!rawRow || typeof rawRow !== "object" || Array.isArray(rawRow)) {
      errors.push({ row: rowNumber, message: "행 데이터가 객체가 아닙니다." });
      return;
    }
    const record = { ...(rawRow as Record<string, unknown>) };
    const setId = normalizeText(record.id);
    const level = normalizeText(record.level).toLowerCase();
    const category = normalizeText(record.category);
    const values: Record<string, string> = {};
    for (const field of pairFields) values[field] = normalizeText(record[field]);

    if (!setId) errors.push({ row: rowNumber, message: "id가 비어 있습니다." });
    if (!category) errors.push({ row: rowNumber, message: "category가 비어 있습니다." });
    for (const field of pairFields) {
      if (!values[field]) errors.push({ row: rowNumber, message: `${field}이(가) 비어 있습니다.` });
    }
    if (level !== expected.difficulty) {
      errors.push({ row: rowNumber, message: `선택한 난이도(${expected.difficulty})와 CSV level(${level || "빈 값"})이 다릅니다.` });
    }

    if (setId) {
      if (seenIds.has(setId)) errors.push({ row: rowNumber, message: `${seenIds.get(setId)}행과 중복 id입니다.` });
      else seenIds.set(setId, rowNumber);
    }

    // 행 내 영어·한국어 중복 검사 (정규화 비교)
    const englishKeys = new Set<string>();
    const koreanKeys = new Set<string>();
    for (let i = 1; i <= 5; i += 1) {
      const enKey = values[`english${i}`].replace(/\s+/g, " ").trim().toLowerCase();
      const koKey = values[`korean${i}`].replace(/\s+/g, " ").trim();
      if (enKey && englishKeys.has(enKey)) errors.push({ row: rowNumber, message: `english${i}이(가) 같은 행 내 다른 영어와 중복됩니다.` });
      if (enKey) englishKeys.add(enKey);
      if (koKey && koreanKeys.has(koKey)) errors.push({ row: rowNumber, message: `korean${i}이(가) 같은 행 내 다른 한국어와 중복됩니다.` });
      if (koKey) koreanKeys.add(koKey);
    }

    // 행 간 중복 세트 검사 (정규화 영어 5개 조합)
    const setKey = [...englishKeys].sort().join("|");
    if (setKey !== "") {
      if (seenSets.has(setKey)) errors.push({ row: rowNumber, message: `${seenSets.get(setKey)}행과 중복 매칭 세트입니다.` });
      else seenSets.set(setKey, rowNumber);
    }

    normalized.push({ set_id: setId, level, category, ...values });
  });

  return { valid: errors.length === 0, errors, normalized };
}

function validateRows(
  rows: unknown,
  expected: { gameType: string; language: string; difficulty: string }
): { valid: boolean; errors: Array<{ row: number; message: string }>; normalized: Record<string, string>[] } {
  // 문장 변신은 전용 CSV 스키마(id/level/base/5형태)를 사용하는 격리 분기 — 기존 17-column 검증과 완전히 분리된다.
  if (expected.gameType === "sentence_transform") {
    return validateSentenceTransformRows(rows, expected);
  }
  // 단어 매칭은 전용 CSV 스키마(id/level/category/5쌍)를 사용하는 격리 분기.
  if (expected.gameType === "word_match") {
    return validateWordMatchRows(rows, expected);
  }
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_ROWS) {
    return {
      valid: false,
      errors: [{ row: 0, message: `CSV 행 수는 1~${MAX_ROWS}개여야 합니다.` }],
      normalized: [],
    };
  }

  const errors: Array<{ row: number; message: string }> = [];
  const normalized: Record<string, string>[] = [];
  const seenQuestions = new Set<string>();

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    if (!rawRow || typeof rawRow !== "object" || Array.isArray(rawRow)) {
      errors.push({ row: rowNumber, message: "행 데이터가 객체가 아닙니다." });
      return;
    }

    const record = { ...(rawRow as Record<string, unknown>) };
    if (normalizeGameType(record.game_type) === "wrong_sentence") {
      record.language_type = record.language_type ?? record.language;
      record.level = record.level ?? record.difficulty;
      record.usage_type = record.usage_type ?? "practice";
      record.question = record.question ?? record.instruction;
      record.meaning = record.meaning ?? record.translation;
      record.is_active = record.is_active ?? "true";
    }
    for (const column of REQUIRED_COLUMNS) {
      if (!(column in record)) {
        errors.push({ row: rowNumber, message: `필수 열 ${column}이 없습니다.` });
      }
    }

    const gameType = normalizeGameType(record.game_type);
    const language = normalizeText(record.language_type).toLowerCase();
    const difficulty = normalizeText(record.level).toLowerCase();
    const question = normalizeText(record.question);
    const answer = normalizeText(record.answer);
    const meaning = normalizeText(record.meaning);
    const pronunciation = normalizeText(record.pronunciation);
    const pronunciationSymbol = normalizeText(record.pronunciation_symbol);
    let acceptedExtra: string[] = [];

    if (!ALLOWED_GAMES.has(gameType)) {
      errors.push({ row: rowNumber, message: `지원하지 않는 game_type: ${gameType || "빈 값"}` });
    }
    if (!ALLOWED_LANGUAGES.has(language)) {
      errors.push({ row: rowNumber, message: `지원하지 않는 language_type: ${language || "빈 값"}` });
    }
    if (!ALLOWED_DIFFICULTIES.has(difficulty)) {
      errors.push({ row: rowNumber, message: `지원하지 않는 level: ${difficulty || "빈 값"}` });
    }
    if (gameType !== expected.gameType) {
      errors.push({ row: rowNumber, message: `선택한 게임(${expected.gameType})과 CSV game_type(${gameType})이 다릅니다.` });
    }
    if (language !== expected.language) {
      errors.push({ row: rowNumber, message: `선택한 언어(${expected.language})와 CSV language_type(${language})이 다릅니다.` });
    }
    if (difficulty !== expected.difficulty) {
      errors.push({ row: rowNumber, message: `선택한 난이도(${expected.difficulty})와 CSV level(${difficulty})이 다릅니다.` });
    }
    if (!question) errors.push({ row: rowNumber, message: "question이 비어 있습니다." });
    if (!answer) errors.push({ row: rowNumber, message: "answer가 비어 있습니다." });
    if (LEARNING_META_GAMES.has(gameType)) {
      if (!meaning) {
        errors.push({
          row: rowNumber,
          message: language === "english"
            ? "영어 문제의 meaning에는 한국어 뜻이 필요합니다."
            : "한국어 문제의 meaning에는 영어 뜻이 필요합니다.",
        });
      } else if (language === "korean" && !containsLatinOrIpa(meaning)) {
        errors.push({ row: rowNumber, message: "한국어 문제의 meaning이 영어 뜻으로 보이지 않습니다." });
      } else if (language === "english" && !containsHangul(meaning)) {
        errors.push({ row: rowNumber, message: "영어 문제의 meaning이 한국어 뜻으로 보이지 않습니다." });
      }

      // tikitaka는 기존 콘텐츠 정책상 pronunciation을 선택값으로 사용한다
    // (기존 beginner/intermediate 1600건도 pronunciation 빈값으로 게임 동작 중).
    // sentence_order는 기존처럼 선택, 그 외 pronunciation 필수 게임은 기존 정책 유지.
    // listening_dictation은 question 문장을 ko-KR TTS로 재생하고 사용자가 받아쓰는 게임이므로
      // pronunciation/pronunciation_symbol이 없어도 정상이다. 다른 게임 정책은 기존 유지.
      if (gameType !== "sentence_order" && gameType !== "tikitaka" && gameType !== "listening_dictation" && !pronunciation && !pronunciationSymbol) {
        errors.push({ row: rowNumber, message: "pronunciation 또는 pronunciation_symbol이 필요합니다." });
      } else if (pronunciation && !containsLatinOrIpa(pronunciation)) {
        errors.push({ row: rowNumber, message: "pronunciation이 로마자/영어 발음 표기로 보이지 않습니다." });
      }
    }
    if (!isTruthyActive(record.is_active)) {
      errors.push({ row: rowNumber, message: "is_active가 true가 아닙니다." });
    }

    // 게임별 question/answer 검증 분기
    if (gameType === "wrong_sentence") {
      const mode = normalizeText(record.question_mode);
      const options = [record.option1, record.option2, record.option3, record.option4].map(normalizeText);
      const correctOption = Number(record.correct_option);
      const correctedSentence = normalizeText(record.corrected_sentence);
      const translation = normalizeText(record.translation);
      const explanation = normalizeText(record.explanation);
      if (!["find_correct", "find_wrong"].includes(mode)) errors.push({ row: rowNumber, message: "question_mode는 find_correct 또는 find_wrong이어야 합니다." });
      if (options.some((v) => !v) || new Set(options).size !== 4) errors.push({ row: rowNumber, message: "option1~option4는 서로 다른 4개 문장이어야 합니다." });
      if (![1,2,3,4].includes(correctOption)) errors.push({ row: rowNumber, message: "correct_option은 1~4여야 합니다." });
      if (correctOption && options[correctOption - 1] !== answer) errors.push({ row: rowNumber, message: "correct_option과 answer가 일치하지 않습니다." });
      if (!correctedSentence) errors.push({ row: rowNumber, message: "corrected_sentence가 필요합니다." });
      if (!translation) errors.push({ row: rowNumber, message: "translation이 필요합니다." });
      if (!explanation) errors.push({ row: rowNumber, message: "explanation이 필요합니다." });
      const duplicateKey = correctedSentence.replace(/\s+/g, "");
      if (duplicateKey && seenQuestions.has(duplicateKey)) errors.push({ row: rowNumber, message: "같은 파일 안에 중복 문장이 있습니다." });
      if (duplicateKey) seenQuestions.add(duplicateKey);
    } else if (gameType === "sentence_order") {
      // 문장 나열: question은 “/”로 나뉜 조각, answer는 완성 문장
      const pieces = parsePiecesFromQuestion(question);
      if (pieces.length < 2) {
        errors.push({ row: rowNumber, message: "슬래시로 나눈 조각이 2개 이상이어야 합니다." });
      }
      // 빈 조각 / 조각 중복 검사
      const pieceKeys = new Set<string>();
      for (const piece of pieces) {
        const key = normalizeForJudge(piece);
        if (!key) {
          errors.push({ row: rowNumber, message: "빈 조각이 있습니다." });
          continue;
        }
        if (pieceKeys.has(key)) {
          errors.push({ row: rowNumber, message: "같은 문장 안에 동일한 조각이 중복되어 있습니다." });
        }
        pieceKeys.add(key);
      }
      // 조각을 배열해 answer를 만들 수 있는지
      if (answer && pieces.length >= 2) {
        const correctOrder = findCorrectOrderFromAnswer(pieces, answer);
        if (!correctOrder) {
          errors.push({ row: rowNumber, message: "조각을 배열해 answer를 만들 수 없습니다." });
        } else if (!isShuffledDifferentFromCorrect(pieces, correctOrder)) {
          errors.push({ row: rowNumber, message: "정답 문장이 처음부터 question 순서와 동일합니다." });
        }
      }
      // 같은 파일 안의 answer 중복 검사
      const dupKey = normalizeForJudge(answer);
      if (dupKey && seenQuestions.has(dupKey)) {
        errors.push({ row: rowNumber, message: "같은 파일 안에 중복 문제(answer)가 있습니다." });
      }
      if (dupKey) seenQuestions.add(dupKey);
      // accepted_answers 선택 열: "||" 파싱 → answer와 동일·중복 제거 → 조각 검증
      const acceptedRaw = parseAcceptedAnswersCell(record.accepted_answers);
      acceptedExtra = normalizeAcceptedAnswers(answer, acceptedRaw);
      const seenAcceptedKeys = new Set<string>();
      const answerKey = normalizeForJudge(answer);
      for (const candidate of acceptedRaw) {
        const key = normalizeForJudge(candidate);
        if (!key || key === answerKey || seenAcceptedKeys.has(key)) continue;
        seenAcceptedKeys.add(key);
        if (!canBuildFromPieces(pieces, candidate)) {
          errors.push({ row: rowNumber, message: `인정 정답 "${candidate}"을(를) 문장 조각으로 만들 수 없습니다.` });
        }
      }
    } else if (gameType === "fill_blank") {
      // 빈칸 채우기: question은 자극 문장, answer는 정답, wrong1~3은 오답 선택지
      if (question && answer && question === answer) {
        errors.push({ row: rowNumber, message: "question과 answer가 같으면 안 됩니다." });
      }
      const wrongs = [record.wrong1, record.wrong2, record.wrong3].map((v) => normalizeText(v)).filter((v) => v.length > 0);
      if (wrongs.length < 3) {
        errors.push({ row: rowNumber, message: "wrong1·wrong2·wrong3 오답 선택지 3개가 모두 필요합니다." });
      }
      const answerKey = answer.replace(/\s+/g, "");
      for (const wrong of wrongs) {
        if (wrong.replace(/\s+/g, "") === answerKey) {
          errors.push({ row: rowNumber, message: "오답 선택지가 정답과 같습니다." });
        }
      }
      const wrongKeys = new Set<string>();
      for (const wrong of wrongs) {
        const key = wrong.replace(/\s+/g, "");
        if (key && wrongKeys.has(key)) {
          errors.push({ row: rowNumber, message: "오답 선택지끼리 서로 같습니다." });
          break;
        }
        if (key) wrongKeys.add(key);
      }
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey && seenQuestions.has(duplicateKey)) {
        errors.push({ row: rowNumber, message: "같은 파일 안에 중복 문제가 있습니다." });
      }
      if (duplicateKey) seenQuestions.add(duplicateKey);
    } else if (gameType === "tikitaka") {
      // 티키타카: question은 "가: 질문 / 나: ___" 전체 형식(빈칸 ___ 정확히 1개 포함)
      if (!question) {
        errors.push({ row: rowNumber, message: "question이 비어 있습니다." });
      } else {
        const blankCount = (question.match(/_{3,}/g) || []).length;
        if (blankCount !== 1) {
          errors.push({ row: rowNumber, message: "question에 빈칸(___)이 정확히 1개 있어야 합니다." });
        }
      }
      if (question && answer && question === answer) {
        errors.push({ row: rowNumber, message: "question과 answer가 같으면 안 됩니다." });
      }
      const wrongs = [record.wrong1, record.wrong2, record.wrong3].map((v) => normalizeText(v)).filter((v) => v.length > 0);
      if (wrongs.length < 3) {
        errors.push({ row: rowNumber, message: "wrong1·wrong2·wrong3 오답 선택지 3개가 모두 필요합니다." });
      }
      const answerKey = answer.replace(/\s+/g, "");
      for (const wrong of wrongs) {
        if (wrong.replace(/\s+/g, "") === answerKey) {
          errors.push({ row: rowNumber, message: "오답 선택지가 정답과 같습니다." });
        }
      }
      const wrongKeys = new Set<string>();
      for (const wrong of wrongs) {
        const key = wrong.replace(/\s+/g, "");
        if (key && wrongKeys.has(key)) {
          errors.push({ row: rowNumber, message: "오답 선택지끼리 서로 같습니다." });
          break;
        }
        if (key) wrongKeys.add(key);
      }
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey && seenQuestions.has(duplicateKey)) {
        errors.push({ row: rowNumber, message: "같은 파일 안에 중복 문제가 있습니다." });
      }
      if (duplicateKey) seenQuestions.add(duplicateKey);
    } else if (gameType === "listening") {
      // 듣기: question은 음성으로 읽을 한국어 문장, answer는 정답 선택지, wrong1~3은 오답 선택지.
      // listening에서는 question(TTS 재생 문장)과 answer(정답 선택지)이 같아도 유효하다.
      const wrongs = [record.wrong1, record.wrong2, record.wrong3].map((v) => normalizeText(v)).filter((v) => v.length > 0);
      if (wrongs.length < 3) {
        errors.push({ row: rowNumber, message: "wrong1·wrong2·wrong3 오답 선택지 3개가 모두 필요합니다." });
      }
      const answerKey = answer.replace(/\s+/g, "");
      for (const wrong of wrongs) {
        if (wrong.replace(/\s+/g, "") === answerKey) {
          errors.push({ row: rowNumber, message: "오답 선택지가 정답과 같습니다." });
        }
      }
      const wrongKeys = new Set<string>();
      for (const wrong of wrongs) {
        const key = wrong.replace(/\s+/g, "");
        if (key && wrongKeys.has(key)) {
          errors.push({ row: rowNumber, message: "오답 선택지끼리 서로 같습니다." });
          break;
        }
        if (key) wrongKeys.add(key);
      }
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey && seenQuestions.has(duplicateKey)) {
        errors.push({ row: rowNumber, message: "같은 파일 안에 중복 문제가 있습니다." });
      }
      if (duplicateKey) seenQuestions.add(duplicateKey);
    } else if (gameType === "listening_dictation") {
      // 듣기 받아쓰기: question=음성 문장, answer=정답. wrong1~3은 사용하지 않으므로 빈칸을 허용한다.
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey && seenQuestions.has(duplicateKey)) {
        errors.push({ row: rowNumber, message: "같은 파일 안에 중복 문제가 있습니다." });
      }
      if (duplicateKey) seenQuestions.add(duplicateKey);
    } else if (gameType === "word_rush") {
      // 단어 폭주: question=테마명, answer=인정 단어. wrong1~3 미사용. meaning=영어 뜻, hint=초성.
      if (question && answer && question === answer) {
        errors.push({ row: rowNumber, message: "question(테마)과 answer(단어)가 같으면 안 됩니다." });
      }
      const duplicateKey = answer.replace(/\s+/g, "");
      if (duplicateKey && seenQuestions.has(duplicateKey)) {
        errors.push({ row: rowNumber, message: "같은 파일 안에 중복 단어(answer)가 있습니다." });
      }
      if (duplicateKey) seenQuestions.add(duplicateKey);
    } else if (gameType === "image_word_typing") {
      // 이미지 단어 찾기: question=image_url, answer=콤마로 구분된 대상 단어.
      const words = answer.split(",").map((w) => w.trim()).filter((w) => w.length > 0);
      if (words.length === 0) {
        errors.push({ row: rowNumber, message: "answer(대상 단어)가 비어 있습니다." });
      }
      const imageUrl = normalizeText(record.image_url) || question;
      if (!imageUrl) {
        errors.push({ row: rowNumber, message: "image_url(question)이 비어 있습니다." });
      }
      const dupKey = (imageUrl || question).replace(/\s+/g, "");
      if (dupKey && seenQuestions.has(dupKey)) {
        errors.push({ row: rowNumber, message: "같은 파일 안에 중복 이미지가 있습니다." });
      }
      if (dupKey) seenQuestions.add(dupKey);
    } else {
      // 타이핑 계열: question과 answer가 같아야 함
      if (question && answer && question !== answer) {
        errors.push({ row: rowNumber, message: "타이핑 문제의 question과 answer가 다릅니다." });
      }
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey && seenQuestions.has(duplicateKey)) {
        errors.push({ row: rowNumber, message: "같은 파일 안에 중복 문제가 있습니다." });
      }
      if (duplicateKey) seenQuestions.add(duplicateKey);
    }

    normalized.push({
      language_type: language,
      level: difficulty,
      game_type: gameType,
      usage_type: "practice",
      question,
      answer,
      wrong1: normalizeText(record.wrong1),
      wrong2: normalizeText(record.wrong2),
      wrong3: normalizeText(record.wrong3),
      meaning,
      pronunciation,
      pronunciation_symbol: pronunciationSymbol,
      hint: normalizeText(record.hint),
      example: normalizeText(record.example),
      example_translation: normalizeText(record.example_translation),
      file_name: normalizeText(record.file_name),
      image_url: normalizeText(record.image_url),
      target_word_count: normalizeText(record.target_word_count),
      time_limit: normalizeText(record.time_limit),
      aliases: normalizeText(record.aliases),
      is_active: "true",
      accepted_answers: acceptedExtra,
      ...(gameType === "sentence_transform"
        ? {
            set_id: normalizeText(record.set_id),
            base: normalizeText(record.base),
            current: normalizeText(record.current),
            past: normalizeText(record.past),
            future: normalizeText(record.future),
            negative_an: normalizeText(record.negative_an),
            negative_mot: normalizeText(record.negative_mot),
          }
        : {}),
      question_mode: normalizeText(record.question_mode),
      instruction: normalizeText(record.instruction),
      option1: normalizeText(record.option1),
      option2: normalizeText(record.option2),
      option3: normalizeText(record.option3),
      option4: normalizeText(record.option4),
      correct_option: normalizeText(record.correct_option),
      corrected_sentence: normalizeText(record.corrected_sentence),
      translation: normalizeText(record.translation),
      explanation: normalizeText(record.explanation),
      topic: normalizeText(record.topic),
    });
  });

  return { valid: errors.length === 0, errors, normalized };
}

export default async function(req: Request): Promise<Response> {
  try {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

  const base44 = createClientFromRequest(req);
  let user;
  try {
    user = await base44.auth.me();
  } catch {
    return json({ ok: false, error: "unauthenticated" }, 401);
  }
  if (user?.role !== "admin") return json({ ok: false, error: "admin_required" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const fileName = normalizeText(body.fileName);
  const materialCode = safeCode(body.materialCode);
  const gameType = normalizeGameType(body.gameType);
  const language = normalizeText(body.language).toLowerCase();
  const difficulty = normalizeText(body.difficulty).toLowerCase();

  if (!fileName || !materialCode) {
    return json({ ok: false, error: "file_name_and_material_code_required" }, 400);
  }
  if (!ALLOWED_GAMES.has(gameType) || !ALLOWED_LANGUAGES.has(language) || !ALLOWED_DIFFICULTIES.has(difficulty)) {
    return json({ ok: false, error: "invalid_metadata" }, 400);
  }

  // 문장 변신: beginner 제외 저장 난이도는 기존 intermediate_advanced enum으로 통합 저장한다.
  // (admin 패널의 난이도 선택 UI는 그대로 3종을 유지하고, Backend에서 매핑만 수행)
  // 낱말 퍼즐(word_puzzle)은 beginner / intermediate / advanced 3단계로 분리되어
  // 요청 난이도를 그대로 저장한다. backward compatibility를 위해
  // intermediate_advanced 업로드는 기존대로 그 값으로 유지한다.
  // 문장 변신·단어 매칭은 기존 통합 난이도 정책(beginner / intermediate_advanced)을 그대로 따른다.
  const storageDifficulty =
    (gameType === "sentence_transform" || gameType === "word_match") && difficulty !== "beginner"
      ? "intermediate_advanced"
      : difficulty;

  // 낱말 퍼즐(word_puzzle) 전용 업로드 경로 — 1행 = 1단어, 동일 puzzle_id 10행 = 퍼즐판 1개.
  // 퍼즐판 1개 = QuestionBank 1 record(public/secret payload)이므로 1행 1 record인 기존 경로와 다르다.
  // 기존 17-column·word_match·sentence_transform 검증 경로는 전혀 타지 않는 격리 분기다.
  if (gameType === "word_puzzle") {
    if (!WORD_PUZZLE_ALLOWED_LEVELS.includes(storageDifficulty)) {
      return json({ ok: false, error: "invalid_word_puzzle_level" }, 400);
    }
    const wpValidation = validateWordPuzzleGroups(body.rows);
    const wpErrors = wpValidation.errors
      .map((e) => {
        // CSV level이 요청 난이도(통합 난이도)와 다른 경우 명확한 메시지로 치환
        if (e.message.includes("level")) {
          return { row: e.row, message: `${e.puzzle_id ? `${e.puzzle_id}: ` : ""}${e.message} (요청 난이도: ${storageDifficulty})` };
        }
        return { row: e.row, message: `${e.puzzle_id ? `${e.puzzle_id}: ` : ""}${e.message}` };
      });
    // CSV level — 요청 난이도 매핑 검증(beginner / beginner 제외 intermediate_advanced)
    const expectedStorage = storageDifficulty;
    const rawRows = Array.isArray(body.rows) ? (body.rows as Record<string, unknown>[]) : [];
    const levelByPuzzle = new Map<string, string>();
    for (const raw of rawRows) {
      const pid = String(raw?.puzzle_id ?? "").trim();
      const lv = String(raw?.level ?? "").trim().toLowerCase();
      if (pid && !levelByPuzzle.has(pid)) levelByPuzzle.set(pid, lv);
    }
    for (const puzzle of wpValidation.puzzles) {
      const rawLv = levelByPuzzle.get(puzzle.puzzle_id) || "";
      if (rawLv !== expectedStorage) {
        wpErrors.push({ row: 0, message: `${puzzle.puzzle_id}: 선택한 난이도(${expectedStorage})와 CSV level(${rawLv || "빈 값"})이 다릅니다.` });
      }
    }
    if (wpValidation.errors.length > 0 || wpErrors.some((e) => e.message.includes("CSV level"))) {
      return json({ ok: false, error: "csv_validation_failed", errors: wpErrors.slice(0, 200) }, 400);
    }

    const wpChecksum = await sha256Hex(canonicalizeJson(wpValidation.puzzles));
    const wpSameChecksum = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { material_code: materialCode, file_checksum: wpChecksum },
      "-version",
      1
    );
    if (wpSameChecksum.length > 0) {
      return json({ ok: false, error: "same_file_already_uploaded", batch: wpSameChecksum[0] }, 409);
    }
    const wpPrevious = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { material_code: materialCode },
      "-version",
      1
    );
    const wpVersion = wpPrevious.length > 0 ? Number(wpPrevious[0].version || 0) + 1 : 1;
    const wpBatchCode = `${materialCode}__v${wpVersion}`;
    const wpNow = new Date().toISOString();

    const wpBatch = await base44.asServiceRole.entities.QuestionMaterialBatch.create({
      batch_version_key: `${materialCode}|${wpVersion}`,
      batch_code: wpBatchCode,
      material_code: materialCode,
      version: wpVersion,
      original_file_name: fileName,
      file_checksum: wpChecksum,
      game_type: gameType,
      language,
      difficulty: storageDifficulty,
      total_rows: rawRows.length,
      valid_rows: rawRows.length,
      error_rows: 0,
      status: "importing",
      uploaded_at: wpNow,
      admin_note: normalizeText(body.adminNote),
    });

    try {
      const wpQuestionRecords = wpValidation.puzzles.map((p, index) => {
        const questionCode = `${materialCode}_${safeCode(p.puzzle_id) || String(index + 1).padStart(4, "0")}`;
        return {
          question_revision_key: `${questionCode}|${wpVersion}`,
          question_code: questionCode,
          revision: wpVersion,
          game_type: gameType,
          language,
          difficulty: storageDifficulty,
          public_payload_json: canonicalizeJson(p.publicPayload),
          secret_answer_payload_json: canonicalizeJson(p.secretPayload),
          scoring_policy_json: canonicalizeJson({ policy: "word_puzzle_answer_map", max_points: 100 }),
          content_hash: "", // word_puzzle은 shared layout 검증이 무결성을 담당 — 향후 canonical hash로 교체 예정
          status: "draft",
          schema_version: 1,
          created_at: wpNow,
          source_batch_code: wpBatchCode,
          admin_note: `CSV: ${fileName} / 퍼즐: ${p.puzzle_id}`,
        };
      });

      const wpRevisionKeys = wpQuestionRecords.map((item) => item.question_revision_key);
      const wpDuplicates = await base44.asServiceRole.entities.QuestionBank.filter(
        { question_revision_key: { $in: wpRevisionKeys } },
        "-created_date",
        10
      );
      if (wpDuplicates.length > 0) throw new Error("question_revision_conflict");

      for (let start = 0; start < wpQuestionRecords.length; start += 500) {
        await base44.asServiceRole.entities.QuestionBank.bulkCreate(wpQuestionRecords.slice(start, start + 500));
      }

      await base44.asServiceRole.entities.QuestionMaterialBatch.update(wpBatch.id, { status: "draft" });

      return json({
        ok: true,
        batch: { ...wpBatch, status: "draft" },
        summary: {
          totalRows: wpQuestionRecords.length,
          gameType,
          language,
          difficulty: storageDifficulty,
          version: wpVersion,
        },
        preview: wpValidation.puzzles.slice(0, 10).map((p, index) => ({
          row: index + 2,
          question: `${p.puzzle_id}: ${p.category} · ${p.publicPayload.grid_rows}x${p.publicPayload.grid_cols} 퍼즐판`,
          meaning: "",
          pronunciation: "",
        })),
      });
    } catch (error) {
      await base44.asServiceRole.entities.QuestionMaterialBatch.update(wpBatch.id, {
        status: "failed",
        admin_note: `업로드 실패: ${error instanceof Error ? error.message : "unknown"}`,
      });
      return json({ ok: false, error: "import_failed" }, 500);
    }
  }

  const validation = validateRows(body.rows, { gameType, language, difficulty });
  if (!validation.valid) {
    return json({ ok: false, error: "csv_validation_failed", errors: validation.errors.slice(0, 200) }, 400);
  }

  const checksum = await sha256Hex(canonicalizeJson(validation.normalized));
  const existingSameChecksum = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
    { material_code: materialCode, file_checksum: checksum },
    "-version",
    1
  );
  if (existingSameChecksum.length > 0) {
    return json({ ok: false, error: "same_file_already_uploaded", batch: existingSameChecksum[0] }, 409);
  }

  const previous = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
    { material_code: materialCode },
    "-version",
    1
  );
  const version = previous.length > 0 ? Number(previous[0].version || 0) + 1 : 1;
  const batchCode = `${materialCode}__v${version}`;
  const now = new Date().toISOString();

  const batch = await base44.asServiceRole.entities.QuestionMaterialBatch.create({
    batch_version_key: `${materialCode}|${version}`,
    batch_code: batchCode,
    material_code: materialCode,
    version,
    original_file_name: fileName,
    file_checksum: checksum,
    game_type: gameType,
    language,
    difficulty: storageDifficulty,
    total_rows: validation.normalized.length,
    valid_rows: validation.normalized.length,
    error_rows: 0,
    status: "importing",
    uploaded_at: now,
    admin_note: normalizeText(body.adminNote),
  });

  try {
    const questionRecords = [];
    for (let index = 0; index < validation.normalized.length; index++) {
      const row = validation.normalized[index];
      const questionCode = `${materialCode}_${String(index + 1).padStart(4, "0")}`;
      let publicPayload: Record<string, unknown>;
      let secretPayload: Record<string, unknown>;
      let scoringPolicy: string;

      if (gameType === "sentence_order") {
        const pieces = parsePiecesFromQuestion(row.question);
        const correctOrder = findCorrectOrderFromAnswer(pieces, row.answer) ?? pieces;
        publicPayload = {
          shuffled_segments: pieces,
          meaning: row.meaning || undefined,
          pronunciation: row.pronunciation || undefined,
          pronunciation_symbol: row.pronunciation_symbol || undefined,
          hint: row.hint || undefined,
          display_instruction: "조각을 올바른 순서로 나열하세요.",
        };
        secretPayload = {
          correct_order: correctOrder,
          correct_answer: row.answer,
          accepted_answers: [row.answer, ...(Array.isArray(row.accepted_answers) ? row.accepted_answers : [])],
          normalization_policy: "order_match",
        };
        scoringPolicy = "order_match";
      } else if (gameType === "wrong_sentence") {
        const options = [row.option1, row.option2, row.option3, row.option4];
        publicPayload = {
          instruction: row.instruction || row.question,
          question_mode: row.question_mode,
          options,
          corrected_sentence: row.corrected_sentence,
          translation: row.translation || row.meaning,
          pronunciation: row.pronunciation || undefined,
          explanation: row.explanation,
          topic: row.topic || undefined,
          display_instruction: row.instruction || row.question,
        };
        secretPayload = {
          correct_answer: row.answer,
          correct_option: Number(row.correct_option) || 0,
          normalization_policy: "exact_match",
        };
        scoringPolicy = "exact_match";
      } else if (gameType === "verb_typing") {
        publicPayload = {
          meaning: row.meaning || undefined,
          pronunciation: row.pronunciation || undefined,
          pronunciation_symbol: row.pronunciation_symbol || undefined,
          display_instruction: "화면에 나온 동사 표현을 그대로 입력하세요.",
          verb_prompt: row.question,
        };
        secretPayload = {
          correct_answer: row.answer,
          accepted_answers: [row.answer],
          normalization_policy: "text_nfkc_ignore_spaces_punctuation",
        };
        scoringPolicy = "text_normalize";
      } else if (gameType === "fill_blank") {
        const wrongChoices = [row.wrong1, row.wrong2, row.wrong3].filter((v) => v && v.length > 0);
        publicPayload = {
          prompt: row.question,
          options: [row.answer, ...wrongChoices],
          meaning: row.meaning || undefined,
          pronunciation: row.pronunciation || undefined,
          pronunciation_symbol: row.pronunciation_symbol || undefined,
          hint: row.hint || undefined,
          example: row.example || undefined,
          example_translation: row.example_translation || undefined,
          display_instruction: "빈칸에 들어갈 올바른 단어를 선택하세요.",
        };
        secretPayload = {
          correct_answer: row.answer,
          wrong_choices: wrongChoices,
          accepted_answers: [row.answer],
          normalization_policy: "exact_match",
        };
        scoringPolicy = "exact_match";
      } else if (gameType === "tikitaka") {
        // 티키타카: 한국어 전용. CSV question 필드에 이미 "가: 질문 / 나: ___" 전체 형식이 들어 있으므로
        // 앞뒤 공백만 제거한 row.question 값을 그대로 prompt로 저장한다 (중복 가공 금지).
        const wrongChoices = [row.wrong1, row.wrong2, row.wrong3].filter((v) => v && v.length > 0);
        publicPayload = {
          prompt: row.question,
          options: [row.answer, ...wrongChoices],
          meaning: row.meaning || undefined,
          pronunciation: row.pronunciation || undefined,
          pronunciation_symbol: row.pronunciation_symbol || undefined,
          hint: row.hint || undefined,
          example: row.example || undefined,
          example_translation: row.example_translation || undefined,
          display_instruction: "나: ___ 에 들어갈 알맞은 답을 선택하세요.",
        };
        secretPayload = {
          correct_answer: row.answer,
          wrong_choices: wrongChoices,
          accepted_answers: [row.answer],
          normalization_policy: "exact_match",
        };
        scoringPolicy = "exact_match";
      } else if (gameType === "listening") {
        // 듣기: question을 음성 재생용 한국어 문장(prompt)으로 저장하고, options(정답1+오답3)을 전달한다.
        // 정답·오답은 secret 페이로드에 비공개로 저장하고 클라이언트 화면에는 prompt를 렌더하지 않는다.
        const wrongChoices = [row.wrong1, row.wrong2, row.wrong3].filter((v) => v && v.length > 0);
        publicPayload = {
          prompt: row.question,
          options: [row.answer, ...wrongChoices],
          meaning: row.meaning || undefined,
          pronunciation: row.pronunciation || undefined,
          pronunciation_symbol: row.pronunciation_symbol || undefined,
          hint: row.hint || undefined,
          display_instruction: "음성을 듣고 알맞은 답을 선택하세요.",
        };
        secretPayload = {
          correct_answer: row.answer,
          wrong_choices: wrongChoices,
          accepted_answers: [row.answer],
          normalization_policy: "exact_match",
        };
        scoringPolicy = "exact_match";
      } else if (gameType === "listening_dictation") {
        // 듣기 받아쓰기: question을 음성 재생용 한국어 문장(prompt)으로 저장, answer를 정답으로 저장.
        // 선택지 없음(텍스트 직접 입력형). 판정은 dictation_compare(띄어쓰기·문장부호 무시) 정책 사용.
        publicPayload = {
          prompt: row.question,
          meaning: row.meaning || undefined,
          pronunciation: row.pronunciation || undefined,
          pronunciation_symbol: row.pronunciation_symbol || undefined,
          hint: row.hint || undefined,
          display_instruction: "음성을 듣고 들은 문장을 입력하세요.",
        };
        secretPayload = {
          correct_answer: row.answer,
          accepted_answers: [row.answer],
          normalization_policy: "dictation_compare",
        };
        scoringPolicy = "dictation_compare";
      } else if (gameType === "word_rush") {
        // 단어 폭주: 클라이언트에 정답 목록/전체 단어 사전을 노출하지 않는다.
        // public_payload에는 answer를 두지 않고 theme/meaning/hint만 저장한다.
        publicPayload = {
          theme: row.question, // 테마명(예: 음식과 요리)
          meaning: row.meaning || undefined,
          hint: row.hint || undefined,
          display_instruction: "선택한 테마에 맞는 한국어 단어를 입력하세요.",
        };
        secretPayload = {
          correct_answer: row.answer,
          accepted_answers: [row.answer],
          meaning: row.meaning || undefined,
          normalization_policy: "word_rush_normalize",
        };
        scoringPolicy = "word_rush";
      } else if (gameType === "image_word_typing") {
        // 이미지 단어 찾기: question=image_url, answer=콤마 구분 대상 단어.
        // 정답 단어가 public_payload에 공개되므로 판정은 클라이언트에서 수행한다.
        const words = row.answer.split(",").map((w) => w.trim()).filter((w) => w.length > 0);
        const imageUrl = row.image_url || row.question;
        const targetWordCount = Number(row.target_word_count) || words.length;
        const timeLimit = Number(row.time_limit) || 60;
        let aliases: Record<string, string[]> = {};
        try {
          const parsed = JSON.parse(row.aliases || "{}");
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
            aliases = parsed as Record<string, string[]>;
          }
        } catch {
          aliases = {};
        }
        publicPayload = {
          image_url: imageUrl,
          target_word_count: targetWordCount,
          words,
          aliases,
          time_limit: timeLimit,
          display_instruction: "이미지를 보고 해당 단어를 입력하세요.",
        };
        secretPayload = {
          correct_answer: words.join(", "),
          accepted_answers: words,
          normalization_policy: "image_word_typing_client",
        };
        scoringPolicy = "image_word_typing";
      } else if (gameType === "sentence_transform") {
        // 문장 변신: 1 CSV row = 1 QuestionBank Sentence Set record.
        // PUBLIC에는 학생에게 보여도 되는 정보(set_id, base)만 저장하고,
        // 5개 문장 형태(정답 원본)는 SECRET payload에만 저장한다.
        publicPayload = {
          set_id: row.set_id || undefined,
          base: row.base || undefined,
          // 영어 번역(중·고급 SOURCE 문장 영어 표시용) — optional, 없으면 키가 생략된다(기존 beginner 데이터 호환).
          base_en: row.base_en || undefined,
          current_en: row.current_en || undefined,
          past_en: row.past_en || undefined,
          future_en: row.future_en || undefined,
          negative_an_en: row.negative_an_en || undefined,
          negative_mot_en: row.negative_mot_en || undefined,
          display_instruction: "문장을 듣고 알맞은 형태로 바꾸세요.",
        };
        secretPayload = {
          current: row.current,
          past: row.past,
          future: row.future,
          negative_an: row.negative_an,
          negative_mot: row.negative_mot,
          normalization_policy: "sentence_transform_normalize",
        };
        scoringPolicy = "sentence_transform_exact_match";
      } else if (gameType === "word_match") {
        // 단어 매칭: 1 CSV row = 1 QuestionBank record(5쌍).
        // PUBLIC에는 카드 텍스트(category/left_items/right_items)만 저장하고,
        // left_id → right_id 정답 매핑(pair_map)은 SECRET payload에만 저장한다.
        const pairs = [];
        for (let i = 1; i <= 5; i += 1) {
          pairs.push({ english: row[`english${i}`], korean: row[`korean${i}`] });
        }
        const built = buildWordMatchPayloads(pairs, row.category);
        if (!built) throw new Error("word_match_payload_failed");
        publicPayload = built.publicPayload;
        secretPayload = built.secretPayload;
        scoringPolicy = "word_match_pair_map";
      } else {
        publicPayload = {
          meaning: row.meaning || undefined,
          pronunciation: row.pronunciation || undefined,
          pronunciation_symbol: row.pronunciation_symbol || undefined,
          display_instruction: "화면에 나온 단어나 문장을 그대로 입력하세요.",
          prompt: row.question,
        };
        secretPayload = {
          correct_answer: row.answer,
          accepted_answers: [row.answer],
          normalization_policy: "text_nfkc_ignore_spaces_punctuation",
        };
        scoringPolicy = "text_normalize";
      }
      const hashRecord = {
        question_code: questionCode,
        revision: version,
        game_type: gameType,
        language,
        difficulty: storageDifficulty,
        public_payload: publicPayload,
        secret_answer_payload: secretPayload,
        scoring_policy: scoringPolicy,
      };
      const contentHash = await calculateQuestionContentHash(hashRecord);

      questionRecords.push({
        question_revision_key: `${questionCode}|${version}`,
        question_code: questionCode,
        revision: version,
        game_type: gameType,
        language,
        difficulty: storageDifficulty,
        public_payload_json: canonicalizeJson(publicPayload),
        secret_answer_payload_json: canonicalizeJson(secretPayload),
        scoring_policy_json: canonicalizeJson({ policy: scoringPolicy, max_points: 100 }),
        content_hash: contentHash,
        status: "draft",
        schema_version: 1,
        created_at: now,
        source_batch_code: batchCode,
        admin_note: `CSV: ${fileName} / 행: ${index + 2}`,
      });
    }

    const revisionKeys = questionRecords.map((item) => item.question_revision_key);
    const duplicates = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: { $in: revisionKeys } },
      "-created_date",
      10
    );
    if (duplicates.length > 0) throw new Error("question_revision_conflict");

    for (let start = 0; start < questionRecords.length; start += 500) {
      await base44.asServiceRole.entities.QuestionBank.bulkCreate(questionRecords.slice(start, start + 500));
    }

    await base44.asServiceRole.entities.QuestionMaterialBatch.update(batch.id, { status: "draft" });

    return json({
      ok: true,
      batch: { ...batch, status: "draft" },
      summary: {
        totalRows: questionRecords.length,
        gameType,
        language,
        difficulty,
        version,
      },
      preview: validation.normalized.slice(0, 10).map((row, index) => ({
        row: index + 2,
        question:
          gameType === "sentence_transform"
            ? row.base
            : gameType === "word_match"
            ? `${row.category}: ${row.english1} ↔ ${row.korean1} 등 5쌍`
            : row.question,
        meaning: row.meaning,
        pronunciation: row.pronunciation,
      })),
    });
  } catch (error) {
    await base44.asServiceRole.entities.QuestionMaterialBatch.update(batch.id, {
      status: "failed",
      admin_note: `업로드 실패: ${error instanceof Error ? error.message : "unknown"}`,
    });
    return json({ ok: false, error: "import_failed" }, 500);
  }
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}