/**
 * echoGuard.js — AI 아바타(민준) 「자문자답(에코 루프)」 차단용 순수 함수 모음.
 *
 * 왜 필요한가
 *  · 폰 스피커로 나온 민준 선생님 목소리를 같은 폰의 마이크가 다시 주워 듣는다.
 *  · 그러면 SpeechRecognition 이 "선생님이 방금 한 말"을 '학생이 한 말'로 넘겨 주고,
 *    AI 가 자기 말에 스스로 대답하는 혼잣말 루프가 된다.
 *
 * 두 겹으로 막는다
 *  1) 시간 가드 — AI 가 말하는 동안에는 onresult 자체를 처리하지 않고, 발화가 끝난 뒤
 *     650ms(스피커 잔향이 사라질 시간)를 기다렸다가 마이크를 켠다. (AiTutorPage)
 *  2) 문장 가드 — 그래도 들어온 문장이 방금 AI 가 한 말과 겹치면 '에코'로 보고 버린다. (이 파일)
 *
 * 겹침을 어떻게 세는가 (중요)
 *  · 학생이 선생님 질문의 단어를 그대로 다시 쓰는 것은 이 앱에서는 '정상 학습'이다.
 *    (예: 선생님 "주말에 뭐 했어요?" → 학생 "주말에 친구를 만났어요.")
 *    그래서 단어를 '집합'으로만 비교하면 정상 발화를 너무 많이 버린다.
 *  · 에코는 스피커 소리가 그대로 들어온 것이므로 **말의 순서가 AI 발화와 연속으로 같다**.
 *    → 일정하게 이어진 최장 연속 일치(순서 포함) 비율을 1차 기준으로 쓴다.
 *  · 보조로 '집합 겹침 80% 이상 + 의미 단어 3개 이상'이면 에코로 본다(중간에 한 단어 끼는 경우).
 *
 * 이 파일은 import 가 없는 순수 함수라 브라우저·Node 양쪽에서 그대로 시험할 수 있다.
 */

/** 1차 기준: AI 발화와 '순서대로 이어진' 단어 비율 */
export const ECHO_RUN_THRESHOLD = 0.65;
/** 보조 기준: 순서와 무관한 단어 겹침 비율 */
export const ECHO_SET_THRESHOLD = 0.8;
/** 이 길이(글자) 이상이면 'AI 문장의 일부가 그대로 돌아온 것'으로 본다 */
export const ECHO_MIN_CHARS = 12;
/** 이보다 짧은 발화는 단어 겹침 계산을 하지 않는다('네'·'좋아요' 같은 정상 대답 보호) */
export const ECHO_MIN_WORDS = 3;
/** 겹친 단어 중 의미 있는 단어가 이만큼 있어야 에코로 확정한다 */
export const ECHO_MIN_CONTENT_MATCHES = 2;
/** 기억해 둘 직전 AI 발화 수(1~2턴) */
export const ECHO_MEMORY_TURNS = 3;

/**
 * 겹침 비율에서 빼는 기능어 — "네, 들려요" 처럼 AI 말에 자연스럽게 대답한
 * 짧은 문장이 에코로 오인되지 않게 한다. (한국어 조사·감탄사 + 영어 기능어)
 */
const STOPWORDS = new Set([
  // 영어
  'a', 'an', 'the', 'and', 'or', 'but', 'so', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from',
  'is', 'are', 'am', 'was', 'were', 'be', 'been', 'do', 'does', 'did', 'can', 'could', 'will',
  'would', 'should', 'shall', 'may', 'might', 'must', 'have', 'has', 'had',
  'i', 'me', 'my', 'mine', 'you', 'your', 'yours', 'we', 'us', 'our', 'they', 'them', 'their',
  'he', 'him', 'his', 'she', 'her', 'it', 'its', 'this', 'that', 'these', 'those',
  'yes', 'yeah', 'yep', 'no', 'nope', 'ok', 'okay', 'oh', 'ah', 'um', 'uh', 'hmm', 'well',
  'let', 'us', 'just', 'please', 'thanks', 'thank', 'hi', 'hello', 'hey', 'here', 'there',
  // 한국어 기능어·감탄사 (한 글자 조사는 애초에 길이 조건에서 빠진다)
  '네', '예', '응', '아니요', '아니오', '아니', '그래요', '맞아요', '좋아요', '저', '제', '나', '내',
  '너', '당신', '우리', '저희', '그', '이', '그것', '이것', '저것', '여기', '거기', '저기',
  '그리고', '그런데', '하지만', '그래서', '또', '좀', '잘', '정말', '아주', '너무', '매우',
  '안녕하세요', '안녕', '감사합니다', '고마워요', '선생님', '민준', '학생',
]);

/** 줄임말을 풀어 쓴다 — "what's" 와 "what is" 를 같은 말로 비교하기 위해 */
const CONTRACTIONS = [
  [/\bi['’]m\b/g, 'i am'],
  [/\b(what|that|it|this|there|here|who|where|when|why|how|he|she|everyone|everything|someone)['’]s\b/g, '$1 is'],
  [/\blet['’]s\b/g, 'let us'],
  [/\b(you|we|they)['’]re\b/g, '$1 are'],
  [/\b(i|you|we|they)['’]ve\b/g, '$1 have'],
  [/\b(i|you|we|they|he|she|it)['’]ll\b/g, '$1 will'],
  [/\b(i|you|we|they|he|she|it)['’]d\b/g, '$1 would'],
  [/\b(don|doesn|didn|isn|aren|wasn|weren|can|couldn|wouldn|shouldn|won|hasn|haven)['’]t\b/g, '$1 not'],
];

/** 소문자 · 줄임말 풀기 · 구두점 제거 · 공백 정리 — 비교용 표준형 */
export function normalizeSpeechText(text) {
  let s = String(text || '')
    .toLowerCase()
    .replace(/[’‘`]/g, "'");
  CONTRACTIONS.forEach(([pattern, replacement]) => { s = s.replace(pattern, replacement); });
  return s
    .replace(/[^0-9a-z'\uac00-\ud7a3\s]/g, ' ')
    .replace(/'/g, '') // 남은 어퍼스트로피(소유격 등)는 붙여 쓴다: ava's → avas
    .replace(/\s+/g, ' ')
    .trim();
}

export function wordsOf(text) {
  const normalized = normalizeSpeechText(text);
  return normalized ? normalized.split(' ') : [];
}

function isContentWord(word) {
  return !!word && !STOPWORDS.has(word) && word.length > 1;
}

/** 순서대로 이어진 최장 일치 단어 수 (연속된 구간만) */
export function longestCommonRun(a, b) {
  if (!a.length || !b.length) return 0;
  let best = 0;
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i += 1) {
    const next = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j += 1) {
      if (a[i - 1] === b[j - 1]) {
        next[j] = prev[j - 1] + 1;
        if (next[j] > best) best = next[j];
      }
    }
    prev = next;
  }
  return best;
}

/**
 * 인식된 문장과 AI 발화 하나를 비교한다.
 * @returns {{ echo: boolean, ratio: number, setRatio: number, reason: string }}
 */
export function compareWithAiSpeech(text, aiText) {
  const heard = normalizeSpeechText(text);
  const spoken = normalizeSpeechText(aiText);
  if (!heard || !spoken) return { echo: false, ratio: 0, setRatio: 0, reason: '' };

  // ① 통째로 되돌아온 문장 — AI 가 한 말의 일부(또는 전체)가 그대로 다시 들어왔다
  if (heard.length >= ECHO_MIN_CHARS && (spoken.includes(heard) || heard.includes(spoken))) {
    return { echo: true, ratio: 1, setRatio: 1, reason: 'substring' };
  }

  const heardWords = wordsOf(heard);
  if (heardWords.length < ECHO_MIN_WORDS) return { echo: false, ratio: 0, setRatio: 0, reason: '' };
  const aiWords = wordsOf(spoken);

  // ② 순서대로 이어진 비율 — 스피커 소리가 그대로 들어온 에코의 특징
  const runRatio = longestCommonRun(heardWords, aiWords) / heardWords.length;

  // ③ 순서 무관 집합 겹침 — 중간에 한 단어 끼거나 순서가 살짝 흔들린 에코 보조 판정
  const pool = new Map();
  aiWords.forEach((w) => pool.set(w, (pool.get(w) || 0) + 1));
  let matched = 0;
  let contentMatched = 0;
  heardWords.forEach((w) => {
    const left = pool.get(w) || 0;
    if (left <= 0) return;
    pool.set(w, left - 1);
    matched += 1;
    if (isContentWord(w)) contentMatched += 1;
  });
  const setRatio = matched / heardWords.length;

  // ④ 길이 근접 조건 — 에코는 'AI 가 한 말만큼' 길게 돌아온다.
  //    학생이 AI 문장의 한 구절만 빌려 짧게 대답한 경우("I like playing soccer" / "주말에 친구랑 떡볶이를 먹었어요")는
  //    정상 발화이므로, 들린 문장이 AI 발화 길이의 60% 이상일 때만 에코로 본다.
  const lengthClose = heardWords.length >= Math.max(ECHO_MIN_WORDS, Math.ceil(aiWords.length * 0.6));

  const echoByRun = runRatio >= ECHO_RUN_THRESHOLD && lengthClose;
  const echoBySet = setRatio >= ECHO_SET_THRESHOLD && contentMatched >= 3 && lengthClose;
  const echo = (echoByRun || echoBySet) && contentMatched >= ECHO_MIN_CONTENT_MATCHES;
  return {
    echo,
    ratio: echoByRun ? runRatio : setRatio,
    setRatio,
    reason: echo ? (echoByRun ? 'word-run' : 'word-set') : '',
  };
}

/**
 * 인식된 문장이 '방금 AI 가 한 말의 메아리'인지 판단한다.
 * @param {string} text SpeechRecognition 이 넘겨 준 문장
 * @param {string[]} recentAiTexts 직전 1~2턴 AI 발화(최신이 앞)
 * @param {{threshold?:number}} [opts]
 */
export function isLikelyEcho(text, recentAiTexts, opts = {}) {
  const list = Array.isArray(recentAiTexts) ? recentAiTexts : [recentAiTexts];
  const normalized = normalizeSpeechText(text);
  if (!normalized) return false;
  const threshold = Number.isFinite(opts.threshold) ? opts.threshold : ECHO_RUN_THRESHOLD;

  for (let i = 0; i < list.length; i += 1) {
    const spoken = list[i];
    if (!spoken) continue;
    const result = compareWithAiSpeech(normalized, spoken);
    if (result.echo && result.ratio >= threshold) return true;
  }
  return false;
}

/** 최근 AI 발화 목록에 한 문장을 더한다(최신이 앞, 최대 ECHO_MEMORY_TURNS 개) */
export function rememberAiSpeech(history, text) {
  const value = String(text || '').trim();
  const prev = Array.isArray(history) ? history : [];
  if (!value) return prev;
  return [value, ...prev.filter((t) => t !== value)].slice(0, ECHO_MEMORY_TURNS);
}
