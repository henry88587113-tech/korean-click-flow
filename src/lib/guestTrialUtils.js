/**
 * 비회원 게임 5회 무료 체험 관리 (localStorage 기반)
 * 개인정보 저장 없음, 브라우저 저장소 기반
 */

const STORAGE_KEY = "malmoonclick_guest_trial_v1";
const TRIAL_LIMIT = 5;
const MAX_STORED_IDS = 50;

function getDefaultState() {
  return {
    version: 1,
    completedPlayCount: 0,
    completedSessionIds: [],
    lastCompletedAt: null,
  };
}

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return getDefaultState();
    }
    const count =
      typeof parsed.completedPlayCount === "number" &&
      Number.isFinite(parsed.completedPlayCount) &&
      parsed.completedPlayCount >= 0
        ? Math.min(Math.floor(parsed.completedPlayCount), TRIAL_LIMIT)
        : 0;
    const ids = Array.isArray(parsed.completedSessionIds)
      ? parsed.completedSessionIds.filter(
          (id) => typeof id === "string" && id.trim()
        )
      : [];
    const lastAt =
      typeof parsed.lastCompletedAt === "string" ? parsed.lastCompletedAt : null;
    return {
      version: 1,
      completedPlayCount: count,
      completedSessionIds: ids.slice(-MAX_STORED_IDS),
      lastCompletedAt: lastAt,
    };
  } catch {
    return getDefaultState();
  }
}

function writeState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 저장 실패 시 무시
  }
}

/**
 * 현재 비회원 체험 상태 반환
 * @returns {{ completedPlayCount: number, remainingPlayCount: number, limitReached: boolean }}
 */
export function getGuestTrialState() {
  const state = readState();
  const completedPlayCount = state.completedPlayCount;
  const remainingPlayCount = Math.max(0, TRIAL_LIMIT - completedPlayCount);
  return {
    completedPlayCount,
    remainingPlayCount,
    limitReached: completedPlayCount >= TRIAL_LIMIT,
  };
}

/**
 * 비회원이 게임을 시작할 수 있는지 확인
 * @returns {{ allowed: boolean, completedPlayCount: number, remainingPlayCount: number, reasonCode?: string }}
 */
export function canGuestStartGame() {
  const state = getGuestTrialState();
  if (state.limitReached) {
    return {
      allowed: false,
      completedPlayCount: state.completedPlayCount,
      remainingPlayCount: 0,
      reasonCode: "GUEST_TRIAL_LIMIT_REACHED",
    };
  }
  return {
    allowed: true,
    completedPlayCount: state.completedPlayCount,
    remainingPlayCount: state.remainingPlayCount,
  };
}

/**
 * 비회원 게임 완료 처리 (같은 clientSessionId는 한 번만 집계)
 * @param {string} clientSessionId
 * @returns {{ completedPlayCount: number, remainingPlayCount: number, limitReached: boolean }}
 */
export function markGuestGameCompleted(clientSessionId) {
  if (
    !clientSessionId ||
    typeof clientSessionId !== "string" ||
    !clientSessionId.trim()
  ) {
    return getGuestTrialState();
  }
  const state = readState();
  // 이미 집계된 세션이면 증가 없음
  if (state.completedSessionIds.includes(clientSessionId)) {
    return getGuestTrialState();
  }
  // 이미 한도 도달 시 증가 없음
  if (state.completedPlayCount >= TRIAL_LIMIT) {
    return getGuestTrialState();
  }
  const newIds = [...state.completedSessionIds, clientSessionId].slice(
    -MAX_STORED_IDS
  );
  const newState = {
    version: 1,
    completedPlayCount: Math.min(state.completedPlayCount + 1, TRIAL_LIMIT),
    completedSessionIds: newIds,
    lastCompletedAt: new Date().toISOString(),
  };
  writeState(newState);
  return getGuestTrialState();
}

export { TRIAL_LIMIT };