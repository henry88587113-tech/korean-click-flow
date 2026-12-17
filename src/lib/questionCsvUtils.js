import { checkQuestionQuality } from "./questionQualityCheck.js";

export const QUESTION_CSV_HEADERS = [
  "language_type",
  "level",
  "game_type",
  "usage_type",
  "question",
  "answer",
  "wrong1",
  "wrong2",
  "wrong3",
  "meaning",
  "pronunciation",
  "example",
  "example_translation",
  "hint",
  "file_name",
  "image_url",
  "is_active",
];

import {
  parseAcceptedAnswersCell,
  canBuildFromPieces,
  normalizeForJudge,
} from "@/lib/sentenceOrderUtils";
import {
  normalizeSentenceTransform,
  SENTENCE_TRANSFORM_FORM_KEYS,
} from "../../base44/shared/sentenceTransformUtils";
import {
  WORD_PUZZLE_CSV_HEADERS,
  createWordPuzzleCsvTemplate,
  validateWordPuzzleCsv,
} from "@/lib/wordPuzzleCsvUtils";

export { createWordPuzzleCsvTemplate, WORD_PUZZLE_CSV_HEADERS };

export const QUESTION_CSV_GAME_OPTIONS = [
  { value: "typing", label: "일반 타이핑" },
  { value: "verb_typing", label: "동사 타이핑" },
  { value: "fill_blank", label: "빈칸 채우기" },
  { value: "sentence_order", label: "문장 나열" },
  { value: "tikitaka", label: "티키타카" },
  { value: "listening", label: "듣기" },
  { value: "listening_dictation", label: "듣기 받아쓰기" },
  { value: "word_rush", label: "단어 폭주" },
  { value: "wrong_sentence", label: "맞는 문장·틀린 문장 찾기" },
  { value: "sentence_transform", label: "문장 변신" },
  { value: "word_match", label: "단어 매칭" },
  { value: "word_puzzle", label: "낱말 퍼즐" },
];

// 문장 변신(sentence_transform) 전용 CSV — 1행 = 1 Sentence Set (id/level/base + 5개 문장 형태)
export const SENTENCE_TRANSFORM_CSV_HEADERS = [
  "id",
  "level",
  "base",
  ...SENTENCE_TRANSFORM_FORM_KEYS,
];

// 단어 매칭(word_match) 전용 CSV — 1행 = 1문제(5쌍). id/level/category + 영어·한국어 5쌍.
export const WORD_MATCH_CSV_HEADERS = [
  "id",
  "level",
  "category",
  "english1",
  "korean1",
  "english2",
  "korean2",
  "english3",
  "korean3",
  "english4",
  "korean4",
  "english5",
  "korean5",
];

export const QUESTION_CSV_LANGUAGE_OPTIONS = [
  { value: "korean", label: "한국어" },
  { value: "english", label: "영어" },
];

export const QUESTION_CSV_DIFFICULTY_OPTIONS = [
  { value: "beginner", label: "초급자" },
  { value: "intermediate", label: "중급자" },
  { value: "advanced", label: "고급자" },
];

export function normalizeCsvGameType(value) {
  const normalized = String(value ?? "").normalize("NFKC").trim().toLowerCase();
  if (normalized === "general_typing") return "typing";
  if (normalized === "wrong_sentence_finder") return "wrong_sentence";
  return normalized;
}

export function normalizeCsvValue(value) {
  return String(value ?? "").normalize("NFKC").trim();
}

/**
 * RFC 4180에 가까운 CSV 파서.
 * 따옴표 안 쉼표, 줄바꿈, 이중 따옴표, UTF-8 BOM을 처리합니다.
 */
export function parseCsvText(text) {
  const input = String(text ?? "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    const next = input[index + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (inQuotes) {
    return { ok: false, headers: [], rows: [], errors: [{ row: 0, message: "닫히지 않은 따옴표가 있습니다." }] };
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }

  const nonEmptyRows = rows.filter((cells) => cells.some((cell) => normalizeCsvValue(cell) !== ""));
  if (nonEmptyRows.length === 0) {
    return { ok: false, headers: [], rows: [], errors: [{ row: 0, message: "CSV가 비어 있습니다." }] };
  }

  const headers = nonEmptyRows[0].map((header) => normalizeCsvValue(header));
  const dataRows = nonEmptyRows.slice(1).map((cells, index) => {
    const record = {};
    headers.forEach((header, headerIndex) => {
      record[header] = cells[headerIndex] ?? "";
    });
    return { ...record, __rowNumber: index + 2, __columnCount: cells.length };
  });

  return { ok: true, headers, rows: dataRows, errors: [] };
}

export function deriveMaterialCode(fileName, metadata) {
  const base = String(fileName ?? "")
    .replace(/\.csv$/i, "")
    .replace(/\(\d+\)$/g, "")
    .replace(/(?:_|-)(corrected|final|approved|reviewed|draft)(?:_|-|$)/gi, "_")
    .replace(/(?:_|-)v\d+(?:_|-|$)/gi, "_")
    .toLowerCase()
    .replace(/battlelingo/g, "malmoonclick")
    .replace(/general_typing/g, "typing")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");

  const prefix = `${metadata.gameType}_${metadata.language}_${metadata.difficulty}`;
  const compact = base || prefix;
  return compact.startsWith(prefix) ? compact.slice(0, 120) : `${prefix}_${compact}`.slice(0, 120);
}

export function validateQuestionCsv(parsed, metadata) {
  if (metadata?.gameType === "wrong_sentence") {
    const mappedRows = parsed.rows.map((row) => ({
      ...row,
      language_type: row.language_type || row.language,
      level: row.level || row.difficulty,
      game_type: normalizeCsvGameType(row.game_type),
      usage_type: row.usage_type || "practice",
      question: row.question || row.instruction,
      answer: row.answer,
      wrong1: row.wrong1 || row.option1,
      wrong2: row.wrong2 || row.option2,
      wrong3: row.wrong3 || row.option3,
      meaning: row.meaning || row.translation,
      pronunciation: row.pronunciation,
      topic: row.topic || "",
      is_active: row.is_active || "true",
    }));
    parsed = {
      ...parsed,
      // CSV 원본 헤더 개수를 유지해야 rawRows의 열 개수와 어긋나지 않습니다.
      // wrong_sentence 전용 열은 아래 unknownHeaders 허용 목록에서 별도로 처리합니다.
      headers: parsed.headers,
      rows: mappedRows,
    };
  }
  const errors = [];
  const warnings = [];
  const headerSet = new Set(parsed.headers);

  if (metadata?.gameType !== "wrong_sentence") {
    QUESTION_CSV_HEADERS.forEach((header) => {
      if (!headerSet.has(header)) errors.push({ row: 1, message: `필수 헤더 ${header}이 없습니다.` });
    });
  } else {
    const requiredWrongSentenceHeaders = [
      "language",
      "difficulty",
      "game_type",
      "question_mode",
      "instruction",
      "option1",
      "option2",
      "option3",
      "option4",
      "correct_option",
      "answer",
      "corrected_sentence",
      "translation",
      "pronunciation",
      "explanation",
      "topic",
    ];
    requiredWrongSentenceHeaders.forEach((header) => {
      if (!headerSet.has(header)) errors.push({ row: 1, message: `필수 헤더 ${header}이 없습니다.` });
    });
  }
  const wrongSentenceHeaders = new Set([
    "language",
    "difficulty",
    "question_mode",
    "instruction",
    "option1",
    "option2",
    "option3",
    "option4",
    "correct_option",
    "corrected_sentence",
    "translation",
    "explanation",
    "topic",
  ]);
  const unknownHeaders = parsed.headers.filter(
    (header) =>
      !QUESTION_CSV_HEADERS.includes(header) &&
      header !== "pronunciation_symbol" &&
      header !== "accepted_answers" &&
      !(metadata?.gameType === "wrong_sentence" && wrongSentenceHeaders.has(header))
  );
  if (unknownHeaders.length > 0) warnings.push(`알 수 없는 헤더: ${unknownHeaders.join(", ")}`);

  const seen = new Map();
  const validRows = [];

  parsed.rows.forEach((rawRow) => {
    const rowNumber = rawRow.__rowNumber;
    if (rawRow.__columnCount !== parsed.headers.length) {
      errors.push({ row: rowNumber, message: `열 개수가 헤더(${parsed.headers.length})와 다릅니다.` });
    }

    const gameType = normalizeCsvGameType(rawRow.game_type);
    const language = normalizeCsvValue(rawRow.language_type).toLowerCase();
    const difficulty = normalizeCsvValue(rawRow.level).toLowerCase();
    const question = normalizeCsvValue(rawRow.question);
    const answer = normalizeCsvValue(rawRow.answer);
    const meaning = normalizeCsvValue(rawRow.meaning);
    const pronunciation = normalizeCsvValue(rawRow.pronunciation);
    const pronunciationSymbol = normalizeCsvValue(rawRow.pronunciation_symbol);
    const isActive = normalizeCsvValue(rawRow.is_active).toLowerCase();

    if (gameType !== metadata.gameType) {
      errors.push({ row: rowNumber, message: `선택한 게임(${metadata.gameType})과 CSV game_type(${gameType || "빈 값"})이 다릅니다.` });
    }
    if (language !== metadata.language) {
      errors.push({ row: rowNumber, message: `선택한 언어(${metadata.language})와 CSV language_type(${language || "빈 값"})이 다릅니다.` });
    }
    if (difficulty !== metadata.difficulty) {
      errors.push({ row: rowNumber, message: `선택한 난이도(${metadata.difficulty})와 CSV level(${difficulty || "빈 값"})이 다릅니다.` });
    }
    const isSentenceOrder = metadata.gameType === "sentence_order";
    if (!question) errors.push({ row: rowNumber, message: "question이 비어 있습니다." });
    if (!answer) errors.push({ row: rowNumber, message: "answer가 비어 있습니다." });
    if (!meaning) {
      if (isSentenceOrder) {
        errors.push({ row: rowNumber, message: "meaning이 비어 있습니다." });
      } else {
        warnings.push(`${rowNumber}행: meaning이 비어 있습니다.`);
      }
    }
    if (!["true", "1", "yes", "y"].includes(isActive)) {
      errors.push({ row: rowNumber, message: "is_active가 true가 아닙니다." });
    }
    if (!pronunciation && !pronunciationSymbol) warnings.push(`${rowNumber}행: 발음 정보가 없습니다.`);

    // 게임별 question/answer 검증 분기
    if (isSentenceOrder) {
      // 문장 나열: question은 “/”로 나뉜 조각, answer는 완성 문장 (서버에서 최종 검증)
      const pieces = String(question).split("/").map((p) => p.trim()).filter((p) => p.length > 0);
      if (pieces.length < 2) {
        errors.push({ row: rowNumber, message: "슬래시로 나눈 조각이 2개 이상이어야 합니다." });
      }
      const duplicateKey = String(answer).replace(/\s+/g, "");
      if (duplicateKey) {
        if (seen.has(duplicateKey)) {
          errors.push({ row: rowNumber, message: `${seen.get(duplicateKey)}행과 중복 문제(answer)입니다.` });
        } else {
          seen.set(duplicateKey, rowNumber);
        }
      }
      // accepted_answers 선택 열: "||" 파싱 → answer와 동일·중복 제거 → 조각 검증
      const acceptedRaw = parseAcceptedAnswersCell(rawRow.accepted_answers);
      if (acceptedRaw.length > 0 && pieces.length >= 2 && answer) {
        const seenAccepted = new Set();
        const answerKey = normalizeForJudge(answer);
        for (const candidate of acceptedRaw) {
          const key = normalizeForJudge(candidate);
          if (!key || key === answerKey || seenAccepted.has(key)) continue;
          seenAccepted.add(key);
          if (!canBuildFromPieces(pieces, candidate)) {
            errors.push({ row: rowNumber, message: `인정 정답 "${candidate}"을(를) 문장 조각으로 만들 수 없습니다.` });
          }
        }
      }
    } else if (metadata.gameType === "fill_blank") {
      // 빈칸 채우기: question은 자극 문장, answer는 정답, wrong1~3은 오답 선택지
      if (question && answer && question === answer) {
        errors.push({ row: rowNumber, message: "question과 answer가 같으면 안 됩니다." });
      }
      const wrongs = [rawRow.wrong1, rawRow.wrong2, rawRow.wrong3].map(normalizeCsvValue).filter((v) => v.length > 0);
      if (wrongs.length < 3) {
        errors.push({ row: rowNumber, message: "wrong1·wrong2·wrong3 오답 선택지 3개가 모두 필요합니다." });
      }
      const answerKey = String(answer).replace(/\s+/g, "");
      for (const wrong of wrongs) {
        if (wrong.replace(/\s+/g, "") === answerKey) {
          errors.push({ row: rowNumber, message: "오답 선택지가 정답과 같습니다." });
        }
      }
      const wrongKeys = new Set();
      for (const wrong of wrongs) {
        const key = wrong.replace(/\s+/g, "");
        if (key && wrongKeys.has(key)) {
          errors.push({ row: rowNumber, message: "오답 선택지끼리 서로 같습니다." });
          break;
        }
        if (key) wrongKeys.add(key);
      }
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey) {
        if (seen.has(duplicateKey)) {
          errors.push({ row: rowNumber, message: `${seen.get(duplicateKey)}행과 중복 문제입니다.` });
        } else {
          seen.set(duplicateKey, rowNumber);
        }
      }
    } else if (metadata.gameType === "tikitaka") {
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
      const wrongs = [rawRow.wrong1, rawRow.wrong2, rawRow.wrong3].map(normalizeCsvValue).filter((v) => v.length > 0);
      if (wrongs.length < 3) {
        errors.push({ row: rowNumber, message: "wrong1·wrong2·wrong3 오답 선택지 3개가 모두 필요합니다." });
      }
      const answerKey = String(answer).replace(/\s+/g, "");
      for (const wrong of wrongs) {
        if (wrong.replace(/\s+/g, "") === answerKey) {
          errors.push({ row: rowNumber, message: "오답 선택지가 정답과 같습니다." });
        }
      }
      const wrongKeys = new Set();
      for (const wrong of wrongs) {
        const key = wrong.replace(/\s+/g, "");
        if (key && wrongKeys.has(key)) {
          errors.push({ row: rowNumber, message: "오답 선택지끼리 서로 같습니다." });
          break;
        }
        if (key) wrongKeys.add(key);
      }
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey) {
        if (seen.has(duplicateKey)) {
          errors.push({ row: rowNumber, message: `${seen.get(duplicateKey)}행과 중복 문제입니다.` });
        } else {
          seen.set(duplicateKey, rowNumber);
        }
      }
    } else if (metadata.gameType === "listening") {
      // 듣기: question은 음성으로 읽을 한국어 문장, answer는 정답 선택지, wrong1~3은 오답 선택지.
      // listening에서는 question(TTS 재생 문장)과 answer(정답 선택지)이 같아도 유효하다.
      const wrongs = [rawRow.wrong1, rawRow.wrong2, rawRow.wrong3].map(normalizeCsvValue).filter((v) => v.length > 0);
      if (wrongs.length < 3) {
        errors.push({ row: rowNumber, message: "wrong1·wrong2·wrong3 오답 선택지 3개가 모두 필요합니다." });
      }
      const answerKey = String(answer).replace(/\s+/g, "");
      for (const wrong of wrongs) {
        if (wrong.replace(/\s+/g, "") === answerKey) {
          errors.push({ row: rowNumber, message: "오답 선택지가 정답과 같습니다." });
        }
      }
      const wrongKeys = new Set();
      for (const wrong of wrongs) {
        const key = wrong.replace(/\s+/g, "");
        if (key && wrongKeys.has(key)) {
          errors.push({ row: rowNumber, message: "오답 선택지끼리 서로 같습니다." });
          break;
        }
        if (key) wrongKeys.add(key);
      }
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey) {
        if (seen.has(duplicateKey)) {
          errors.push({ row: rowNumber, message: `${seen.get(duplicateKey)}행과 중복 문제입니다.` });
        } else {
          seen.set(duplicateKey, rowNumber);
        }
      }
    } else if (metadata.gameType === "listening_dictation") {
      // 듣기 받아쓰기: question=음성 재생용 한국어 문장, answer=받아쓰기 정답.
      // wrong1~3은 사용하지 않으므로 빈칸을 허용한다. question과 answer가 같아도 유효하다(들은 문장을 그대로 입력).
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey) {
        if (seen.has(duplicateKey)) {
          errors.push({ row: rowNumber, message: `${seen.get(duplicateKey)}행과 중복 문제입니다.` });
        } else {
          seen.set(duplicateKey, rowNumber);
        }
      }
    } else if (metadata.gameType === "wrong_sentence") {
      const mode = normalizeCsvValue(rawRow.question_mode);
      const options = [rawRow.option1, rawRow.option2, rawRow.option3, rawRow.option4].map(normalizeCsvValue);
      const correctOption = Number(rawRow.correct_option);
      const correctedSentence = normalizeCsvValue(rawRow.corrected_sentence);
      const translation = normalizeCsvValue(rawRow.translation);
      const explanation = normalizeCsvValue(rawRow.explanation);
      if (!["find_correct", "find_wrong"].includes(mode)) errors.push({ row: rowNumber, message: "question_mode는 find_correct 또는 find_wrong이어야 합니다." });
      if (options.some((v) => !v) || new Set(options).size !== 4) errors.push({ row: rowNumber, message: "option1~option4는 서로 다른 문장 4개여야 합니다." });
      if (![1,2,3,4].includes(correctOption)) errors.push({ row: rowNumber, message: "correct_option은 1~4여야 합니다." });
      if (correctOption && options[correctOption - 1] !== answer) errors.push({ row: rowNumber, message: "correct_option 위치의 문장과 answer가 다릅니다." });
      if (!correctedSentence) errors.push({ row: rowNumber, message: "corrected_sentence가 필요합니다." });
      if (!translation) errors.push({ row: rowNumber, message: "translation이 필요합니다." });
      if (!explanation) errors.push({ row: rowNumber, message: "explanation이 필요합니다." });
      const duplicateKey = correctedSentence.replace(/\s+/g, "");
      if (duplicateKey) {
        if (seen.has(duplicateKey)) errors.push({ row: rowNumber, message: `${seen.get(duplicateKey)}행과 중복 문장입니다.` });
        else seen.set(duplicateKey, rowNumber);
      }
    } else if (metadata.gameType === "word_rush") {
      // 단어 폭주: question=테마명, answer=인정 단어. wrong1~3 미사용. meaning=영어 뜻(선택), hint=초성(선택).
      if (question && answer && question === answer) {
        errors.push({ row: rowNumber, message: "question(테마)과 answer(단어)가 같으면 안 됩니다." });
      }
      const duplicateKey = String(answer).replace(/\s+/g, "");
      if (duplicateKey) {
        if (seen.has(duplicateKey)) {
          errors.push({ row: rowNumber, message: `${seen.get(duplicateKey)}행과 중복 단어(answer)입니다.` });
        } else {
          seen.set(duplicateKey, rowNumber);
        }
      }
    } else {
      if (question && answer && question !== answer) {
        errors.push({ row: rowNumber, message: "타이핑 문제의 question과 answer가 다릅니다." });
      }
      const duplicateKey = question.replace(/\s+/g, "");
      if (duplicateKey) {
        if (seen.has(duplicateKey)) {
          errors.push({ row: rowNumber, message: `${seen.get(duplicateKey)}행과 중복 문제입니다.` });
        } else {
          seen.set(duplicateKey, rowNumber);
        }
      }
    }

    // ── 저장 전 2중 검수(공통) ─────────────────────────────────────
    // 교사가 올린 문항을 저장하기 전에 언어 혼용·한글 활용 오타·보기 품기를 한 번 더 본다.
    // (배포 전 차단기 qa-gate 와 같은 규칙 — 새 문항이 들어와도 같은 기준으로 걸러진다)
    {
      const optionCols = ["option1", "option2", "option3", "option4"]
        .map((k) => normalizeCsvValue(rawRow[k]))
        .filter(Boolean);
      const wrongCols = ["wrong1", "wrong2", "wrong3"]
        .map((k) => normalizeCsvValue(rawRow[k]))
        .filter(Boolean);
      const choiceOptions = optionCols.length ? optionCols : (wrongCols.length ? [answer, ...wrongCols] : []);
      const quality = checkQuestionQuality({
        question,
        answer,
        options: choiceOptions,
        language,
        gameType: metadata.gameType,
      });
      // 보기 4지선다·빈칸 게임에서만 보기 검사를 errors 로 올린다(타이핑·받아쓰기는 정답만 본다).
      const onlyAnswerChecks = ["typing", "listening_dictation", "word_rush"].includes(metadata.gameType);
      const answersOnly = quality.errors.filter((m) => /정답|언어|영어|한글/.test(m));
      (onlyAnswerChecks ? answersOnly : quality.errors).forEach((message) => {
        errors.push({ row: rowNumber, message: `[자동검수] ${message}` });
      });
      quality.warnings.slice(0, 3).forEach((message) => warnings.push(`${rowNumber}행: [자동검수] ${message}`));
    }

    validRows.push({
      ...rawRow,
      language_type: language,
      level: difficulty,
      game_type: gameType,
      usage_type: "practice",
      question,
      answer,
      meaning,
      pronunciation,
      pronunciation_symbol: pronunciationSymbol,
      is_active: "true",
    });
  });

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    rows: validRows,
    stats: {
      totalRows: parsed.rows.length,
      validRows: errors.length === 0 ? parsed.rows.length : 0,
      errorCount: errors.length,
      warningCount: warnings.length,
      meaningCount: validRows.filter((row) => row.meaning).length,
      pronunciationCount: validRows.filter((row) => row.pronunciation || row.pronunciation_symbol).length,
    },
  };
}

/**
 * 파일 단위 검증 프로파일.
 * 향후 혼합 다중 업로드 확장 시 각 파일의 자체 분류값·검증 상태를 독립적으로 보관합니다.
 * 현재는 선택한 metadata와 CSV 내부 값이 다르면 해당 파일만 오류 처리합니다.
 */
function buildFileProfile(fileName, parsed, validation, metadata) {
  const firstRow = parsed?.rows?.[0] || {};
  return {
    file_name: fileName,
    game_type: normalizeCsvGameType(firstRow.game_type) || metadata?.gameType || "",
    language_type: normalizeCsvValue(firstRow.language_type).toLowerCase() || metadata?.language || "",
    level: normalizeCsvValue(firstRow.level).toLowerCase() || metadata?.difficulty || "",
    row_count: parsed?.rows?.length || 0,
    validation_status: validation?.ok ? "valid" : "invalid",
    error_count: validation?.errors?.length || 0,
    warning_count: validation?.warnings?.length || 0,
  };
}

/**
 * 문장 변신 전용 CSV 검증 (관리자 업로드 화면용 클라이언트 조기 검증).
 * 서버(importQuestionMaterial)의 validateSentenceTransformRows와 동일한 규칙을 적용한다.
 * - 필수 8열 존재 + 값 비어 있지 않음
 * - duplicate id
 * - duplicate normalized full set
 * - 정규화 후 5개 형태 중 동일 값 → 5지선다 생성 불가 ERROR
 */
export function validateSentenceTransformCsv(parsed, metadata) {
  const errors = [];
  const warnings = [];
  const headerSet = new Set(parsed.headers);
  SENTENCE_TRANSFORM_CSV_HEADERS.forEach((header) => {
    if (!headerSet.has(header)) errors.push({ row: 1, message: `필수 헤더 ${header}이 없습니다.` });
  });
  const unknownHeaders = parsed.headers.filter(
    (header) => !SENTENCE_TRANSFORM_CSV_HEADERS.includes(header)
  );
  if (unknownHeaders.length > 0) warnings.push(`알 수 없는 헤더: ${unknownHeaders.join(", ")}`);

  const seenIds = new Map();
  const seenSets = new Map();
  const validRows = [];

  parsed.rows.forEach((rawRow) => {
    const rowNumber = rawRow.__rowNumber;
    if (rawRow.__columnCount !== parsed.headers.length) {
      errors.push({ row: rowNumber, message: `열 개수가 헤더(${parsed.headers.length})와 다릅니다.` });
    }
    const setId = normalizeCsvValue(rawRow.id);
    const level = normalizeCsvValue(rawRow.level).toLowerCase();
    const base = normalizeCsvValue(rawRow.base);
    const forms = {};
    SENTENCE_TRANSFORM_FORM_KEYS.forEach((key) => {
      forms[key] = normalizeCsvValue(rawRow[key]);
    });

    if (!setId) errors.push({ row: rowNumber, message: "id가 비어 있습니다." });
    if (!base) errors.push({ row: rowNumber, message: "base가 비어 있습니다." });
    SENTENCE_TRANSFORM_FORM_KEYS.forEach((key) => {
      if (!forms[key]) errors.push({ row: rowNumber, message: `${key}이(가) 비어 있습니다.` });
    });
    if (level !== metadata.difficulty) {
      errors.push({ row: rowNumber, message: `선택한 난이도(${metadata.difficulty})와 CSV level(${level || "빈 값"})이 다릅니다.` });
    }

    if (setId) {
      if (seenIds.has(setId)) errors.push({ row: rowNumber, message: `${seenIds.get(setId)}행과 중복 id입니다.` });
      else seenIds.set(setId, rowNumber);
    }

    const normalizedForms = {};
    SENTENCE_TRANSFORM_FORM_KEYS.forEach((key) => {
      normalizedForms[key] = normalizeSentenceTransform(forms[key]);
    });
    for (let i = 0; i < SENTENCE_TRANSFORM_FORM_KEYS.length; i += 1) {
      for (let j = i + 1; j < SENTENCE_TRANSFORM_FORM_KEYS.length; j += 1) {
        const a = SENTENCE_TRANSFORM_FORM_KEYS[i];
        const b = SENTENCE_TRANSFORM_FORM_KEYS[j];
        if (normalizedForms[a] && normalizedForms[a] === normalizedForms[b]) {
          errors.push({ row: rowNumber, message: `${a} == ${b} after normalization (5지선다 생성 불가)` });
        }
      }
    }

    const setKey = [base, ...SENTENCE_TRANSFORM_FORM_KEYS.map((k) => forms[k])]
      .map((v) => normalizeSentenceTransform(v))
      .join("|");
    if (setKey.replace(/\|/g, "") !== "") {
      if (seenSets.has(setKey)) errors.push({ row: rowNumber, message: `${seenSets.get(setKey)}행과 중복 문장 세트입니다.` });
      else seenSets.set(setKey, rowNumber);
    }

    validRows.push({ ...rawRow, id: setId, level, base, ...forms });
  });

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    rows: validRows,
    stats: {
      totalRows: parsed.rows.length,
      validRows: errors.length === 0 ? parsed.rows.length : 0,
      errorCount: errors.length,
      warningCount: warnings.length,
      meaningCount: 0,
      pronunciationCount: 0,
    },
  };
}

export function createSentenceTransformCsvTemplate() {
  const sample = [
    "1",
    "beginner",
    "학교에 가다",
    "학교에 가요",
    "학교에 갔어요",
    "학교에 갈 거예요",
    "학교에 안 갈 거예요",
    "학교에 못 갈 거예요",
  ];
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFF${SENTENCE_TRANSFORM_CSV_HEADERS.map(escape).join(",")}\n${sample.map(escape).join(",")}\n`;
}

/**
 * 단어 매칭(word_match) 전용 CSV 검증 (관리자 업로드 화면용 클라이언트 조기 검증).
 * 서버(importQuestionMaterial)의 validateWordMatchRows와 동일한 규칙을 적용한다.
 * - 필수 13열 존재 + 값 비어 있지 않음 (1행 = 5쌍)
 * - duplicate id / duplicate 영어 / duplicate 한국어(행 내 정규화 비교)
 * - 행 간 중복 세트(정규화 영어 5개 조합)
 */
export function validateWordMatchCsv(parsed, metadata) {
  const errors = [];
  const warnings = [];
  const headerSet = new Set(parsed.headers);
  WORD_MATCH_CSV_HEADERS.forEach((header) => {
    if (!headerSet.has(header)) errors.push({ row: 1, message: `필수 헤더 ${header}이 없습니다.` });
  });
  const unknownHeaders = parsed.headers.filter(
    (header) => !WORD_MATCH_CSV_HEADERS.includes(header)
  );
  if (unknownHeaders.length > 0) warnings.push(`알 수 없는 헤더: ${unknownHeaders.join(", ")}`);

  const pairFields = [];
  for (let i = 1; i <= 5; i += 1) pairFields.push(`english${i}`, `korean${i}`);

  const seenIds = new Map();
  const seenSets = new Map();
  const validRows = [];

  parsed.rows.forEach((rawRow) => {
    const rowNumber = rawRow.__rowNumber;
    if (rawRow.__columnCount !== parsed.headers.length) {
      errors.push({ row: rowNumber, message: `열 개수가 헤더(${parsed.headers.length})와 다릅니다.` });
    }
    const setId = normalizeCsvValue(rawRow.id);
    const level = normalizeCsvValue(rawRow.level).toLowerCase();
    const category = normalizeCsvValue(rawRow.category);
    const values = {};
    pairFields.forEach((field) => {
      values[field] = normalizeCsvValue(rawRow[field]);
    });

    if (!setId) errors.push({ row: rowNumber, message: "id가 비어 있습니다." });
    if (!category) errors.push({ row: rowNumber, message: "category가 비어 있습니다." });
    pairFields.forEach((field) => {
      if (!values[field]) errors.push({ row: rowNumber, message: `${field}이(가) 비어 있습니다.` });
    });
    if (level !== metadata.difficulty) {
      errors.push({ row: rowNumber, message: `선택한 난이도(${metadata.difficulty})와 CSV level(${level || "빈 값"})이 다릅니다.` });
    }

    if (setId) {
      if (seenIds.has(setId)) errors.push({ row: rowNumber, message: `${seenIds.get(setId)}행과 중복 id입니다.` });
      else seenIds.set(setId, rowNumber);
    }

    // 행 내 영어·한국어 중복 검사 (정규화 비교)
    const englishKeys = new Set();
    const koreanKeys = new Set();
    for (let i = 1; i <= 5; i += 1) {
      const enKey = values[`english${i}`].replace(/\s+/g, " ").trim().toLowerCase();
      const koKey = values[`korean${i}`].replace(/\s+/g, " ").trim();
      if (enKey && englishKeys.has(enKey)) errors.push({ row: rowNumber, message: `english${i}이(가) 같은 행 내 다른 영어와 중복됩니다.` });
      if (enKey) englishKeys.add(enKey);
      if (koKey && koreanKeys.has(koKey)) errors.push({ row: rowNumber, message: `korean${i}이(가) 같은 행 내 다른 한국어와 중복됩니다.` });
      if (koKey) koreanKeys.add(koKey);
    }

    const setKey = [...englishKeys].sort().join("|");
    if (setKey !== "") {
      if (seenSets.has(setKey)) errors.push({ row: rowNumber, message: `${seenSets.get(setKey)}행과 중복 매칭 세트입니다.` });
      else seenSets.set(setKey, rowNumber);
    }

    validRows.push({ ...rawRow, id: setId, level, category, ...values });
  });

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    rows: validRows,
    stats: {
      totalRows: parsed.rows.length,
      validRows: errors.length === 0 ? parsed.rows.length : 0,
      errorCount: errors.length,
      warningCount: warnings.length,
      meaningCount: 0,
      pronunciationCount: 0,
    },
  };
}

export function createWordMatchCsvTemplate() {
  const sample = [
    "1",
    "beginner",
    "일상 동작",
    "wake up",
    "일어나다",
    "brush teeth",
    "이를 닦다",
    "eat breakfast",
    "아침을 먹다",
    "go to work",
    "출근하다",
    "go to bed",
    "잠자리에 들다",
  ];
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFF${WORD_MATCH_CSV_HEADERS.map(escape).join(",")}\n${sample.map(escape).join(",")}\n`;
}

export async function inspectQuestionCsvFile(file, metadata) {
  const text = await file.text();
  const parsed = parseCsvText(text);
  if (!parsed.ok) {
    const parseProfile = {
      file_name: file.name,
      game_type: metadata?.gameType || "",
      language_type: metadata?.language || "",
      level: metadata?.difficulty || "",
      row_count: 0,
      validation_status: "parse_error",
      error_count: parsed.errors.length,
      warning_count: 0,
    };
    return {
      file,
      fileName: file.name,
      materialCode: deriveMaterialCode(file.name, metadata),
      ok: false,
      errors: parsed.errors,
      warnings: [],
      rows: [],
      stats: { totalRows: 0, validRows: 0, errorCount: parsed.errors.length, warningCount: 0, meaningCount: 0, pronunciationCount: 0 },
      fileProfile: parseProfile,
    };
  }
  // 문장 변신(sentence_transform): 전용 CSV 스키마(id/level/base/5형태) 검증 분기.
  // 기존 17-column 검증 경로를 전혀 타지 않는다.
  if (metadata?.gameType === "sentence_transform") {
    const validation = validateSentenceTransformCsv(parsed, metadata);
    return {
      file,
      fileName: file.name,
      materialCode: deriveMaterialCode(file.name, metadata),
      headers: parsed.headers,
      ...validation,
      fileProfile: buildFileProfile(file.name, parsed, validation, metadata),
    };
  }

  // 낱말 퍼즐(word_puzzle): 전용 CSV 스키마(puzzle_id 10행 = 퍼즐판 1개) 검증 분기.
  // 난이도는 beginner/intermediate/advanced 3단계만 선택 가능하다.
  if (metadata?.gameType === "word_puzzle") {
    const validation = validateWordPuzzleCsv(parsed, metadata);
    return {
      file,
      fileName: file.name,
      materialCode: deriveMaterialCode(file.name, metadata),
      headers: parsed.headers,
      ...validation,
      fileProfile: buildFileProfile(file.name, parsed, validation, metadata),
    };
  }

  // 단어 매칭(word_match): 전용 CSV 스키마(id/level/category/5쌍) 검증 분기.
  if (metadata?.gameType === "word_match") {
    const validation = validateWordMatchCsv(parsed, metadata);
    return {
      file,
      fileName: file.name,
      materialCode: deriveMaterialCode(file.name, metadata),
      headers: parsed.headers,
      ...validation,
      fileProfile: buildFileProfile(file.name, parsed, validation, metadata),
    };
  }

  // listening_dictation 다중 파일 혼합 업로드: 각 파일의 첫 데이터 행에서
  // game_type/language_type/level을 추출해 파일 전용 metadata로 검증한다.
  // global metadata.difficulty를 그대로 쓰면 beginner/intermediate/advanced 파일을
  // 동시에 올릴 때 2개 파일이 FAIL하므로 dictation에서는 file-specific metadata 사용.
  // validateQuestionCsv가 매 행의 game_type/language_type/level을 fileMetadata와 비교하므로
  // 한 파일 내 분류값이 다른 행이 있으면 해당 파일만 FAIL한다.
  let fileMetadata = metadata;
  if (metadata?.gameType === "listening_dictation") {
    const firstRow = parsed.rows?.[0] || {};
    fileMetadata = {
      gameType: normalizeCsvGameType(firstRow.game_type) || metadata.gameType,
      language: normalizeCsvValue(firstRow.language_type).toLowerCase() || metadata.language,
      difficulty: normalizeCsvValue(firstRow.level).toLowerCase() || metadata.difficulty,
    };
  }

  const validation = validateQuestionCsv(parsed, fileMetadata);
  return {
    file,
    fileName: file.name,
    materialCode: deriveMaterialCode(file.name, fileMetadata),
    headers: parsed.headers,
    ...validation,
    fileProfile: buildFileProfile(file.name, parsed, validation, fileMetadata),
  };
}

export function createQuestionCsvTemplate() {
  const sample = [
    "korean",
    "beginner",
    "general_typing",
    "practice",
    "물",
    "물",
    "",
    "",
    "",
    "water",
    "mul",
    "",
    "",
    "",
    "",
    "",
    "true",
  ];
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return `\uFEFF${QUESTION_CSV_HEADERS.map(escape).join(",")}\n${sample.map(escape).join(",")}\n`;
}