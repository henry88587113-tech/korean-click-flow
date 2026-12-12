import { createClientFromRequest } from "npm:@base44/sdk";
import { unzipSync } from "npm:fflate";
import * as XLSX from "npm:xlsx";
import { sha256Hex } from "../../shared/officialContentUtils.ts";
import {
  parsePiecesFromQuestion,
  findCorrectOrderFromAnswer,
  isShuffledDifferentFromCorrect,
  normalizeForJudge,
  parseAcceptedAnswersCell,
  canBuildFromPieces,
} from "../../shared/sentenceOrderUtils.ts";

const REQUIRED_COLUMNS = [
  "language_type", "level", "game_type", "usage_type", "question", "answer",
  "meaning", "pronunciation", "is_active",
];
const LEVELS = new Set(["beginner", "intermediate", "advanced"]);
const EXPECTED_FILES_PER_LEVEL = 4;
const EXPECTED_ROWS_PER_FILE = 200;
const EXPECTED_TOTAL_FILES = 12;
const EXPECTED_TOTAL_ROWS = 2400;

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function normalizeText(value: unknown): string {
  return String(value ?? "").normalize("NFKC").trim();
}

function isTruthy(value: unknown): boolean {
  const valueText = normalizeText(value).toLowerCase();
  return ["true", "1", "yes", "y"].includes(valueText);
}

function decodeBase64(input: string): Uint8Array {
  const binary = atob(input);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function detectPathLevel(path: string): string {
  const normalized = path.replace(/\\/g, "/").toLowerCase();
  if (normalized.includes("/beginner/") || normalized.startsWith("beginner/")) return "beginner";
  if (normalized.includes("/intermediate/") || normalized.startsWith("intermediate/")) return "intermediate";
  if (normalized.includes("/advanced/") || normalized.startsWith("advanced/")) return "advanced";
  return "";
}

function detectSetNo(path: string): number {
  const file = path.split(/[\\/]/).pop() || "";
  const match = file.match(/(?:^|[_-])set[_-]?(\d+)(?:[_-]|\.|$)/i)
    || file.match(/^([1-4])[_-]/);
  return match ? Number(match[1]) : 0;
}

function sanitizeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((row) => {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      if (key.startsWith("__EMPTY")) continue;
      result[normalizeText(key)] = typeof value === "string" ? value.normalize("NFKC").trim() : value;
    }
    return result;
  });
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

    const body = await req.json();
    const fileName = normalizeText(body.fileName);
    const zipBase64 = normalizeText(body.zipBase64);
    if (!fileName.toLowerCase().endsWith(".zip") || !zipBase64) {
      return json({ ok: false, error: "zip_required" }, 400);
    }

    const zipBytes = decodeBase64(zipBase64);
    const zipChecksum = await sha256Hex(zipBase64);
    let archive: Record<string, Uint8Array>;
    try {
      archive = unzipSync(zipBytes);
    } catch {
      return json({ ok: false, error: "invalid_zip" }, 400);
    }

    const xlsxPaths = Object.keys(archive)
      .filter((path) => !path.startsWith("__MACOSX/") && !path.split("/").pop()?.startsWith("."))
      .filter((path) => path.toLowerCase().endsWith(".xlsx"))
      .sort((a, b) => a.localeCompare(b));

    const errors: Array<{ file: string; row: number; message: string }> = [];
    const files: Array<Record<string, unknown>> = [];
    const levelBreakdown: Record<string, { files: number; items: number }> = {
      beginner: { files: 0, items: 0 },
      intermediate: { files: 0, items: 0 },
      advanced: { files: 0, items: 0 },
    };
    const usedLevelSets = new Set<string>();
    const globalAnswers = new Map<string, { file: string; row: number }>();
    const duplicates: Array<Record<string, unknown>> = [];

    for (const path of xlsxPaths) {
      const pathLevel = detectPathLevel(path);
      const setNo = detectSetNo(path);
      const fileErrors: Array<{ row: number; message: string }> = [];
      let workbook;
      try {
        workbook = XLSX.read(archive[path], { type: "array", cellDates: false, raw: false });
      } catch {
        errors.push({ file: path, row: 0, message: "XLSX 파일을 읽을 수 없습니다." });
        continue;
      }
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        errors.push({ file: path, row: 0, message: "첫 번째 시트가 없습니다." });
        continue;
      }
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheetName], { defval: "" });
      const rows = sanitizeRows(rawRows);
      const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
      const missingHeaders = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
      if (missingHeaders.length > 0) {
        fileErrors.push({ row: 1, message: `필수 헤더 누락: ${missingHeaders.join(", ")}` });
      }
      if (rows.length !== EXPECTED_ROWS_PER_FILE) {
        fileErrors.push({ row: 0, message: `문항 수가 ${EXPECTED_ROWS_PER_FILE}개가 아닙니다. 현재 ${rows.length}개` });
      }
      if (!pathLevel) fileErrors.push({ row: 0, message: "폴더 경로에서 난이도를 확인할 수 없습니다." });
      if (![1, 2, 3, 4].includes(setNo)) fileErrors.push({ row: 0, message: "파일명에서 set1~set4를 확인할 수 없습니다." });
      if (pathLevel && setNo) {
        const levelSetKey = `${pathLevel}|${setNo}`;
        if (usedLevelSets.has(levelSetKey)) fileErrors.push({ row: 0, message: `${pathLevel} set${setNo} 파일이 중복됩니다.` });
        usedLevelSets.add(levelSetKey);
      }

      const sample: Array<Record<string, unknown>> = [];
      rows.forEach((row, index) => {
        const rowNumber = index + 2;
        const language = normalizeText(row.language_type).toLowerCase();
        const level = normalizeText(row.level).toLowerCase();
        const gameType = normalizeText(row.game_type).toLowerCase();
        const question = normalizeText(row.question);
        const answer = normalizeText(row.answer);
        const meaning = normalizeText(row.meaning);
        const pronunciation = normalizeText(row.pronunciation);

        if (language !== "korean") fileErrors.push({ row: rowNumber, message: `language_type은 korean이어야 합니다: ${language || "빈 값"}` });
        if (!LEVELS.has(level)) fileErrors.push({ row: rowNumber, message: `허용되지 않는 level: ${level || "빈 값"}` });
        if (pathLevel && level !== pathLevel) fileErrors.push({ row: rowNumber, message: `폴더 난이도(${pathLevel})와 행 level(${level})이 다릅니다.` });
        if (gameType !== "sentence_order") fileErrors.push({ row: rowNumber, message: `game_type은 sentence_order여야 합니다: ${gameType || "빈 값"}` });
        if (!question) fileErrors.push({ row: rowNumber, message: "question이 비어 있습니다." });
        if (!answer) fileErrors.push({ row: rowNumber, message: "answer가 비어 있습니다." });
        if (!meaning) fileErrors.push({ row: rowNumber, message: "meaning이 비어 있습니다." });
        if (!isTruthy(row.is_active)) fileErrors.push({ row: rowNumber, message: "is_active가 true가 아닙니다." });

        const pieces = parsePiecesFromQuestion(question);
        if (pieces.length < 2) {
          fileErrors.push({ row: rowNumber, message: "question 조각이 2개 미만입니다." });
        } else {
          const correctOrder = findCorrectOrderFromAnswer(pieces, answer);
          if (!correctOrder) fileErrors.push({ row: rowNumber, message: "question 조각으로 answer를 만들 수 없습니다." });
          else if (!isShuffledDifferentFromCorrect(pieces, correctOrder)) fileErrors.push({ row: rowNumber, message: "question이 이미 정답 순서입니다." });
          for (const candidate of parseAcceptedAnswersCell(row.accepted_answers)) {
            if (!canBuildFromPieces(pieces, candidate)) fileErrors.push({ row: rowNumber, message: `accepted_answers를 조각으로 만들 수 없습니다: ${candidate}` });
          }
        }

        const answerKey = `${level}|${normalizeForJudge(answer)}`;
        if (answerKey && globalAnswers.has(answerKey)) {
          duplicates.push({ current: { file: path, row: rowNumber }, previous: globalAnswers.get(answerKey), answer });
        } else if (answerKey) {
          globalAnswers.set(answerKey, { file: path, row: rowNumber });
        }

        if (sample.length < 3) sample.push({ row: rowNumber, question, answer, meaning });
      });

      for (const error of fileErrors) errors.push({ file: path, ...error });
      if (pathLevel && LEVELS.has(pathLevel)) {
        levelBreakdown[pathLevel].files += 1;
        levelBreakdown[pathLevel].items += rows.length;
      }
      files.push({
        name: path,
        fileName: path.split(/[\\/]/).pop(),
        level: pathLevel,
        setNo,
        rowCount: rows.length,
        errorCount: fileErrors.length,
        errors: fileErrors.slice(0, 50),
        sample,
        rows,
      });
    }

    if (xlsxPaths.length !== EXPECTED_TOTAL_FILES) errors.push({ file: fileName, row: 0, message: `XLSX 파일 수가 ${EXPECTED_TOTAL_FILES}개가 아닙니다. 현재 ${xlsxPaths.length}개` });
    for (const level of LEVELS) {
      if (levelBreakdown[level].files !== EXPECTED_FILES_PER_LEVEL || levelBreakdown[level].items !== EXPECTED_FILES_PER_LEVEL * EXPECTED_ROWS_PER_FILE) {
        errors.push({ file: fileName, row: 0, message: `${level} 배치가 4파일/800문항이 아닙니다.` });
      }
    }
    const totalRows = files.reduce((sum, file) => sum + Number(file.rowCount || 0), 0);
    if (totalRows !== EXPECTED_TOTAL_ROWS) errors.push({ file: fileName, row: 0, message: `전체 문항 수가 ${EXPECTED_TOTAL_ROWS}개가 아닙니다. 현재 ${totalRows}개` });
    if (duplicates.length > 0) errors.push({ file: fileName, row: 0, message: `ZIP 내부 중복 answer가 ${duplicates.length}개 있습니다.` });

    return json({
      ok: true,
      mode: "dry_run",
      fileName,
      zipChecksum,
      files,
      levelBreakdown,
      total: { files: files.length, items: totalRows },
      duplicates: duplicates.slice(0, 200),
      errors: errors.slice(0, 500),
      canImport: errors.length === 0,
    });
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}