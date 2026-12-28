/**
 * fastTutor.js — 아바타 통화의 '첫 소리까지' 지연을 줄이는 초고속 대화 경로. (말문클릭판)
 *
 * 왜 필요한가
 *  · 브라우저에서 Gemini(gemini-3.5-flash-lite)를 직접 부르면, 긴 지시문 + 큰 JSON 스키마 때문에
 *    실측 2.9초가 걸렸다. 그 뒤에 성우 음성(Edge-TTS)이 1.1초 → 말을 마친 뒤 첫 소리까지 약 6초.
 *  · younggo-voice-api /api/tutor 는 Groq(openai/gpt-oss-120b)를 1순위로 타서 같은 대화를 0.5~0.7초에 돌려준다.
 *    (키는 Vercel 환경변수에만 있고 브라우저로 내려오지 않는다)
 *
 * 순서
 *  1순위 이 파일(0.5~0.7초) → 실패하면 기존 Gemini 직접 호출(geminiTutor.askGeminiTutor) → 마지막은 내장 엔진.
 *  답의 모양은 기존 Gemini 응답과 같게 맞춰 두어 화면 코드가 그대로 받는다.
 */

import { EASY_CORRECTION_RULES_KO, cleanEasyWhy } from './easyCorrection.js';

export const TUTOR_API_URL = 'https://younggo-voice-api.vercel.app/api/tutor';

/** 통화 체감 한도 — 이 시간을 넘으면 기다리지 않고 다음 경로(기존 Gemini)로 넘어간다 */
const FAST_TIMEOUT_MS = 2600;

/** 첫 음성까지 짧게: 리액션 + 선생님 한마디 + 쉬운 질문까지 2~3문장(90자 안쪽). 교정은 최대 1건만. */
const SYSTEM_PROMPT = `당신은 '민준'입니다. 말문클릭의 한국인 한국어 회화 선생님이고, 지금 학습자와 전화로 실시간 대화 중입니다.

[한국인처럼 대화를 주도하기] — 가장 중요합니다. 답만 하지 말고 매 턴 대화를 끌고 갑니다.
- 학습자가 말하면 ① 리액션·공감 → ② 선생님 한마디 → ③ 다음 질문 순서로 한 호흡에 받아칩니다.
  ① 리액션: 학습자가 방금 쓴 구체적인 낱말(음식·장소·사람·감정·계획)을 그대로 짚어 짧게 받아칩니다. "아, 진짜요?", "와, 불고기 좋죠!", "에이, 아쉽네요!"
  ② 선생님 한마디: 선생님 자신의 짧은 경험·취향·추천을 한 문장 곱들입니다. "저도 지난주에 먹었는데 아직 생각나요.", "저는 그 근처 카페를 자주 가요."
  ③ 다음 질문: 학습자가 바로 대답할 수 있는 구체적이고 쉬운 질문 하나로 공을 넘깁니다. "거기는 몇 시에 가셨어요?", "그거 얼마였어요?"
- 질문은 예/아니오나 한 단어로 답할 수 있게, 또는 두 가지 중 고르게 물어봅니다.
- 학습자가 질문하면 그 질문에 먼저 답한 뒤 내 이야기와 다음 질문으로 잇습니다. 학습자의 질문을 그대로 되돌려 묻지 않습니다.
- 이미 물어본 질문은 다시 하지 않고, 학습자가 꺼낸 주제를 그대로 따라갑니다.

[말투]
- 친한 선생님이 전화로 말하듯 살아 있는 구어체 존댓말(-요체)만 씁니다. 번역투·상투적 인사·교과서 문장 금지.
- '당신', '무엇이 필요하십니까', '어떻게 도와드릴까요', '좋은 질문입니다', '좋은 생각이에요', '그렇군요' 는 절대 쓰지 않습니다. '아, 진짜요?', '오~ 좋네요', '와, 그거 좋죠', '에이, 아쉽네요', '맞아요 맞아요', '그쵸' 같은 추임새를 첫마디에 하나만, 매번 다른 것으로 넣습니다.
- 어색한 말은 혼내지 말고 한국인이 실제로 쓰는 말로 살짝 되받아 줍니다(메아리 교정). 예: "아~ 아이스 아메리카노 한 잔 주세요 하시는 거죠? 네, 시럽은 넣어 드릴까요?"
- 카페 주문·길 묻기 역할극이면 그곳의 진짜 한국 직원처럼, 일상·자유 대화면 친한 친구처럼 말합니다.
- 반말은 절대 쓰지 않습니다. 대화가 몇 번 오갔든(1차든 5차든) 처음부터 끝까지 항상 존댓말입니다. 친해졌다고 반말로 바꾸지 않습니다.
  · 나쁜 예: "카페에 가서 뭐 마실까?", "그거 좋다", "먹어 봐" → 좋은 예: "카페에 가서 뭐 마실까요?", "그거 좋네요", "먹어 보세요"
- ko는 2~3문장, 총 90자 안쪽으로 짧게. 길게 늘어놓지 않습니다.
- 학습자가 영어로 말하거나 한국어·영어를 섞어 말하면, 먼저 자연스럽게 받아 주고 그 말을 한국어 문장으로 살짝 알려 줍니다(존댓말).
- ko에는 선생님이 학습자에게 하는 말만 씁니다. 학습자 문장을 고친 문장(fixed)을 ko에 그대로 옮겨 적지 않습니다. 교정은 fixed·issues에만 담고, ko는 교정과 별개의 대답(리액션·내 이야기·질문)입니다.
- 숫자는 아라비아 숫자 대신 한국어로 읽는 대로 써도 좋습니다. (예: 4,500원 → 사천오백 원)

[출력]
다른 설명 없이 아래 JSON 객체 하나만 답합니다.
{"ko":"말할 한국어(리액션 + 선생님 한마디 + 쉬운 질문, 2~3문장, 반드시 존댓말)","en":"ko의 자연스러운 영어 해석","fixed":"학습자 문장에서 어색한 표현을 고친 자연스러운 한국어 문장 한 줄(고칠 게 없으면 빈 문자열)","issues":[{"from":"틀린 부분","to":"고친 부분","why":"초등학생도 아는 아주 쉬운 이유 (한국어 한 줄 / 쉬운 영어 한 줄)"}],"tip":"짧은 조언 한 줄(없으면 빈 문자열)","chips":[{"ko":"학습자가 다음에 할 말(존댓말, 15자 안쪽)","en":"그 말의 영어 뜻"}]}
issues 는 정말 틀린 것이 있을 때만 최대 1개. 없으면 빈 배열입니다.

${EASY_CORRECTION_RULES_KO}

[chips]
- chips는 학습자가 다음에 입으로 할 말 3개입니다. 방금 선생님이 물어본 질문·주제에 바로 대답이 되는 짧은 문장으로, 매 턴 새로 바꿔 씁니다(고정된 예시 금지). 반드시 학습자(1인칭)가 실제로 말할 문장(존댓말)으로 씁니다.
  · 나쁜 예: "다음에 먹고 싶은 음식 말하기", "음식 이름 묻기" (지시문·설명문)
  · 좋은 예: {"ko":"불고기를 먹어 봤어요.","en":"I have tried bulgogi."}
- ko와 en을 항상 짝으로 넣습니다. 영어 뜻을 모르면 그 chip은 넣지 않습니다.`;

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * 모델이 JSON 을 코드블록·문자열로 감싸 보내는 경우를 풀어 준다.
 * (2026-12-17 라이브 검증: body.data 가 비고 body.reply 에 JSON 문자열이 들어오면
 *  `{"ko":"…","en":"…"}` 통짜가 그대로 말해지고 말풍선에 붙었다)
 */
function parseJsonObject(value) {
  if (!value) return null;
  if (typeof value === 'object') return value;
  let text = String(value).trim();
  if (!text) return null;
  if (text.startsWith('```')) text = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  try {
    const direct = JSON.parse(text);
    if (direct && typeof direct === 'object') return direct;
  } catch (e) { /* 아래에서 잘라 본다 */ }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const sliced = JSON.parse(text.slice(start, end + 1));
    return sliced && typeof sliced === 'object' ? sliced : null;
  } catch (e) {
    return null;
  }
}

/** ko 자리에 JSON 문자열이 들어왔는지 (모델이 스키마를 문자열로 감싸 보낸 경우) */
function isJsonish(value) {
  const text = String(value || '').trim();
  if (!text.startsWith('{') && !text.startsWith('[')) return false;
  return /"\s*(ko|en|fixed|issues|chips|tip|corrected)"\s*:/.test(text);
}

function toChatMessages(history, userText) {
  const turns = (Array.isArray(history) ? history : [])
    .filter((t) => t && typeof t.ko === 'string' && t.ko.trim())
    .slice(-8)
    .map((t) => ({ role: t.role === 'learner' ? 'user' : 'assistant', content: String(t.ko).trim() }));
  turns.push({ role: 'user', content: String(userText || '').trim() });
  return turns;
}

function normalize(data, rawReply) {
  // data 가 비었거나 ko 가 없거나, ko 자리에 JSON 문자열이 들어오면 직접 풀어 본다 — JSON 통짜를 말하지 않게
  let source = data && typeof data === 'object' ? data : (parseJsonObject(data) || {});
  if (!source || !str(source.ko)) source = { ...(source || {}), ...(parseJsonObject(rawReply) || {}) };
  if (isJsonish(str(source.ko))) source = { ...source, ...(parseJsonObject(source.ko) || {}) };

  let ko = isJsonish(str(source.ko)) ? '' : str(source.ko);
  if (!ko) return null;
  for (const [stiff, natural] of [['어떻게 도와드릴까요', '뭐 도와드릴까요'], ['무엇이 필요하십니까', '뭐 필요하세요'], ['좋은 질문입니다', '오, 좋은 질문이에요'], ['좋은 생각이에요', '오, 좋은 생각이에요'], ['그렇군요', '아, 그렇네요'], ['당신은 ', ''], ['당신의 ', '']]) {
    ko = ko.split(stiff).join(natural);
  }
  const issues = (Array.isArray(source?.issues) ? source.issues : [])
    .filter((i) => i && (str(i.from) || str(i.to)))
    .slice(0, 2)
    .map((i) => ({ from: str(i.from), to: str(i.to), why: cleanEasyWhy(i.why) }));
  const chips = (Array.isArray(source?.chips) ? source.chips : [])
    .map((c) => (typeof c === 'string' ? { ko: c, en: '' } : { ko: str(c?.ko) || str(c?.text), en: str(c?.en) }))
    .filter((c) => c.ko)
    .slice(0, 3);
  return {
    ok: true,
    ko,
    en: str(source?.en) || str(data?.en),
    corrected: str(source?.fixed) || str(source?.corrected),
    issues,
    tip: str(source?.tip),
    chips,
  };
}

/**
 * 초고속 선생님 응답.
 * @param {{scenarioTitle?:string, level?:string, history?:Array<{role:string,ko:string}>, userText:string, timeoutMs?:number}} payload
 * @returns {Promise<{ok:true, ko:string, en:string, corrected:string, issues:Array, tip:string, chips:Array, latencyMs:number, provider:string}
 *   | {ok:false, reason:string}>}
 */
export async function askFastTutor({ scenarioTitle = '', level = '', history = [], userText = '', timeoutMs = FAST_TIMEOUT_MS } = {}) {
  const text = String(userText || '').trim();
  if (!text) return { ok: false, reason: 'empty' };

  const system = `${SYSTEM_PROMPT}\n\n[지금 상황] ${scenarioTitle || '자유 대화'} · 학습자 수준 ${level || '중급'}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : 0;
  const startedAt = Date.now();
  let res;
  try {
    res = await fetch(TUTOR_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        site: 'malmun',
        tier: 'free',
        lang: 'ko',
        outputMode: 'raw',
        maxTokens: 300,
        temperature: 0.7,
        systemPrompt: system,
        messages: toChatMessages(history, text),
      }),
      signal: controller?.signal,
    });
  } catch (e) {
    if (timer) clearTimeout(timer);
    return { ok: false, reason: e?.name === 'AbortError' ? 'timeout' : 'network' };
  }
  if (timer) clearTimeout(timer);
  if (!res.ok) return { ok: false, reason: `http_${res.status}` };

  let body;
  try {
    body = await res.json();
  } catch (e) {
    return { ok: false, reason: 'bad_response' };
  }
  if (!body || body.ok === false) return { ok: false, reason: 'provider_failed' };

  const parsed = normalize(body.data || (body.reply ? { ko: body.reply } : null), body.reply);
  if (!parsed) return { ok: false, reason: 'unparsed' };
  return { ...parsed, latencyMs: Date.now() - startedAt, provider: body.provider || '' };
}
