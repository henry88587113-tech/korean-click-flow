// 🎧 공식 듣기교재 원문 유틸 — 직접 입력/일괄 입력 파서.
// 관리자가 입력한 문자열이 source of truth다. 자동 OCR 보정/문장 추측/문법
// 수정은 하지 않는다(빈 줄 제거 + 앞뒤 공백 제거 + 입력 순서 유지뿐).

// textarea(한 줄 1문장) → sentence list.
export function parseRawSentenceLines(text) {
  return (text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

// 전체 원문 일괄 입력 → 페이지별 분리.
// 형식: "[PAGE 1]"(또는 [PAGE 1]) 마커 다음 줄부터 다음 마커 전까지가
// 해당 페이지의 문장(한 줄 1문장, 빈 줄 무시). 첫 마커 이전 줄은 무시.
export function parseBulkPages(text) {
  const pages = [];
  let current = null;
  for (const line of (text || "").split(/\r?\n/)) {
    const t = line.trim();
    const marker = t.match(/^\[?\s*PAGE\s*(\d+)\s*\]?$/i);
    if (marker) {
      current = { page: Number(marker[1]), sentences: [] };
      pages.push(current);
      continue;
    }
    if (!t || !current) continue;
    current.sentences.push(t);
  }
  return pages.filter((p) => p.page >= 1 && p.sentences.length > 0);
}