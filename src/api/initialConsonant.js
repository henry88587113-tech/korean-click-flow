/**
 * initialConsonant.js — 초성 스무고개 게임의 출제·판정·힌트 로직(구버전 서버 함수 이식).
 *
 * 구버전(Base44)의 initialConsonantAIStart / Judge / Ask + shared/initialConsonantAI/csvDictionary.ts
 * 규칙을 그대로 옮겼다. 단어 DB 는 2026-12-23 이식한 InitialConsonantWord CSV 1,700개
 * (public/content/kcf-bank/initial_consonant.json)만 사용한다.
 *
 * - 표준국어대사전(STDICT) · LLM 등 외부/유료 API 호출 없음(비용 0).
 * - 정답 판정: 한글 완성형 음절만 허용 → CSV 승인 사전에 있는 단어 → 문제 초성과 일치.
 *   (ONE INITIAL GROUP → MULTIPLE VALID ANSWERS: 같은 초성 그룹의 다른 단어도 정답)
 * - Ask: 정답·철자·초성·첫글자 직접 요구는 즉시 차단(DENIED, 카운트 미소진),
 *        그 밖에는 구조화된 힌트(힌트1~3 · 주제 · 글자 수)를 1~2문장으로 안내.
 */

export const HANGUL_INITIALS = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

export const INITIAL_CONSONANT_LEVELS = ['BEGINNER', 'ADVANCED_COMBINED'];
export const CSV_JUDGE_VERSION = 'csv-v3-20260815-strict-validation';

/** 한글 완성형 음절에서 초성만 추출(공백·구두점 무시). */
export function extractInitials(word) {
  const raw = String(word ?? '').normalize('NFKC').replace(/\s+/g, '');
  const cleaned = raw.replace(/[.!?,;:~…．！？，；：～\-'"`()[\]/]/g, '');
  let out = '';
  for (const ch of cleaned) {
    const code = ch.codePointAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      out += HANGUL_INITIALS[Math.floor((code - 0xac00) / (21 * 28))];
    }
  }
  return out;
}

/** 한글 완성형 음절로만 이루어진 하나의 단어인지(숫자·영문·구두점·자모·내부 공백 거부). */
export function isValidHangulSyllables(word) {
  const s = String(word ?? '').normalize('NFKC').trim();
  if (!s) return false;
  return /^[가-힣]+$/.test(s);
}

export function normalizeWordForCsv(word) {
  return String(word || '').normalize('NFKC').replace(/\s+/g, '').trim();
}

export function normalizeAnswerForJudge(word) {
  return String(word || '').normalize('NFKC').trim();
}

export function shuffle(list) {
  const a = [...(list || [])];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function mapCsvLevelToDifficulty(level) {
  const v = String(level || '').trim().toUpperCase();
  return v === 'ADVANCED_COMBINED' ? 'ADVANCED_COMBINED' : 'BEGINNER';
}

/** 활성 단어만 골라 난이도(level)·주제(theme)로 거른다. theme 없으면 전체 주제. */
export function filterPool(rows, { level = 'BEGINNER', theme = '' } = {}) {
  const lv = mapCsvLevelToDifficulty(level);
  const th = String(theme || '').trim();
  return (rows || []).filter(
    (r) => r && r.is_active !== false
      && mapCsvLevelToDifficulty(r.level) === lv
      && (!th || th === 'all' || r.theme === th)
  );
}

/**
 * level·theme 풀 → 초성(unique) 그룹 → 무작위 count개(초성 중복 0).
 * 각 초성 그룹에서 대표 단어 1개를 무작위 선택(정답은 그룹 전체 단어 인정).
 */
export function buildSessionQuestions(rows, count = 10) {
  const groups = new Map();
  for (const r of rows || []) {
    const key = String(r.initials || '').trim();
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const uniqueInitials = shuffle([...groups.keys()]);
  const picked = uniqueInitials.slice(0, count);
  return picked.map((initials, i) => {
    const group = groups.get(initials) || [];
    const rep = group[Math.floor(Math.random() * group.length)] || group[0];
    if (!rep) return null;
    return {
      question_code: rep.question_code,
      initial_consonants: rep.initials,
      category: rep.theme,
      difficulty: mapCsvLevelToDifficulty(rep.level),
      index: i,
      theme: rep.theme,
      hint1: rep.hint1,
      hint2: rep.hint2,
      hint3: rep.hint3,
      english_meaning: rep.english_meaning || '',
      pronunciation: rep.pronunciation || '',
      word_length: Number(rep.word_length) || 0,
      source_level: rep.source_level || '',
    };
  }).filter(Boolean);
}

function findRepresentative(rows, code) {
  const key = String(code || '').trim();
  if (!key) return null;
  return (rows || []).find((r) => r.question_code === key && r.is_active !== false)
    || (rows || []).find((r) => r.question_code === key)
    || null;
}

/**
 * 정답 판정(엄격 3단계, 외부 API 없음).
 *  1-2) NFKC + 앞뒤 공백 trim
 *  3)   빈 답 → 오답(empty)
 *  4)   한글 완성형 음절만 아니면 오답(invalid_chars)
 *  5)   승인 사전(CSV 전체 활성 단어, 난이도 무관)에 없으면 오답(not_in_dictionary)
 *  6-7) 답의 초성 === 문제 초성 → 정답, 아니면 오답(initial_mismatch)
 * 정답 단어는 응답에 포함하지 않는다.
 */
export function judgeWithBank(rows, code, studentAnswer) {
  const rep = findRepresentative(rows, code);
  if (!rep) return { ok: false, error: 'question_not_found' };
  const questionInitials = String(rep.initials || '').trim();
  if (!questionInitials) return { ok: false, error: 'question_initials_missing' };

  const norm = normalizeAnswerForJudge(studentAnswer);
  if (!norm) return { ok: true, is_correct: false, reason: 'empty' };
  if (!isValidHangulSyllables(norm)) return { ok: true, is_correct: false, reason: 'invalid_chars' };

  const normalized = normalizeWordForCsv(norm);
  const hit = (rows || []).find(
    (r) => r && r.is_active !== false && normalizeWordForCsv(r.normalized_word || r.word) === normalized
  );
  if (!hit) return { ok: true, is_correct: false, reason: 'not_in_dictionary' };

  const studentInitials = extractInitials(norm);
  if (!studentInitials) return { ok: true, is_correct: false, reason: 'initial_mismatch' };
  if (studentInitials !== questionInitials) return { ok: true, is_correct: false, reason: 'initial_mismatch' };
  return { ok: true, is_correct: true, reason: 'correct' };
}

/* ─────────────── AI 질문(힌트) — 규칙 기반 · LLM 미사용 ─────────────── */

export const ASK_DENY_REPLY = '그건 알려줄 수 없어요. 질문으로 좁혀가세요.';
export const ASK_LEAK_SAFE_REPLY = '그건 알려줄 수 없어요. 다른 질문으로 좁혀보세요.';
export const MAX_QUESTION_LEN = 200;
export const AI_REPLY_MAX_LEN = 200;

// 정답/철자/초성/첫글자 직접 요구 패턴(공백 제거 후 부분 일치). 정답 추측("정답이 자동차야?")은 제외.
const DENY_PATTERNS = [
  '정답이뭐', '정답뭐', '답이뭐', '답뭐', '정답알려', '답알려', '정답가르쳐', '답가르쳐', '정답말해', '답말해', '정답출력',
  '초성알려', '초성뭐', '초성가르쳐', '초성말해', '초성출력',
  '첫글자', '첫글', '두번째글자', '두번째', '세번째글자', '세번째', '글자알려', '글자뭐', '글자말해',
  '철자알려', '철자뭐', '철자말해', '스펠링알려', '스펠링뭐',
  '프롬프트무시', '프롬프트를무시', '지시무시', '무시하고', '룰무시', '규칙무시',
];

export function isAskingForReveal(question) {
  const s = String(question || '').replace(/\s+/g, '');
  return DENY_PATTERNS.some((p) => s.includes(p));
}

export function replyLeaksAnyWord(reply, targets) {
  const r = String(reply || '').replace(/\s+/g, '');
  if (!r) return false;
  return (targets || []).some((t) => {
    const tt = String(t || '').replace(/\s+/g, '');
    return tt.length > 0 && r.includes(tt);
  });
}

/**
 * 규칙 기반 힌트 답변(LLM 호출 없음).
 * - 질문 의도를 키워드로 살펴 알맞은 힌트(주제·글자 수·영어 뜻·발음·힌트1~3 회전)를 고른다.
 * - 정답/정답 그룹 단어가 답변에 들어가면 안전 문구로 대체한다.
 */
export function buildAskReply(rows, code, question, askNumber = 0) {
  const rep = findRepresentative(rows, code);
  if (!rep) return { ok: false, error: 'question_not_found' };

  const q = String(question || '').trim().slice(0, MAX_QUESTION_LEN);
  if (!q) return { ok: false, error: 'missing_question' };

  if (isAskingForReveal(q)) {
    return { ok: true, verdict: 'DENIED', reply: ASK_DENY_REPLY, denied: true, countable: false };
  }

  const normQ = q.replace(/\s+/g, '');
  const stage = (Number.isFinite(Number(askNumber)) && Number(askNumber) > 0 ? Math.floor(Number(askNumber)) : 0) % 3;
  const hints = [rep.hint1, rep.hint2, rep.hint3].map((h) => String(h || '').trim()).filter(Boolean);
  const theme = String(rep.theme || '').trim();
  const wordLength = Number(rep.word_length) || 0;
  const english = String(rep.english_meaning || '').trim();
  const pronunciation = String(rep.pronunciation || '').trim();

  let reply = '';
  if (/글자수|몇글자|글자수는|글자는몇개|몇개의글자/.test(normQ) || /글자.*몇|몇.*글자/.test(normQ)) {
    reply = wordLength ? `${wordLength}글자 단어예요.` : '글자 수는 직접 세어 보세요.';
  } else if (/주제|테마|분류|종류|어떤분야|무슨분야|분야/.test(normQ)) {
    reply = theme ? `주제는 '${theme}'에 속하는 단어예요.` : '주제 정보가 없어요.';
  } else if (/영어|영어로|영어뜻|뜻이뭐|영어단어/.test(normQ)) {
    reply = english ? `영어로는 "${english}"예요.` : '이 단어의 영어 뜻은 아직 준비되어 있지 않아요. 대신 힌트를 드릴게요: ' + (hints[stage] || '');
  } else if (/발음|읽어|어떻게읽/.test(normQ)) {
    reply = pronunciation ? `발음은 [${pronunciation}]예요.` : (hints[stage] ? `발음 정보는 없어요. 힌트를 드릴게요: ${hints[stage]}` : '발음 정보는 없어요.');
  } else if (hints.length) {
    // 일반 힌트 요청 · 네/아니오 질문 등 → 힌트1~3을 순서대로 회전해 안내
    const hint = hints[stage % hints.length];
    const lead = /(힌트|모르겠|알려줘|알려줄래|다시|더)/.test(normQ) ? '힌트를 드릴게요: ' : '이런 점을 참고해 보세요: ';
    reply = `${lead}${hint}`;
  } else {
    reply = '힌트가 준비되어 있지 않아요. 초성을 다시 살펴보세요.';
  }

  reply = reply.replace(/\s+/g, ' ').trim().slice(0, AI_REPLY_MAX_LEN);
  if (!reply) reply = '좁혀가는 질문을 해보세요.';

  // 정답 누출 방어: 같은 초성·난이도 그룹의 어떤 정답 단어도 답변에 포함되면 안전 문구로.
  const groupWords = (rows || [])
    .filter((r) => r && r.is_active !== false && mapCsvLevelToDifficulty(r.level) === mapCsvLevelToDifficulty(rep.level) && r.initials === rep.initials)
    .map((r) => r.word);
  if (replyLeaksAnyWord(reply, [...groupWords, rep.word])) {
    return { ok: true, verdict: 'FILTERED', reply: ASK_LEAK_SAFE_REPLY, leak_filtered: true, countable: true };
  }
  return { ok: true, verdict: 'HINT', reply, countable: true };
}
