/**
 * 낱말 퍼즐(word_puzzle) 전용 CSV 검증·템플릿 (관리자 업로드 화면용 클라이언트 조기 검증).
 * base44/shared/wordPuzzleUtils.ts의 validateWordPuzzleGroups·validateWordPuzzleLayout과
 * 동일한 규칙을 적용한다. 1행 = 1단어, 동일 puzzle_id 10행 = 퍼즐판 1개.
 * - 난이도는 beginner / intermediate / advanced 3단계만 허용한다.
 *   (intermediate_advanced는 backward compatibility 전용이므로 업로드 UI에서 선택 불가)
 */
export const WORD_PUZZLE_CSV_HEADERS = [
  "puzzle_id",
  "level",
  "category",
  "grid_rows",
  "grid_cols",
  "word_no",
  "direction",
  "start_row",
  "start_col",
  "clue",
  "answer",
  "tile_pool",
  "image_url",
];

export const WORD_PUZZLE_UPLOAD_LEVELS = ["beginner", "intermediate", "advanced"];

const WORDS_PER_PUZZLE = 10;

function normalizeWordAnswer(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, "");
}

function parseTilePool(value) {
  return String(value ?? "")
    .split("|")
    .map((s) => String(s).normalize("NFKC").trim())
    .filter((s) => s.length > 0);
}

function tilePoolCoversAnswer(tilePool, answer) {
  const need = new Map();
  for (const ch of answer) need.set(ch, (need.get(ch) || 0) + 1);
  const have = new Map();
  for (const tile of tilePool) {
    for (const ch of tile) have.set(ch, (have.get(ch) || 0) + 1);
  }
  for (const [ch, count] of need) {
    if ((have.get(ch) || 0) < count) return false;
  }
  return true;
}

/**
 * 퍼즐판 레이아웃 검증 — backend validateWordPuzzleLayout 클라이언트 사본.
 * - word_no 1~10 unique, direction across/down, grid 내부 좌표
 * - 동일 방향 겹침(완전/부분) reject, 교차 cell 글자 충돌 reject, 정답 중복 reject
 */
function validateWordPuzzleLayout(words, gridRows, gridCols) {
  if (!Array.isArray(words) || words.length !== WORDS_PER_PUZZLE) {
    return { ok: false, error: `퍼즐판은 정확히 ${WORDS_PER_PUZZLE}개 단어가 필요합니다.` };
  }
  const wordNos = new Set();
  for (const w of words) {
    const no = Number(w.word_no);
    if (!Number.isInteger(no) || no < 1 || no > WORDS_PER_PUZZLE) {
      return { ok: false, error: `word_no는 1~${WORDS_PER_PUZZLE}이어야 합니다.` };
    }
    if (wordNos.has(no)) return { ok: false, error: `word_no ${no}이(가) 중복됩니다.` };
    wordNos.add(no);
  }

  const answerKeys = new Set();
  for (const w of words) {
    const answer = normalizeWordAnswer(w.answer);
    if (!answer) return { ok: false, error: `word_no ${w.word_no}의 answer가 비어 있습니다.` };
    if (/[A-Za-z0-9]/u.test(answer)) {
      return { ok: false, error: `word_no ${w.word_no}의 answer는 한글 단어여야 합니다.` };
    }
    if (answerKeys.has(answer)) {
      return { ok: false, error: `정답 "${answer}"이(가) 같은 퍼즐 안에 중복됩니다.` };
    }
    answerKeys.add(answer);
  }

  const cellOwners = new Map();
  for (const w of words) {
    const direction = String(w.direction || "").toLowerCase();
    if (direction !== "across" && direction !== "down") {
      return { ok: false, error: `word_no ${w.word_no}의 direction은 across 또는 down이어야 합니다.` };
    }
    const startRow = Number(w.start_row);
    const startCol = Number(w.start_col);
    if (!Number.isInteger(startRow) || !Number.isInteger(startCol) || startRow < 0 || startCol < 0) {
      return { ok: false, error: `word_no ${w.word_no}의 시작 좌표가 잘못되었습니다.` };
    }
    if (startRow >= gridRows || startCol >= gridCols) {
      return { ok: false, error: `word_no ${w.word_no}의 시작 좌표가 grid 밖입니다.` };
    }
    const answer = normalizeWordAnswer(w.answer);
    for (let i = 0; i < answer.length; i++) {
      const row = direction === "down" ? startRow + i : startRow;
      const col = direction === "across" ? startCol + i : startCol;
      if (row >= gridRows || col >= gridCols) {
        return { ok: false, error: `word_no ${w.word_no} 단어가 grid 밖으로 나갑니다.` };
      }
      const key = `${row},${col}`;
      const owners = cellOwners.get(key) || [];
      owners.push({ wordNo: Number(w.word_no), direction, letter: answer[i] });
      cellOwners.set(key, owners);
    }
  }

  for (const [key, owners] of cellOwners) {
    if (owners.length < 2) continue;
    const directions = new Set(owners.map((o) => o.direction));
    if (directions.size < 2) {
      return { ok: false, error: `${key} cell에서 같은 방향(across/across 또는 down/down) 단어가 겹칩니다.` };
    }
    if (owners.length > 2) {
      return { ok: false, error: `${key} cell에 3개 이상의 단어가 교차합니다.` };
    }
    const letters = new Set(owners.map((o) => o.letter));
    if (letters.size > 1) {
      return { ok: false, error: `${key} cell의 교차 글자가 서로 다릅니다.` };
    }
  }
  return { ok: true };
}

/**
 * 낱말 퍼즐 전용 CSV 검증 — backend validateWordPuzzleGroups와 동일 규칙.
 * 반환 형태는 validateWordMatchCsv와 동일하게 { ok, errors, warnings, rows, stats }.
 */
export function validateWordPuzzleCsv(parsed, metadata) {
  const errors = [];
  const warnings = [];
  const headerSet = new Set(parsed.headers);
  WORD_PUZZLE_CSV_HEADERS.forEach((header) => {
    if (!headerSet.has(header)) errors.push({ row: 1, message: `필수 헤더 ${header}이 없습니다.` });
  });
  const unknownHeaders = parsed.headers.filter((header) => !WORD_PUZZLE_CSV_HEADERS.includes(header));
  if (unknownHeaders.length > 0) warnings.push(`알 수 없는 헤더: ${unknownHeaders.join(", ")}`);

  const requestedLevel = String(metadata?.difficulty || "").toLowerCase();
  if (requestedLevel && !WORD_PUZZLE_UPLOAD_LEVELS.includes(requestedLevel)) {
    errors.push({
      row: 0,
      message: `낱말 퍼즐은 beginner / intermediate / advanced 중 하나를 선택해 주세요. (선택값: ${requestedLevel})`,
    });
  }

  const groups = new Map();
  parsed.rows.forEach((rawRow) => {
    const rowNumber = rawRow.__rowNumber;
    if (rawRow.__columnCount !== parsed.headers.length) {
      errors.push({ row: rowNumber, message: `열 개수가 헤더(${parsed.headers.length})와 다릅니다.` });
    }
    const puzzleId = normalizeWordAnswer(rawRow.puzzle_id);
    if (!puzzleId) {
      errors.push({ row: rowNumber, message: "puzzle_id가 비어 있습니다." });
      return;
    }
    const group = groups.get(puzzleId) || [];
    group.push({ row: rowNumber, row_data: rawRow });
    groups.set(puzzleId, group);
  });

  const validRows = [];
  for (const [puzzleId, group] of groups) {
    const fail = (row, message) => errors.push({ row, message: `${puzzleId}: ${message}` });

    if (group.length !== WORDS_PER_PUZZLE) {
      fail(group[0]?.row || 0, `퍼즐은 정확히 ${WORDS_PER_PUZZLE}행이어야 합니다(현재 ${group.length}행).`);
      continue;
    }

    const first = group[0].row_data;
    const level = normalizeWordAnswer(first.level).toLowerCase();
    const category = String(first.category ?? "").trim();
    const gridRows = Number(String(first.grid_rows ?? "").trim());
    const gridCols = Number(String(first.grid_cols ?? "").trim());
    if (!category) fail(group[0].row, "category가 비어 있습니다.");
    if (!Number.isInteger(gridRows) || gridRows < 3 || gridRows > 15) {
      fail(group[0].row, "grid_rows는 3~15 정수여야 합니다.");
      continue;
    }
    if (!Number.isInteger(gridCols) || gridCols < 3 || gridCols > 15) {
      fail(group[0].row, "grid_cols는 3~15 정수여야 합니다.");
      continue;
    }
    if (requestedLevel && level !== requestedLevel) {
      fail(group[0].row, `선택한 난이도(${requestedLevel})와 CSV level(${level || "빈 값"})이 다릅니다.`);
    }

    for (const g of group) {
      const r = g.row_data;
      if (normalizeWordAnswer(r.level).toLowerCase() !== level) {
        fail(g.row, "퍼즐 내 level이 다릅니다.");
      }
      if (
        Number(String(r.grid_rows ?? "").trim()) !== gridRows ||
        Number(String(r.grid_cols ?? "").trim()) !== gridCols
      ) {
        fail(g.row, "퍼즐 내 grid 크기가 다릅니다.");
      }
      const no = Number(String(r.word_no ?? "").trim());
      if (!Number.isInteger(no) || no < 1 || no > WORDS_PER_PUZZLE) {
        fail(g.row, `word_no는 1~${WORDS_PER_PUZZLE}이어야 합니다.`);
      }
      if (!String(r.clue ?? "").trim()) fail(g.row, "clue가 비어 있습니다.");
      if (!normalizeWordAnswer(r.answer)) fail(g.row, "answer가 비어 있습니다.");
    }
    if (errors.some((e) => String(e.message).startsWith(`${puzzleId}:`))) continue;

    const layoutWords = group.map((g) => ({
      word_no: Number(String(g.row_data.word_no ?? "").trim()),
      direction: String(g.row_data.direction ?? "").trim().toLowerCase(),
      start_row: Number(String(g.row_data.start_row ?? "").trim()),
      start_col: Number(String(g.row_data.start_col ?? "").trim()),
      answer: normalizeWordAnswer(g.row_data.answer),
    }));
    const layout = validateWordPuzzleLayout(layoutWords, gridRows, gridCols);
    if (!layout.ok) {
      fail(group[0].row, layout.error || "레이아웃 검증 실패");
      continue;
    }

    let poolInvalid = false;
    for (const g of group) {
      const r = g.row_data;
      const answer = normalizeWordAnswer(r.answer);
      const tilePool = parseTilePool(r.tile_pool);
      if (level === "beginner") {
        if (tilePool.length === 0) {
          fail(g.row, "beginner 퍼즐의 tile_pool이 필요합니다.");
          poolInvalid = true;
          break;
        }
        if (!tilePoolCoversAnswer(tilePool, answer)) {
          fail(g.row, "tile_pool에 정답에 필요한 음절이 부족합니다.");
          poolInvalid = true;
          break;
        }
      }
      validRows.push({ ...r, puzzle_id: puzzleId, level, category });
    }
    if (poolInvalid) continue;
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    rows: validRows,
    stats: {
      totalRows: parsed.rows.length,
      puzzleCount: groups.size,
      validRows: errors.length === 0 ? parsed.rows.length : 0,
      errorCount: errors.length,
      warningCount: warnings.length,
      meaningCount: 0,
      pronunciationCount: 0,
    },
  };
}

/** 낱말 퍼즐 전용 CSV 양식 — 퍼즐판 1개(10단어) 샘플. */
export function createWordPuzzleCsvTemplate() {
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  // 예시: 5x5 grid — 교차 규칙(동일 방향 겹침 금지·교차 글자 일치)을 통과하는
  // 검증 완료 샘플 퍼즐 1개(10행).
  const sampleWords = [
    { word_no: 1, direction: "across", start_row: 0, start_col: 0, answer: "우산" },
    { word_no: 2, direction: "down", start_row: 0, start_col: 0, answer: "우주" },
    { word_no: 3, direction: "down", start_row: 0, start_col: 1, answer: "산소" },
    { word_no: 4, direction: "across", start_row: 1, start_col: 0, answer: "주소" },
    { word_no: 5, direction: "down", start_row: 0, start_col: 2, answer: "산책" },
    { word_no: 6, direction: "across", start_row: 1, start_col: 2, answer: "책상" },
    { word_no: 7, direction: "down", start_row: 1, start_col: 3, answer: "상자" },
    { word_no: 8, direction: "across", start_row: 2, start_col: 3, answer: "자두" },
    { word_no: 9, direction: "across", start_row: 0, start_col: 3, answer: "노래" },
    { word_no: 10, direction: "down", start_row: 3, start_col: 3, answer: "나무" },
  ];
  const rows = sampleWords.map((w) => ({
    puzzle_id: "WP_SAMPLE_001",
    level: "beginner",
    category: "샘플 카테고리",
    grid_rows: 5,
    grid_cols: 5,
    word_no: w.word_no,
    direction: w.direction,
    start_row: w.start_row,
    start_col: w.start_col,
    clue: `${w.word_no}번 힌트 설명`,
    answer: w.answer,
    tile_pool: [...w.answer, "가", "나", "다"].join("|"),
    image_url: "",
  }));
  const body = rows
    .map((row) => WORD_PUZZLE_CSV_HEADERS.map((header) => escape(row[header])).join(","))
    .join("\n");
  return `\uFEFF${WORD_PUZZLE_CSV_HEADERS.map(escape).join(",")}\n${body}\n`;
}