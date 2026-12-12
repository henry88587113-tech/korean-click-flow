/**
 * 동사 타이핑(verb_typing) 전용 CSV Dry Run 유틸리티.
 *
 * - 일반 QuestionCsvUploadPanel의 헤더와 완전히 다른 verb_typing CSV 헤더를 처리.
 * - 파일 파싕 → 행 검증 → (beginner 고정 / intermediate_advanced 난이도 선택) →
 *   material_code·content_hash 기준 중복 검사 → 예상 QuestionBank/QuestionSet/Batch 수 산출.
 * - 본 모듈은 Dry Run(읽기 전용 분석)만 수행하며 Entity 쓰기/Import를 수행하지 않는다.
 * - content_hash는 Dry Run용 미리보기 해시(동기)이며, 실제 저장용 SHA-256은 Import 시 서버에서 계산한다.
 */

export const VERB_TYPING_CSV_HEADERS = [
  "id",
  "game_type",
  "language",
  "level_group",
  "difficulty",
  "tense",
  "prompt",
  "prompt_translation",
  "answer",
  "answer_translation",
  "verb_base",
  "accepted_answers",
  "is_active",
  "set_no",
];

// level_group(구형: beginner/intermediate_advanced) 또는 difficulty(신규: beginner/intermediate/advanced)
// 중 하나 이상 필수. 신규 교재는 difficulty 컬럼을 사용하며 intermediate/advanced를 분리 저장한다.
const REQUIRED_HEADERS = [
  "game_type",
  "language",
  "tense",
  "prompt",
  "prompt_translation",
  "answer",
  "verb_base",
  "set_no",
];

const VALID_LANGUAGES = ["korean", "english"];
const VALID_LEVEL_GROUPS = ["beginner", "intermediate_advanced"];
const VALID_DIFFICULTIES = ["beginner", "intermediate", "advanced"];
const VALID_TENSES = ["base", "present", "past", "future"];

/** RFC 4180 호환 CSV 파서 (따옴표, 쉼표, 줄바꿈, BOM, CRLF 처리) */
export function parseVerbTypingCsv(text) {
  const t = String(text).replace(/^\uFEFF/, "");
  const rows = [];
  let cur = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  while (i < t.length) {
    const ch = t[i];
    if (inQuotes) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === ",") {
      cur.push(field);
      field = "";
      i++;
      continue;
    }
    if (ch === "\r") {
      i++;
      continue;
    }
    if (ch === "\n") {
      cur.push(field);
      rows.push(cur);
      cur = [];
      field = "";
      i++;
      continue;
    }
    field += ch;
    i++;
  }
  if (field.length > 0 || cur.length > 0) {
    cur.push(field);
    rows.push(cur);
  }
  if (rows.length === 0) {
    return { headers: [], rows: [], parseErrors: [{ row: 0, message: "빈 파일입니다." }] };
  }
  const headers = rows[0].map((h) => String(h).trim());
  const dataRows = rows.slice(1).filter((r) => r.some((c) => String(c).trim() !== ""));
  const objRows = dataRows.map((r, idx) => {
    const o = {};
    headers.forEach((h, j) => {
      o[h] = (r[j] ?? "").trim();
    });
    o._rowIndex = idx + 2;
    return o;
  });
  return { headers, rows: objRows, parseErrors: [] };
}

/** 단일 행 검증 */
export function validateVerbTypingRow(row) {
  const errors = [];
  const gt = (row.game_type || "").trim().toLowerCase();
  if (gt && gt !== "verb_typing") errors.push(`game_type이 verb_typing이 아닙니다(${gt})`);
  const lang = (row.language || "").trim().toLowerCase();
  if (!lang) errors.push("language 누락");
  else if (!VALID_LANGUAGES.includes(lang)) errors.push(`잘못된 language(${lang})`);
  // 난이도: difficulty(신규 beginner/intermediate/advanced) 또는 level_group(구형 beginner/intermediate_advanced) 중 하나 필수
  const lg = (row.level_group || "").trim().toLowerCase();
  const diff = (row.difficulty || "").trim().toLowerCase();
  if (diff) {
    if (!VALID_DIFFICULTIES.includes(diff)) errors.push(`잘못된 difficulty(${diff})`);
  } else if (lg) {
    if (!VALID_LEVEL_GROUPS.includes(lg)) errors.push(`잘못된 level_group(${lg})`);
  } else {
    errors.push("level_group 또는 difficulty 누락");
  }
  const tense = (row.tense || "").trim().toLowerCase();
  if (!tense) errors.push("tense 누락");
  else if (!VALID_TENSES.includes(tense)) errors.push(`잘못된 tense(${tense})`);
  if (!(row.prompt || "").trim()) errors.push("prompt 누락");
  if (!(row.prompt_translation || "").trim()) errors.push("prompt_translation 누락");
  if (!(row.answer || "").trim()) errors.push("answer 누락");
  if (!(row.verb_base || "").trim()) errors.push("verb_base 누락");
  const setNo = Number((row.set_no || "").trim());
  if (row.set_no === "" || !Number.isInteger(setNo) || setNo < 1)
    errors.push("set_no 누락/잘못됨");
  return { valid: errors.length === 0, errors };
}

/** 동기 Dry Run용 미리보기 해시(64비트 hex). 실제 저장 SHA-256은 Import 시 서버 계산. */
function previewHash(str) {
  const djb2 = (s, seed) => {
    let h = seed >>> 0;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) + s.charCodeAt(i)) >>> 0;
    return h.toString(16).padStart(8, "0");
  };
  return djb2(str, 5381) + djb2(str, 2654435761);
}

/**
 * 단일 파일 분석.
 * @param {{fileName:string, csvText:string, difficultySelections?:{intermediate?:boolean, advanced?:boolean}}} input
 */
export function analyzeFile({ fileName, csvText, difficultySelections }) {
  const parsed = parseVerbTypingCsv(csvText);
  const hasLevelGroup = parsed.headers.includes("level_group");
  const hasDifficulty = parsed.headers.includes("difficulty");
  const missingHeaders = REQUIRED_HEADERS.filter((h) => !parsed.headers.includes(h));
  if (!hasLevelGroup && !hasDifficulty) {
    missingHeaders.push("level_group 또는 difficulty");
  }

  if (parsed.parseErrors.length) {
    return {
      fileName,
      ok: false,
      parseErrors: parsed.parseErrors,
      missingHeaders,
      rows: [],
      validRows: [],
      errorRows: [],
      entries: [],
    };
  }
  if (missingHeaders.length) {
    return {
      fileName,
      ok: false,
      parseErrors: [],
      missingHeaders,
      rows: parsed.rows,
      validRows: [],
      errorRows: parsed.rows.map((r) => ({
        row: r._rowIndex,
        errors: [`필수 헤더 누락: ${missingHeaders.join(", ")}`],
      })),
      entries: [],
    };
  }

  const validRows = [];
  const errorRows = [];
  for (const r of parsed.rows) {
    const v = validateVerbTypingRow(r);
    if (v.valid) validRows.push(r);
    else errorRows.push({ row: r._rowIndex, errors: v.errors });
  }
  if (validRows.length === 0) {
    return {
      fileName,
      ok: false,
      parseErrors: [],
      missingHeaders: [],
      rows: parsed.rows,
      validRows: [],
      errorRows,
      entries: [],
    };
  }

  const first = validRows[0];
  const language = first.language.trim().toLowerCase();
  const tense = first.tense.trim().toLowerCase();
  const level_group = hasLevelGroup ? first.level_group.trim().toLowerCase() : "";
  const difficulty = hasDifficulty ? first.difficulty.trim().toLowerCase() : "";

  // 파일 내 난이도/언어/시제 일관성 검사
  const inconsistent = validRows.some((r) => {
    if (r.language.trim().toLowerCase() !== language) return true;
    if (r.tense.trim().toLowerCase() !== tense) return true;
    if (hasDifficulty && r.difficulty.trim().toLowerCase() !== difficulty) return true;
    if (hasLevelGroup && r.level_group.trim().toLowerCase() !== level_group) return true;
    return false;
  });
  if (inconsistent) {
    errorRows.unshift({
      row: 0,
      errors: ["파일 내 language/difficulty/level_group/tense가 일관되지 않습니다."],
    });
  }

  let difficulties = [];
  if (hasDifficulty && difficulty) {
    // 신규 스키마: difficulty 컬럼 기반 단일 난이도 (intermediate/advanced 분리 저장)
    if (!VALID_DIFFICULTIES.includes(difficulty)) {
      errorRows.unshift({ row: 0, errors: [`잘못된 difficulty(${difficulty})`] });
    } else {
      difficulties = [difficulty];
    }
  } else if (level_group === "beginner") {
    difficulties = ["beginner"];
  } else if (level_group === "intermediate_advanced") {
    const sel = difficultySelections || {};
    if (sel.intermediate) difficulties.push("intermediate");
    if (sel.advanced) difficulties.push("advanced");
    if (difficulties.length === 0) {
      return {
        fileName,
        ok: false,
        parseErrors: [],
        missingHeaders,
        rows: parsed.rows,
        validRows,
        errorRows: [
          ...errorRows,
          { row: 0, errors: ["intermediate 또는 advanced를 반드시 선택하세요."] },
        ],
        entries: [],
      };
    }
  }

  if (difficulties.length === 0) {
    return {
      fileName,
      ok: false,
      parseErrors: [],
      missingHeaders,
      rows: parsed.rows,
      validRows,
      errorRows:
        errorRows.length > 0
          ? errorRows
          : [{ row: 0, errors: ["난이도(difficulty/level_group)를 확인할 수 없습니다."] }],
      entries: [],
    };
  }

  const setNoSet = new Set(validRows.map((r) => Number(r.set_no)));
  const canonical = csvText.replace(/^\uFEFF/, "").trim();
  const content_hash = previewHash(canonical);

  const entries = difficulties.map((diff) => ({
    fileName,
    language,
    difficulty: diff,
    tense,
    level_group,
    material_code: `verb_typing_${language}_${diff}_${tense}`,
    content_hash,
    questionBankCount: validRows.length,
    questionSetCount: setNoSet.size,
  }));

  return {
    fileName,
    ok: true,
    parseErrors: [],
    missingHeaders,
    rows: parsed.rows,
    validRows,
    errorRows,
    language,
    level_group,
    difficulty,
    tense,
    entries,
  };
}

/**
 * 업로드 전체 Dry Run.
 * @param {{fileName:string, csvText:string, difficultySelections?:any}[]} fileInputs
 * @param {{material_code:string, file_checksum?:string}[]} existingBatches
 */
export function dryRunVerbTypingUpload(fileInputs, existingBatches = []) {
  const analyses = fileInputs.map((inp) => analyzeFile(inp));
  const allEntries = [];
  for (const a of analyses) if (a.ok) allEntries.push(...a.entries);

  // 업로드 내 중복: (material_code, content_hash)가 2회 이상
  const seen = new Map();
  for (const e of allEntries) {
    const k = e.material_code + "|" + e.content_hash;
    seen.set(k, (seen.get(k) || 0) + 1);
  }
  const duplicateEntries = allEntries.filter(
    (e) => (seen.get(e.material_code + "|" + e.content_hash) || 0) > 1
  );

  // 기존 배치 충돌: 동일 material_code가 이미 존재
  const existingCodes = new Set(
    (existingBatches || []).map((b) => b.material_code).filter(Boolean)
  );
  const existingConflicts = allEntries.filter((e) => existingCodes.has(e.material_code));

  return {
    analyses,
    totalFiles: analyses.length,
    totalRows: analyses.reduce((s, a) => s + a.rows.length, 0),
    validRows: analyses.reduce((s, a) => s + a.validRows.length, 0),
    errorRows: analyses.reduce((s, a) => s + a.errorRows.length, 0),
    expectedQuestionBank: allEntries.reduce((s, e) => s + e.questionBankCount, 0),
    expectedQuestionSet: allEntries.reduce((s, e) => s + e.questionSetCount, 0),
    expectedBatch: allEntries.length,
    duplicates: duplicateEntries.length,
    existingConflicts: existingConflicts.length,
    duplicateEntries,
    existingConflictsList: existingConflicts,
  };
}