// 말문클릭 한국어 시험 — 정답 CSV 파싱·검증 공용 모듈.
// 관리자 등록(manageExam)이 이 모듈만 사용하며, 검증 실패 시 저장을 막고 오류 목록을 반환한다.
// CSV 허용 헤더(한/영): 문항번호(question_number), 문항ID(question_id), 정답(answer/correct_choice), 배점(points), 해설(explanation, 선택)

export type ExamAnswerCsvRow = {
  question_number: number;
  question_id: string;
  correct_choice: number;
  points: number;
  explanation?: string;
  // 선택 6번째 열: 평가영역(어휘·문법·읽기·듣기·쓰기 등). 5열 CSV와 완전 호환.
  area?: string;
};

export type ExamCsvError = { row: number | null; field?: string; message: string };

const HEADER_ALIASES: Record<string, string[]> = {
  question_number: ["문항번호", "문제번호", "번호", "question_number", "qno", "no"],
  question_id: ["문항id", "문항아이디", "문항코드", "문제id", "question_id", "qid", "id"],
  correct_choice: ["정답", "정답번호", "answer", "correct_answer", "correct_choice"],
  points: ["배점", "점수", "points", "score"],
  explanation: ["해설", "설명", "explanation"],
  area: ["평가영역", "영역", "문항영역", "area", "category", "skill"],
};

const REQUIRED = ["question_number", "question_id", "correct_choice", "points"];

function normHeaderCell(cell: string): string {
  return String(cell || "")
    .replace(/^\uFEFF/, "")
    .replace(/\s+/g, "")
    .replace(/["']/g, "")
    .toLowerCase();
}

export function mapHeader(rawHeaders: string[]): Record<number, string> {
  const map: Record<number, string> = {};
  rawHeaders.forEach((cell, idx) => {
    const key = normHeaderCell(cell);
    for (const canonical of Object.keys(HEADER_ALIASES)) {
      if (HEADER_ALIASES[canonical].some((alias) => normHeaderCell(alias) === key)) {
        map[idx] = canonical;
        return;
      }
    }
  });
  return map;
}

// 따옴표를 지원하는 최소 CSV 라인 분리기.
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

export function parseExamAnswerCsv(text: string): {
  rows: ExamAnswerCsvRow[];
  errors: ExamCsvError[];
} {
  const errors: ExamCsvError[] = [];
  const rows: ExamAnswerCsvRow[] = [];
  const raw = String(text || "").replace(/^\uFEFF/, "");
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rows: [], errors: [{ row: null, message: "CSV 내용이 비어 있습니다." }] };
  }

  const headerCols = splitCsvLine(lines[0]);
  const headerMap = mapHeader(headerCols);
  const mappedKeys = Object.values(headerMap);
  const missing = REQUIRED.filter((k) => !mappedKeys.includes(k));
  if (missing.length > 0) {
    const labelKo: Record<string, string> = {
      question_number: "문항번호",
      question_id: "문항ID",
      correct_choice: "정답",
      points: "배점",
    };
    return {
      rows: [],
      errors: [
        {
          row: 1,
          message: `CSV 헤더에 필수 열이 없습니다: ${missing.map((m) => labelKo[m] || m).join(", ")}`,
        },
      ],
    };
  }

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i]);
    const record: Record<string, string> = {};
    Object.keys(headerMap).forEach((idx) => {
      record[headerMap[Number(idx)]] = cells[Number(idx)] ?? "";
    });

    const lineNo = i + 1;
    const questionNumber = Number(String(record.question_number || "").trim());
    const points = Number(String(record.points || "").replace(/,/g, "").trim());
    const choice = Number(String(record.correct_choice || "").trim());
    const questionId = String(record.question_id || "").trim();

    if (!questionId) {
      errors.push({ row: lineNo, field: "question_id", message: "문항ID가 비어 있습니다." });
    }
    if (!Number.isInteger(questionNumber) || questionNumber < 1) {
      errors.push({ row: lineNo, field: "question_number", message: "문항번호는 1 이상의 정수여야 합니다." });
    }
    if (!Number.isInteger(choice) || choice < 1 || choice > 4) {
      errors.push({ row: lineNo, field: "correct_choice", message: "정답 번호는 1~4 중 하나여야 합니다." });
    }
    if (!Number.isFinite(points) || points <= 0) {
      errors.push({ row: lineNo, field: "points", message: "배점은 0보다 큰 숫자여야 합니다." });
    }

    rows.push({
      question_number: Number.isFinite(questionNumber) ? questionNumber : 0,
      question_id: questionId,
      correct_choice: Number.isFinite(choice) ? choice : 0,
      points: Number.isFinite(points) ? points : 0,
      explanation: String(record.explanation || "").trim() || undefined,
      area: String(record.area || "").trim() || undefined,
    });
  }

  return { rows, errors };
}

export function summarizeRows(rows: ExamAnswerCsvRow[]) {
  const totalPoints = rows.reduce((sum, r) => sum + (Number(r.points) || 0), 0);
  return {
    questionCount: rows.length,
    totalPoints: Math.round(totalPoints * 100) / 100,
  };
}

// 행 자체 검증(문항 수·번호 순서·ID 중복·정답 범위·배점) + 시험 총점 일치 여부.
export function validateExamRows(
  rows: ExamAnswerCsvRow[],
  declared: { question_count?: number; total_score?: number }
): ExamCsvError[] {
  const errors: ExamCsvError[] = [];
  if (!Array.isArray(rows) || rows.length === 0) {
    return [{ row: null, message: "정답 문항이 없습니다. CSV를 확인해 주세요." }];
  }

  const seenIds = new Set<string>();
  const seenNumbers = new Set<number>();
  const ordered = [...rows].sort((a, b) => a.question_number - b.question_number);

  ordered.forEach((r) => {
    const rowNo = r.question_number || null;
    if (seenNumbers.has(r.question_number)) {
      errors.push({ row: rowNo, field: "question_number", message: `문제 번호 ${r.question_number}가 중복되었습니다.` });
    }
    seenNumbers.add(r.question_number);

    const id = String(r.question_id || "").trim();
    if (!id) {
      errors.push({ row: rowNo, field: "question_id", message: "문항ID가 비어 있습니다." });
    } else if (seenIds.has(id)) {
      errors.push({ row: rowNo, field: "question_id", message: `문항ID "${id}"가 중복되었습니다.` });
    }
    seenIds.add(id);

    if (!Number.isInteger(r.correct_choice) || r.correct_choice < 1 || r.correct_choice > 4) {
      errors.push({ row: rowNo, field: "correct_choice", message: `문항 ${r.question_number}의 정답 번호가 1~4 범위가 아닙니다.` });
    }
    if (!Number.isFinite(r.points) || r.points <= 0) {
      errors.push({ row: rowNo, field: "points", message: `문항 ${r.question_number}의 배점이 0 이하입니다.` });
    }
  });

  // 문제 번호 완결성: 1번부터 빠짐없이 이어져야 한다.
  const maxNumber = ordered.reduce((m, r) => Math.max(m, r.question_number || 0), 0);
  for (let n = 1; n <= maxNumber; n += 1) {
    if (!seenNumbers.has(n)) {
      errors.push({
        row: null,
        field: "question_number",
        message: `${n}번 문항이 없습니다. 문제 번호가 1번부터 빠짐없이 이어져야 합니다.`,
      });
    }
  }

  const summary = summarizeRows(ordered);
  if (
    declared.total_score !== undefined &&
    declared.total_score !== null &&
    Number(declared.total_score) !== summary.totalPoints
  ) {
    errors.push({
      row: null,
      field: "total_score",
      message: `총점이 일치하지 않습니다. 입력한 총점 ${declared.total_score}점 / CSV 배점 합계 ${summary.totalPoints}점`,
    });
  }
  if (
    declared.question_count !== undefined &&
    declared.question_count !== null &&
    Number(declared.question_count) !== summary.questionCount
  ) {
    errors.push({
      row: null,
      field: "question_count",
      message: `문항 수가 일치하지 않습니다. 입력한 문항 수 ${declared.question_count}개 / CSV ${summary.questionCount}개`,
    });
  }

  return errors;
}

export function questionsEqual(a: ExamAnswerCsvRow[], b: ExamAnswerCsvRow[]): boolean {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  const sortFn = (x: ExamAnswerCsvRow, y: ExamAnswerCsvRow) => x.question_number - y.question_number;
  const left = [...a].sort(sortFn);
  const right = [...b].sort(sortFn);
  return left.every((r, i) => {
    const o = right[i];
    return (
      Number(r.question_number) === Number(o.question_number) &&
      String(r.question_id) === String(o.question_id) &&
      Number(r.correct_choice) === Number(o.correct_choice) &&
      Number(r.points) === Number(o.points)
    );
  });
}