/**
 * easyCorrection.js — 교정 카드용 '쉬운 이유' 도우미 (순수 함수 · 0원) · 말문클릭판
 *
 * 2026-12-28 주은 양 피드백(영고 Ava)을 말문클릭 '민준 선생님'에도 똑같이 적용:
 *   "무슨 동사니 뭐니 어렵게 설명해서 이해가 안 되고 … 올바른 문장을 한 번 읊어 주는 게 공부에는 좋을 것 같아."
 *   → 교정 카드는 ① 내가 말한 것 ② 올바른 문장 1줄(크게) ③ 초등학생도 1초에 아는 쉬운 이유 1줄만 보여 준다.
 *   → 모델이 그래도 '동사·목적어·조사·받침…' 같은 문법 용어를 써 보내면 화면에 그대로 띄우지 않고 쉬운 기본 문장으로 바꾼다.
 */

/** 화면에 절대 나오면 안 되는 어려운 문법 용어 (한국어 · 영어) */
export const GRAMMAR_JARGON = [
  '동사', '명사', '형용사', '부사', '조사', '주어', '목적어', '보어', '관형사', '대명사', '감탄사',
  '어미', '어간', '받침', '활용', '높임말', '존댓말', '시제', '3인칭', '단수', '복수', '불규칙',
  '문법', '어순', '모음', '자음', '품사', '의문사', '관사', '전치사',
  'verb', 'noun', 'particle', 'object', 'subject', 'tense', 'consonant', 'vowel',
  'conjugation', 'honorific', 'batchim', 'grammar',
];

/** 어려운 용어가 이유 속에 남아 있을 때 대신 보여 줄 한 줄 */
export const EASY_REASON_FALLBACK = '이렇게 말하면 훨씬 자연스러워요! / This sounds much more natural!';

export function hasGrammarJargon(text) {
  const s = String(text || '');
  if (!s) return false;
  const lower = s.toLowerCase();
  return GRAMMAR_JARGON.some((word) => (word ? (word === word.toLowerCase() ? lower.includes(word) : s.includes(word)) : false));
}

/** 모델이 쓴 why 에서 어려운 용어가 있으면 빈 문자열로 지운다 */
export function cleanEasyWhy(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  return hasGrammarJargon(s) ? '' : s;
}

/**
 * 교정 카드의 '💡 쉬운 이유' 한 줄 — issues[0].why → tips[0] → 기본 문장 순서.
 * 어려운 문법 용어가 들어 있으면 건너뛰고 다음 후보를 쓴다.
 */
export function easyReasonOf(correction, fallback = EASY_REASON_FALLBACK) {
  const c = correction || {};
  const candidates = [
    ...(Array.isArray(c.issues) ? c.issues.map((i) => i?.why) : []),
    ...(Array.isArray(c.tips) ? c.tips : []),
  ].map((v) => String(v || '').trim()).filter(Boolean);
  const easy = candidates.find((line) => !hasGrammarJargon(line));
  return easy || fallback;
}

/** 프롬프트에 넣는 교정 규칙(few-shot) — /api/tutor(fastTutor) 와 Gemini(geminiTutor) 공용 */
export const EASY_CORRECTION_RULES_KO = [
  '[교정 카드 — 올바른 문장이 주인공]',
  '- 학습자 말이 어색하면 — 조사·높임말·맞춤법뿐 아니라 뜻이 통하지 않는 말(예: "나는 책상을 먹어요")까지 — fixed 에 학습자가 바로 따라 말할 수 있는 자연스러운 한국어 문장 한 줄 전체를 넣고, issues[0].why 에 이유를 넣습니다.',
  '- why 는 교정 카드에서 올바른 문장 바로 아래에 크게 보이는 "쉬운 이유"입니다. 초등학생도 1초에 알아듣는 아주 쉬운 말로, 한국어 한 줄 + " / " + 아주 쉬운 영어 한 줄로 씁니다.',
  '- why 에는 어려운 문법 용어를 절대 쓰지 않습니다: 동사, 명사, 형용사, 조사, 주어, 목적어, 받침, 높임말, 시제, 3인칭, 단수, 복수, 불규칙, 문법, 활용 (영어도 verb, noun, particle, object, subject, tense, consonant). (예: "동사와 목적어가 맞지 않아요" ✗ → "먹다 뒤에는 먹을 수 있는 음식이 와요!" ○)',
  '- 뜻이 통하지 않는 말은 "~하지 않아요"처럼 부정하는 문장으로 고치지 말고, 학습자가 말하려던 자연스러운 문장으로 고칩니다. ("나는 책상을 먹어요" → "저는 사과를 먹어요." 처럼)',
  '- issues[0].from = 학습자가 말한 틀린 부분, issues[0].to = 고친 부분.',
  '- 예시 (그대로 따라하기):',
  '  학습자: "나는 책상을 먹어요"',
  '  → fixed: "저는 사과를 먹어요."',
  '  → issues: [{"from": "책상을 먹어요", "to": "사과를 먹어요", "why": "먹다 뒤에는 먹을 수 있는 음식이 와요! / After 먹다, say a food you can eat!"}]',
  '  → tip: "책상은 먹는 게 아니에요. 먹을 수 있는 음식을 말해요."',
  '  학습자: "어제 학교에 가요"',
  '  → fixed: "어제 학교에 갔어요."',
  '  → issues: [{"from": "가요", "to": "갔어요", "why": "어제 일이라 \'갔어요\'라고 해요! / Yesterday, so say 갔어요!"}]',
  '- 고칠 것이 없으면 fixed 는 빈 문자열, issues 는 빈 배열입니다. 괜찮은 문장에 교정을 지어내지 않습니다.',
].join('\n');
