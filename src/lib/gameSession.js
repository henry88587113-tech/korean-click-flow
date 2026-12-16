/**
 * gameSession.js — 학습게임 한 판을 브라우저에 남겨 두는 저장소(게임 공용).
 *
 * 새로고침(F5)·뒤로가기로 나갔다 와도 보던 문제·점수에서 이어진다.
 *  (뮤즈 검수 FAIL: 타이핑 Q3/10·100점 상태에서 새로고침하면 시작 화면으로 돌아가 진행이 사라짐)
 *
 * · 게임(키)마다 한 판만 남긴다 — 새 판을 시작하거나 결과 화면에 도착하면 지운다.
 * · 문제 목록까지 같이 저장한다. 새로고침하면 문제를 새로 뽑기 때문에, 목록을 저장하지 않으면
 *   진행 순서·점수가 다른 문제와 어긋난다.
 * · 정답은 새로 저장하지 않는다 — 문제 목록은 이미 화면에 보이던 공개 정보만 담는다.
 */

const KEY_PREFIX = 'malmun_game_session_v1:';
const DEFAULT_MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6시간이 지난 판은 이어하지 않는다

function storage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch (e) {
    return null;
  }
}

export function gameSessionKey(gameKey, variant = '') {
  return `${KEY_PREFIX}${String(gameKey || 'game')}${variant ? `:${String(variant)}` : ''}`;
}

export function saveGameSession(gameKey, variant, payload) {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(
      gameSessionKey(gameKey, variant),
      JSON.stringify({ ...payload, at: Date.now() })
    );
  } catch (e) {
    /* 저장소가 가득 차거나 막혀도 게임은 그대로 진행한다 */
  }
}

export function loadGameSession(gameKey, variant, maxAgeMs = DEFAULT_MAX_AGE_MS) {
  const store = storage();
  if (!store) return null;
  try {
    const saved = JSON.parse(store.getItem(gameSessionKey(gameKey, variant)) || 'null');
    if (!saved || typeof saved !== 'object') return null;
    if (!Array.isArray(saved.questions) || !saved.questions.length) return null;
    if (Number(saved.at) && Date.now() - Number(saved.at) > maxAgeMs) {
      store.removeItem(gameSessionKey(gameKey, variant));
      return null;
    }
    if (Number(saved.currentIndex) >= saved.questions.length) return null;
    return saved;
  } catch (e) {
    return null;
  }
}

export function clearGameSession(gameKey, variant) {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(gameSessionKey(gameKey, variant));
  } catch (e) {
    /* noop */
  }
}
