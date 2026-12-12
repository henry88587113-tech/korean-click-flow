/**
 * 학생 학습이력 통합 소스 정의(읽기 전용, 순수 함수).
 *
 * 원칙:
 * - 게임(LearningSession)·교재(TextbookStudySession)·듣기(ListenRepeatLearningSession)·
 *   시험(ExamAttempt) 원본 엔티티를 그대로 읽고, 표시용 행만 파생한다.
 * - 새 학습이력 엔티티를 만들지 않고 원본을 수정하지 않는다.
 * - 학습 종류별 지표(게임 점수/교재 시간/듣기 재생수/시험 점수)를 합산하지 않는다.
 * - 정렬은 각 원본의 활동 시각(ended_at 우선) 내림차순.
 */

export const HISTORY_SOURCE = {
  game: "game",
  textbook: "textbook",
  listen: "listen",
  exam: "exam",
};

export const HISTORY_SOURCE_OPTIONS = [
  { value: "all", label: "전체" },
  { value: HISTORY_SOURCE.game, label: "게임" },
  { value: HISTORY_SOURCE.textbook, label: "교재" },
  { value: HISTORY_SOURCE.listen, label: "듣기" },
  { value: HISTORY_SOURCE.exam, label: "시험" },
];

export const HISTORY_SOURCE_LABELS = {
  [HISTORY_SOURCE.game]: "게임 학습",
  [HISTORY_SOURCE.textbook]: "교재 학습",
  [HISTORY_SOURCE.listen]: "듣고 따라 말하기",
  [HISTORY_SOURCE.exam]: "시험",
};

/** 소스 1회 조회 건수. 30건 단위로 서버에서 나눠 받는다. */
export const HISTORY_PAGE_SIZE = 30;

/**
 * 소스별 서버 정렬 필드. 화면에 표시하는 학습 활동 시각(at)과 같은 기준으로 정렬해야
 * 페이지를 넘겨도 전체 기록이 최신순으로 병합된다.
 * - 게임/듣기: ended_at이 곧 표시 시각이다.
 * - 교재/시험: ended_at·graded_at이 비어 있는 기록이 많아(교재 53%, 시험 32%)
 *   종료·채점 시 함께 갱신되는 updated_date로 정렬한다.
 */
export const HISTORY_SOURCE_SORT = {
  [HISTORY_SOURCE.game]: "-ended_at",
  [HISTORY_SOURCE.textbook]: "-updated_date",
  [HISTORY_SOURCE.listen]: "-ended_at",
  [HISTORY_SOURCE.exam]: "-updated_date",
};

/**
 * 아직 받지 않은 다음 페이지의 활동 시각 상한을 계산할 필드.
 * 이 필드는 저장 시 항상 함께 갱신되므로 표시 시각(at) 이상이다(상한 보장).
 */
export const HISTORY_WATERMARK_FIELD = {
  [HISTORY_SOURCE.game]: "ended_at",
  [HISTORY_SOURCE.textbook]: "updated_date",
  [HISTORY_SOURCE.listen]: "ended_at",
  [HISTORY_SOURCE.exam]: "updated_date",
};

/** 레코드가 보장하는 활동 시각 상한(ms). 필드가 없으면 표시 시각을 그대로 쓴다. */
export function recordWatermarkMs(source, record, row) {
  const field = HISTORY_WATERMARK_FIELD[source];
  const fieldMs = field ? toMs(record?.[field]) : 0;
  return Math.max(fieldMs, row?.at || 0);
}

/** 이미 표시한 행은 그대로 두고 남은 행만 활동 시각 내림차순으로 정렬한다. */
export function sortPendingRows(buffer) {
  if (!buffer?.rows?.length) return buffer;
  const emitted = Math.max(0, buffer.emitted || 0);
  const done = buffer.rows.slice(0, emitted);
  const pending = buffer.rows.slice(emitted).sort((a, b) => {
    if (b.at !== a.at) return b.at - a.at;
    return String(a.key) < String(b.key) ? -1 : String(a.key) > String(b.key) ? 1 : 0;
  });
  buffer.rows = done.concat(pending);
  return buffer;
}

/**
 * 소스의 선두 행을 지금 표시해도 되는지.
 * 아직 받지 않은 페이지에 더 최근 행이 남아 있을 수 있으면(선두 at < 워터마크) 대기한다.
 */
export function isHistoryHeadReady(buffer) {
  const head = buffer?.rows?.[buffer.emitted || 0];
  if (!head) return false;
  if (!buffer.hasMore) return true;
  const watermark = Number(buffer.watermark);
  if (!Number.isFinite(watermark) || watermark <= 0) return true;
  return head.at >= watermark;
}

function toMs(value) {
  const ms = value ? Date.parse(value) : NaN;
  return Number.isFinite(ms) ? ms : 0;
}

/** 게임 학습 세션 → 통합 행. 중복 키는 client_learning_session_id(없으면 id). */
export function normalizeGameRow(session) {
  if (!session?.id) return null;
  const atIso = session.ended_at || session.created_date || session.started_at || "";
  return {
    key: `game:${session.client_learning_session_id || session.id}`,
    kind: HISTORY_SOURCE.game,
    id: session.id,
    at: toMs(atIso),
    iso: atIso,
    title: "",
    data: session,
  };
}

/** 교재 학습 세션 → 통합 행. 교재명은 snapshot → 교재 목록 순으로 해석한다. */
export function normalizeTextbookRow(session, titleMap = {}) {
  if (!session?.id) return null;
  const atIso =
    session.ended_at || session.last_heartbeat_at || session.started_at || session.created_date || "";
  const title =
    session.textbook_title ||
    titleMap[session.textbook_id] ||
    titleMap[session.textbook_slug] ||
    session.textbook_slug ||
    "";
  return {
    key: `textbook:${session.id}`,
    kind: HISTORY_SOURCE.textbook,
    id: session.id,
    at: toMs(atIso),
    iso: atIso,
    title,
    data: session,
  };
}

/** 듣고 따라 말하기 세션 → 통합 행. */
export function normalizeListenRow(session) {
  if (!session?.id) return null;
  const atIso = session.ended_at || session.started_at || session.created_date || "";
  return {
    key: `listen:${session.id}`,
    kind: HISTORY_SOURCE.listen,
    id: session.id,
    at: toMs(atIso),
    iso: atIso,
    title: session.book_title || session.textbook_title || "",
    data: session,
  };
}

/** 시험/레벨테스트 응시 → 통합 행. 관리자 테스트 응시(is_test_attempt)는 제외한다. */
export function normalizeExamRow(attempt) {
  if (!attempt?.id) return null;
  if (attempt.is_test_attempt === true) return null;
  const atIso =
    attempt.graded_at || attempt.submitted_at || attempt.started_at || attempt.created_date || "";
  return {
    key: `exam:${attempt.id}`,
    kind: HISTORY_SOURCE.exam,
    id: attempt.id,
    at: toMs(atIso),
    iso: atIso,
    title: attempt.exam_title || "",
    isLevelTest: attempt.is_level_test === true,
    data: attempt,
  };
}

/**
 * 소스 버퍼들에서 다음에 표시할 행을 고른다.
 * 각 소스는 "아직 표시하지 않은 가장 최신 행"을 항상 버퍼에 유지하므로
 * 이 함수만 반복하면 전체가 날짜 내림차순으로 병합된다.
 */
export function pickNextHistoryRow(buffers, activeSources) {
  let best = null;
  for (const source of activeSources || []) {
    const buffer = buffers?.[source];
    const row = buffer?.rows?.[buffer.emitted];
    if (!row) continue;
    if (!best) {
      best = { source, row };
      continue;
    }
    if (row.at > best.row.at) {
      best = { source, row };
    } else if (row.at === best.row.at && String(row.key) > String(best.row.key)) {
      best = { source, row };
    }
  }
  return best;
}

/** 아직 표시할 행이 남아 있거나 서버에 더 있을 수 있는지. */
export function hasRemainingHistory(buffers, activeSources) {
  return (activeSources || []).some((source) => {
    const buffer = buffers?.[source];
    if (!buffer) return false;
    return buffer.rows.length > buffer.emitted || buffer.hasMore;
  });
}

/** 시험 종류 라벨. */
export function examKindLabel(row) {
  return row?.isLevelTest || row?.data?.is_level_test === true ? "레벨테스트" : "한국어 시험";
}

/** 시험 상태 라벨. */
export function examStatusLabel(status) {
  if (status === "graded") return "채점 완료";
  if (status === "submitted") return "제출 완료";
  if (status === "in_progress") return "응시 중";
  if (status === "abandoned") return "중단";
  return "기록";
}