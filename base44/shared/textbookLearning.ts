/**
 * 교재 학습관리 공통 순수 로직 (Backend 전용, SDK/DOM 의존 없음).
 * toggleTextbookBookmark / startTextbookStudySession / heartbeatTextbookStudySession /
 * endTextbookStudySession / markTextbookComplete / getMyTextbooks /
 * getAdminTextbookLearningStats 가 공유한다.
 *
 * 정책:
 * - 활성 학습시간은 클라이언트가 보낸 숫자를 절대 더하지 않고, 이전 heartbeat timestamp와
 *   현재 server timestamp의 차이만 정상 범위 내에서 누적한다(비정상 긴 gap은 cap).
 * - 정확한 page 정보는 공식(Heyzine page event) 또는 자체 뷰어로 확인된 경우만 저장한다.
 *   확인되지 않으면 last_page/page_count/progress_percent = null, source=unavailable.
 *   시간 기반 가짜 진행률을 만들지 않는다.
 */

/** 권장 heartbeat 주기(초). Frontend는 이 주기로 visible+focus 상태에서만 heartbeat를 보낸다. */
export const STUDY_HEARTBEAT_INTERVAL_SECONDS = 30;

/** heartbeat 1회당 인정되는 최대 활성 시간(초). 주기 30초 대비 3배 cap — 수분/수십분 단위 추가 방지. */
export const MAX_HEARTBEAT_DELTA_SECONDS = 90;

export const PROGRESS_STATUSES = ["in_progress", "completed"];
export const PROGRESS_SOURCES = ["unavailable", "heyzine_event", "internal", "manual_completion"];

/** owner_user_id|textbook_id — 학생+교재당 progress 1개 보장용 논리 키. */
export function buildProgressKey(ownerUserId: string, textbookId: string): string {
  return `${String(ownerUserId || "")}|${String(textbookId || "")}`;
}

/** owner_user_id|textbook_id|session_key — 세션 중복 방지용 논리 키. */
export function buildSessionUniqueKey(ownerUserId: string, textbookId: string, sessionKey: string): string {
  return `${String(ownerUserId || "")}|${String(textbookId || "")}|${String(sessionKey || "")}`;
}

/** session_key 형식 검증(8~64자). */
export function isValidSessionKey(key: unknown): boolean {
  const k = String(key || "").trim();
  return k.length >= 8 && k.length <= 64;
}

/** 음수/비정상 값은 0, 상한 초과는 cap으로 자른다. */
export function clampHeartbeatDelta(deltaSeconds: number, capSeconds: number = MAX_HEARTBEAT_DELTA_SECONDS): number {
  const d = Number(deltaSeconds);
  if (Number.isNaN(d) || d <= 0) return 0;
  const cap = Number.isFinite(capSeconds) && capSeconds > 0 ? capSeconds : MAX_HEARTBEAT_DELTA_SECONDS;
  return Math.min(Math.floor(d), cap);
}

/** 이전 heartbeat 시각과 현재 서버 시각의 차이를 계산해 cap 적용. */
export function computeHeartbeatDeltaSeconds(
  lastHeartbeatAt: string | Date,
  nowIso: string | Date,
  capSeconds: number = MAX_HEARTBEAT_DELTA_SECONDS
): number {
  const lastMs = new Date(lastHeartbeatAt as any).getTime();
  if (isNaN(lastMs)) return 0;
  const nowMs = new Date(nowIso as any).getTime();
  if (isNaN(nowMs)) return 0;
  return clampHeartbeatDelta((nowMs - lastMs) / 1000, capSeconds);
}

/**
 * TextbookLearningProgress 레코드 → 클라이언트용 sanitized DTO.
 * last_page/page_count/progress_percent는 값이 없을 때 null로 유지한다(가짜 숫자 금지).
 */
export function buildProgressDto(p: any): any {
  if (!p) return null;
  return {
    status: PROGRESS_STATUSES.includes(p.status) ? p.status : "in_progress",
    first_opened_at: p.first_opened_at || null,
    last_opened_at: p.last_opened_at || null,
    open_count: Number(p.open_count || 0),
    total_active_seconds: Number(p.total_active_seconds || 0),
    completed_at: p.completed_at || null,
    last_page: p.last_page === undefined || p.last_page === null ? null : Number(p.last_page),
    page_count: p.page_count === undefined || p.page_count === null ? null : Number(p.page_count),
    progress_percent:
      p.progress_percent === undefined || p.progress_percent === null ? null : Number(p.progress_percent),
    progress_source: PROGRESS_SOURCES.includes(p.progress_source) ? p.progress_source : "unavailable",
  };
}

/**
 * 관리자 완료율 = completed / started * 100 (반올림).
 * started가 0이면 null을 반환한다(UI에서 "-"로 표시).
 */
export function computeCompletionRate(completedCount: number, startedCount: number): number | null {
  const started = Number(startedCount || 0);
  if (started <= 0) return null;
  return Math.round((Number(completedCount || 0) / started) * 100);
}

/** 이메일 등 민감 표시 대체: 뒤 4자리 마스킹은 유지, 로컬 파트 앞 2자리만 노출. */
export function maskEmail(email: string): string {
  const e = String(email || "");
  if (!e.includes("@")) return e;
  const [local, domain] = e.split("@");
  const head = local.slice(0, 2);
  return `${head}***@${domain}`;
}