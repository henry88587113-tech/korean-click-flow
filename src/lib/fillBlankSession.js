/**
 * fillBlankSession.js — 빈칸 채우기 한 판을 브라우저에 남겨 두는 저장소.
 *
 * 새로고침(F5)·뒤로가기로 나갔다 와도 보던 문제·점수·콤보가 그대로 이어진다.
 * (뮤즈 검수 FAIL: Fill Blank 20점 진행 후 새로고침하면 1/10·0점으로 초기화)
 *
 * · 한 난이도(초급/중급/고급)에 한 판만 남긴다 — 새 판을 시작하거나 결과 화면에 도착하면 지운다.
 * · 문제 목록까지 같이 저장한다. 새로고침하면 문제를 새로 뽑기 때문에, 목록을 저장하지 않으면
 *   진행 순서·점수가 다른 문제와 어긋난다.
 * · 정답은 저장하지 않는다(문제 목록은 화면에 이미 보이던 공개 정보만 담는다).
 */

const KEY_PREFIX = 'malmun_fillblank_session_v1:';
const MAX_AGE_MS = 6 * 60 * 60 * 1000; // 6시간이 지난 판은 이어하지 않는다

function keyOf(level) {
  return `${KEY_PREFIX}${String(level || 'beginner')}`;
}

function storage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch (e) {
    return null;
  }
}

/** 화면에 보이던 공개 필드만 남긴다(정답·해설 제외). */
function publicQuestion(q) {
  if (!q || typeof q !== 'object') return null;
  const prompt = String(q.prompt || '').trim();
  const options = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '')).filter(Boolean) : [];
  // 답하기 전 문제에는 반드시 빈칸(___)이 있어야 한다 — 완성 문장이 저장분에 섞여 있으면 버린다.
  if (!prompt || !prompt.includes('___') || options.length !== 4) return null;
  return {
    question_code: String(q.question_code || ''),
    revision: Number(q.revision) || 0,
    game_type: 'fill_blank',
    source_batch_code: String(q.source_batch_code || ''),
    prompt,
    options,
    meaning: String(q.meaning || ''),
    hint: String(q.hint || ''),
    pronunciation: String(q.pronunciation || ''),
    pronunciation_symbol: String(q.pronunciation_symbol || ''),
  };
}

export function saveFillBlankSession(level, session) {
  const store = storage();
  if (!store) return;
  const questions = (Array.isArray(session?.questions) ? session.questions : [])
    .map(publicQuestion)
    .filter(Boolean);
  if (!questions.length) return;
  const payload = {
    level: String(level || 'beginner'),
    questions,
    currentIndex: Math.max(0, Math.min(questions.length - 1, Number(session?.currentIndex) || 0)),
    answerRecords: Array.isArray(session?.answerRecords) ? session.answerRecords : [],
    score: Number(session?.score) || 0,
    correctCount: Number(session?.correctCount) || 0,
    wrongCount: Number(session?.wrongCount) || 0,
    startedAtMs: Number(session?.startedAtMs) || Date.now(),
    // 지금까지 실제로 푼 시간 — 이어할 때 자리 비운 시간을 더하지 않는다.
    elapsedSeconds: Math.max(0, Math.round(Number(session?.elapsedSeconds) || 0)),
    at: Date.now(),
  };
  try {
    store.setItem(keyOf(level), JSON.stringify(payload));
  } catch (e) {
    /* 저장소가 가득 차거나 막혀도 게임은 그대로 진행한다 */
  }
}

export function loadFillBlankSession(level) {
  const store = storage();
  if (!store) return null;
  try {
    const saved = JSON.parse(store.getItem(keyOf(level)) || 'null');
    if (!saved || typeof saved !== 'object') return null;
    if (!Array.isArray(saved.questions) || !saved.questions.length) return null;
    if (saved.level && String(saved.level) !== String(level || 'beginner')) return null;
    if (Number(saved.at) && Date.now() - Number(saved.at) > MAX_AGE_MS) {
      store.removeItem(keyOf(level));
      return null;
    }
    // 예전 빌드가 저장해 둔 문제(완성 문장·예문이 섞인 옛 저장분)는 이어하지 않고 새로 출제한다.
    //  (뮤즈 검수 FAIL: 답하기 전 힌트/예문에 정답이 든 완성 문장이 보임 — 옛 저장분 복원 경로 방어)
    const sanitized = saved.questions.map(publicQuestion).filter(Boolean);
    if (sanitized.length !== saved.questions.length) {
      store.removeItem(keyOf(level));
      return null;
    }
    saved.questions = sanitized;
    // 마지막 문제까지 다 풀고 결과 화면까지 갔던 판은 이어하지 않는다
    if (Number(saved.currentIndex) >= saved.questions.length) {
      store.removeItem(keyOf(level));
      return null;
    }
    return saved;
  } catch (e) {
    return null;
  }
}

export function clearFillBlankSession(level) {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(keyOf(level));
  } catch (e) {
    /* noop */
  }
}
