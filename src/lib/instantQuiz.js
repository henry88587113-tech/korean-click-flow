/**
 * instantQuiz.js — 첫 화면 "로그인 없이 1문제 바로 풀기" 순수 로직 (브라우저·노드 공용 · ₩0)
 *
 * 왜 있나
 *  · 관제탑 실사용 분석: 말문클릭(malmoonclick.com)은 유입 1위(263세션)인데 그냥 이탈률 91.3%(게임 시작 8.7%).
 *  · 첫 화면(above the fold)에서 메뉴·긴 설명보다 먼저 "1문제 + 보기 4개"를 바로 풀게 해서
 *    첫 터치를 만들고(→ liveActivityTracker `game_start`), 3문제 미니 콤보를 끝내면 `game_complete` 를 남긴다.
 *
 * 문제은행
 *  · public/content/kcf-bank/instant_quiz.json — 기존 초급/생활 한국어 문제은행(fill_blank.json · beginner 100문항)에서
 *    scripts/gen_instant_quiz_bank.mjs 가 뽑은 프롬프트("___" 빈칸) + 보기 4개 + 짧은 해설(ko/en) 문항.
 *  · 보기 순서는 choiceSpread.js(spreadChoiceOptions)의 Fisher–Yates + 정답 위치 균등 배치를 그대로 재사용한다.
 *    (문제은행 원본은 정답이 늘 options[0] 에 들어 있다 → 화면에 그대로 내보내면 정답이 늘 ①에 몰린다.)
 *  · rand 는 seed 기반 mulberry32 — 같은 seed → 같은 문제·같은 보기 순서(테스트 재현 가능).
 *
 * 이 파일은 Firestore·React·브라우저에 의존하지 않는다(gate·테스트에서 그대로 import).
 */
import { spreadChoiceOptions, shuffleFisherYates } from './choiceSpread.js';
import { hashSeed, mulberry32 } from './autoStudy.js';

/** 미니 콤보 길이 — 3문제를 마치면 game_complete 1건 */
export const INSTANT_QUIZ_SIZE = 3;

/** 첫 화면 즉시 퀴즈 문제은행 경로 (document.baseURI 기준 상대경로) */
export const INSTANT_QUIZ_BANK_PATH = 'content/kcf-bank/instant_quiz.json';

/** 문항 1개가 화면에서 안전하게 출제 가능한지 (빈칸·보기 4개·정답 1개·중복 없음·해설) */
export function isValidInstantQuestion(q) {
  if (!q || typeof q !== 'object') return false;
  const prompt = String(q.prompt ?? '');
  const answer = String(q.answer ?? '');
  const options = Array.isArray(q.options) ? q.options.map((o) => String(o ?? '')) : [];
  if (!prompt.includes('___')) return false;
  if (!answer || options.length !== 4) return false;
  if (options.some((o) => !o.trim())) return false;
  if (new Set(options).size !== options.length) return false;
  if (options.filter((o) => o === answer).length !== 1) return false;
  if (!String(q.hintKo ?? '').trim() && !String(q.hintEn ?? '').trim()) return false;
  return true;
}

/** 문제은행 JSON → 검증된 문항 배열 (불량 문항은 조용히 제외) */
export function normalizeInstantBank(raw) {
  const list = Array.isArray(raw?.questions) ? raw.questions : Array.isArray(raw) ? raw : [];
  const seen = new Set();
  const out = [];
  list.forEach((q) => {
    if (!isValidInstantQuestion(q)) return;
    const id = String(q.id ?? q.code ?? '');
    if (id && seen.has(id)) return;
    if (id) seen.add(id);
    out.push({
      id,
      prompt: String(q.prompt),
      full: String(q.full ?? ''),
      options: q.options.map((o) => String(o)),
      answer: String(q.answer),
      hintKo: String(q.hintKo ?? ''),
      hintEn: String(q.hintEn ?? ''),
    });
  });
  return out;
}

/** 화면용 새 시드 — 열 때마다 다른 문제 세트 */
export function makeInstantSeed() {
  try {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] >>> 0;
    }
  } catch (e) {
    /* 무시 */
  }
  return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
}

/** 문자열 → 안정적인 시드(테스트·재현용) */
export function instantSeedFromString(str) {
  return hashSeed(String(str ?? '')) || 1;
}

/**
 * 미니 콤보 세트 만들기 — 시드 셔플(문제 선택) + choiceSpread(보기 섞기 + 정답 위치 균등 배치).
 * @param {Array|{questions:Array}} bank normalizeInstantBank 결과 또는 원본 JSON
 * @param {{seed?: number, count?: number}} opts
 * @returns {Array<{id:string,prompt:string,full:string,options:string[],answer:string,hintKo:string,hintEn:string}>}
 */
export function buildInstantQuizSet(bank, { seed = 1, count = INSTANT_QUIZ_SIZE } = {}) {
  const pool = Array.isArray(bank) ? bank : normalizeInstantBank(bank);
  const valid = pool.filter(isValidInstantQuestion);
  if (!valid.length) return [];
  const n = Math.max(1, Math.min(Math.floor(Number(count) || INSTANT_QUIZ_SIZE), valid.length));
  const rnd = mulberry32((Number(seed) >>> 0) || 1);
  const picked = shuffleFisherYates(valid, rnd).slice(0, n);
  // choiceSpread.js 재사용: 문항마다 보기 Fisher–Yates + 정답이 ①~④에 고르게 퍼지도록 위치 배치
  return spreadChoiceOptions(picked, rnd).map((q) => ({
    id: q.id,
    prompt: q.prompt,
    full: q.full,
    options: q.options,
    answer: q.answer,
    hintKo: q.hintKo,
    hintEn: q.hintEn,
  }));
}

/** 채점 — 정답은 문자열 기준(보기를 섞어도 그대로 맞는다) */
export function isInstantAnswerCorrect(question, option) {
  if (!question) return false;
  return String(option ?? '') === String(question.answer ?? '');
}

/** 짧은 해설 — 한국어는 한국어 힌트, 그 밖의 언어(외국인 기본 = en)는 영문 뜻 */
export function instantExplanation(question, lang) {
  if (!question) return '';
  if (lang === 'ko') return question.hintKo || question.hintEn || '';
  return question.hintEn || question.hintKo || '';
}

/** '___' 빈칸을 기준으로 문제 문장을 조각낸다 — 화면에서 빈칸 상자를 그리기 위해 */
export function splitInstantPrompt(prompt) {
  const parts = String(prompt ?? '').split('___');
  return parts;
}
