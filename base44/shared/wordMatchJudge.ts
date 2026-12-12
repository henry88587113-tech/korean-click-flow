// 단어 매칭(word_match) 전용 shared 로직 — 기존 게임 shared 파일들과 완전히 분리된 격리 파일.
// 게임 룰(5 pair / 10문제 / 라운드 점수)·판정·정답 요약은 이 파일과 word_match 전용 functions에서만 관리한다.
// React/DOM/Base44 SDK에 의존하지 않는 순수 함수만 포함한다.

export const WORD_MATCH_PAIR_COUNT = 5;

// word_match 전용 백엔드 공통 헬퍼 — 기존 게임 function들의 개별 사본을 건드리지 않기 위해
// 여기에 격리해 두고, word_match 신규 function들만 이 단일 원본을 import한다.
export function jsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function cryptoShuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    let j: number;
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const random = new Uint32Array(1);
      crypto.getRandomValues(random);
      j = random[0] % (i + 1);
    } else {
      j = Math.floor(Math.random() * (i + 1));
    }
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function normalizeMatchText(value: unknown): string {
  return String(value ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
}

function isValidItem(item: unknown): item is { id: string; text: string } {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const id = String((item as any).id ?? "").trim();
  const text = normalizeMatchText((item as any).text);
  return id.length > 0 && text.length > 0;
}

export interface WordMatchPair {
  english: string;
  korean: string;
}

export interface WordMatchParsed {
  category: string;
  leftItems: Array<{ id: string; text: string }>;
  rightItems: Array<{ id: string; text: string }>;
  pairMap: Record<string, string>;
  pairCount: number;
}

/**
 * CSV 1행(5 pair) → QuestionBank public/secret payload 변환.
 * - public: category + left_items/right_items + pair_count (정답 매핑 없음)
 * - secret: pair_map (left_id → right_id)
 * - right id는 무작위 슬롯에 부여해 id 번호가 정답을 암시하지 않게 한다.
 */
export function buildWordMatchPayloads(
  pairs: WordMatchPair[],
  category: string
): { publicPayload: Record<string, unknown>; secretPayload: Record<string, unknown> } | null {
  if (!Array.isArray(pairs) || pairs.length !== WORD_MATCH_PAIR_COUNT) return null;
  for (const pair of pairs) {
    if (!normalizeMatchText(pair.english) || !normalizeMatchText(pair.korean)) return null;
  }
  // 영어 5개 / 한국어 5개 내부 중복 금지 (정규화 비교)
  const englishKeys = new Set(pairs.map((p) => normalizeMatchText(p.english)));
  const koreanKeys = new Set(pairs.map((p) => normalizeMatchText(p.korean)));
  if (englishKeys.size !== WORD_MATCH_PAIR_COUNT || koreanKeys.size !== WORD_MATCH_PAIR_COUNT) return null;

  const leftItems = pairs.map((pair, index) => ({ id: `l${index + 1}`, text: normalizeMatchText(pair.english) }));
  // CSV pair 순서를 무작위 슬롯에 배치해 right id 번호가 정답을 암시하지 않게 한다.
  const shuffledPairIndexes = cryptoShuffle(pairs.map((_, index) => index));
  const rightItems: Array<{ id: string; text: string }> = [];
  const pairMap: Record<string, string> = {};
  shuffledPairIndexes.forEach((pairIndex, slot) => {
    const rightId = `r${slot + 1}`;
    rightItems.push({ id: rightId, text: normalizeMatchText(pairs[pairIndex].korean) });
    pairMap[`l${pairIndex + 1}`] = rightId;
  });

  return {
    publicPayload: {
      category: normalizeMatchText(category),
      left_items: leftItems,
      right_items: rightItems,
      pair_count: WORD_MATCH_PAIR_COUNT,
      display_instruction: "뜻이 맞는 영어·한국어 카드를 연결하세요.",
    },
    secretPayload: { pair_map: pairMap },
  };
}

/**
 * public/secret payload 파싱 + 구조 검증.
 * left/right 각 5개, 텍스트 내부 중복 없음, pair_map이 모든 left를 서로 다른 right에 완전 매핑해야 한다.
 */
export function parseWordMatchQuestion(
  pub: Record<string, unknown> | null,
  sec: Record<string, unknown> | null
): WordMatchParsed | null {
  if (!pub || !sec) return null;
  const rawLeft = Array.isArray((pub as any).left_items) ? (pub as any).left_items : [];
  const rawRight = Array.isArray((pub as any).right_items) ? (pub as any).right_items : [];
  const leftItems = rawLeft.filter(isValidItem).map((item: { id: string; text: string }) => ({
    id: String(item.id).trim(),
    text: normalizeMatchText(item.text),
  }));
  const rightItems = rawRight.filter(isValidItem).map((item: { id: string; text: string }) => ({
    id: String(item.id).trim(),
    text: normalizeMatchText(item.text),
  }));
  if (leftItems.length !== WORD_MATCH_PAIR_COUNT || rightItems.length !== WORD_MATCH_PAIR_COUNT) return null;

  const leftTextKeys = new Set(leftItems.map((item) => item.text));
  const rightTextKeys = new Set(rightItems.map((item) => item.text));
  if (leftTextKeys.size !== WORD_MATCH_PAIR_COUNT || rightTextKeys.size !== WORD_MATCH_PAIR_COUNT) return null;

  const leftIds = new Set(leftItems.map((item) => item.id));
  const rightIds = new Set(rightItems.map((item) => item.id));
  const rawPairMap =
    (sec as any).pair_map && typeof (sec as any).pair_map === "object" && !Array.isArray((sec as any).pair_map)
      ? (sec as any).pair_map
      : null;
  if (!rawPairMap) return null;

  const pairMap: Record<string, string> = {};
  const usedRightIds = new Set<string>();
  for (const leftId of leftIds) {
    const rightId = String(rawPairMap[leftId] ?? "").trim();
    if (!rightIds.has(rightId) || usedRightIds.has(rightId)) return null;
    usedRightIds.add(rightId);
    pairMap[leftId] = rightId;
  }
  if (Object.keys(pairMap).length !== WORD_MATCH_PAIR_COUNT) return null;

  return {
    category: normalizeMatchText((pub as any).category),
    leftItems,
    rightItems,
    pairMap,
    pairCount: WORD_MATCH_PAIR_COUNT,
  };
}

/**
 * 출제용 public DTO — 영어/한국어 카드 순서를 각각 독립적으로 섞어 반환한다.
 * secret(pair_map)은 절대 포함하지 않는다.
 */
export function buildWordMatchPublicQuestion(
  meta: { question_code: string; revision: number; source_batch_code: string },
  parsed: WordMatchParsed
): Record<string, unknown> {
  return {
    question_code: meta.question_code,
    revision: Number(meta.revision) || 1,
    game_type: "word_match",
    source_batch_code: String(meta.source_batch_code ?? ""),
    category: parsed.category,
    left_items: cryptoShuffle(parsed.leftItems),
    right_items: cryptoShuffle(parsed.rightItems),
    pair_count: parsed.pairCount,
  };
}

/** 단일 pair 판정 — secret pair_map 기준(서버 전용). */
export function judgeWordMatchPairInShared(
  parsed: WordMatchParsed,
  leftId: string,
  rightId: string
): boolean {
  return parsed.pairMap[String(leftId ?? "")] === String(rightId ?? "");
}

/**
 * 저장·오답노트용 사람이 읽는 정답 pair 요약 (l1~l5 순서).
 * 예: "apple ↔ 사과 / wake up ↔ 일어나다 / ..."
 */
export function buildWordMatchAnswerSummary(parsed: WordMatchParsed): string {
  const rightById = new Map(parsed.rightItems.map((item) => [item.id, item.text]));
  return parsed.leftItems
    .map((left) => `${left.text} ↔ ${rightById.get(parsed.pairMap[left.id]) || ""}`)
    .join(" / ");
}

interface WordMatchUserAnswerInput {
  pairs: Array<[string, string] | { l: string; r: string }>;
  mistakes?: number | unknown;
}

/** 클라이언트가 제출한 round 결과(userAnswer JSON) 파싱. 실패 시 빈 결과로 안전하게 처리한다. */
export function parseWordMatchUserAnswer(userAnswer: unknown): {
  pairs: Array<[string, string]>;
  mistakes: number;
} {
  const empty = { pairs: [] as Array<[string, string]>, mistakes: 0 };
  if (typeof userAnswer !== "string" || !userAnswer.trim()) return empty;
  try {
    const parsed = JSON.parse(userAnswer);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
    const rawPairs = Array.isArray((parsed as WordMatchUserAnswerInput).pairs)
      ? (parsed as WordMatchUserAnswerInput).pairs
      : [];
    const pairs: Array<[string, string]> = [];
    for (const raw of rawPairs.slice(0, WORD_MATCH_PAIR_COUNT)) {
      if (Array.isArray(raw)) {
        pairs.push([String(raw[0] ?? ""), String(raw[1] ?? "")]);
      } else if (raw && typeof raw === "object") {
        pairs.push([String((raw as any).l ?? ""), String((raw as any).r ?? "")]);
      }
    }
    const mistakesRaw = (parsed as WordMatchUserAnswerInput).mistakes;
    const mistakes = Number.isFinite(Number(mistakesRaw)) ? Math.max(0, Math.floor(Number(mistakesRaw))) : 0;
    return { pairs, mistakes };
  } catch {
    return empty;
  }
}

/**
 * word_match 저장 서버 재판정 (pair 단위 부분점수).
 * - 클라이언트 isCorrect/points를 신뢰하지 않고 secret pair_map으로 재계산한다.
 * - 제출된 matched pairs는 pair_map과 일치하고 중복(left/right)이 없는 경우만 인정한다.
 * - 점수(pair 부분점수): 문제당 정답 pair 1개 = 1점, 최대 5점. 1~4/5도 부분점수 인정.
 * - 시간 종료(timeout)라도 이미 맞힌 pair는 점수로 인정한다.
 * - isCorrect는 5/5 완전 정답 여부(카드 색상·오답노트 분류용)만 의미한다.
 * - correctAnswer는 사람이 읽는 정답 pair 요약으로 서버가 덮어쓴다.
 */
export function rejudgeWordMatchRecords(
  records: any[],
  parsedByCode: Record<string, WordMatchParsed>
): {
  ok: boolean;
  error?: string;
  question_code?: string;
  records: any[];
  correctCount: number;
  wrongCount: number;
} {
  if (!Array.isArray(records) || records.length === 0) {
    return { ok: false, error: "word_match_records_empty", records: [], correctCount: 0, wrongCount: 0 };
  }
  let correctCount = 0;
  let wrongCount = 0;
  let totalMatchedPairs = 0;
  const rejudged = records.map((record) => {
    const code = String(record?.questionCode ?? record?.question_code ?? "");
    const parsed = parsedByCode[code] || null;
    const answerStatus = String(record?.answerStatus || "answered");
    const { pairs, mistakes } = parseWordMatchUserAnswer(record?.userAnswer);

    let matchedCount = 0;
    if (parsed) {
      const seenLeft = new Set<string>();
      const seenRight = new Set<string>();
      for (const [leftId, rightId] of pairs) {
        if (parsed.pairMap[leftId] !== rightId) continue;
        if (seenLeft.has(leftId) || seenRight.has(rightId)) continue;
        seenLeft.add(leftId);
        seenRight.add(rightId);
        matchedCount += 1;
      }
    }

    const pairTotal = parsed ? parsed.pairCount : WORD_MATCH_PAIR_COUNT;
    const isCorrect = !!parsed && matchedCount === pairTotal && answerStatus !== "timeout";
    // pair 단위 부분점수 — 정답 pair 1개 = 1점(0~5). timeout이라도 맞힌 pair는 인정.
    const points = !!parsed ? Math.min(pairTotal, matchedCount) : 0;
    totalMatchedPairs += points;
    if (isCorrect) correctCount += 1;
    else wrongCount += 1;

    const explanation = !parsed
      ? "유효하지 않은 문제 코드"
      : isCorrect
      ? mistakes > 0
        ? `5/5 매칭 완료 · 매칭 실수 ${mistakes}회`
        : "5/5 매칭 완료"
      : answerStatus === "timeout"
      ? `시간 종료 · ${matchedCount}/${pairTotal} 매칭 완료`
      : `${matchedCount}/${pairTotal} 매칭 완료`;

    return {
      ...record,
      isCorrect,
      points,
      maxPoints: WORD_MATCH_PAIR_COUNT,
      correctAnswer: parsed ? buildWordMatchAnswerSummary(parsed) : "",
      errorType: isCorrect ? "none" : answerStatus === "timeout" ? "timeout" : "wrong_choice",
      explanation,
      errorDetail: explanation,
    };
  });

  return {
    ok: true,
    records: rejudged,
    correctCount,
    wrongCount,
    totalMatchedPairs,
    totalPairs: records.length * WORD_MATCH_PAIR_COUNT,
  };
}

/**
 * 릴레이 plan용 word_match pool 빌더 — public payload만 사용(비밀 없음).
 * 구조가 유효한 published 문제만 pool에 넣는다.
 */
export function buildWordMatchRelayPool(
  records: Record<string, unknown>[]
): Array<Record<string, unknown>> {
  const pool: Array<Record<string, unknown>> = [];
  const seen = new Set<string>();
  for (const record of records) {
    const code = String(record.question_code ?? "");
    if (!code || seen.has(code)) continue;
    let pub: Record<string, unknown> | null = null;
    try {
      const parsed = JSON.parse(String(record.public_payload_json || "null"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) pub = parsed;
    } catch {
      pub = null;
    }
    if (!pub) continue;
    // public 구조만 빠르게 검증한다(pair_map 조회 없음 — relay plan에는 secret 미포함).
    const rawLeft = Array.isArray((pub as any).left_items) ? (pub as any).left_items : [];
    const rawRight = Array.isArray((pub as any).right_items) ? (pub as any).right_items : [];
    if (rawLeft.length !== WORD_MATCH_PAIR_COUNT || rawRight.length !== WORD_MATCH_PAIR_COUNT) continue;
    if (!rawLeft.every(isValidItem) || !rawRight.every(isValidItem)) continue;
    seen.add(code);
    pool.push({
      question_code: code,
      revision: Number(record.revision) || 1,
      game_type: "word_match",
      source_batch_code: String(record.source_batch_code ?? ""),
      public_payload: pub,
    });
  }
  return pool;
}

/** 릴레이 pool 항목 → 공개 출제 DTO(카드 순서 독립 셔플, secret 미포함). */
export function wordMatchPublicFromRelayPoolEntry(
  entry: Record<string, unknown>
): Record<string, unknown> {
  const pub = entry.public_payload as Record<string, unknown> | undefined;
  if (!pub) return {};
  const leftItems = Array.isArray(pub.left_items)
    ? (pub.left_items as Array<{ id: string; text: string }>).map((item) => ({ id: String(item.id), text: normalizeMatchText(item.text) }))
    : [];
  const rightItems = Array.isArray(pub.right_items)
    ? (pub.right_items as Array<{ id: string; text: string }>).map((item) => ({ id: String(item.id), text: normalizeMatchText(item.text) }))
    : [];
  return {
    question_code: String(entry.question_code ?? ""),
    revision: Number(entry.revision) || 1,
    game_type: "word_match",
    source_batch_code: String(entry.source_batch_code ?? ""),
    category: normalizeMatchText(pub.category),
    left_items: cryptoShuffle(leftItems),
    right_items: cryptoShuffle(rightItems),
    pair_count: WORD_MATCH_PAIR_COUNT,
  };
}

/**
 * 오답노트/결과 화면용 정답 key (게임 종료 후에만 프론트가 호출한다).
 * 반환: { [question_code]: { category, pairs: [{english, korean}] } } — secret id 없이 텍스트만.
 */
export function resolveWordMatchAnswerKeys(
  records: Record<string, unknown>[]
): Record<string, { category: string; pairs: Array<{ english: string; korean: string }> }> {
  const keys: Record<string, { category: string; pairs: Array<{ english: string; korean: string }> }> = {};
  for (const record of records) {
    const code = String(record.question_code ?? "");
    if (!code || keys[code]) continue;
    let pub: Record<string, unknown> | null = null;
    let sec: Record<string, unknown> | null = null;
    try {
      const parsedPub = JSON.parse(String(record.public_payload_json || "null"));
      const parsedSec = JSON.parse(String(record.secret_answer_payload_json || "null"));
      if (parsedPub && typeof parsedPub === "object" && !Array.isArray(parsedPub)) pub = parsedPub;
      if (parsedSec && typeof parsedSec === "object" && !Array.isArray(parsedSec)) sec = parsedSec;
    } catch {
      continue;
    }
    const parsed = parseWordMatchQuestion(pub, sec);
    if (!parsed) continue;
    const rightById = new Map(parsed.rightItems.map((item) => [item.id, item.text]));
    keys[code] = {
      category: parsed.category,
      pairs: parsed.leftItems.map((left) => ({
        english: left.text,
        korean: rightById.get(parsed.pairMap[left.id]) || "",
      })),
    };
  }
  return keys;
}