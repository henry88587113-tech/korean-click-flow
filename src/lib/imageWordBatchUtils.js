/**
 * 이미지 단어 찾기 일괄 제작 — 순수 유틸(네트워크/React 미의존).
 * URL 파싱·중복 제거·형식 검사·TXT 추출·접근성 검사·동시성 제한·Dry Run payload 빌드.
 */

export function isHttpUrl(s) {
  if (typeof s !== "string") return false;
  const t = s.trim();
  if (!/^https?:\/\//i.test(t)) return false;
  try {
    const u = new URL(t);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function extractUrlsFromText(text) {
  if (!text) return [];
  const matches = String(text).match(/https?:\/\/[^\s"'<>]+/gi) || [];
  return matches.map((m) => m.replace(/[.,;:)]+$/, ""));
}

/**
 * textarea 다중 줄 파싱.
 * 빈 줄 제거, http/https 형식 검사, 중복 URL 제거(첫 등장만 valid, 이후 duplicate).
 * 형식 오류 줄은 status="invalid".
 */
export function parseUrlLines(text) {
  const lines = String(text || "").split(/\r?\n/);
  const seen = new Set();
  const items = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (isHttpUrl(line)) {
      if (seen.has(line)) {
        items.push({ raw: line, url: line, status: "duplicate" });
      } else {
        seen.add(line);
        items.push({ raw: line, url: line, status: "valid" });
      }
    } else {
      items.push({ raw: line, url: "", status: "invalid" });
    }
  }
  return items;
}

export function summarizeUrlItems(items) {
  const total = items.length;
  const valid = items.filter((i) => i.status === "valid").length;
  const duplicate = items.filter((i) => i.status === "duplicate").length;
  const invalid = items.filter((i) => i.status === "invalid").length;
  const reachable = items.filter((i) => i.status === "reachable").length;
  const unreachable = items.filter((i) => i.status === "unreachable").length;
  return { total, valid, duplicate, invalid, reachable, unreachable };
}

/**
 * 이미지 접근성 검사(new Image() onload/onerror). CORS 영향 없음.
 */
export function checkImageReachable(url, timeoutMs = 8000) {
  return new Promise((resolve) => {
    if (typeof Image === "undefined") return resolve(false);
    const img = new Image();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    setTimeout(() => finish(false), timeoutMs);
    img.src = url;
  });
}

/**
 * 동시성 제한 실행기. tasks는 인덱스별 비동수 함수 배열.
 */
export async function runWithConcurrency(tasks, limit = 3) {
  const results = new Array(tasks.length);
  let cursor = 0;
  async function worker() {
    while (cursor < tasks.length) {
      const i = cursor++;
      try {
        results[i] = await tasks[i]();
      } catch (e) {
        results[i] = { __error: e };
      }
    }
  }
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

/**
 * 검수 완료 항목 1건 → QuestionBank payload(JSON 문자열 저장 전 객체).
 */
export function buildQuestionPayload(item, settings) {
  const selected = (item.candidates || []).filter((c) => c.selected);
  const selectedWords = selected.filter((c) => c.word);
  const category = item.category || settings.category || "사물";
  const publicPayload = {
    image_url: item.url,
    target_count: settings.difficulty === "beginner" ? selectedWords.length : (Number(settings.targetCount) || 0),
    time_limit_seconds: Number(settings.timeLimitSeconds) || 0,
    category,
    display_instruction: settings.displayInstruction || "",
  };
  const secretPayload = {
    accepted_words: selected.map((c) => c.word),
    accepted_aliases: Object.fromEntries(selected.map((c) => [c.word, c.aliases || []])),
    normalization_policy: "text_nfkc_strip_space",
  };
  return { publicPayload, secretPayload, selectedCount: selected.length, category };
}

export function findDuplicateUrls(urls) {
  const seen = new Set();
  const dups = new Set();
  for (const u of urls) {
    if (seen.has(u)) dups.add(u);
    else seen.add(u);
  }
  return Array.from(dups);
}

export const AUTO_CLEANUP_EXCLUDE = [
  "사물", "음식", "채소", "과일", "가구", "의류",
  "교통수단", "전자제품", "동물", "스포츠", "사람", "장소",
  "부분", "장식", "리본", "바퀴", "손잡이", "끈", "단추", "렌즈", "등",
];

export const CONFIDENCE_THRESHOLD = 40;

/**
 * Dictionary 자동 적용·조회·Import/Export 로직은 base44/shared/imageWordDictionary.ts 의 단일 원본을 사용.
 * 클라이언트와 Backend Function이 동일한 메모리 Dictionary(CSV 원본)를 조회한다.
 */
export {
  applyDictionary,
  getDictionary,
  getUnknownWords,
  exportDictionaryCsv,
  loadDictionaryFromCsv,
  isDictionaryDuplicate,
  addDictionaryEntry,
} from "../../base44/shared/imageWordDictionary";

/** 초급 난이도에서 너무 어렵거나 설명형 표현 heuristic. */
export function isBeginnerDifficult(word) {
  const w = String(word || "").trim();
  if (!w) return false;
  if (/\s/.test(w)) return true; // 설명형(공백 포함)
  if (w.length > 6) return true; // 긴 복합어/전문어
  return false;
}

/**
 * 전체 자동 정리: 상위 개념 제외 → 중복 의미 병합(별칭 자동 병합) → 목표 개수 맞춤.
 * 후보 자체는 보존(삭제하지 않고 selected=false). 별칭은 정답 수에 포함 안 함.
 * 반환: { candidates, selectedCount, reviewNeeded, reviewReasons }
 */
export function bulkCleanCandidates(candidates, targetCount, difficulty, autoTarget = false) {
  const N = Math.max(0, Math.min(50, Number(targetCount) || 0));
  const norm = (s) => String(s || "").trim().toLowerCase();
  const excludeSet = new Set(AUTO_CLEANUP_EXCLUDE.map(norm));
  const beginner = difficulty === "beginner";
  const result = (candidates || []).map((c) => ({ ...c, selected: false }));

  const reps = []; // { firstIndex, word, category, aliases:Set, allTerms:Set }
  const termToRep = new Map();

  for (let i = 0; i < result.length; i++) {
    const c = result[i];
    const wN = norm(c.word);
    if (excludeSet.has(wN)) continue; // 상위 개념/부분/장식: 제외(보존, 미선택)
    if (Number.isFinite(c.confidence) && c.confidence <= CONFIDENCE_THRESHOLD) continue; // 신뢰도 낮음: 미선택(보존)
    const aN = [...new Set((c.aliases || []).map(norm).filter(Boolean))];
    let rep = null;
    for (const term of [wN, ...aN]) {
      if (term && termToRep.has(term)) { rep = termToRep.get(term); break; }
    }
    if (!rep) {
      rep = { firstIndex: i, word: c.word, category: c.category, aliases: new Set(aN.filter((a) => a !== wN)), allTerms: new Set([wN, ...aN]) };
      reps.push(rep);
    } else {
      rep.allTerms = new Set([...rep.allTerms, wN, ...aN]);
      aN.forEach((a) => { if (a !== norm(rep.word)) rep.aliases.add(a); });
    }
    if (wN) termToRep.set(wN, rep);
    aN.forEach((a) => termToRep.set(a, rep));
  }

  // 우선순위 = 첫 등장 순서. 초급에서는 어려운 표현 후순위.
  const ranked = [...reps];
  const selectedReps = [];
  const easy = ranked.filter((r) => !(beginner && isBeginnerDifficult(r.word)));
  const hard = ranked.filter((r) => beginner && isBeginnerDifficult(r.word));
  for (const r of easy) {
    if (selectedReps.length >= N) break;
    selectedReps.push(r);
  }
  for (const r of hard) {
    if (selectedReps.length >= N) break;
    selectedReps.push(r);
  }

  for (const r of selectedReps) {
    const idx = r.firstIndex;
    result[idx] = { ...result[idx], selected: true, aliases: Array.from(r.aliases) };
  }

  const selectedCount = selectedReps.length;
  const reviewReasons = [];
  if (!autoTarget && selectedCount < N) reviewReasons.push("정답 부족");
  if (beginner && selectedReps.some((r) => isBeginnerDifficult(r.word))) reviewReasons.push("어려운 표현 포함");

  return {
    candidates: result,
    selectedCount,
    reviewNeeded: reviewReasons.length > 0,
    reviewReasons,
  };
}

/**
 * AI 추천 순서(배열 순서)를 우선순위로 그대로 유지.
 * 별칭·단어 의미 중복을 제거하며 목표 개수 N만큼만 selected=true.
 * 후보 자체는 보존(삭제하지 않고 selected=false만). 별칭은 정답 수에 포함 안 함.
 */
export function autoSelectCandidates(candidates, targetCount) {
  const N = Math.max(0, Math.min(50, Number(targetCount) || 0));
  const norm = (s) => String(s || "").trim().toLowerCase();
  const used = new Set();
  const result = (candidates || []).map((c) => ({ ...c, selected: false }));
  let count = 0;
  for (let i = 0; i < result.length; i++) {
    if (count >= N) break;
    const c = result[i];
    const wordN = norm(c.word);
    const aliasN = (c.aliases || []).map(norm).filter(Boolean);
    const overlap = (wordN && used.has(wordN)) || aliasN.some((a) => used.has(a));
    if (overlap) continue;
    result[i] = { ...c, selected: true };
    if (wordN) used.add(wordN);
    aliasN.forEach((a) => used.add(a));
    count++;
  }
  return result;
}