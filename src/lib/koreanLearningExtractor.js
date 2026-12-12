// 🎧 말문클릭 범용 한국어 학습문장/표현 추출 엔진(공통 후처리 유틸).
// 이미지/PDF OCR RAW(또는 Tesseract 구조 라인)에서 "실제로 듣고 따라 할
// 한국어 학습 단위"를 추출한다. 완성 문장과 짧은 표현(~할 때, 먹어서) 모두 후보.
// 특정 교재 템플릿/좌표/문구 하드코딩 없음. 순수 유틸(서버 호출 없음).
// 학생 직접 업로드(/listen-and-repeat)와 관리자 공식 교재 등록
// (/admin/listen-repeat-books)이 이 엔진 하나를 공유한다.
//
// 파이프라인: OCR RAW → 라인/블록 분석 → 한국어 후보 추출 → 영어/로마자/번호/
// 제목/잡문 제거 → 품질 스코어 → 중복 제거 → 읽기 순서 정렬 → clean units.

import {
  hasHangul,
  isNoiseLine,
  extractKoreanFromLine,
} from "@/lib/listenRepeatUtils";
import {
  endsSentence,
  isMetaLine,
  stripLeadingNumberAndNoise,
  cleanSentence,
  REPEAT_NUMBERED_RE,
} from "@/lib/listenRepeatFilter";
import { normalizeOcrKoreanText } from "@/lib/ocrSpellingUtils";

const HARSH_SYMBOL_RE = /[@&\\\/<>|{}[\]]/gu;
const CIRCLED_DIGITS = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳";

// 번호 값 파악: "1", "10", "1.", "1)", "(1)", "①" → 1~30 정수(없으면 null)
function parseLineNumber(line) {
  const t = (line || "").trim().replace(/^[^\p{L}\p{N}]*/u, "");
  const ci = CIRCLED_DIGITS.indexOf(t[0]);
  if (ci >= 0) return ci + 1;
  const m = t.match(/^[([]?(\d{1,2})[)\].、．]?/u);
  return m ? parseInt(m[1], 10) : null;
}

// ── 정규화 키(중복 판정용) ──────────────────────────────────────────
export function normKey(text) {
  return (text || "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
}

function countHangul(text) {
  return (text || "").match(/[가-힣]/g)?.length || 0;
}

// ── 괄호 안 로마자(발음 표기) 제거 ──────────────────────────────────
// (babeul meogeul ttae), (undonghal ttae) → 제거.
// 한글이 포함된 괄호 설명이나 짧은 고유명사 괄호((K-pop) 등)는 보존한다.
export function stripLatinParenthetical(line) {
  return (line || "").replace(/[(（]([^()（）]*)[)）]/gu, (match, inner) => {
    if (hasHangul(inner)) return match;
    const latinCount = (inner.match(/[A-Za-z]/g) || []).length;
    const tokens = inner.trim().split(/\s+/).filter(Boolean).length;
    // 로마자 발음 표기: Latin 6자 이상 + (토큰 2개 이상 또는 10자 이상)
    if (latinCount >= 6 && (tokens >= 2 || inner.trim().length >= 10)) return " ";
    return match;
  });
}

// ── UI/제목성 잡문 토큰 ─────────────────────────────────────────────
// 완전 일치(정규화) 기준으로만 제외한다. 학습 문장 내 단어는 건드리지 않는다.
const JUNK_TITLE_NORMS = new Set([
  "목차",
  "한국어",
  "contents",
  "listening",
  "practice",
  "speaking",
  "grammar",
  "vocabulary",
  "malmoonclick",
  "말문클릭",
  "말문클릭tv",
]);

export function isJunkTitleLine(text) {
  const t = (text || "").trim();
  if (!t) return true;
  if (/^(www\.|https?:\/\/)/i.test(t)) return true; // URL
  if (/^set\s*\d*$/i.test(t)) return true; // SET 1 / SET
  if (t.length <= 24 && /^(page|p)\.?\s*\d+$/i.test(t)) return true; // 페이지 번호
  const norm = normKey(t);
  if (!norm) return true;
  if (JUNK_TITLE_NORMS.has(norm)) return true;
  // "SET 1" + OCR 붙음 변형(set1), 페이지 번호 붙은 변형(set01)
  if (/^set\d*$/.test(norm)) return true;
  return false;
}

// ── 한 줄에 번호 항목 여러 개가 합쳐진 행 분할 ──────────────────────
// 텍스트 레이어 PDF/OCR이 "1 밥을 먹을 때 ... 2 운동할 때 ..."처럼 한 줄로
// 합쳐 보내는 경우, 번호 마커 기준으로 시각 행 단위로 되돌린다.
// 마커가 3개 이상일 때만 분할(오분할 방지).
const EMBEDDED_MARKER_RE =
  /(?<![\p{L}\d])(?:[①-⑳⑴-⑼⓪]|[([]\d{1,2}[)\]]|\d{1,2}[.、．)]?)(?=\s+\S)/gu;

export function splitEmbeddedNumberedLines(rawText) {
  const text = rawText || "";
  if (/\r?\n/.test(text)) {
    return text.split(/\r?\n/).map((l) => splitEmbeddedNumberedLines(l)).join("\n");
  }
  const matches = [...text.matchAll(EMBEDDED_MARKER_RE)];
  if (matches.length < 3) return text;
  const parts = [];
  const head = text.slice(0, matches[0].index).trim();
  if (head) parts.push(head);
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    const seg = text.slice(start, end).trim();
    if (seg) parts.push(seg);
  }
  return parts.join("\n");
}

// ── 짧은 학습 표현 허용 접미사 ──────────────────────────────────────
// 듣고 따라 말하기는 완성 종결문만 학습하지 않는다(§10).
const SHORT_EXPRESSION_SUFFIX_RE =
  /(때|서|며|지만|전에|후에|면서|거나|는데|도록|처럼|같이|마다|부터|까지|보다|위해|함께|덕분에|다면|대로)$/u;

// ── 품질 스코어(내부 전용, UI 미노출) ───────────────────────────────
function scoreUnit(text, unit, numberedMode) {
  const hangul = countHangul(text);
  const nonSpace = text.replace(/\s+/g, "").length || 1;
  const digits = (text.match(/\d/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;
  const symbols = (text.match(/[^\p{L}\p{N}\s]/gu) || []).length;
  let score = 0;
  score += Math.round((hangul / nonSpace) * 30); // 한글 비율
  score += Math.min(hangul, 20) * 1.5; // 의미 있는 한국어 음절 수
  if (endsSentence(text)) score += 10; // 조사/어미·종결 표현
  if (SHORT_EXPRESSION_SUFFIX_RE.test(text)) score += 6;
  if (unit.hadNumber) score += 10; // 번호 행 주변
  score -= digits * 3 + latin * 2 + symbols * 2;
  if (/www\.|http/i.test(text)) score -= 30;
  return Math.round(score);
}

// ── 후보 규칙 ───────────────────────────────────────────────────────
function isUniversalCandidate(text, numberedMode) {
  if (!text || !hasHangul(text)) return false;
  if (isNoiseLine(text) || isMetaLine(text) || isJunkTitleLine(text)) return false;
  if (/\d{4,}/u.test(text)) return false;
  if ((text.match(/\d/g) || []).length >= 3) return false;
  if ((text.match(HARSH_SYMBOL_RE) || []).length >= 2) return false;
  if (/\.{3,}|…/u.test(text)) return false;
  const hangul = countHangul(text);
  const nonSpace = text.replace(/\s+/g, "").length;
  if (hangul < 2 || hangul / nonSpace < 0.6) return false;
  if (numberedMode) return hangul >= 2; // 번호 행은 강한 신호 — 짧은 표현 허용
  if (hangul >= 8) return true; // 종결 부호 누락 대비: 명확히 긴 한국어
  if (endsSentence(text)) return true;
  return hangul >= 3 && SHORT_EXPRESSION_SUFFIX_RE.test(text); // 짧은 학습 표현
}

// ── 레이아웃 기반 읽기 순서 정렬 ────────────────────────────────────
// 구조 라인(bbox)이 있을 때만 적용: 2열이면 열 내부 top-to-bottom,
// 단일 열이면 y 기준 안정 정렬. bbox 없는 입력은 원순 유지.
function orderUnits(units, useStructured) {
  const boxed = units.filter((u) => u.bbox);
  if (!useStructured || boxed.length < 2) return units;
  const minX = Math.min(...boxed.map((u) => u.bbox.x0));
  const maxX = Math.max(...boxed.map((u) => u.bbox.x1));
  const width = Math.max(1, maxX - minX);
  const centerOf = (u) => (u.bbox.x0 + u.bbox.x1) / 2;
  const leftCount = boxed.filter((u) => centerOf(u) <= minX + width * 0.45).length;
  const rightCount = boxed.filter((u) => centerOf(u) >= minX + width * 0.55).length;
  const twoColumn =
    leftCount >= 2 &&
    rightCount >= 2 &&
    leftCount + rightCount >= boxed.length * 0.8;
  return units
    .map((u, i) => ({ u, i }))
    .sort((a, b) => {
      if (!a.u.bbox || !b.u.bbox) return a.i - b.i;
      const colA = twoColumn && centerOf(a.u) > minX + width / 2 ? 1 : 0;
      const colB = twoColumn && centerOf(b.u) > minX + width / 2 ? 1 : 0;
      if (colA !== colB) return colA - colB;
      if (Math.abs(a.u.bbox.y0 - b.u.bbox.y0) > 4) return a.u.bbox.y0 - b.u.bbox.y0;
      return a.i - b.i; // 같은 행 근처는 원순 유지
    })
    .map((w) => w.u);
}

// ── 레이아웃 fallback 필요 판정(§7) ─────────────────────────────────
// RAW에 글자가 많은데 후보가 비정상적으로 적으면 브라우저 OCR 단계에서
// 밴드 재OCR을 실행한다(고정 등분 금지 — bbox 기반 밴드 사용).
export function shouldRunFallback(stats) {
  if (!stats) return false;
  const rawHangul = stats.rawHangulCount || 0;
  if (rawHangul >= 25 && stats.finalCount === 0) return true;
  if (
    stats.numberedRowCount >= 5 &&
    stats.finalCount < Math.ceil(stats.numberedRowCount / 2)
  ) {
    return true;
  }
  if (rawHangul >= 60 && stats.finalCount <= 2) return true;
  return false;
}

// ── 전체 병합 결과 중복 제거(§16) ───────────────────────────────────
// normalized 한국어 텍스트 기준. 공통 접미사(운동할 때/공부할 때)는
// 서로 다른 표현이므로 절대 병합하지 않는다.
export function mergeUnitResults(primary, fallback) {
  const out = [...(primary || [])];
  const seen = new Set(out.map(normKey));
  for (const s of fallback || []) {
    const key = normKey(s);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

// ── 최종 후보 정리(§18) ─────────────────────────────────────────────
// MULTI-PASS 병합/중복 제거 단계에서만 적용한다(획득 단계·PASS 구조·
// confidence 기준은 건드리지 않는다). 비교 정규화는 공백 차이·번호·
// 불필요 punctuation·OCR 중간 숫자 garbage만 제거하며, 문장의 실제
// 단어를 임의로 수정하거나 새 문장을 생성하지 않는다.

// 중복/부분문장 비교용 키: 공백·punctuation·숫자 제거(소문자).
export function compareKey(text) {
  return normKey(text).replace(/\d+/g, "");
}

// 병합 garbage 판정용 종결 어미 존재 여부(서술 구조 신호)
const SENTENCE_ENDING_RE =
  /(?:거예요|겠어요|었어요|았어요|갔어요|어요|아요|에요|예요|입니다|습니다|니까|까요|네요|군요|나요|거야)/u;

function hasSentenceEnding(text) {
  return SENTENCE_ENDING_RE.test(text || "");
}

// ── 두 문장이 붙은 OCR garbage 판정 ─────────────────────────────────
// (a) 중간에 떨어진 숫자 garbage를 기준으로 좌/우에 각각 서술 구조
//     (종결 어미)가 있는 형태. 예: "누나는 아빠집에갈거야. 40 친구는 ..."
// (b) 다른 정상 후보 2개 이상이 하나의 후보 안에 합쳐진 형태.
// 정상 개별 문장은 절대 garbage로 판정하지 않는다.
export function isMergedGarbage(text, otherKeys = []) {
  const t = (text || "").trim();
  if (!t) return false;

  // (a) 중간 숫자 garbage 좌/우에 각각 종결 어미
  const digitRe = /\d{1,4}/gu;
  let match;
  while ((match = digitRe.exec(t))) {
    const left = t.slice(0, match.index);
    const right = t.slice(match.index + match[0].length);
    if (
      hasSentenceEnding(left) &&
      hasSentenceEnding(right) &&
      countHangul(left) >= 3 &&
      countHangul(right) >= 3
    ) {
      return true;
    }
  }

  // (b) 다른 정상 후보 2개 이상이 합쳐진 형태
  const key = compareKey(t);
  if (key.length >= 12) {
    let contained = 0;
    for (const otherKey of otherKeys) {
      if (
        otherKey &&
        otherKey !== key &&
        otherKey.length >= 6 &&
        key.includes(otherKey)
      ) {
        contained += 1;
        if (contained >= 2) return true;
      }
    }
  }
  return false;
}

// ── Preview 진단용 version marker(로직 무관) ────────────────────────
// 브라우저가 최신 cleanup 코드를 실행 중인지 확인하기 위한 상수.
// UI 노출 없음, DEV 콘솔에 페이지 로드 후 1회만 출력.
export const OCR_CLEANUP_VERSION = "cleanup-14to10-v1";
let __cleanupVersionLogged = false;

// ── 최종 후보 정리 ─────────────────────────────────────────────────
// items: [{ text, number?, bbox? }] (문자열도 허용).
// 1) 병합 garbage 제거 → 2) 부분문장 제거(다른 정상 후보의 의미 있는
// substring인 짧은 후보) → 3) 번호 정보가 2개 이상이면 원본 이미지
// 1→N 번호 순서로 안정 정렬(bbox/y 정보 없이도 번호로 복원).
export function refineFinalCandidates(items) {
  if (!__cleanupVersionLogged && import.meta.env && import.meta.env.DEV) {
    __cleanupVersionLogged = true;
    console.log("[listen-repeat cleanup version]", OCR_CLEANUP_VERSION);
  }
  const list = (items || [])
    .map((it) =>
      typeof it === "string"
        ? { text: it, number: null, bbox: null }
        : { text: it.text, number: it.number ?? null, bbox: it.bbox ?? null }
    )
    .filter((it) => (it.text || "").trim());

  const keys = list.map((it) => compareKey(it.text));

  // 1) 병합 garbage 제거
  const survivors = [];
  let garbageRemovedCount = 0;
  for (let i = 0; i < list.length; i++) {
    const otherKeys = keys.filter((_, j) => j !== i);
    if (isMergedGarbage(list[i].text, otherKeys)) {
      garbageRemovedCount += 1;
    } else {
      survivors.push(list[i]);
    }
  }

  // 2) 부분문장 제거 — 서로 다른 정상 문장은 절대 제거하지 않는다.
  const survivorKeys = survivors.map((it) => compareKey(it.text));
  const kept = [];
  const seenKeys = new Set();
  let fragmentRemovedCount = 0;
  for (let i = 0; i < survivors.length; i++) {
    const key = survivorKeys[i];
    // 같은 표현의 재등장(공백/번호/punctuation/숫자만 다른 형태)도 1개만 유지
    if (!key || seenKeys.has(key)) {
      fragmentRemovedCount += 1;
      continue;
    }
    const isFragment =
      key.length >= 2 &&
      survivorKeys.some(
        (other, j) => j !== i && other.length > key.length && other.includes(key)
      );
    if (isFragment) {
      fragmentRemovedCount += 1;
      continue;
    }
    seenKeys.add(key);
    kept.push(survivors[i]);
  }

  // 3) 원본 순서 복원: 번호 후보가 2개 이상이면 번호 오름차순 안정 정렬
  const numberedCount = kept.filter(
    (it) => it.number != null && it.number >= 1 && it.number <= 30
  ).length;
  let out = kept;
  if (numberedCount >= 2) {
    const rank = (it) =>
      it.number != null && it.number >= 1 && it.number <= 30
        ? it.number
        : Number.MAX_SAFE_INTEGER;
    out = kept
      .map((it, i) => ({ it, i }))
      .sort((a, b) => {
        const va = rank(a.it);
        const vb = rank(b.it);
        if (va !== vb) return va - vb;
        return a.i - b.i; // 같은 조건은 기존 순서 유지
      })
      .map((w) => w.it);
  }

  return {
    items: out,
    garbageRemovedCount,
    fragmentRemovedCount,
  };
}

// 문자열 배열 버전(legacy rescue 경로 등 메타 정보가 없는 입력용)
export function refineFinalSentences(list) {
  const res = refineFinalCandidates(list || []);
  return {
    sentences: res.items.map((it) => it.text),
    garbageRemovedCount: res.garbageRemovedCount,
    fragmentRemovedCount: res.fragmentRemovedCount,
  };
}

// ── 메인 엔진 ───────────────────────────────────────────────────────
// rawText: OCR RAW 문자열. structuredLines: Tesseract 라인 구조(선택)
//   [{ text, confidence, bbox: {x0,y0,x1,y1}, rowHeight }]
// 반환: { sentences, stats, needsFallback }
export function extractKoreanLearningUnits(rawText, structuredLines = null) {
  const useStructured =
    Array.isArray(structuredLines) &&
    structuredLines.some((l) => l && (l.text || "").trim());

  const stats = {
    rawLineCount: 0,
    layoutCandidateCount: 0,
    koreanCandidateCount: 0,
    numberedRowCount: 0,
    cleanerPassedCount: 0,
    dedupedCount: 0,
    finalCount: 0,
    rawHangulCount: 0,
    structured: !!useStructured,
  };

  // 1) 라인 소스 준비 — 구조 라인이 있으면 시각 행 단위를 그대로 사용.
  let sourceLines;
  if (useStructured) {
    stats.layoutCandidateCount = structuredLines.filter((l) => (l.text || "").trim()).length;
    sourceLines = structuredLines.map((l) => ({
      raw: (l.text || "").trim(),
      confidence: typeof l.confidence === "number" ? l.confidence : null,
      bbox: l.bbox && typeof l.bbox.y0 === "number" ? l.bbox : null,
    }));
  } else {
    sourceLines = splitEmbeddedNumberedLines(rawText || "")
      .split(/\r?\n/)
      .map((l) => ({ raw: l.trim(), confidence: null, bbox: null }));
  }
  stats.rawLineCount = sourceLines.length;
  stats.rawHangulCount = sourceLines.reduce((n, s) => n + countHangul(s.raw), 0);

  // 2) 줄 → 한국어 후보 레코드(영어/로마자/번호/잡문 제거)
  const records = [];
  for (const src of sourceLines) {
    const line = (src.raw || "").trim();
    if (!line) continue;
    const hadNumber = REPEAT_NUMBERED_RE.test(line);
    if (hadNumber) stats.numberedRowCount += 1;
    const korean = extractKoreanFromLine(stripLatinParenthetical(line));
    if (!korean || isNoiseLine(korean)) continue;
    // 한국어 비중 낮은 꼬리 노이즈 줄은 이 단계에서 제외(병합 오염 방지)
    const hangulCount = countHangul(korean);
    const nonSpace = korean.replace(/\s+/g, "").length;
    if (hangulCount < 2 || hangulCount / nonSpace < 0.5) continue;
    const text = cleanSentence(stripLeadingNumberAndNoise(korean));
    if (!text) continue;
    // 연속 중복 줄 제거(OCR이 같은 행을 두 번 내놓는 경우)
    if (records.length && normKey(records[records.length - 1].text) === normKey(text)) {
      continue;
    }
    records.push({
      text,
      hadNumber,
      number: hadNumber ? parseLineNumber(line) : null,
      confidence: src.confidence,
      bbox: src.bbox,
      stop: normKey(line).includes("말하기미션"),
    });
  }
  stats.koreanCandidateCount = records.length;
  const numberedRecords = records.filter((r) => r.hadNumber);
  const numberedMode = numberedRecords.length >= 3;

  // 3) 후보 단위 구성
  const units = [];
  if (numberedMode) {
    // 번호 반복 구조(§13): 각 번호 = 대표 학습 단위 1개.
    // 첫 번호 이전 줄은 제목/설명 영역(§12) → 제외.
    const blocks = [];
    let current = null;
    // 첫 실제 번호 행 이전의 번호 없는 한국어 줄("~할 때", "-기 위해서",
    // "이렇게 사용해요!" 등 제목/설명)은 rescue 대상에서 절대 제외한다.
    let seenFirstNumber = false;
    for (const rec of records) {
      if (rec.stop) break; // 말하기 미션 이후 전부 제외
      if (rec.hadNumber) {
        seenFirstNumber = true;
        if (current) blocks.push(current);
        current = {
          text: rec.text,
          hadNumber: true,
          number: rec.number,
          confidence: rec.confidence,
          bbox: rec.bbox,
        };
      } else if (
        current &&
        !endsSentence(current.text) &&
        !SHORT_EXPRESSION_SUFFIX_RE.test(current.text) &&
        countHangul(current.text) >= 5
      ) {
        // 잘린 문장 복원: 종결 없는 길이 충분한 블록에만 병합한다.
        // 중요: "밥을 먹을 때"처럼 그 자체로 완성된 짧은 학습 표현은
        // 다음 번호가 OCR에서 유실되더라도 다음 한국어 줄과 합치지 않는다.
        current.text = `${current.text} ${rec.text}`.trim();
      } else if (
        seenFirstNumber &&
        (endsSentence(rec.text) ||
          SHORT_EXPRESSION_SUFFIX_RE.test(rec.text) ||
          countHangul(rec.text) >= 8)
      ) {
        // 번호 마커만 OCR에서 깨지고 한국어 본문은 정상인 행을 살린다.
        // 단, 첫 번호 이후에만 허용한다(번호 유실 정상 문장 보존 유지).
        if (current) blocks.push(current);
        current = {
          text: rec.text,
          hadNumber: false,
          number: null,
          confidence: rec.confidence,
          bbox: rec.bbox,
        };
      }
      // 첫 번호 이전 줄(제목 영역)은 최종 품질 게이트에서 제외된다.
    }
    if (current) blocks.push(current);
    // 같은 번호가 여러 개면(제목 조각 + 실제 항목) 한국어가 더 많은 쪽을 남긴다.
    const byNumber = new Map();
    for (const block of blocks) {
      const key =
        block.number != null && block.number >= 1 && block.number <= 30
          ? `n${block.number}`
          : null;
      if (!key) {
        byNumber.set(`#${byNumber.size}`, block);
        continue;
      }
      const prev = byNumber.get(key);
      if (!prev) byNumber.set(key, block);
      else if (countHangul(block.text) > countHangul(prev.text)) byNumber.set(key, block);
    }
    units.push(...byNumber.values());
  } else {
    // 번호 없는 일반 페이지: 보수적 병합 — 앞 줄이 길고 종결 없는 경우만 합친다.
    // (짧은 표현 리스트 "밥을 먹을 때 / 운동할 때"를 잘못 합치지 않는다)
    const merged = [];
    for (const rec of records) {
      const last = merged[merged.length - 1];
      if (
        last &&
        countHangul(last.text) >= 8 &&
        !endsSentence(last.text) &&
        !rec.hadNumber
      ) {
        last.text = `${last.text} ${rec.text}`.trim();
      } else {
        merged.push({ ...rec });
      }
    }
    units.push(...merged);
  }

  // 4) 후보 필터 + 품질 게이트
  const passed = [];
  for (const unit of units) {
    const text = unit.text.replace(/\.{3,}|…/gu, " ").replace(/\s{2,}/g, " ").trim();
    if (!text) continue;
    if (!isUniversalCandidate(text, numberedMode)) continue;
    // Tesseract confidence는 색상/일러스트/굵은 폰트에서 실제 글자가
    // 정확해도 낮게 나오는 경우가 있다. 번호형 교재(numberedMode)에서는 이미
    // 한국어 품질 게이트를 통과했으므로 confidence만으로 정상 문장을
    // 버리지 않는다. 번호 없는 일반 페이지는 기존 보수적 기준(<55)을 유지한다.
    if (typeof unit.confidence === "number" && !numberedMode && unit.confidence < 55) {
      continue;
    }
    if (!numberedMode && scoreUnit(text, unit, numberedMode) < 25) continue;
    passed.push({ text, bbox: unit.bbox, hadNumber: unit.hadNumber, number: unit.number ?? null });
  }
  stats.cleanerPassedCount = passed.length;

  // 5) 읽기 순서 정렬(§17)
  const ordered = orderUnits(passed, useStructured);

  // 6) 중복 제거(§16)
  const seen = new Set();
  const sentences = [];
  const unitsMeta = [];
  for (const u of ordered) {
    // 최종 cleanText 확정: 명확한 OCR 한글 오인식만 보수적으로 보정.
    // 화면 표시와 TTS는 이 문자열을 함께 사용한다.
    const text = normalizeOcrKoreanText(u.text);
    const key = normKey(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    sentences.push(text);
    unitsMeta.push({ number: u.number ?? null, bbox: u.bbox ?? null });
  }
  stats.dedupedCount = sentences.length;
  stats.finalCount = sentences.length;

  return { sentences, unitsMeta, stats, needsFallback: shouldRunFallback(stats) };
}