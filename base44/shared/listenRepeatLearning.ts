// 🎧 듣고 따라 말하기 학습이력 공통 유틸(서버 전용, listen-repeat 학습 저장 계열 함수 공유).
// 원칙:
//  - owner는 항상 auth.me()로 고정(클라이언트 owner 입력 무시)
//  - 카운터는 감소하지 않는다(최대값 병합)
//  - 개인 업로드는 통계 카운터만 저장(파일명/원문/OCR RAW/base64 금지)
//  - PAGE 완료 판정은 실제 ListenRepeatStep.sentences 개수와 비교(가짜 진도 금지)

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
export const MAX_LISTENED_SECONDS = 6 * 60 * 60; // 단일 세션 상한 6시간
export const MAX_SOURCE_COUNT = 500;
export const MAX_REFS = 1000;
export const MAX_PLAY_COUNT = 20000;
export const MAX_PAGE_NUMBERS = 100;

export function clampInt(value, min, max, fallback = 0) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeString(value, maxLen) {
  const s = String(value ?? "").trim();
  return s.slice(0, maxLen);
}

export function sanitizeNumberArray(value, max = MAX_PAGE_NUMBERS) {
  if (!Array.isArray(value)) return [];
  const out = [];
  const seen = new Set();
  for (const v of value) {
    const n = Math.floor(Number(v));
    if (Number.isFinite(n) && n > 0 && n <= 1000 && !seen.has(n)) {
      seen.add(n);
      out.push(n);
      if (out.length >= max) break;
    }
  }
  return out.sort((a, b) => a - b);
}

// "stepNumber:index" 형식의 고유 청취 참조만 허용한다(문장 원문 저장 금지).
export function sanitizeSentenceRefs(value) {
  if (!Array.isArray(value)) return [];
  const out = new Set();
  for (const v of value) {
    const m = String(v ?? "").match(/^(\d{1,3}):(\d{1,3})$/);
    if (!m) continue;
    out.add(`${Number(m[1])}:${Number(m[2])}`);
    if (out.size >= MAX_REFS) break;
  }
  return [...out];
}

export function buildListenRepeatProgressKey(ownerUserId, bookId) {
  return `${ownerUserId}|${bookId}`;
}

// KST 날짜(YYYY-MM-DD). 한국은 DST가 없어 고정 +9h 오프셋이 안전하다.
export function kstDateString(tsMs) {
  return new Date(tsMs + KST_OFFSET_MS).toISOString().slice(0, 10);
}

// KST 기준 주 시작(월요일 00:00)의 UTC ms
export function weekStartTsMs(nowMs) {
  const [y, m, d] = kstDateString(nowMs).split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=일
  const back = (dow + 6) % 7; // 월요일 기준
  return Date.UTC(y, m - 1, d - back) - KST_OFFSET_MS;
}

export function dayAdd(dateStr, days) {
  const base = Date.parse(dateStr + "T00:00:00Z") + days * 24 * 60 * 60 * 1000;
  return new Date(base).toISOString().slice(0, 10);
}

// 연속 학습일(streak): 오늘 또는 어제부터 과거로 연속된 학습일 수.
export function streakFromDates(dates, todayKst) {
  const set = new Set(dates);
  let cursor = todayKst;
  if (!set.has(cursor)) {
    const yesterday = dayAdd(todayKst, -1);
    if (!set.has(yesterday)) return 0;
    cursor = yesterday;
  }
  let streak = 0;
  while (set.has(cursor)) {
    streak += 1;
    cursor = dayAdd(cursor, -1);
  }
  return streak;
}

/**
 * 클라이언트 세션 페이로드 정규화. 유효하지 않으면 null.
 * client_session_id는 [A-Za-z0-9_-]{8,64}만 허용한다.
 */
export function normalizeSessionPayload(body) {
  if (!body || typeof body !== "object") return null;
  const clientSessionId = String(body.client_session_id || "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(clientSessionId)) return null;
  const sourceType = body.source_type === "personal_upload" ? "personal_upload"
    : body.source_type === "official_book" ? "official_book" : null;
  if (!sourceType) return null;
  const bookId = sourceType === "official_book" ? sanitizeString(body.book_id, 80) : "";
  if (sourceType === "official_book" && !bookId) return null;
  const repeatSetting = sanitizeString(body.repeat_setting, 16) || "1";
  const rateNum = Number(body.playback_rate);
  return {
    client_session_id: clientSessionId,
    source_type: sourceType,
    book_id: bookId,
    book_title: sourceType === "official_book" ? sanitizeString(body.book_title, 120) : "",
    page_numbers: sourceType === "official_book" ? sanitizeNumberArray(body.page_numbers) : [],
    set_numbers: sourceType === "official_book" ? sanitizeNumberArray(body.set_numbers) : [],
    listened_seconds: clampInt(body.listened_seconds, 0, MAX_LISTENED_SECONDS),
    sentence_play_count: clampInt(body.sentence_play_count, 0, MAX_PLAY_COUNT),
    completed_play_count: clampInt(body.completed_play_count, 0, MAX_PLAY_COUNT),
    unique_sentence_count: clampInt(body.unique_sentence_count, 0, MAX_SOURCE_COUNT),
    repeat_setting: repeatSetting,
    playback_rate: Number.isFinite(rateNum) && rateNum > 0 && rateNum <= 3 ? Math.round(rateNum * 10) / 10 : 1,
    source_count: clampInt(body.source_count, 0, MAX_SOURCE_COUNT),
    // 개인 업로드는 진도 참조 자체를 저장하지 않는다(문장 원문 보호).
    finished_sentence_refs:
      sourceType === "official_book" ? sanitizeSentenceRefs(body.finished_sentence_refs) : [],
  };
}

export function unionRefs(existing, incoming) {
  const set = new Set(Array.isArray(existing) ? existing : []);
  for (const ref of incoming || []) set.add(ref);
  if (set.size > MAX_REFS) {
    return [...set].slice(0, MAX_REFS);
  }
  return [...set];
}

// ─────────────────────────────────────────────────────────────────────────────
// 분석 기간(KST 달력일) 경계
// ─────────────────────────────────────────────────────────────────────────────
export const PERIOD_KINDS = ["today", "7d", "30d", "all"];

export function normalizePeriodKind(value) {
  const v = String(value ?? "");
  return PERIOD_KINDS.includes(v) ? v : "all";
}

/**
 * 오늘을 포함한 KST 달력일 기준 기간 시작 시각(UTC ms).
 *  - today: KST 오늘 00:00
 *  - 7d   : KST 오늘 포함 7일 전 00:00
 *  - 30d  : KST 오늘 포함 30일 전 00:00
 *  - all  : 0 (제한 없음)
 * 롤링 24시간/168시간 기준과 다르다(자정 경계에서 값이 달라진다).
 */
export function kstPeriodStartMs(nowMs, period) {
  if (period === "all") return 0;
  const back = period === "today" ? 0 : period === "7d" ? 6 : 29;
  const startDate = dayAdd(kstDateString(nowMs), -back);
  return Date.parse(startDate + "T00:00:00Z") - KST_OFFSET_MS;
}

/**
 * 세션 귀속 시각 = 세션의 마지막 활동 시각(ended_at). 없으면 started_at.
 * 장기(자정 초과) 세션은 날짜별로 분할하지 않고 마지막 활동일 하루에 전액 귀속한다.
 * (알 수 없는 날짜별 시간을 임의 배분하지 않는다)
 */
export function sessionActivityTsMs(session) {
  const ended = Date.parse(String(session?.ended_at || ""));
  if (Number.isFinite(ended)) return ended;
  const started = Date.parse(String(session?.started_at || ""));
  return Number.isFinite(started) ? started : 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// 누적 집계(세션 원본 = 단일 진실 공급원)
// ─────────────────────────────────────────────────────────────────────────────
/** 같은 (회원, 교재) 세션들의 누적값 합계. Progress는 이 값의 파생 데이터다. */
export function sumSessionMetrics(sessions) {
  let listened = 0;
  let plays = 0;
  for (const s of sessions || []) {
    listened += Number(s?.listened_seconds) || 0;
    plays += Number(s?.sentence_play_count) || 0;
  }
  return { listened_seconds: listened, sentence_play_count: plays };
}

/**
 * 세션 카운터의 단조 병합(최대값).
 * 동일 client_session_id의 중간 checkpoint·재전송은 값이 감소하지 않으므로 멱등이다.
 */
export function mergeSessionCounters(previous, incoming) {
  const cap = (value, max) => Math.max(0, Math.min(clampInt(value, 0, max), max));
  return {
    listened_seconds: Math.max(
      cap(previous?.listened_seconds, MAX_LISTENED_SECONDS),
      cap(incoming?.listened_seconds, MAX_LISTENED_SECONDS)
    ),
    sentence_play_count: Math.max(
      cap(previous?.sentence_play_count, MAX_PLAY_COUNT),
      cap(incoming?.sentence_play_count, MAX_PLAY_COUNT)
    ),
    completed_play_count: Math.max(
      cap(previous?.completed_play_count, MAX_PLAY_COUNT),
      cap(incoming?.completed_play_count, MAX_PLAY_COUNT)
    ),
    unique_sentence_count: Math.max(
      cap(previous?.unique_sentence_count, MAX_SOURCE_COUNT),
      cap(incoming?.unique_sentence_count, MAX_SOURCE_COUNT)
    ),
  };
}

/**
 * 파생 누적값 병합. 세션 합계(derived)와 저장값(stored) 중 큰 값을 쓴다.
 * 동시 요청 경합으로 이번 계산이 잠깐 뒤처져도 값을 깎지 않으므로 손실이 없고,
 * 다음 저장에서 세션 합계로 다시 수렴한다.
 */
export function mergeDerivedTotals(storedTotals, derivedTotals) {
  return {
    listened_seconds: Math.max(
      Math.max(0, Number(storedTotals?.listened_seconds) || 0),
      Math.max(0, Number(derivedTotals?.listened_seconds) || 0)
    ),
    sentence_play_count: Math.max(
      Math.max(0, Number(storedTotals?.sentence_play_count) || 0),
      Math.max(0, Number(derivedTotals?.sentence_play_count) || 0)
    ),
  };
}