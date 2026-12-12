// 정답 CSV 미리보기용 최소 파서(관리자 화면 전용).
// 규칙 검증의 최종 기준은 서버(manageExam + base44/shared/examAnswerCsv.ts)이며,
// 이 모듈은 저장 전 행 미리보기만 담당한다.

function splitCsvLine(line) {
  const out = [];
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
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

export function previewAnswerCsv(text) {
  const lines = String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { rows: [], totalPoints: 0 };
  const rows = lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    return {
      question_number: cells[0] || "",
      question_id: cells[1] || "",
      correct_choice: cells[2] || "",
      points: cells[3] || "",
    };
  });
  const totalPoints = rows.reduce((sum, r) => {
    const v = Number(String(r.points).replace(/,/g, ""));
    return sum + (Number.isFinite(v) ? v : 0);
  }, 0);
  return { rows, totalPoints: Math.round(totalPoints * 100) / 100 };
}