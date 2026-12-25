/**
 * tutorReplyGuard.js — 민준 선생님 답변 후처리 가드 (말문클릭)
 *
 * 왜 필요한가 (2026-12-17 검수 지적)
 *  · 2차 대화(한영 혼용)에서 AI 답변 말풍선에 '교정된 사용자 문장'이 그대로 나왔다(동문서답).
 *  · 5차 대화에서 존댓말(-요체) 선생님이 갑자기 반말("카페에 가서 뭐 마실까?")로 바뀌었다.
 *  · 무료 LLM(Groq)·Gemini 는 같은 지시에도 가끔 말투·형식을 어기므로, 프롬프트만 믿지 않고
 *    화면에 붙기 직전에 규칙으로 한 번 더 막는다.
 *
 * 규칙
 *  1) 답변이 학습자 문장/교정문을 그대로 되풀이하면 → 내장 엔진의 정중한 답으로 바꾼다.
 *  2) 문장 끝이 반말이면 흔한 형태(까·지·어·아·네)만 존댓말로 고쳐 본다.
 *     그래도 반말이면 → 내장 엔진의 정중한 답으로 바꾼다(항상 해요체 고정).
 *  3) 추천 답변 칩에서 지시문("… 말하기")은 버리고, 학습자가 실제로 할 말만 남긴다.
 */

const END_PUNCT = /[\s.!?~,·…"'’”).\]»」』\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]+$/u;

/** 비교용 정규화 — 띄어쓰기·문장부호 제거 */
export function normKo(value) {
  return String(value || '')
    .replace(/[\s.,!?~'"'”’…·:;()\-–—]/g, '')
    .trim();
}

const POLITE_TAIL = /(요|니다|까요|죠|세요|시다|시오|네요|군요|데요|지만요|거든요|쟖아요|래요|대요|지요|예요|이에요)$/;
// 반말 꼬리(동사·형용사 어미)만 문제로 본다. 명사로 끝나는 짧은 감탄("정말 맛있는 불고기!")은 건드리지 않는다.
const RUDE_TAIL = /(다|어|아|지|자|냐|니|야|래|게|네|군|까|는데|거든|쟖아|더라|던데|음|함|만|걸|든지|거나|라고|다고|냐고|마)$/;
const HANGUL = /[가-힣]/;
/** JSON 이 말풍선·음성으로 새어 나가는 경우 (2026-12-17 라이브 검증) */
const JSON_LEAK = /["{]\s*"(ko|en|fixed|issues|chips|tip|corrected)"\s*:/;

/**
 * 2026-12-25 자연스러운 한국인 대화법 — 모델이 그래도 뱉는 번역투·교과서체 상투어를 사람 말로 바꾼다.
 * 프롬프트에서 금지해도 무료 LLM 은 가끔 "좋은 질문입니다!", "어떻게 도와드릴까요?" 를 섞으므로 화면 직전에 한 번 더 막는다.
 */
const STIFF_KO = [
  ['어떻게 도와드릴까요', '뭐 도와드릴까요'],
  ['무엇이 필요하십니까', '뭐 필요하세요'],
  ['무엇을 도와드릴까요', '뭐 도와드릴까요'],
  ['좋은 질문입니다', '오, 좋은 질문이에요'],
  ['좋은 생각이에요', '오, 좋은 생각이에요'],
  ['그렇군요', '아, 그렇네요'],
  ['당신은 ', ''],
  ['당신의 ', ''],
];
export function softenStiffKorean(text) {
  let out = String(text || '');
  for (const [stiff, natural] of STIFF_KO) out = out.split(stiff).join(natural);
  return out;
}

function sentences(text) {
  return String(text || '')
    .split(/(?<=[.!?~])\s+|\n+/u)
    .map((s) => s.replace(END_PUNCT, '').trim())
    .filter(Boolean);
}

/** 문장마다 존댓말(-요체·합니다체)로 끝나는지 — 반말 꼬리만 걸러낸다 */
export function isPoliteKo(text) {
  const parts = sentences(text);
  if (!parts.length) return false;
  return parts.every((s) => {
    if (!HANGUL.test(s)) return true; // 한국어가 아닌 부분(이름·영어 인용)은 건드리지 않는다
    if (POLITE_TAIL.test(s)) return true;
    return !RUDE_TAIL.test(s);
  });
}

/** 흔한 반말 꼬리만 존댓말로 (까→까요, 지→지요, 어/아→어요/아요, 네→네요) */
function softenSentence(sentence) {
  const s = sentence.replace(END_PUNCT, '').trim();
  if (!s || !HANGUL.test(s) || POLITE_TAIL.test(s)) return s;
  if (/까$/.test(s)) return `${s}요`;
  if (/지$/.test(s)) return `${s}요`;
  if (/(어|아)$/.test(s)) return `${s}요`;
  if (/래$/.test(s)) return `${s}요`;
  if (/네$/.test(s)) return `${s}요`;
  return s;
}

export function softenToPolite(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  // 문장 단위로 나눠 꼬리만 손본 뒤, 원래 문장부호로 다시 잇는다
  const withPunct = raw.match(/[^.!?~\n]+[.!?~]*/gu) || [raw];
  return withPunct
    .map((chunk) => {
      const punct = (chunk.match(/[.!?~]+$/u) || [''])[0];
      const body = chunk.slice(0, chunk.length - punct.length);
      return `${softenSentence(body)}${punct}`;
    })
    .join(' ')
    .replace(/\s+([.!?~])/g, '$1')
    .trim();
}

/** 두 문자열의 유사도(0~1) — 짧은 문장이라 레벤슈타인으로 충분하다 */
function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  if (!m || !n) return 0;
  let prev = new Array(n + 1);
  let cur = new Array(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    const swap = prev;
    prev = cur;
    cur = swap;
  }
  return 1 - prev[n] / Math.max(m, n);
}

/**
 * 답변이 학습자 문장(또는 교정문)을 그대로 되풀이하는지.
 * 모델이 교정문을 한두 글자만 바꿔(친구랑 → 친구와) 말풍선에 그대로 넣는 경우까지 잡는다.
 */
export function isEchoReply(reply, learnerText = '', corrected = '') {
  const r = normKo(reply);
  if (!r) return true;
  const cands = [corrected, learnerText].map(normKo).filter((c) => c.length >= 6);
  return cands.some((c) => {
    if (c === r) return true;
    // 길이가 비슷하고 글자가 거의 같으면 = 교정문을 그대로 읽은 것
    if (Math.abs(c.length - r.length) > Math.max(4, c.length * 0.3)) return false;
    return similarity(c, r) >= 0.85;
  });
}

/**
 * 화면에 붙일 최종 답변을 만든다.
 * @param {{ko:string, fallbackKo:string, fallbackEn?:string, learnerText?:string, corrected?:string}} args
 * @returns {{ko:string, en:string, replaced:boolean, reason:'echo'|'rude'|'empty'|null}}
 */
export function guardTutorReply({ ko = '', fallbackKo = '', fallbackEn = '', learnerText = '', corrected = '' } = {}) {
  const reply = String(ko || '').trim();
  if (!reply) return { ko: fallbackKo, en: fallbackEn, replaced: true, reason: 'empty' };
  // 모델이 JSON 통짜를 그대로 돌려준 경우 — 그대로 읽으면 기계 소리가 된다
  if (JSON_LEAK.test(reply)) {
    return { ko: fallbackKo, en: fallbackEn, replaced: true, reason: 'json' };
  }
  if (isEchoReply(reply, learnerText, corrected)) {
    return { ko: fallbackKo, en: fallbackEn, replaced: true, reason: 'echo' };
  }
  const natural = softenStiffKorean(reply);
  if (isPoliteKo(natural)) return { ko: natural, en: '', replaced: false, reason: null };

  const softened = softenToPolite(natural);
  if (isPoliteKo(softened)) return { ko: softened, en: '', replaced: false, reason: null };

  // 고칠 수 없는 반말이면 내장 엔진의 정중한 답으로 바꾼다 — 말투는 어떤 경우에도 반말로 내려가지 않는다
  return { ko: fallbackKo, en: fallbackEn, replaced: true, reason: 'rude' };
}

/** 지시문·설명문 칩 걸러내기 ("다음에 먹고 싶은 음식 말하기", "…말해 보세요" 같은 것) */
const INSTRUCTION_TAIL = /(말하기|이야기하기|묻기|물어보기|대답하기|연습하기|고르기|설명하기|질문하기|보세요|보기|연습|과제|이야기해 보기)$/;

/** 지시문인지 — 꼬리 표현으로 판단한다 */
function isInstruction(text) {
  const t = String(text || '').replace(END_PUNCT, '').trim();
  if (!t) return false;
  if (INSTRUCTION_TAIL.test(t)) return true;
  // "…어땠는지 말해 보세요" 처럼 꼬리 앞에 '말해'가 붙은 지시문
  return /(말해|말하세요|이야기해)\s*보세요$/.test(t);
}

export function sanitizeChips(chips = []) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(chips) ? chips : []) {
    const ko = String((raw && (raw.ko || raw.text)) || raw || '').trim().replace(/^[·•\-\s]+|[·•\-\s]+$/g, '');
    if (!ko) continue;
    const en = String((raw && raw.en) || '').trim();
    if (isInstruction(ko)) continue; // 메타 지시문은 추천 답변이 아니다
    if (!HANGUL.test(ko)) continue;
    const key = normKo(ko);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ko, en });
    if (out.length >= 3) break;
  }
  return out;
}
