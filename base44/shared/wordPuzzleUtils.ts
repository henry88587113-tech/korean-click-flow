// 낱말 퍼즐(word_puzzle) 전용 shared 로직 — 기존 게임 shared 파일들과 완전히 분리된 격리 파일.
// 게임 룰(퍼즐판 1개 / 10단어 / 단어당 10점 / 최대 100점)·레이아웃 검증·판정·payload 구축은
// 이 파일과 word_puzzle 전용 functions에서만 관리한다. React/DOM/Base44 SDK에 의존하지 않는다.

export const WORD_PUZZLE_WORDS_PER_GAME = 10;
export const WORD_PUZZLE_POINTS_PER_WORD = 10;
export const WORD_PUZZLE_MAX_SCORE = 100;
export const WORD_PUZZLE_ALLOWED_LEVELS = [
  "beginner",
  "intermediate",
  "advanced",
  "intermediate_advanced",
];

// 낱말 퍼즐 전용 CSV — 1행 = 1단어, 동일 puzzle_id 10행 = 퍼즐판 1개 = QuestionBank 1 record.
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

// ===== 공통 헬퍼(word_puzzle 전용 사본 — 기존 function 개별 사본을 건드리지 않는다) =====

export function jsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function cryptoShuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    let j: number;
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const random = new Uint32Array(1);
      crypto.getRandomValues(random);
      j = random[0] % (i + 1);
    } else {
      j = Math.floor(Math.random() * (i + 1));
    }
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** 정답 판정용 정규화 — NFKC + 공백 제거. V1은 공백 없는 한글 단어를 권장한다. */
export function normalizeWordAnswer(value: unknown): string {
  return String(value ?? "").normalize("NFKC").replace(/\s+/g, "");
}

// ===== 레이아웃 검증 =====

export interface WordPuzzleLayoutWord {
  word_no: number;
  direction: string;
  start_row: number;
  start_col: number;
  answer: string;
}

/**
 * 퍼즐판 레이아웃 검증.
 * - 정확히 10단어, word_no 1~10 unique
 * - direction across/down, 좌표 grid 내부, 단어가 grid 밖으로 나가지 않음
 * - 동일 방향 겹침(완전/부분) reject
 * - 교차 cell의 글자 충돌 reject
 * - 동일 puzzle 내 정답 중복 reject
 */
export function validateWordPuzzleLayout(
  words: WordPuzzleLayoutWord[],
  gridRows: number,
  gridCols: number
): { ok: boolean; error?: string } {
  if (!Array.isArray(words) || words.length !== WORD_PUZZLE_WORDS_PER_GAME) {
    return { ok: false, error: `퍼즐판은 정확히 ${WORD_PUZZLE_WORDS_PER_GAME}개 단어가 필요합니다.` };
  }
  const wordNos = new Set<number>();
  for (const w of words) {
    const no = Number(w.word_no);
    if (!Number.isInteger(no) || no < 1 || no > WORD_PUZZLE_WORDS_PER_GAME) {
      return { ok: false, error: `word_no는 1~${WORD_PUZZLE_WORDS_PER_GAME}이어야 합니다.` };
    }
    if (wordNos.has(no)) return { ok: false, error: `word_no ${no}이(가) 중복됩니다.` };
    wordNos.add(no);
  }
  if (wordNos.size !== WORD_PUZZLE_WORDS_PER_GAME) {
    return { ok: false, error: "word_no 1~10이 모두 필요합니다." };
  }

  const answerKeys = new Set<string>();
  for (const w of words) {
    const answer = normalizeWordAnswer(w.answer);
    if (!answer) return { ok: false, error: `word_no ${w.word_no}의 answer가 비어 있습니다.` };
    if (/[A-Za-z0-9]/u.test(answer)) {
      return { ok: false, error: `word_no ${w.word_no}의 answer는 한글 단어여야 합니다.` };
    }
    const dupKey = answer;
    if (answerKeys.has(dupKey)) {
      return { ok: false, error: `정답 "${answer}"이(가) 같은 퍼즐 안에 중복됩니다.` };
    }
    answerKeys.add(dupKey);
  }

  const cellOwners = new Map<string, Array<{ wordNo: number; direction: string; letter: string }>>();
  for (const w of words) {
    const direction = String(w.direction || "").toLowerCase();
    if (direction !== "across" && direction !== "down") {
      return { ok: false, error: `word_no ${w.word_no}의 direction은 across 또는 down이어야 합니다.` };
    }
    const startRow = Number(w.start_row);
    const startCol = Number(w.start_col);
    const answer = normalizeWordAnswer(w.answer);
    if (!Number.isInteger(startRow) || !Number.isInteger(startCol) || startRow < 0 || startCol < 0) {
      return { ok: false, error: `word_no ${w.word_no}의 시작 좌표가 잘못되었습니다.` };
    }
    if (startRow >= gridRows || startCol >= gridCols) {
      return { ok: false, error: `word_no ${w.word_no}의 시작 좌표가 grid 밖입니다.` };
    }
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

/** tile_pool 파싱 — "사|과|바|나" → ["사","과","바","나"] */
export function parseTilePool(value: unknown): string[] {
  return String(value ?? "")
    .split("|")
    .map((s) => s.normalize("NFKC").trim())
    .filter((s) => s.length > 0);
}

/** tile_pool이 정답에 필요한 음절 multiset을 모두 포함하는지 검사. */
export function tilePoolCoversAnswer(tilePool: string[], answer: string): boolean {
  const need = new Map<string, number>();
  for (const ch of normalizeWordAnswer(answer)) {
    need.set(ch, (need.get(ch) || 0) + 1);
  }
  const have = new Map<string, number>();
  for (const tile of tilePool) {
    for (const ch of tile) {
      have.set(ch, (have.get(ch) || 0) + 1);
    }
  }
  for (const [ch, count] of need) {
    if ((have.get(ch) || 0) < count) return false;
  }
  return true;
}

// ===== CSV 그룹 검증 + payload 구축 (관리자 업로드 — 단일 원본) =====

export interface WordPuzzleCsvRow {
  puzzle_id: string;
  level: string;
  category: string;
  grid_rows: string;
  grid_cols: string;
  word_no: string;
  direction: string;
  start_row: string;
  start_col: string;
  clue: string;
  answer: string;
  tile_pool: string;
  image_url: string;
}

export interface WordPuzzleGroupError {
  puzzle_id: string;
  row: number;
  message: string;
}

export interface BuiltWordPuzzle {
  puzzle_id: string;
  level: string;
  category: string;
  publicPayload: Record<string, unknown>;
  secretPayload: Record<string, unknown>;
}

/**
 * CSV 행(동일 puzzle_id 10행 단위)을 퍼즐판 단위로 검증하고
 * QuestionBank public/secret payload를 구축한다.
 * 문제가 있으면 해당 puzzle_id 전체를 reject한다(행 번호 + 이유 포함).
 * - secret answer_map 이외의 정답 정보는 public payload에 절대 포함하지 않는다.
 */
export function validateWordPuzzleGroups(rows: unknown): {
  ok: boolean;
  errors: WordPuzzleGroupError[];
  warnings: string[];
  puzzles: BuiltWordPuzzle[];
} {
  const errors: WordPuzzleGroupError[] = [];
  const warnings: string[] = [];
  const puzzles: BuiltWordPuzzle[] = [];
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, errors: [{ puzzle_id: "", row: 0, message: "CSV 행이 비어 있습니다." }], warnings, puzzles };
  }

  const groups = new Map<string, Array<{ row: number; row_data: WordPuzzleCsvRow }>>();
  rows.forEach((raw, index) => {
    const rowNumber = index + 2;
    const record = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const puzzleId = String(record.puzzle_id ?? "").trim();
    if (!puzzleId) {
      errors.push({ puzzle_id: "", row: rowNumber, message: "puzzle_id가 비어 있습니다." });
      return;
    }
    const group = groups.get(puzzleId) || [];
    group.push({ row: rowNumber, row_data: record as unknown as WordPuzzleCsvRow });
    groups.set(puzzleId, group);
  });

  for (const [puzzleId, group] of groups) {
    const fail = (row: number, message: string) => errors.push({ puzzle_id: puzzleId, row, message });

    if (group.length !== WORD_PUZZLE_WORDS_PER_GAME) {
      fail(group[0]?.row || 0, `${puzzleId} 퍼즐은 정확히 ${WORD_PUZZLE_WORDS_PER_GAME}행이어야 합니다(현재 ${group.length}행).`);
      continue;
    }

    const first = group[0].row_data;
    const level = String(first.level ?? "").trim().toLowerCase();
    const category = String(first.category ?? "").trim();
    const gridRows = Number(String(first.grid_rows ?? "").trim());
    const gridCols = Number(String(first.grid_cols ?? "").trim());
    if (!category) fail(group[0].row, "category가 비어 있습니다.");
    if (!Number.isInteger(gridRows) || gridRows < 3 || gridRows > 15) {
      fail(group[0].row, `${puzzleId}의 grid_rows는 3~15 정수여야 합니다.`);
      continue;
    }
    if (!Number.isInteger(gridCols) || gridCols < 3 || gridCols > 15) {
      fail(group[0].row, `${puzzleId}의 grid_cols는 3~15 정수여야 합니다.`);
      continue;
    }

    // 그룹 내 일관성 검사
    for (const g of group) {
      const r = g.row_data;
      if (String(r.level ?? "").trim().toLowerCase() !== level) {
        fail(g.row, `${puzzleId} 퍼즐 내 level이 다릅니다.`);
      }
      if (Number(String(r.grid_rows ?? "").trim()) !== gridRows || Number(String(r.grid_cols ?? "").trim()) !== gridCols) {
        fail(g.row, `${puzzleId} 퍼즐 내 grid 크기가 다릅니다.`);
      }
      const no = Number(String(r.word_no ?? "").trim());
      if (!Number.isInteger(no) || no < 1 || no > WORD_PUZZLE_WORDS_PER_GAME) {
        fail(g.row, `word_no는 1~${WORD_PUZZLE_WORDS_PER_GAME}이어야 합니다.`);
      }
      if (!String(r.clue ?? "").trim()) fail(g.row, "clue가 비어 있습니다.");
      if (!normalizeWordAnswer(r.answer)) fail(g.row, "answer가 비어 있습니다.");
    }
    if (errors.some((e) => e.puzzle_id === puzzleId)) continue;

    const layoutWords: WordPuzzleLayoutWord[] = group.map((g) => ({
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

    // beginner — tile_pool 필수 + 정답 음절 포함 검사
    const wordsPublic: Record<string, unknown>[] = [];
    const answerMap: Record<string, string> = {};
    const sortedGroup = [...group].sort(
      (a, b) => Number(String(a.row_data.word_no ?? 0)) - Number(String(b.row_data.word_no ?? 0))
    );
    let poolInvalid = false;
    for (const g of sortedGroup) {
      const r = g.row_data;
      const answer = normalizeWordAnswer(r.answer);
      const wordNo = String(Number(String(r.word_no ?? "").trim()));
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
      wordsPublic.push({
        word_no: Number(wordNo),
        direction: String(r.direction ?? "").trim().toLowerCase(),
        start_row: Number(String(r.start_row ?? "").trim()),
        start_col: Number(String(r.start_col ?? "").trim()),
        length: answer.length,
        clue: String(r.clue ?? "").trim(),
        ...(level === "beginner" || tilePool.length > 0 ? { tile_pool: tilePool } : {}),
      });
      answerMap[wordNo] = answer;
    }
    if (poolInvalid) continue;

    // blocked cells — 단어가 점유하지 않은 모든 cell
    const covered = new Set<string>();
    for (const w of layoutWords) {
      const answer = normalizeWordAnswer(w.answer);
      for (let i = 0; i < answer.length; i++) {
        const row = w.direction === "down" ? w.start_row + i : w.start_row;
        const col = w.direction === "across" ? w.start_col + i : w.start_col;
        covered.add(`${row},${col}`);
      }
    }
    const blockedCells: Array<{ row: number; col: number }> = [];
    for (let r = 0; r < gridRows; r++) {
      for (let c = 0; c < gridCols; c++) {
        if (!covered.has(`${r},${c}`)) blockedCells.push({ row: r, col: c });
      }
    }

    const imageUrl = String(first.image_url ?? "").trim();
    const publicPayload: Record<string, unknown> = {
      puzzle_id: puzzleId,
      level,
      category,
      grid_rows: gridRows,
      grid_cols: gridCols,
      blocked_cells: blockedCells,
      words: wordsPublic,
      ...(imageUrl ? { image_url: imageUrl } : {}),
      display_instruction:
        level === "beginner"
          ? "글자 조각을 선택해 빈칸을 채우세요."
          : "번호와 힌트를 보고 정답을 입력하세요.",
    };
    const secretPayload: Record<string, unknown> = { answer_map: answerMap };
    puzzles.push({ puzzle_id: puzzleId, level, category, publicPayload, secretPayload });
  }

  return { ok: errors.length === 0, errors, warnings, puzzles };
}

// ===== QuestionBank payload 파싱(런타임 출제/판정 공용) =====

export interface WordPuzzleWord {
  word_no: number;
  direction: "across" | "down";
  start_row: number;
  start_col: number;
  length: number;
  clue: string;
  tile_pool?: string[];
}

export interface WordPuzzleParsed {
  puzzleId: string;
  category: string;
  level: string;
  gridRows: number;
  gridCols: number;
  blockedCells: Array<{ row: number; col: number }>;
  words: WordPuzzleWord[];
  answerMap: Record<string, string>;
}

/**
 * public/secret payload 파싱 + 구조·레이아웃 검증.
 * - 10단어, answer_map 완전 매칭, 교차 글자 일치.
 * - beginner는 모든 단어에 tile_pool 필요.
 */
export function parseWordPuzzlePayload(
  pub: Record<string, unknown> | null,
  sec: Record<string, unknown> | null
): WordPuzzleParsed | null {
  if (!pub || !sec) return null;
  const level = String((pub as any).level ?? "").trim().toLowerCase();
  if (!WORD_PUZZLE_ALLOWED_LEVELS.includes(level)) return null;
  const gridRows = Number((pub as any).grid_rows);
  const gridCols = Number((pub as any).grid_cols);
  if (!Number.isInteger(gridRows) || gridRows < 3 || gridRows > 15) return null;
  if (!Number.isInteger(gridCols) || gridCols < 3 || gridCols > 15) return null;

  const rawWords = Array.isArray((pub as any).words) ? (pub as any).words : [];
  const words: WordPuzzleWord[] = [];
  const answerMap: Record<string, string> = {};
  const rawAnswerMap =
    (sec as any).answer_map && typeof (sec as any).answer_map === "object" && !Array.isArray((sec as any).answer_map)
      ? (sec as any).answer_map
      : null;
  if (!rawAnswerMap) return null;

  for (const raw of rawWords) {
    if (!raw || typeof raw !== "object") return null;
    const wordNo = Number((raw as any).word_no);
    const direction = String((raw as any).direction ?? "").toLowerCase();
    const startRow = Number((raw as any).start_row);
    const startCol = Number((raw as any).start_col);
    const length = Number((raw as any).length);
    const clue = String((raw as any).clue ?? "").trim();
    if (!Number.isInteger(wordNo) || wordNo < 1 || wordNo > WORD_PUZZLE_WORDS_PER_GAME) return null;
    if (direction !== "across" && direction !== "down") return null;
    if (!Number.isInteger(startRow) || !Number.isInteger(startCol) || startRow < 0 || startCol < 0) return null;
    if (!Number.isInteger(length) || length < 1) return null;
    if (!clue) return null;
    if (startRow >= gridRows || startCol >= gridCols) return null;
    if (direction === "down" ? startRow + length > gridRows : startCol + length > gridCols) return null;
    const answer = normalizeWordAnswer(rawAnswerMap[String(wordNo)]);
    if (!answer || answer.length !== length) return null;
    if (level === "beginner") {
      const tilePool = Array.isArray((raw as any).tile_pool)
        ? (raw as any).tile_pool.map((t: unknown) => String(t ?? "").normalize("NFKC").trim()).filter((t: string) => t.length > 0)
        : [];
      if (tilePool.length === 0 || !tilePoolCoversAnswer(tilePool, answer)) return null;
      words.push({ word_no: wordNo, direction: direction as "across" | "down", start_row: startRow, start_col: startCol, length, clue, tile_pool: tilePool });
    } else {
      words.push({ word_no: wordNo, direction: direction as "across" | "down", start_row: startRow, start_col: startCol, length, clue });
    }
    answerMap[String(wordNo)] = answer;
  }

  if (words.length !== WORD_PUZZLE_WORDS_PER_GAME) return null;
  if (Object.keys(answerMap).length !== WORD_PUZZLE_WORDS_PER_GAME) return null;

  const layout = validateWordPuzzleLayout(
    words.map((w) => ({
      word_no: w.word_no,
      direction: w.direction,
      start_row: w.start_row,
      start_col: w.start_col,
      answer: answerMap[String(w.word_no)],
    })),
    gridRows,
    gridCols
  );
  if (!layout.ok) return null;

  const blockedCells = Array.isArray((pub as any).blocked_cells)
    ? (pub as any).blocked_cells
        .map((c: unknown) => {
          if (c && typeof c === "object") {
            const row = Number((c as any).row);
            const col = Number((c as any).col);
            return Number.isInteger(row) && Number.isInteger(col) ? { row, col } : null;
          }
          return null;
        })
        .filter(Boolean)
    : [];

  return {
    puzzleId: String((pub as any).puzzle_id ?? ""),
    category: String((pub as any).category ?? ""),
    level,
    gridRows,
    gridCols,
    blockedCells: blockedCells as Array<{ row: number; col: number }>,
    words: words.sort((a, b) => a.word_no - b.word_no),
    answerMap,
  };
}

/**
 * 단판 출제용 public DTO — answer_map(secret)은 절대 포함하지 않는다.
 */
export function buildWordPuzzlePublicQuestion(
  meta: { question_code: string; revision: number; source_batch_code: string },
  parsed: WordPuzzleParsed
): Record<string, unknown> {
  return {
    question_code: meta.question_code,
    revision: Number(meta.revision) || 1,
    game_type: "word_puzzle",
    source_batch_code: String(meta.source_batch_code ?? ""),
    puzzle_id: parsed.puzzleId,
    category: parsed.category,
    level: parsed.level,
    grid_rows: parsed.gridRows,
    grid_cols: parsed.gridCols,
    blocked_cells: parsed.blockedCells,
    words: parsed.words.map((w) => ({ ...w })),
    display_instruction:
      parsed.level === "beginner"
        ? "글자 조각을 선택해 빈칸을 채우세요."
        : "번호와 힌트를 보고 정답을 입력하세요.",
  };
}

/**
 * 릴레이 plan용 최소 adapter — 퍼즐판 1개를 word 단위 DTO 10개로 전달한다.
 * 릴레이 공통 계약(게임당 questions 10개)을 유지하면서 퍼즐판 정보(grid/category)를
 * 각 word DTO에 스냅샷으로 포함한다. secret은 절대 포함하지 않는다.
 */
export function buildWordPuzzleRelayQuestions(
  meta: { question_code: string; revision: number; source_batch_code: string },
  parsed: WordPuzzleParsed
): Record<string, unknown>[] {
  const base = buildWordPuzzlePublicQuestion(meta, parsed);
  return parsed.words.map((w) => ({
    ...base,
    words: undefined,
    word_no: w.word_no,
    direction: w.direction,
    start_row: w.start_row,
    start_col: w.start_col,
    length: w.length,
    clue: w.clue,
    ...(w.tile_pool ? { tile_pool: w.tile_pool } : {}),
  }));
}

/** 단일 단어 판정 — secret answer_map 기준(서버 전용). */
export function judgeWordPuzzleAnswerInShared(
  parsed: WordPuzzleParsed,
  wordNo: number,
  userAnswer: unknown
): boolean {
  const correct = parsed.answerMap[String(Number(wordNo))];
  if (!correct) return false;
  return normalizeWordAnswer(userAnswer) === normalizeWordAnswer(correct);
}

/** 오답노트·결과 화면용 사람이 읽는 정답 key(게임 종료 후에만 반환). */
export function buildWordPuzzleAnswerKey(parsed: WordPuzzleParsed): Record<string, unknown> {
  return {
    puzzle_id: parsed.puzzleId,
    category: parsed.category,
    level: parsed.level,
    words: parsed.words.map((w) => ({
      word_no: w.word_no,
      direction: w.direction,
      clue: w.clue,
      answer: parsed.answerMap[String(w.word_no)],
    })),
  };
}

export interface WordPuzzleRejudgeInput {
  questionCode?: string;
  question_code?: string;
  wordNo?: number;
  word_no?: number;
  userAnswer?: string;
  user_answer?: string;
  isCorrect?: boolean;
  mistakes?: number;
  answerStatus?: string;
  timeSpentSeconds?: number;
  [key: string]: unknown;
}

/**
 * 단판 저장(saveGameResult) 서버 재검증 — 클라이언트 isCorrect/score를 신뢰하지 않고
 * QuestionBank secret answer_map으로 10개 AnswerRecord를 재판정한다.
 * - record는 정확히 10개, 모두 동일 question_code(퍼즐판 1개), word_no 1~10 complete여야 한다.
 * - 실패 시 ok:false + error 코드(저장 거부).
 */
export function rejudgeWordPuzzleRecords(
  records: unknown,
  parsedByCode: Record<string, WordPuzzleParsed>
): {
  ok: boolean;
  error?: string;
  records?: any[];
  correctCount?: number;
  wrongCount?: number;
  score?: number;
} {
  const list = Array.isArray(records) ? records : [];
  if (list.length !== WORD_PUZZLE_WORDS_PER_GAME) {
    return { ok: false, error: "word_puzzle_records_invalid" };
  }
  const codes = new Set(
    list.map((r: any) => String(r?.questionCode ?? r?.question_code ?? "").trim()).filter(Boolean)
  );
  if (codes.size !== 1) {
    return { ok: false, error: "word_puzzle_records_invalid" };
  }
  const code = [...codes][0];
  const parsed = parsedByCode[code];
  if (!parsed) {
    return { ok: false, error: "word_puzzle_not_found" };
  }
  const seenWordNos = new Set<number>();
  const rejudged = list.map((raw: any) => {
    const wordNo = Number(raw?.wordNo ?? raw?.word_no);
    if (!Number.isInteger(wordNo) || wordNo < 1 || wordNo > WORD_PUZZLE_WORDS_PER_GAME) {
      return null;
    }
    if (seenWordNos.has(wordNo)) return null;
    seenWordNos.add(wordNo);
    const correct = parsed.answerMap[String(wordNo)];
    const word = parsed.words.find((w) => w.word_no === wordNo);
    const userAnswer = String(raw?.userAnswer ?? raw?.user_answer ?? "").trim();
    const isCorrect = normalizeWordAnswer(userAnswer) === normalizeWordAnswer(correct);
    const mistakes = Math.max(0, Number(raw?.mistakes) || 0);
    const answerStatus = String(raw?.answerStatus ?? raw?.answer_status ?? "answered");
    return {
      ...raw,
      wordNo,
      isCorrect,
      points: isCorrect ? WORD_PUZZLE_POINTS_PER_WORD : 0,
      maxPoints: WORD_PUZZLE_POINTS_PER_WORD,
      correctAnswer: correct || "",
      userAnswer,
      errorType: isCorrect ? "none" : answerStatus === "timeout" ? "timeout" : "wrong_answer",
      explanation: `${word?.direction === "across" ? "가로" : "세로"} ${wordNo}번 · 오답 시도 ${mistakes}회${
        answerStatus === "timeout" ? " · 시간 종료" : ""
      }`,
    };
  });
  if (rejudged.some((r) => r === null)) {
    return { ok: false, error: "word_puzzle_records_invalid" };
  }
  const correctCount = rejudged.filter((r) => r.isCorrect).length;
  return {
    ok: true,
    records: rejudged,
    correctCount,
    wrongCount: WORD_PUZZLE_WORDS_PER_GAME - correctCount,
    score: correctCount * WORD_PUZZLE_POINTS_PER_WORD,
  };
}