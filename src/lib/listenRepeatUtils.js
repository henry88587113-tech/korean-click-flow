// F-1 듣고 따라 말하기 V1 — 한국어 문장 추출/분리 순수 유틸.
// 기존 게임/TTS 코드와 완전히 독립. 서버 호출 없음(브라우저 전용).

export const MAX_IMAGES = 2;
export const MAX_PDF_PAGES = 2;

const HANGUL_RE = /[가-힣]/;

export function hasHangul(text) {
  return HANGUL_RE.test(text || "");
}

// 페이지 번호 / 숫자만 / 장식 문자만 있는 줄 판별
export function isNoiseLine(line) {
  const l = (line || "").trim();
  if (!l) return true;
  if (/^[\s\d\-–—.·•*#_=|/\\(){}\[\]]+$/.test(l)) return true;
  // 한글이 1자뿐이고 특수문자·숫자만 더해진 경우도 노이즈로 본다
  const hangulCount = (l.match(/[가-힣]/g) || []).length;
  if (hangulCount === 0) return true;
  if (hangulCount === 1 && l.replace(/[^\p{L}\p{N}]/gu, "").length < 2) return true;
  return false;
}

// 한 줄에 영어+한국어가 섞인 경우 한국어 부분을 우선 추출한다.
// 예: "I'm looking forward to seeing you. | 당신을 만나는 것이 기대돼요."
//   → "당신을 만나는 것이 기대돼요."
// 판별 기준은 Hangul Unicode. 과도한 자동 교정은 하지 않는다.
export function extractKoreanFromLine(line) {
  const l = (line || "").replace(/[\t|]/g, " ");
  if (!hasHangul(l)) return "";
  if (!/[A-Za-z]/.test(l)) return l.trim();
  // 영어 단어를 경계로 잘라낸 뒤 한글이 포함된 조각만 유지
  const parts = l.split(/[A-Za-z][A-Za-z0-9'’\-]*/g);
  const koreanParts = parts
    .map((p) => p.trim())
    .filter(hasHangul)
    .map((p) => p.replace(/^[^\p{L}\p{N}]+/u, "").trim()) // 남은 기호(예: ". |") 제거
    .filter((p) => p.length > 0);
  return koreanParts.join(" ").trim();
}

// OCR/PDF 원문에서 한국어가 들어 있는 줄만 정리한다.
export function cleanAndExtractKorean(rawText) {
  const lines = (rawText || "").split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    const korean = extractKoreanFromLine(line);
    if (!korean || isNoiseLine(korean)) continue;
    out.push(korean);
  }
  return out.join("\n");
}

// 한국어 텍스트를 듣기 단위로 나눈다.
// 줄바꿈과 . ? ! 뒤 공백에서만 분리해 과도하게 잘게 쪼개지 않는다.
export function splitSentences(text) {
  const lines = (text || "").split(/\r?\n/);
  const out = [];
  for (const line of lines) {
    const l = line.trim();
    if (!l) continue;
    const parts = l.split(/(?<=[.!?])\s+/);
    for (const part of parts) {
      const s = part.trim();
      if (s && hasHangul(s) && s.length >= 2) out.push(s);
    }
  }
  return out;
}