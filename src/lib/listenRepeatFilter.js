// F-1A 듣고 따라 말하기 — OCR 학습문장 필터(순수 유틸, 브라우저 전용, 서버 호출 없음).
// RAW OCR → 줄 정리 → 한국어 후보 추출 → 학습문장 필터 → 문장 목록
// OCR 엔진(Tesseract.js/pdfjs)은 변경하지 않고 후처리만 담당한다.
// 게임/기존 TTS 코드와 완전히 독립.

import {
  hasHangul,
  isNoiseLine,
  extractKoreanFromLine,
  splitSentences,
} from "@/lib/listenRepeatUtils";

// ── 문제번호/기호 제거 ───────────────────────────────────────────────
// "1 오늘...", "① 오늘...", "(1) 오늘...", "1. 오늘...", "01 오늘..." → 번호 제거
// "@》 오늘...", "850) 오늘..." 같은 OCR 기호/숫자 노이즈도 앞쪽에서 제거.
export function stripLeadingNumberAndNoise(line) {
  let s = (line || "").trim();
  if (!s) return "";
  // 원형/괄호 숫자 기호 (①~⑳ 등)
  s = s.replace(/^[①-⑳⑴-⑼⓪]+/u, "").trim();
  // 앞쪽 특수문자/기호 뭉치(@》 850) 등) — 뒤에 글자가 올 때만 제거
  s = s.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  // 앞쪽 문제번호: "1", "1.", "1)", "(1)", "01", "12." 뒤에 공백이 있는 경우만
  s = s.replace(/^\(?\d{1,3}\)?[.、．)]?\s+(?=\S)/u, "").trim();
  // 번호 제거 후 남은 기호 한 번 더 정리
  s = s.replace(/^[^\p{L}\p{N}]+/u, "").trim();
  return s;
}

// ── 종결 표현 판별 ───────────────────────────────────────────────────
// 문장부호가 OCR에서 누락되어도 종결 어미로 판정한다.
const ENDING_RE =
  /(아요|어요|여요|지요|네요|군요|을까요|까요|예요|에요|이에요|입니다|합니다|습니다|드립니다|주세요|세요|죠|됐어요|있어요|없어요|싶어요|좋아요|좋겠어요|했어요|봤어요)\s*[.?!]?$/u;

export function endsSentence(text) {
  const t = (text || "").trim();
  if (/[.!?]$/.test(t)) return true;
  return ENDING_RE.test(t);
}

// ── 제목/설명/지시문/장식문구 제외 ──────────────────────────────────
// 하드코딩 블랙리스트 + 일반 규칙을 함께 사용한다.
const META_PHRASES = [
  "말문클릭",
  "한국어초급",
  "한국어중급",
  "한국어고급",
  "한국어기초",
  "패턴",
  "반복훈련",
  "이렇게연습해요",
  "이렇게사용해요",
  "경험을말해요",
  "말하기미션",
  "듣기미션",
  "학습목표",
  "문형연습",
  "어휘연습",
];

export function isMetaLine(line) {
  const t = (line || "").trim();
  if (!t) return true;
  // p.14 / p28 / 페이지 12 등 페이지번호
  if (/^p\.?\s*\d+$/i.test(t)) return true;
  if (/^\d+\s*(페이지|쪽|page)$/i.test(t)) return true;
  // 패턴 설명/예문 대체 텍스트: 말줄임표(...)가 여러 문장을 잇는 형태
  if (/\.{3,}|…/u.test(t)) return true;
  // 학생 대상 질문("여러분이 해 본 경험은 무엇인가요?" 등)
  if (/여러분/.test(t) && /\?\s*$/u.test(t)) return true;
  // 미션/지시문: "말하기 미션", "내 바람을 바꿔서 3문장 말해 보세요."
  if (/미션/.test(t) && !endsSentence(t)) return true;
  if (/(해\s*보세요|말해\s*보세요|연습해\s*보세요|따라\s*말해\s*보세요|봅시다|바랍니다)\s*[.?!]?$/u.test(t)) {
    return true;
  }
  // 블랙리스트: 짧은(제목 성격의) 줄에 포함되고 종결 표현이 없으면 제외.
  // 연습문장(종결 어미 있음)은 살린다.
  const norm = t.replace(/[\s.,!?:;'"~()\-·]/g, "");
  if (norm && !endsSentence(t)) {
    for (const phrase of META_PHRASES) {
      if (norm.includes(phrase) && norm.length <= phrase.length + 12) return true;
    }
  }
  return false;
}

// ── 학습문장 후보 규칙 ───────────────────────────────────────────────
// 한글 충분 포함 + 최소 길이 + 한글 비율 + 종결 표현 가능성 +
// 숫자/특수문자 노이즈·의미 없는 fragment 강력 제외.
// `@ & \ / < > | {} []` 등은 정상 문장에 거의 없는 기호만 세운다.
const HARSH_SYMBOL_RE = /[@&\\\/<>|{}[\]]/gu;

export function isPracticeCandidate(line) {
  const t = (line || "").trim();
  if (!t || !hasHangul(t)) return false;
  if (isNoiseLine(t)) return false;
  if (isMetaLine(t)) return false;
  // 숫자 노이즈: 4자리 이상 숫자 문자열, 숫자 3개 이상 → 학습문장이 아님
  if (/\d{4,}/u.test(t)) return false;
  const digitCount = (t.match(/\d/g) || []).length;
  if (digitCount >= 3) return false;
  // 기호 노이즈: 강한 특수기호 2개 이상, 또는 말줄임표 fragment
  const harshCount = (t.match(HARSH_SYMBOL_RE) || []).length;
  if (harshCount >= 2) return false;
  if (/\.{3,}|…/u.test(t)) return false;
  const hangulCount = (t.match(/[가-힣]/g) || []).length;
  if (hangulCount < 5) return false; // 1~3자 조각 제거
  const nonSpace = t.replace(/\s+/g, "").length;
  const hangulRatio = hangulCount / nonSpace;
  if (hangulRatio < 0.6) return false; // 기호/영어 비중이 높은 줄 제거
  // 종결 표현이 있거나, 명확히 긴 한국어 문장(부호 누락 대비)이면 후보
  return endsSentence(t) || hangulCount >= 8;
}

// ── RAW OCR → 학습문장 목록 ─────────────────────────────────────────
// 줄 정리 → 한국어 후보 추출 → 노이즈/제목 필터 → 깨진 문장 보수적 병합.
// TTS에 전달되는 값은 항상 번호·제목·노이즈가 없는 cleanSentence.
function lineRecord(rawLine) {
  const korean = extractKoreanFromLine(rawLine); // 영어+한국어 한 줄 → 한국어만
  if (!korean || isNoiseLine(korean)) return null;
  const hadNumber = /^\s*(?:[①-⑳⑴-⑼⓪]|[^\p{L}\p{N}]*\d)/u.test(rawLine);
  const text = stripLeadingNumberAndNoise(korean);
  if (!text) return null;
  return { text, hadNumber };
}

export function buildPracticeSentences(rawText) {
  const records = [];
  for (const line of (rawText || "").split(/\r?\n/)) {
    const rec = lineRecord(line);
    // 후보 규칙은 병합 후 최종 적용 — 여기서는 명백한 노이즈/제목만 걸러
    // 줄바꿈으로 잘린 문장 앞부분이 살아남게 한다.
    if (rec && hasHangul(rec.text) && !isNoiseLine(rec.text) && !isMetaLine(rec.text)) {
      records.push(rec);
    }
  }

  // 깨진 문장 복원(보수적 병합):
  // - 앞 줄이 종결 표현/문장부호 없이 끝나고
  // - 다음 줄이 번호로 시작하지 않을 때만 합친다(새 문제 경계 보호).
  const merged = [];
  for (const rec of records) {
    const last = merged[merged.length - 1];
    if (last && last.text.length <= 60 && !endsSentence(last.text) && !rec.hadNumber) {
      last.text = `${last.text} ${rec.text}`.trim();
      last.hadNumber = rec.hadNumber;
    } else {
      merged.push({ text: rec.text, hadNumber: rec.hadNumber });
    }
  }

  // 병합 결과도 후보 규칙을 통과한 문장만 학습문장으로 사용
  return merged.map((r) => r.text).filter(isPracticeCandidate);
}

// ── 말문클릭 교재 전용: 반복 훈련 영역 추출 ─────────────────────────
// 일반 문장 필터보다 먼저 "반복 훈련" 섹션 탐색을 수행한다.
// 구조: 반복 훈련 → 번호 예문(1~10) → 말하기 미션(종료).
// OCR 오차("반복훈련13" 등)는 공백/숫자/기호 제거 후 포함 여부로 흡수한다.
function normKey(text) {
  return (text || "")
    .replace(/[^\p{L}]/gu, "")
    .toLowerCase();
}

// 예문 시작 판별: "1", "10", "1.", "1)", "(1)", "①", 숫자 뒤 공백/구두점만 허용
// (범용 추출 엔진(koreanLearningExtractor)에서도 재사용)
export const REPEAT_NUMBERED_RE =
  /^\s*[^\p{L}\p{N}]*(?:[①-⑳⑴-⑼⓪]|[([]\d{1,2}[)\]]|\d{1,2}[.、．)]|\d{1,2})(?=\s|$)/u;

// 번호 값 파악: "1", "10", "1.", "1)", "(1)", "①" → 1~20 정수
const CIRCLED_DIGITS = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";

function parseLineNumber(line) {
  const t = (line || "").trim().replace(/^[^\p{L}\p{N}]*/u, "");
  const ci = CIRCLED_DIGITS.indexOf(t[0]);
  if (ci >= 0) return ci + 1;
  const m = t.match(/^[([]?(\d{1,2})[)\].、．]?/u);
  return m ? parseInt(m[1], 10) : null;
}

// 영역 내 줄들 → 번호 블록(한국어만) 수집.
// 영어 번역/페이지 번호/기호 노이즈 줄은 여기서 걸러진다.
function collectNumberedBlocks(lines) {
  const blocks = [];
  let current = null;
  for (const line of lines) {
    // 말하기 미션: 수집 종료. 그 아래 텍스트는 절대 포함하지 않는다.
    if (normKey(line).includes("말하기미션")) break;
    const korean = extractKoreanFromLine(line);
    if (!korean || isNoiseLine(korean)) continue;
    // OCR 숫자/영문/기호 노이즈 줄 스킵 — 한글 중심 줄만 보존
    const hangulCount = (korean.match(/[가-힣]/g) || []).length;
    const nonSpace = korean.replace(/\s+/g, "").length;
    if (hangulCount < 2 || hangulCount / nonSpace < 0.5) continue;
    const numbered = REPEAT_NUMBERED_RE.test(line);
    // 번호 없는 제목/지시문/설명 줄(이렇게 사용해요! 등)은 버린다.
    if (!numbered && isMetaLine(stripLeadingNumberAndNoise(korean))) continue;
    const body = numbered ? stripLeadingNumberAndNoise(korean) : korean;
    if (!body) continue;
    if (numbered) {
      if (current) blocks.push(current);
      current = body;
    } else if (current) {
      // 다음 번호 전까지 잘린 문장을 하나의 예문으로 합친다.
      current = `${current} ${body}`.trim();
    }
    // 첫 번호가 나오기 전 지시문/설명/제목 줄은 버린다.
  }
  if (current) blocks.push(current);
  return blocks;
}

function finalizeBlocks(blocks) {
  return blocks
    .map((s) => cleanSentence(s.replace(/\.{3,}|…/gu, " ")))
    .filter((s) => {
      if (!s) return false;
      const hc = (s.match(/[가-힣]/g) || []).length;
      const ns = s.replace(/\s+/g, "").length;
      return hc >= 8 && hc / ns >= 0.6;
    });
}

// TYPE B: "말하기 미션" 위에서 번호 1 예문까지 거꾸로 탐색.
// 번호 1~10 블록 + 말하기 미션 구조가 확인되면 [시작, 미션) 범위를 반환한다.
function findTypeBRange(lines) {
  let missionIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (normKey(lines[i]).includes("말하기미션")) {
      missionIdx = i;
      break;
    }
  }
  if (missionIdx === -1) return null;
  for (let i = missionIdx - 1; i >= 0; i--) {
    const line = lines[i];
    // 섹션 헤더("이렇게 사용해요!" 등)까지 올라갔으면 1번 예문 누락 → 미인정
    if (normKey(line).includes("이렇게")) return null;
    if (!REPEAT_NUMBERED_RE.test(line)) continue;
    const n = parseLineNumber(line);
    const hangulCount = (extractKoreanFromLine(line).match(/[가-힣]/g) || []).length;
    // 번호 1 예문(한국어 실제 줄)이 블록의 시작점
    if (n === 1 && hangulCount >= 2) return [i, missionIdx];
  }
  return null;
}

export function extractRepeatTraining(rawText) {
  const lines = (rawText || "").split(/\r?\n/);
  // 1순위: TYPE A — "반복 훈련" 영역
  let aStart = -1;
  for (let i = 0; i < lines.length; i++) {
    if (normKey(lines[i]).includes("반복훈련")) {
      aStart = i + 1;
      break;
    }
  }
  if (aStart !== -1) {
    return {
      found: true,
      sentences: finalizeBlocks(collectNumberedBlocks(lines.slice(aStart))),
    };
  }
  // 2순위: TYPE B — 패턴 페이지(번호 1~10 블록 + 말하기 미션)
  const range = findTypeBRange(lines);
  if (range) {
    return {
      found: true,
      sentences: finalizeBlocks(
        collectNumberedBlocks(lines.slice(range[0], range[1]))
      ),
    };
  }
  return { found: false, sentences: [] };
}

// ── F-1D 음성 정제: 종결 경계 뒤 OCR 쓰레기 꼬리 제거 ───────────────
// TTS가 "o 우월", "6 5니", "고205", "% 스토", "` 2" 같은 짧은 꼬리를
// 절대 읽지 않도록, 종결 어미/문장부호 뒤에 붙은 비정상 꼬리를 잘라낸다.

// 종결 경계 탐색: 해요체/합쇼체/평서형 + 죠. 단어 내부 매칭을 막기 위해
// 경계 뒤에 문장부호·공백·문장 끝이 와야 한다.
const SENT_END_SCAN_RE =
  /(?:[가-힣]요|[가-힣]죠|[가-힣]다|[가-힣]니다|[가-힣]니까)(?=[.!?。！？]|\s|$)/u;

// 문장부호·공백을 제외한 실질 글자 수
function compactLength(text) {
  return (text || "").replace(/[\s.,!?:;'"~()\-·…`%&@#*+=\/\\<>|{}\[\]_]/g, "").length;
}

// 종결 경계 뒤 꼬리가 쓰레기인지 판정한다.
function isGarbageTail(tail) {
  const compact = compactLength(tail);
  if (compact === 0) return true; // 문장부호/공백만 남은 경우
  if (compact <= 6) return true; // 1~4글자(여유 포함) 무의미한 후행 조각
  const digits = ((tail || "").match(/\d/g) || []).length;
  if (digits / compact >= 0.4) return true; // 숫자 위주 꼬리(고205 등)
  const hangul = ((tail || "").match(/[가-힣]/g) || []).length;
  if (hangul / compact < 0.5) return true; // 한글 비율이 낮은 후행 토큰
  return false;
}

// 첫 종결 경계를 기준으로 본문(core)과 꼬리(tail)를 나눈다.
function splitAtSentenceEnd(text) {
  const m = SENT_END_SCAN_RE.exec(text || "");
  if (!m) return { hasEnd: false, core: (text || "").trim(), tail: "" };
  let end = m.index + m[0].length;
  if (/[.!?。！？]/.test(text[end] || "")) end += 1; // 종결 문장부호 소비
  while (end < text.length && /\s/.test(text[end])) end += 1; // 뒤따른 공백 소비
  return { hasEnd: true, core: text.slice(0, end).trim(), tail: text.slice(end) };
}

// OCR 한 줄 → TTS에 안전한 cleanSentence 1개.
// 번호/불릿/기호 제거 + 종결 경계 뒤 쓰레기 꼬리 제거.
// 문장 본문 내부의 정상 숫자는 보존된다.
export function cleanSentence(raw) {
  let rest = stripLeadingNumberAndNoise(raw || "");
  if (!rest) return "";
  const parts = [];
  let afterEnd = false; // 종결 경계 뒤에서 이어진 꼬리인지
  for (let guard = 0; guard < 8 && rest; guard++) {
    const { hasEnd, core, tail } = splitAtSentenceEnd(rest);
    if (hasEnd) {
      parts.push(core);
      rest = tail.trim();
      if (!rest || isGarbageTail(rest)) {
        rest = "";
        break;
      }
      afterEnd = true; // 실제로 이어진 문장 — 계속 정제
      continue;
    }
    // 종결 경계 없음: 종결 뒤에 붙은 짧은 꼬리만 버리고 본문은 보존한다.
    if (!afterEnd || compactLength(rest) >= 9) {
      parts.push(rest);
    }
    rest = "";
  }
  return parts.join(" ").replace(/\s{2,}/g, " ").trim();
}

// 종결 어미 없이 남은 짧은 OCR 쓰레기 조각(영문/숫자/기호 혼입) 판별.
// 순수 한글 짧은 문장("안녕")은 학생 입력 보호를 위해 남긴다.
function looksLikeOcrJunkFragment(sentence) {
  const t = (sentence || "").trim();
  if (!t) return true;
  const compact = compactLength(t);
  if (compact === 0) return true;
  if (compact > 8) return false;
  return /[A-Za-z\d]/.test(t);
}

// ── F-1D: crop 중앙 예문영역 OCR → 구조 무관 한국어 예문 추출 ───────
// "반복 훈련"/"말하기 미션"/번호 1~10 인식은 필수조건이 아니다(crop이 이미
// 상단 제목·하단 미션을 제거한다). 번호 인식 실패여도 정상 한국어 문장은 살리고,
// 영어 번역/숫자/기호/짧은 조각/페이지번호만 제외한다.
export function extractTextbookExamples(rawText) {
  const records = [];
  for (const line of (rawText || "").split(/\r?\n/)) {
    const korean = extractKoreanFromLine(line); // 영어 번역 줄은 여기서 제외됨
    if (!korean || isNoiseLine(korean)) continue;
    const hangulCount = (korean.match(/[가-힣]/g) || []).length;
    const nonSpace = korean.replace(/\s+/g, "").length;
    if (hangulCount < 2 || hangulCount / nonSpace < 0.5) continue;
    // 번호/기호 노이즈 제거 + 종결 경계 뒤 쓰레기 꼬리 제거(음성 정제)
    const text = cleanSentence(stripLeadingNumberAndNoise(korean));
    if (!text) continue;
    if (isMetaLine(text)) continue;
    records.push({ text, hadNumber: REPEAT_NUMBERED_RE.test(line) });
  }

  // 한 예문이 두 줄로 깨진 경우 — 인접 한국어 줄 보수적 병합.
  // 앞 줄이 종결 표현 없이 끝나고 다음 줄이 새 번호가 아닐 때만 합친다.
  const merged = [];
  for (const rec of records) {
    const last = merged[merged.length - 1];
    if (last && last.text.length <= 60 && !endsSentence(last.text) && !rec.hadNumber) {
      last.text = `${last.text} ${rec.text}`.trim();
    } else {
      merged.push({ text: rec.text, hadNumber: rec.hadNumber });
    }
  }

  return merged
    .map((r) => cleanSentence(r.text.replace(/\.{3,}|…/gu, " ")))
    .filter((s) => {
      if (!s) return false;
      const hc = (s.match(/[가-힣]/g) || []).length;
      const ns = s.replace(/\s+/g, "").length;
      return hc >= 5 && hc / ns >= 0.6 && (endsSentence(s) || hc >= 8);
    });
}

// ── 학생이 직접 수정한 텍스트 재분리 ────────────────────────────────
// 문제번호 제거 + OCR 쓰레기 꼬리 정제(cleanSentence) + 명백한 노이즈 줄
// 제거만 한다. 학생이 직접 입력한 문장은 최대한 보존한다. (수정 기능 보호)
export function resplitEditedText(text) {
  return splitSentences(text)
    .map((s) => cleanSentence(stripLeadingNumberAndNoise(s)))
    .filter(
      (s) =>
        s &&
        hasHangul(s) &&
        !isNoiseLine(s) &&
        (endsSentence(s) || !looksLikeOcrJunkFragment(s))
    );
}