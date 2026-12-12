// F-1 듣고 따라 말하기 V1 — 브라우저 전용 글자 추출.
// Tesseract.js(이미지 OCR) + pdfjs-dist(PDF 텍스트 레이어 → 스캔 PDF는 canvas OCR fallback).
// 유료 OCR API / 서버 업로드 없음. 모든 처리는 사용자 브라우저에서만 진행.
// RAW 획득은 MULTI-PASS(multiPassOcr.js): 원본 전체 → 전처리 전체(kor+kor+eng)
// → 슬라이딩 밴드 순서로 누락 행을 복구한다. 학습문장 선별은
// koreanLearningExtractor(공통 후처리)가 담당한다.
// OCR worker는 완료/취소/언마운트 시 반드시 terminate한다.

import { MAX_PDF_PAGES } from "@/lib/listenRepeatUtils";
import { runMultiPassOcr } from "@/lib/multiPassOcr";
import { extractKoreanLearningUnits } from "@/lib/koreanLearningExtractor";

// Legacy F-1D 중앙 예문영역. 예전 말문클릭 교재 레이아웃 호환용 fallback으로만
// 사용한다. 현재 직접 업로드는 다양한 이미지가 들어오므로 전체 이미지를 먼저 OCR한다.
export const EXAMPLE_REGION = { x0: 0.05, x1: 0.97, y0: 0.21, y1: 0.83 };

let activeWorker = null;

// 페이지 언마운트/취소 시 진행 중인 OCR worker를 즉시 정리.
export function cancelActiveExtraction() {
  if (activeWorker) {
    try {
      activeWorker.terminate();
    } catch {
      // terminate 실패는 무시 (이미 정리됨)
    }
    activeWorker = null;
  }
}

// 언어별 worker를 지연 생성하고 종료 시 모두 정리한다.
// kor: 기본. kor+eng: 영어/로마자 섞인 교재의 한국어 인식률 보완용(필요할 때만).
async function withOcrWorkers(run) {
  const { createWorker } = await import("tesseract.js");
  const workers = new Map();
  const getWorker = async (lang) => {
    if (!workers.has(lang)) {
      const worker = await createWorker(lang, 1, {});
      activeWorker = worker;
      workers.set(lang, worker);
    }
    return workers.get(lang);
  };
  // PSM: 전체 페이지 AUTO(3), 밴드 SPARSE_TEXT(11). 존재하는 실제 값만 사용.
  const recognize = async (canvas, lang = "kor", psm = "3") => {
    const worker = await getWorker(lang);
    if (psm && psm !== "3") {
      await worker.setParameters({ tessedit_pageseg_mode: psm });
    }
    // Tesseract.js v5: text와 blocks(구조 라인)를 항상 함께 요청한다.
    // 구조 출력 요청으로 raw text가 누락되는 구성을 원천 차단한다.
    const out = await worker.recognize(canvas, {}, { text: true, blocks: true });
    if (psm && psm !== "3") {
      await worker.setParameters({ tessedit_pageseg_mode: "3" });
    }
    return out;
  };
  try {
    return await run(recognize);
  } finally {
    for (const worker of workers.values()) {
      try {
        await worker.terminate();
      } catch {
        // 이미 종료된 경우 무시
      }
    }
    workers.clear();
    activeWorker = null;
  }
}

// File → 이미지 소스. createImageBitmap 실패 시 object URL + Image로 복구한다(§4).
async function loadImageSource(file) {
  try {
    return await createImageBitmap(file);
  } catch {
    // 아래 Image fallback으로 계속
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("이미지를 읽지 못했어요."));
    };
    img.src = url;
  });
}

// 파일(이미지) → 원본 전체 canvas(재시도용). 긴 변은 2000px로 축소한다.
async function fileToFullCanvas(file) {
  const source = await loadImageSource(file);
  try {
    const scale = source.width > 2000 ? 2000 / source.width : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    try {
      source.close?.();
    } catch {
      // 무시
    }
  }
}

// 파일(이미지) → 중앙 예문영역 crop canvas. normalized 비율 crop이므로
// 모바일 고해상도 이미지에서도 동일하게 동작한다.
async function fileToCroppedCanvas(file) {
  const bitmap = await loadImageSource(file);
  try {
    const sx = Math.round(bitmap.width * EXAMPLE_REGION.x0);
    const sy = Math.round(bitmap.height * EXAMPLE_REGION.y0);
    const sw = Math.round(bitmap.width * (EXAMPLE_REGION.x1 - EXAMPLE_REGION.x0));
    const sh = Math.round(bitmap.height * (EXAMPLE_REGION.y1 - EXAMPLE_REGION.y0));
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    canvas.getContext("2d").drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);
    return canvas;
  } finally {
    try {
      bitmap.close?.();
    } catch {
      // 무시
    }
  }
}

// 렌더된 전체 페이지 canvas → 중앙 예문영역 crop canvas
function cropCanvasRegion(canvas) {
  const sx = Math.round(canvas.width * EXAMPLE_REGION.x0);
  const sy = Math.round(canvas.height * EXAMPLE_REGION.y0);
  const sw = Math.round(canvas.width * (EXAMPLE_REGION.x1 - EXAMPLE_REGION.x0));
  const sh = Math.round(canvas.height * (EXAMPLE_REGION.y1 - EXAMPLE_REGION.y0));
  const cropped = document.createElement("canvas");
  cropped.width = sw;
  cropped.height = sh;
  cropped.getContext("2d").drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
  return cropped;
}

function combineFileResults(results) {
  const stats = {};
  for (const r of results) {
    for (const [k, v] of Object.entries(r.stats || {})) {
      if (typeof v === "number") stats[k] = (stats[k] || 0) + v;
      else stats[k] = v;
    }
  }
  return {
    files: results,
    sentences: results.flatMap((r) => r.sentences),
    rawText: results.map((r) => r.rawText).join("\n"),
    stats,
  };
}

// ── 범용 한국어 학습단위 추출(공통 엔진 진입점) ─────────────────────
// 학생 직접 업로드(/listen-and-repeat)와 관리자 공식 교재 등록
// (/admin/listen-repeat-books)이 동일한 함수를 사용해 같은 이미지에서
// 같은 결과를 얻는다. MULTI-PASS 획득 + 공통 후처리 엔진.

// 이미지(들) → 전체 이미지 MULTI-PASS OCR → 범용 학습단위 추출.
// 임의의 학생 이미지에서 상/하단 행이 잘리는 것을 막기 위해 전체 이미지를 1순위로
// 사용하고, 결과가 0건일 때만 예전 중앙 crop 경로를 호환 fallback으로 시도한다.
export async function extractLearningUnitsFromImages(files, onProgress) {
  return withOcrWorkers(async (recognize) => {
    const results = [];
    for (let fi = 0; fi < files.length; fi++) {
      const full = await fileToFullCanvas(files[fi]);
      try {
        const fileProgress = (p, s) =>
          onProgress?.((fi + Math.min(1, Math.max(0, p))) / files.length, s);
        let res = await runMultiPassOcr({
          canvas: full,
          recognize,
          onProgress: fileProgress,
        });

        // Legacy layout compatibility: 전체 이미지에서 정말 0건일 때만 중앙 예문영역을
        // 추가 시도한다. 부분 성공(예: 4/10)을 crop 결과로 덮어쓰지 않는다.
        if (!res.sentences.length) {
          try {
            const cropped = await fileToCroppedCanvas(files[fi]);
            try {
              const retry = await runMultiPassOcr({
                canvas: cropped,
                recognize,
                onProgress: fileProgress,
              });
              if (retry.sentences.length) {
                res = {
                  ...retry,
                  stats: { ...(retry.stats || {}), legacyCropRetry: true },
                };
              }
            } finally {
              cropped.width = 0;
              cropped.height = 0;
            }
          } catch {
            // legacy crop fallback 실패 시 전체 이미지 결과를 그대로 반환
          }
        }
        results.push(res);
      } finally {
        full.width = 0;
        full.height = 0;
      }
    }
    return combineFileResults(results);
  });
}

// PDF → 텍스트 레이어 우선(부족하면 canvas MULTI-PASS OCR). 최대 2페이지.
export async function extractLearningUnitsFromPdf(file, onProgress) {
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  try {
    if (doc.numPages > MAX_PDF_PAGES) {
      const err = new Error("한 번에 최대 2페이지까지 사용할 수 있어요.");
      err.code = "TOO_MANY_PAGES";
      throw err;
    }

    // 1) 텍스트 레이어(중앙 예문영역 Y 필터) — 후보가 충분하면 OCR 생략
    const pageTexts = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const inRegion = (tc.items || []).filter((it) => {
        if (!it || typeof it.transform?.[5] !== "number") return true;
        const yTopRatio = (vp.height - it.transform[5]) / vp.height;
        return yTopRatio >= EXAMPLE_REGION.y0 && yTopRatio <= EXAMPLE_REGION.y1;
      });
      pageTexts.push(inRegion.map((it) => it.str || "").join(" "));
    }
    const textLayer = pageTexts.join("\n");
    const hangulCount = (textLayer.match(/[가-힣]/g) || []).length;
    const textResult = extractKoreanLearningUnits(textLayer, null);
    if (hangulCount >= 10 && !textResult.needsFallback) {
      // 텍스트 레이어는 잡음이 적다 — OCR 없이 공통 후처리 엔진만 적용
      return {
        sentences: textResult.sentences,
        rawText: textLayer,
        stats: { ...textResult.stats, source: "pdf_text_layer" },
      };
    }

    // 2) 스캔 PDF / 후보 부족: page → canvas 렌더 → MULTI-PASS OCR
    return await withOcrWorkers(async (recognize) => {
      const results = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;
        try {
          const fileProgress = (p, s) =>
            onProgress?.(((i - 1) + Math.min(1, Math.max(0, p))) / doc.numPages, s);
          let res = await runMultiPassOcr({
            canvas,
            recognize,
            onProgress: fileProgress,
          });
          if (!res.sentences.length) {
            const cropped = cropCanvasRegion(canvas);
            try {
              const retry = await runMultiPassOcr({
                canvas: cropped,
                recognize,
                onProgress: fileProgress,
              });
              if (retry.sentences.length) {
                res = {
                  ...retry,
                  stats: { ...(retry.stats || {}), legacyCropRetry: true },
                };
              }
            } finally {
              cropped.width = 0;
              cropped.height = 0;
            }
          }
          results.push(res);
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
      }
      return combineFileResults(results);
    });
  } finally {
    try {
      await doc.destroy();
    } catch {
      // 이미 파기된 경우 무시
    }
  }
}