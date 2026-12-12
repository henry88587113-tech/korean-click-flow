// 🎧 말문클릭 MULTI-PASS OCR 획득 엔진(공통, 브라우저 전용).
// 한 번의 전체페이지 OCR에 의존하지 않고 누락 행을 복구한다:
//   PASS A — 원본 전체 페이지 OCR(kor, AUTO)
//   PASS B — canvas 전처리(1.75x upscale + grayscale + contrast) 후 전체 OCR
//            (kor + kor+eng 병합 — 영어/로마자 섞인 교재에서 한국어 인식률 보완)
//   PASS C — A·B로 한국어 후보가 부족할 때만 실행. 고정 등분 대신
//            25% 높이 window + 35% overlap 슬라이딩 밴드를 SPARSE_TEXT로 OCR.
// 후처리(한국어 정제/영어·로마자 제거/중복 제거)는 koreanLearningExtractor가
// 그대로 담당하며, 이 모듈은 "실제로 읽힌 텍스트"만 모아 전달한다.
// 실제로 읽히지 않은 문장을 억지로 만들지 않는다(§6).

import {
  extractKoreanLearningUnits,
  mergeUnitResults,
  normKey,
  compareKey,
  isMergedGarbage,
  isJunkTitleLine,
  stripLatinParenthetical,
  refineFinalCandidates,
  refineFinalSentences,
} from "@/lib/koreanLearningExtractor";
import {
  extractTextbookExamples,
  buildPracticeSentences,
  extractRepeatTraining,
  REPEAT_NUMBERED_RE,
  stripLeadingNumberAndNoise,
  cleanSentence,
  isMetaLine,
} from "@/lib/listenRepeatFilter";
import { hasHangul, isNoiseLine, extractKoreanFromLine } from "@/lib/listenRepeatUtils";
import {
  detectNumberedRowMode,
  buildRowSlots,
  assignCandidatesToRows,
  selectRowBest,
  findNumberedLineSentence,
} from "@/lib/numberedRowSlots";

// §3 보조 rescue: 반복훈련/말하기미션 헤더 없이도 번호 행(3개 이상)만으로
// 짧은 학습 표현(~할 때)을 복구한다. koreanLearningExtractor의 번호 모드와
// 같은 허용 기준(한글 2자 이상)이며, 노이즈/제목/메타 줄은 제외한다.
export function extractNumberedExamplesLenient(rawText) {
  const numberedLines = [];
  for (const line of (rawText || "").split(/\r?\n/)) {
    const t = (line || "").trim();
    if (t && REPEAT_NUMBERED_RE.test(t)) numberedLines.push(t);
  }
  if (numberedLines.length < 3) return [];
  const out = [];
  const seen = new Set();
  for (const line of numberedLines) {
    const korean = extractKoreanFromLine(stripLatinParenthetical(line));
    if (!korean || isNoiseLine(korean)) continue;
    const text = cleanSentence(stripLeadingNumberAndNoise(korean));
    if (!text || !hasHangul(text)) continue;
    if (isMetaLine(text) || isJunkTitleLine(text)) continue;
    const hangul = (text.match(/[가-힣]/g) || []).length;
    const nonSpace = text.replace(/\s+/g, "").length || 1;
    if (hangul < 2 || hangul / nonSpace < 0.6) continue;
    if ((text.match(/\d/g) || []).length >= 3) continue;
    const key = normKey(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

export const PASS_C_WINDOW = 0.25; // 밴드 높이(이미지 높이의 25%)
export const PASS_C_OVERLAP = 0.35; // 35% overlap → step = window * 0.65
export const PASS_C_SCALE = 1.5;

const PSM = {
  AUTO: "3",
  SPARSE_TEXT: "11",
};

// Tesseract.js worker.recognize()의 실제 반환값은 보통
// { data: { text, blocks, ... } } 형태다. 테스트/호출부에서 이미 data만
// 넘기는 경우도 있으므로 두 형태를 모두 안전하게 허용한다.
export function unwrapOcrData(result) {
  if (result && typeof result === "object" && result.data && typeof result.data === "object") {
    return result.data;
  }
  return result && typeof result === "object" ? result : {};
}

// Tesseract 결과 → 시각 행(라인) 구조. blocks 미제공 시 [] (text-only 모드).
// words: ROW NUMBER COLUMN 판정용 번호 토큰 bbox(획득 로직 무변경, 읽기만 추가).
export function collectOcrLines(data) {
  const out = [];
  for (const block of data?.blocks || []) {
    for (const para of block?.paragraphs || []) {
      for (const line of para?.lines || []) {
        if (!line || !line.text || !line.text.trim() || !line.bbox) continue;
        out.push({
          text: line.text,
          confidence: typeof line.confidence === "number" ? line.confidence : null,
          bbox: line.bbox,
          rowHeight: line.rowAttributes?.row_height ?? null,
          words: (line.words || [])
            .filter((w) => w && (w.text || "").trim() && w.bbox)
            .map((w) => ({ text: w.text || "", bbox: w.bbox })),
        });
      }
    }
  }
  return out;
}

// 라인별 "첫 번호 토큰 word"의 x center(정규화). ROW NUMBER COLUMN 판정용.
// 상단 제목(반복 훈련 14)/SET 3/페이지 번호(7 / 11)의 번호는 줄 오른쪽에 있어
// column x와 다르게 잡힌다. bbox는 extractKoreanLearningUnits가 그대로
// 전달하므로 참조 동일성으로 매칭된다.
const OCR_NUMBER_TOKEN_RE = /^(?:[[(]?)?(?:\d{1,2}|[①-⑳⓪⑴-⑼])(?:[).、．])?$/u;

function computeNumberXByBbox(lines, imgWidth) {
  const map = new Map();
  if (!Array.isArray(lines) || !imgWidth) return map;
  for (const line of lines) {
    if (!line?.bbox) continue;
    for (const w of line.words || []) {
      const t = (w.text || "").trim();
      if (t && OCR_NUMBER_TOKEN_RE.test(t) && w.bbox) {
        map.set(line.bbox, (w.bbox.x0 + w.bbox.x1) / 2 / imgWidth);
        break;
      }
    }
  }
  return map;
}

// ── 슬라이딩 밴드(고정 등분 금지) ────────────────────────────────────
// normalized 좌표. 5행/10행/15행 이미지 모두 대응: window 높이의
// 65% step으로 위→아래 sliding, 마지막 밴드는 항상 하단까지 덮는다.
export function buildSlidingBands() {
  const step = PASS_C_WINDOW * (1 - PASS_C_OVERLAP);
  const bands = [];
  let y = 0;
  for (;;) {
    if (y + PASS_C_WINDOW >= 1) {
      // 마지막 밴드는 항상 window 크기를 유지하며 하단까지 덮는다
      bands.push({ y0: Math.max(0, 1 - PASS_C_WINDOW), y1: 1 });
      break;
    }
    bands.push({ y0: y, y1: y + PASS_C_WINDOW });
    y += step;
  }
  return bands;
}

// ── canvas 전처리: upscale + grayscale + contrast ────────────────────
// jsdom 등 2d context가 없는 환경에서는 원본을 그대로 돌려준다.
export function enhanceCanvas(canvas, scale = 1.75) {
  const srcCtx = canvas?.getContext?.("2d");
  if (!srcCtx || !canvas.width || !canvas.height) return canvas;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(canvas.width * scale));
  out.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = out.getContext("2d");
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  applyGrayscaleContrast(out);
  return out;
}

function applyGrayscaleContrast(canvas) {
  try {
    const ctx = canvas.getContext("2d");
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = Math.max(0, Math.min(255, (g - 128) * 1.35 + 128));
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    // canvas 오염 등으로 전처리 실패 시 원본 그대로 사용
  }
}

// 밴드 슬라이스 + 가벼운 전처리 후 재OCR 대상 canvas
export function sliceBandCanvas(canvas, band, scale = PASS_C_SCALE) {
  const srcCtx = canvas?.getContext?.("2d");
  if (!srcCtx || !canvas.width || !canvas.height) return canvas;
  const sy = Math.max(0, Math.round(canvas.height * band.y0));
  const sh = Math.max(1, Math.round(canvas.height * (band.y1 - band.y0)));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(canvas.width * scale));
  out.height = Math.max(1, Math.round(sh * scale));
  const ctx = out.getContext("2d");
  if (!ctx) return canvas;
  ctx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, out.width, out.height);
  applyGrayscaleContrast(out);
  return out;
}

// ── 누락 복구 판정(§6) ───────────────────────────────────────────────
// 간단한 2~3문장 이미지에는 과잉 pass를 실행하지 않는다.
export function isInsufficient({ stats = {}, finalCount = 0 } = {}) {
  if (stats.rawHangulCount >= 25 && finalCount === 0) return true;
  const numberedRows = stats.numberedRowCount || 0;
  if (numberedRows >= 5 && finalCount < Math.ceil(numberedRows * 0.8)) return true;
  // 실제 교재는 8~10개 행이 있어도 번호/색상/그림 때문에 6개 정도만
  // 1차 추출되는 경우가 있다. 6개를 "충분"으로 오판해 PASS C를 건너뛰지 않는다.
  if (stats.rawHangulCount >= 50 && finalCount <= 8) return true;
  if ((stats.rawLineCount || 0) >= 10 && finalCount <= 8) return true;
  return false;
}

// ── 접두어 변형 흡수 ─────────────────────────────────────────────────
// 슬라이딩 경계에서 일부만 읽힌 변형("노래할")이 완성형("노래할 때")에
// 흡수된다. 완전히 다른 표현(운동할 때/공부할 때)은 절대 건드리지 않는다.
export function dropSubsumedVariants(list) {
  const keys = (list || []).map((t) => normKey(t));
  return (list || []).filter((_, i) => {
    const key = keys[i];
    if (key.length < 2) return true;
    return !keys.some(
      (other, j) => j !== i && other.length > key.length && other.startsWith(key)
    );
  });
}

function dedupeCandidates(cands) {
  const seen = new Set();
  const out = [];
  for (const cand of cands) {
    const key = normKey(cand.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(cand);
  }
  return out;
}

// ── MULTI-PASS 오케스트레이터 ────────────────────────────────────────
// recognize(canvas, lang, psm)는 Tesseract RecognizeResult({ data }) 또는 data 자체를 반환할 수 있다.
// onProgress(progress, stage) — stage: "문장 찾는 중" | "누락 문장 확인 중".
export async function runMultiPassOcr({ canvas, recognize, onProgress }) {
  const diag = {
    passA_textLength: 0,
    passA_rawLines: 0,
    passA_finalCount: 0,
    passB_textLength: 0,
    passB_rawLines: 0,
    passB_finalCount: 0,
    passC_regions: 0,
    passC_textLength: 0,
    passC_rawLines: 0,
    passC_finalCount: 0,
    legacyRescueUsed: false,
    fullImageRetry: false,
  };
  const stage = (p, s) => onProgress?.(p, s);
  const rawTexts = [];
  const candidates = []; // { text, pass }
  const passKeys = { A: new Set(), B: new Set(), C: new Set() };
  let lastStats = null;

  // 한 pass의 RAW를 후처리 엔진에 통과시켜 후보를 수집한다.
  // §6 fail-open: 구조 라인 파싱(confidence 게이트 등)이 0건을 내더라도
  // RAW text 기반 추출은 항상 병행 수집해 구조 파싱 실패만으로 전체를
  // 버리지 않는다. 구조/RAW 후보는 모두 병합되고 dedup는 마지막에 1회.
  const heightOf = (c) =>
    c && typeof c.height === "number" && c.height > 0 ? c.height : null;
  const widthOf = (c) =>
    c && typeof c.width === "number" && c.width > 0 ? c.width : null;
  const collectPass = (tag, text, lines, imgHeight, imgWidth) => {
    rawTexts.push(text);
    const numberXByBbox = computeNumberXByBbox(lines, imgWidth);
    const attempts = [];
    if (lines && lines.length) {
      attempts.push(extractKoreanLearningUnits(text, lines));
    }
    attempts.push(extractKoreanLearningUnits(text, null));
    let best = attempts[attempts.length - 1];
    for (const result of attempts) {
      const meta = Array.isArray(result.unitsMeta) ? result.unitsMeta : [];
      result.sentences.forEach((s, i) => {
        const bbox = meta[i]?.bbox ?? null;
        // yRatio: 자기 pass 이미지 높이 기준 정규화 y(row slot 배치용)
        const yRatio =
          bbox && typeof imgHeight === "number" && imgHeight > 0
            ? (bbox.y0 + bbox.y1) / 2 / imgHeight
            : null;
        // xRatio: 번호 토큰 word x center(ROW NUMBER COLUMN 판정용)
        const xRatio = bbox ? numberXByBbox.get(bbox) ?? null : null;
        passKeys[tag].add(normKey(s));
        candidates.push({
          text: s,
          pass: tag,
          number: meta[i]?.number ?? null,
          bbox,
          yRatio,
          xRatio,
        });
      });
      if (result.sentences.length > best.sentences.length) best = result;
    }
    lastStats = best.stats;
    return best.stats.finalCount;
  };

  // PASS A — 원본 전체 페이지(kor)
  stage(0.05, "문장 찾는 중");
  const aResult = await recognize(canvas, "kor", PSM.AUTO);
  const aData = unwrapOcrData(aResult);
  const aLines = collectOcrLines(aData);
  const aText = aData?.text || "";
  collectPass(
    "A",
    aText,
    aLines.length ? aLines : null,
    heightOf(canvas),
    widthOf(canvas)
  );
  diag.passA_textLength = aText.length;
  diag.passA_rawLines = aLines.length;
  diag.passA_finalCount = lastStats.finalCount;
  let sufficient = !isInsufficient({
    stats: lastStats,
    finalCount: lastStats.finalCount,
  });

  // PASS B — 전처리 전체 페이지(kor + kor+eng 병합)
  let enhanced = null;
  if (!sufficient) {
    stage(0.4, "누락 문장 확인 중");
    enhanced = enhanceCanvas(canvas);
    const bKorResult = await recognize(enhanced, "kor", PSM.AUTO);
    const bKorData = unwrapOcrData(bKorResult);
    const bKorLines = collectOcrLines(bKorData);
    diag.passB_textLength += (bKorData?.text || "").length;
    const bKorCount = collectPass(
      "B",
      bKorData?.text || "",
      bKorLines.length ? bKorLines : null,
      heightOf(enhanced),
      widthOf(enhanced)
    );
    diag.passB_rawLines = bKorLines.length;
    const bMixedResult = await recognize(enhanced, "kor+eng", PSM.AUTO);
    const bMixedData = unwrapOcrData(bMixedResult);
    const bMixedLines = collectOcrLines(bMixedData);
    diag.passB_textLength += (bMixedData?.text || "").length;
    const bMixedCount = collectPass(
      "B",
      bMixedData?.text || "",
      bMixedLines.length ? bMixedLines : null,
      heightOf(enhanced),
      widthOf(enhanced)
    );
    diag.passB_rawLines += bMixedLines.length;
    diag.passB_finalCount = bKorCount + bMixedCount;
    // A∪B 병합 기준으로 재판정
    const mergedSoFar = dedupeCandidates(candidates);
    sufficient = !isInsufficient({
      stats: lastStats,
      finalCount: mergedSoFar.length,
    });
  }

  // PASS C — 슬라이딩 밴드(그래도 부족할 때만)
  if (!sufficient) {
    stage(0.6, "누락 문장 확인 중");
    const bands = buildSlidingBands();
    diag.passC_regions = bands.length;
    const base = enhanced || canvas;
    for (let i = 0; i < bands.length; i++) {
      const slice = sliceBandCanvas(base, bands[i]);
      try {
        const cResult = await recognize(slice, "kor", PSM.SPARSE_TEXT);
        const cData = unwrapOcrData(cResult);
        const cText = cData?.text || "";
        diag.passC_textLength += cText.length;
        const cRawLines = cText
          .split(/\r?\n/)
          .filter((l) => l.trim()).length;
        const cCount = collectPass("C", cText, null);
        diag.passC_rawLines += cRawLines;
        diag.passC_finalCount = (diag.passC_finalCount || 0) + cCount;
      } finally {
        if (slice !== base) {
          slice.width = 0;
          slice.height = 0;
        }
      }
      stage(0.6 + 0.38 * ((i + 1) / bands.length), "누락 문장 확인 중");
    }
  }

  if (enhanced && enhanced !== canvas) {
    enhanced.width = 0;
    enhanced.height = 0;
  }

  // 병합(§5): 같은 문장은 1개만, 다른 표현은 모두 유지.
  // 최종 선택 전략:
  //   A. 번호형 교재(번호 anchor ≥4 연속 + y 증가) → ROW SLOT 모드:
  //      번호 y 기준 row 경계에서 row당 한국어 학습문장 정확히 1개.
  //      PASS fragment는 best 선택 보조로만 사용되고 별도 문장으로 추가되지 않는다.
  //   B. 번호 없는 일반 이미지 → 기존 generic cleanup(§18) 경로 유지.
  const ordered = dedupeCandidates(candidates);
  const rowDet = detectNumberedRowMode(ordered);
  let final;
  let garbageRemovedCount = 0;
  let fragmentRemovedCount = 0;
  const rowDiag = {
    numberedRowMode: false,
    allDetectedNumbers: [],
    rowNumberColumn: [],
    ignoredNumbers: [],
    interpolatedNumbers: [],
    detectedNumbers: [],
    rowSlotCount: 0,
    rowCandidatesByNumber: {},
    rowRescuedNumbers: [],
  };

  if (rowDet.activated) {
    const { slots, ys } = buildRowSlots(rowDet);
    const { rows, regions } = assignCandidatesToRows(
      ordered,
      slots,
      ys,
      rowDet.hasGeometry
    );
    const allKeys = ordered.map((c) => compareKey(c.text));
    const bestBySlot = new Map();
    const missing = [];
    for (const slot of slots) {
      const best = selectRowBest(rows.get(slot), allKeys);
      if (best) bestBySlot.set(slot, best);
      else missing.push(slot);
    }
    // 누락 복구 단위는 페이지가 아니라 "빈 번호 row".
    for (const slot of missing.slice(0, 5)) {
      let rescued = null;
      if (rowDet.hasGeometry) {
        const region = regions.get(slot);
        if (region) {
          const band = {
            y0: Math.max(0, region.y0 - 0.02),
            y1: Math.min(1, region.y1 + 0.02),
          };
          const base = enhanced || canvas;
          const slice = sliceBandCanvas(base, band);
          try {
            for (const lang of ["kor", "kor+eng"]) {
              const r = await recognize(slice, lang, PSM.AUTO);
              const d = unwrapOcrData(r);
              const sents = extractKoreanLearningUnits(d?.text || "", null).sentences;
              rescued = selectRowBest(
                sents.map((s) => ({ text: s, number: null })),
                allKeys
              );
              if (rescued) break;
            }
          } finally {
            if (slice !== base) {
              slice.width = 0;
              slice.height = 0;
            }
          }
        }
      } else {
        // geometry 없음: 추가 OCR 없이 수집 RAW의 해당 번호 행만 재추출
        rescued = findNumberedLineSentence(rawTexts, slot);
      }
      if (rescued) {
        bestBySlot.set(slot, rescued);
        rowDiag.rowRescuedNumbers.push(slot);
      }
    }
    final = slots.filter((s) => bestBySlot.has(s)).map((s) => bestBySlot.get(s));
    let removedGarbage = 0;
    for (const c of ordered) {
      if (normKey(c.text) && isMergedGarbage(c.text, allKeys)) removedGarbage += 1;
    }
    garbageRemovedCount = removedGarbage;
    fragmentRemovedCount = ordered.length - removedGarbage - final.length;
    rowDiag.numberedRowMode = true;
    rowDiag.allDetectedNumbers = rowDet.diag?.allDetectedNumbers || [];
    rowDiag.detectedNumbers = [...rowDet.numbers];
    rowDiag.rowNumberColumn = rowDet.diag?.rowNumberColumn || [];
    rowDiag.ignoredNumbers = rowDet.diag?.ignoredNumbers || [];
    rowDiag.interpolatedNumbers = rowDet.diag?.interpolatedNumbers || [];
    rowDiag.rowSlotCount = slots.length;
    for (const [slot, list] of rows) {
      rowDiag.rowCandidatesByNumber[slot] = list.map((c) => c.text);
    }
  } else {
    const refined = refineFinalCandidates(ordered);
    final = refined.items.map((c) => c.text);
    garbageRemovedCount = refined.garbageRemovedCount;
    fragmentRemovedCount = refined.fragmentRemovedCount;
  }

  // §3 fail-safe: MULTI-PASS 최종 0건이면 기존 안정화된 legacy 직접 추출을
  // rescue로 사용한다. 지금까지 수집한 RAW text에 legacy 필터를 그대로
  // 적용하므로 추가 OCR 호출은 없다. 예전에 4~5개가 나오던 이미지가
  // 새 엔진에서 0개가 되는 것을 원천 차단한다.
  if (final.length === 0) {
    const rawAll = rawTexts.join("\n");
    const rescue = [];
    for (const legacyExtract of [
      extractNumberedExamplesLenient, // 번호 행 헤더 없이 복구(짧은 표현 허용)
      extractRepeatTraining, // 반복 훈련/번호 블록 — 짧은 표현(~할 때) 허용 경로
      extractTextbookExamples,
      buildPracticeSentences,
    ]) {
      try {
        const out = legacyExtract(rawAll);
        rescue.push(...(Array.isArray(out) ? out : out?.sentences || []));
      } catch {
        // legacy rescue 일부 실패는 무시하고 다음 필터로 계속
      }
    }
    if (rescue.length) {
      const cleanedRescue = refineFinalSentences(
        mergeUnitResults([], rescue).filter((s) => s.trim())
      );
      final = cleanedRescue.sentences;
      garbageRemovedCount += cleanedRescue.garbageRemovedCount;
      fragmentRemovedCount += cleanedRescue.fragmentRemovedCount;
      diag.legacyRescueUsed = true;
    }
  }

  // 어떤 pass가 누락 문장을 복구했는지(개발 진단, §9)
  const recoveredBy = { B: 0, C: 0 };
  for (const s of final) {
    const key = normKey(s);
    if (!passKeys.A.has(key)) {
      if (passKeys.B.has(key)) recoveredBy.B += 1;
      else if (passKeys.C.has(key)) recoveredBy.C += 1;
    }
  }

  const stats = {
    ...(lastStats || {}),
    ...diag,
    ...rowDiag,
    mergedRawCandidates: candidates.length,
    extractorInputCount: candidates.length,
    koreanCandidates: ordered.length,
    garbageRemovedCount,
    fragmentRemovedCount,
    deduped: final.length,
    finalCount: final.length,
    recoveredBy,
  };
  if (import.meta.env && import.meta.env.DEV) {
    console.debug("[listen-repeat OCR multi-pass]", stats);
  }
  return { sentences: final, rawText: rawTexts.join("\n"), stats };
}