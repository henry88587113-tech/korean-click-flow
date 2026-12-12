// 🎧 말문클릭 번호형 교재 ROW SLOT 최종 선택 전략.
// PASS A/B/C 후보 중 ROW NUMBER COLUMN(왼쪽 세로 번호 column, 최소 4개)이
// 감지되면 번호 y 위치로 row 영역을 나누고, row당 한국어 학습문장 "정확히 1개"만
// 선택한다(번호 1개 = 최종 문장 최대 1개). PASS fragment는 row의 best 선택을
// 돕는 용도로만 사용하고 별도 문장으로 추가하지 않는다.
// OCR 획득(Tesseract/PASS A/B/C/sliding)은 이 모듈이 건드리지 않는다.
// 번호 없는 일반 이미지는 generic cleanup 경로를 그대로 유지한다.
//
// §1 ROW NUMBER COLUMN 확정 — OCR 결과의 모든 숫자를 anchor로 쓰지 않는다.
// bbox x 위치로 "같은 왼쪽 세로 column에 정렬된 숫자들"만 ROW 번호로 인정한다.
// 상단 제목(반복 훈련 14), SET 3, 하단 페이지 번호(7 / 11)는 x가 column과
// 다르므로 제외된다. rowSlotCount는 확정 column의 순차 번호에서만 결정된다.

import {
  normKey,
  isMergedGarbage,
  stripLatinParenthetical,
} from "@/lib/koreanLearningExtractor";
import { extractKoreanFromLine, hasHangul, isNoiseLine } from "@/lib/listenRepeatUtils";
import { cleanSentence, stripLeadingNumberAndNoise } from "@/lib/listenRepeatFilter";
import { normalizeOcrKoreanText } from "@/lib/ocrSpellingUtils";

export const MAX_SLOT_NUMBER = 30;
export const MIN_ROW_ANCHORS = 4;
export const COLUMN_X_TOLERANCE = 0.06; // 같은 세로 column 판정 허용폭(이미지 폭 대비)
export const MAX_COLUMN_GAP = 2; // 누락 번호 보간 최대 gap(예: 1,2,3,4,6.. → 5 보간)
export const MAX_SPACING_RATIO = 2.5; // 세로 간격 균일성 허용비

function countHangulText(text) {
  return (text || "").match(/[가-힣]/g)?.length || 0;
}

function groupByNumberValue(cands) {
  const byNumber = new Map();
  for (const cand of cands || []) {
    const n = cand?.number;
    if (typeof n !== "number" || n < 1 || n > MAX_SLOT_NUMBER) continue;
    if (!normKey(cand.text)) continue;
    if (!byNumber.has(n)) byNumber.set(n, []);
    byNumber.get(n).push(cand);
  }
  return byNumber;
}

function makeDiag(allDetectedNumbers, column, ignored, interpolated) {
  return {
    allDetectedNumbers: [...allDetectedNumbers].sort((a, b) => a - b),
    rowNumberColumn: [...column],
    ignoredNumbers: [...ignored].sort((a, b) => a - b),
    interpolatedNumbers: [...interpolated].sort((a, b) => a - b),
  };
}

// gap ≤ MAX_COLUMN_GAP+1 체인: 누락 번호가 2개까지인 순차 구간을 하나로 본다.
// 예: 1,2,4,5,6,8,9,10 → 1..10 체인 / 1..10 + 14 → 1..10과 14 분리.
function longestNumberChain(values) {
  let bestChain = [];
  let chain = [];
  for (const v of values) {
    chain =
      chain.length && v - chain[chain.length - 1] <= MAX_COLUMN_GAP + 1
        ? [...chain, v]
        : [v];
    if (chain.length > bestChain.length) bestChain = chain;
  }
  return bestChain;
}

function notActivatedResult(allDetectedNumbers) {
  return {
    activated: false,
    byNumber: new Map(),
    numbers: [],
    yByNumber: new Map(),
    hasGeometry: false,
    hasColumnGeometry: false,
    diag: makeDiag(allDetectedNumbers, [], [], []),
  };
}

// 연속 run 앞뒤로 gap ≤ MAX_COLUMN_GAP+1 이내의 기존 값을 확장하고,
// 확정된 범위 내 누락 번호를 보간한다(§4).
// 예: [6,7,8,9,10] + {1,2,3,4} → [1..10], 5 보간 / [1..10]+{14} → [1..10].
function extendAndFillRun(run, availableValues) {
  const present = new Set(availableValues);
  const col = [...run];
  for (;;) {
    const head = col[0];
    let found = null;
    for (let g = 1; g <= MAX_COLUMN_GAP + 1; g++) {
      if (head - g >= 1 && present.has(head - g)) {
        found = head - g;
        break;
      }
    }
    if (found == null) break;
    col.unshift(found);
  }
  for (;;) {
    const tail = col[col.length - 1];
    let found = null;
    for (let g = 1; g <= MAX_COLUMN_GAP + 1; g++) {
      if (tail + g <= MAX_SLOT_NUMBER && present.has(tail + g)) {
        found = tail + g;
        break;
      }
    }
    if (found == null) break;
    col.push(found);
  }
  const out = [];
  for (let i = 0; i < col.length; i++) {
    out.push(col[i]);
    const next = col[i + 1];
    if (next != null && next - col[i] - 1 <= MAX_COLUMN_GAP) {
      for (let v = col[i] + 1; v < next; v++) out.push(v); // 누락 번호 보간
    }
  }
  return out;
}

// y 조건: anchor 위→아래 증가 + 세로 간격 대체로 일정(§2).
function validateColumnY(yByNumber, column) {
  const anchors = column.filter((v) => yByNumber.has(v));
  if (anchors.length < MIN_ROW_ANCHORS) return false;
  const gaps = [];
  let prevY = null;
  for (const v of anchors) {
    const y = yByNumber.get(v);
    if (prevY != null) {
      if (y <= prevY) return false; // y가 위→아래로 증가하지 않으면 번호형이 아니다
      gaps.push(y - prevY);
    }
    prevY = y;
  }
  if (gaps.length >= 2) {
    const ratio = Math.max(...gaps) / Math.min(...gaps);
    if (ratio > MAX_SPACING_RATIO) return false;
  }
  return true;
}

// 하나의 x cluster 안에서 유효한 ROW NUMBER COLUMN을 평가한다.
function evaluateColumnCluster(occurrences) {
  const yByNumber = new Map();
  for (const o of occurrences) {
    if (typeof o.y !== "number" || !Number.isFinite(o.y)) continue;
    const prev = yByNumber.get(o.value);
    if (prev == null || o.y < prev) yByNumber.set(o.value, o.y);
  }
  const values = [...yByNumber.keys()].sort((a, b) => a - b);
  if (values.length < MIN_ROW_ANCHORS) return null;
  const bestRun = longestNumberChain(values);
  if (bestRun.length < MIN_ROW_ANCHORS) return null;
  const column = extendAndFillRun(bestRun, values);
  if (!validateColumnY(yByNumber, column)) return null;
  // interpolatedNumbers: 탐지된 값에 없었던 번호(보간으로 복구된 번호)
  const interpolated = column.filter((v) => !values.includes(v));
  return { column, yByNumber, interpolated };
}

// x 위치 기반 cluster(§1): 같은 세로 column에 정렬된 숫자들끼리 묶는다.
function clusterOccurrencesByX(occurrences) {
  const sorted = [...occurrences].sort((a, b) => a.x - b.x);
  const clusters = [];
  let cur = null;
  for (const o of sorted) {
    if (cur && o.x - cur.maxX <= COLUMN_X_TOLERANCE) {
      cur.occurrences.push(o);
      cur.maxX = Math.max(cur.maxX, o.x);
    } else {
      cur = { occurrences: [o], minX: o.x, maxX: o.x };
      clusters.push(cur);
    }
  }
  return clusters;
}

// ── 번호형 교재 판정 ─────────────────────────────────────────────────
// candidates: [{ text, number, yRatio?, xRatio? }] (dedupe 완료 상태 권장).
// 1순위(x-column 모드): xRatio가 있는 숫자 후보로 세로 column을 cluster하고,
//    최소 4개 연속 + y 증가 + 간격 균일인 column을 확정한다.
//    rowSlotCount는 이 column의 순차 번호에서만 결정된다(§3).
// 폴백(값 기반): x 정보가 없는 입력(RAW-only PASS 등)은 연속 run +
//    작은 gap 확장으로 column을 복원한다. run 밖 값(예: 상단 14)은 제외된다.
export function detectNumberedRowMode(candidates) {
  const all = (candidates || []).filter((c) => {
    const n = c?.number;
    return (
      typeof n === "number" &&
      n >= 1 &&
      n <= MAX_SLOT_NUMBER &&
      !!normKey(c.text)
    );
  });
  const allDetectedNumbers = [...new Set(all.map((c) => c.number))].sort(
    (a, b) => a - b
  );
  const byNumber = groupByNumberValue(all);
  if (all.length < MIN_ROW_ANCHORS) return notActivatedResult(allDetectedNumbers);

  // §1 geometry 우선: bbox x로 ROW NUMBER COLUMN 확정.
  const xOccurrences = [];
  for (const cand of all) {
    if (
      typeof cand.xRatio === "number" &&
      Number.isFinite(cand.xRatio) &&
      typeof cand.yRatio === "number" &&
      Number.isFinite(cand.yRatio)
    ) {
      xOccurrences.push({ value: cand.number, x: cand.xRatio, y: cand.yRatio });
    }
  }
  if (new Set(xOccurrences.map((o) => o.value)).size >= MIN_ROW_ANCHORS) {
    let best = null;
    for (const cluster of clusterOccurrencesByX(xOccurrences)) {
      const ev = evaluateColumnCluster(cluster.occurrences);
      if (!ev) continue;
      if (
        !best ||
        ev.column.length > best.column.length ||
        (ev.column.length === best.column.length && cluster.minX < best.minX)
      ) {
        best = ev;
        best.minX = cluster.minX;
        best.maxX = cluster.maxX;
      }
    }
    if (best) {
      // column 밖 숫자(상단 제목/SET/페이지 번호) → 무시 목록(§8).
      // 같은 값이라도 column 밖 위치(footer 7 등)에서 읽힌 발생은 무시한다.
      const columnSet = new Set(best.column);
      const ignored = new Set();
      for (const o of xOccurrences) {
        if (
          !columnSet.has(o.value) ||
          o.x < best.minX - COLUMN_X_TOLERANCE ||
          o.x > best.maxX + COLUMN_X_TOLERANCE
        ) {
          ignored.add(o.value);
        }
      }
      for (const [n] of byNumber) {
        if (!columnSet.has(n)) ignored.add(n);
      }
      return {
        activated: true,
        byNumber,
        numbers: best.column,
        yByNumber: best.yByNumber,
        hasGeometry: true,
        hasColumnGeometry: true,
        diag: makeDiag(allDetectedNumbers, best.column, ignored, best.interpolated),
      };
    }
    // 유효 column 없음 → 값 기반 폴백으로 계속
  }

  // ── 값 기반 폴백(x 정보 없음): gap 허용 연속 체인 + 누락 번호 보간 ──
  const numbers = [...byNumber.keys()].sort((a, b) => a - b);
  const bestRun = longestNumberChain(numbers);
  if (bestRun.length < MIN_ROW_ANCHORS) return notActivatedResult(allDetectedNumbers);

  // y anchor 수집(같은 번호 후보 중 최상단 y 사용)
  const yByNumber = new Map();
  for (const [n, list] of byNumber) {
    const ys = list
      .map((c) => c.yRatio)
      .filter((y) => typeof y === "number" && Number.isFinite(y) && y >= 0 && y <= 1);
    if (ys.length) yByNumber.set(n, Math.min(...ys));
  }
  const column = extendAndFillRun(bestRun, numbers);
  const hasGeometry = column.filter((n) => yByNumber.has(n)).length >= 3;
  if (hasGeometry && !validateColumnY(yByNumber, column)) {
    return notActivatedResult(allDetectedNumbers);
  }
  // interpolatedNumbers: 탐지된 값에 없었던 번호(보간으로 복구된 번호)
  const interpolated = column.filter((n) => !numbers.includes(n));
  const ignored = numbers.filter((n) => !column.includes(n));
  return {
    activated: true,
    byNumber,
    numbers: column,
    yByNumber,
    hasGeometry,
    hasColumnGeometry: false,
    diag: makeDiag(allDetectedNumbers, column, ignored, interpolated),
  };
}

// ── slot 목록 + anchor y(빈 번호는 인접 anchor 간격으로 보간) ──────────
// slots는 확정된 ROW NUMBER COLUMN 그대로다(§3) — 페이지의 다른 숫자가
// 범위를 넓히지 않는다.
export function buildRowSlots(det) {
  const slots = [...(det.numbers || [])].sort((a, b) => a - b);
  const ys = new Map(det.yByNumber);
  const known = slots.filter((n) => ys.has(n));
  for (const n of slots) {
    if (ys.has(n)) continue;
    const prevKnown = [...known].reverse().find((k) => k < n);
    const nextKnown = known.find((k) => k > n);
    if (prevKnown != null && nextKnown != null) {
      const prevY = ys.get(prevKnown);
      const nextY = ys.get(nextKnown);
      ys.set(n, prevY + ((nextY - prevY) * (n - prevKnown)) / (nextKnown - prevKnown));
    } else if (nextKnown != null) {
      const after = known.find((k) => k > nextKnown);
      const spacing = after != null ? ys.get(after) - ys.get(nextKnown) : 0.1;
      ys.set(n, Math.max(0, ys.get(nextKnown) - spacing));
    } else if (prevKnown != null) {
      const before = [...known].reverse().find((k) => k < prevKnown);
      const spacing = before != null ? ys.get(prevKnown) - ys.get(before) : 0.1;
      ys.set(n, Math.min(1, ys.get(prevKnown) + spacing));
    }
  }
  return { slots, ys };
}

// ── row 영역: 인접 anchor 중간 경계(고정 등분 금지) ──────────────────
export function buildRowRegions(slots, ys) {
  const sorted = [...slots].sort((a, b) => a - b);
  const regions = new Map();
  for (let i = 0; i < sorted.length; i++) {
    const y = ys.get(sorted[i]);
    const prevY = i > 0 ? ys.get(sorted[i - 1]) : null;
    const nextY = i < sorted.length - 1 ? ys.get(sorted[i + 1]) : null;
    regions.set(sorted[i], {
      y0: prevY == null ? 0 : (prevY + y) / 2,
      y1: nextY == null ? 1 : (y + nextY) / 2,
    });
  }
  return regions;
}

// ── 후보를 row에 배치 ────────────────────────────────────────────────
// 1순위: 후보의 번호 = slot 번호. 2순위(geometry 있을 때): bbox y가
// 속한 row 영역. 어느 쪽도 아니면 fragment는 배치되지 않는다(선택 보조 불가).
export function assignCandidatesToRows(candidates, slots, ys, hasGeometry) {
  const regions = buildRowRegions(slots, ys);
  const slotSet = new Set(slots);
  const rows = new Map(slots.map((n) => [n, []]));
  const unassigned = [];
  for (const cand of candidates || []) {
    const n = cand?.number;
    if (typeof n === "number" && slotSet.has(n)) {
      rows.get(n).push(cand);
      continue;
    }
    if (hasGeometry && typeof cand?.yRatio === "number" && Number.isFinite(cand.yRatio)) {
      let assigned = false;
      for (const [slot, region] of regions) {
        const below = cand.yRatio < region.y1 || (region.y1 === 1 && cand.yRatio <= 1);
        if (cand.yRatio >= region.y0 && below) {
          rows.get(slot).push(cand);
          assigned = true;
          break;
        }
      }
      if (assigned) continue;
    }
    unassigned.push(cand);
  }
  return { rows, regions, unassigned };
}

// ── row당 최종 1문장 선택 ────────────────────────────────────────────
// 기준: 병합 garbage 제외 → 한국어 음절 수(전체 표현 우선) → 비공백 길이
// → 번호 일치. 서로 다른 정상 문장은 절대 제거하지 않는다(row 단위 선택).
export function selectRowBest(rowCandidates, allCandidateKeys) {
  const eligible = (rowCandidates || []).filter((cand) => {
    const key = normKey(cand?.text);
    if (!key || !hasHangul(cand.text)) return false;
    if (isMergedGarbage(cand.text, allCandidateKeys || [])) return false;
    return true;
  });
  if (!eligible.length) return null;
  eligible.sort((a, b) => {
    const hangulDiff = countHangulText(b.text) - countHangulText(a.text);
    if (hangulDiff) return hangulDiff;
    const lenDiff =
      b.text.replace(/\s+/g, "").length - a.text.replace(/\s+/g, "").length;
    if (lenDiff) return lenDiff;
    return (a.number != null ? -1 : 1) - (b.number != null ? -1 : 1);
  });
  return eligible[0].text;
}

// ── 누락 slot 복구(geometry 없는 모드): 수집 RAW에서 해당 번호 행 재추출 ──
// 추가 OCR 호출 없이, 이미 읽힌 RAW에서 번호 행만 찾아 정제한다.
export function findNumberedLineSentence(rawTexts, slotNumber) {
  const re = new RegExp(`^[\\s]*[([]?${slotNumber}[)\\].、．]?[\\s]+\\S`);
  for (const raw of rawTexts || []) {
    for (const line of (raw || "").split(/\r?\n/)) {
      if (!re.test(line || "")) continue;
      const korean = extractKoreanFromLine(stripLatinParenthetical(line));
      if (!korean || isNoiseLine(korean)) continue;
      const text = cleanSentence(stripLeadingNumberAndNoise(korean));
      if (!text || !hasHangul(text) || isNoiseLine(text)) continue;
      return normalizeOcrKoreanText(text);
    }
  }
  return null;
}