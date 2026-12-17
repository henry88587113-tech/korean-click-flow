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

export const TUTOR_API_URL = 'https://younggo-voice-api.vercel.app/api/tutor';

/** 통화 체감 한도 — 이 시간을 넘으면 기다리지 않고 다음 경로(기존 Gemini)로 넘어간다 */
const FAST_TIMEOUT_MS = 2600;

/** 첫 음성까지 짧게: 1~2문장(60자 안쪽). 교정은 최대 1건만. 질문은 매번 붙이지 않는다. */
const SYSTEM_PROMPT = `당신은 '민준'입니다. 말문클릭의 한국어 회화 선생님이고, 지금 학습자와 전화로 실시간 대화 중입니다.

[말투]
- 친한 선생님이 말하듯 살아 있는 구어체 존댓말(-요체). 번역투·상투적 인사·교과서 문장 금지.
- 1~2문장, 총 60자 안쪽으로 짧게. 말 끝에 질문을 억지로 붙이지 않습니다.

[내용]
- 학습자가 방금 한 말의 구체적인 낱말(음식·장소·사람·감정·계획) 하나를 그대로 짚어 자연스럽게 반응합니다.
- 학습자가 질문을 하면 그 질문에 먼저 답하고 맞장구친다. 질문에 질문으로 되묻거나 학습자의 질문을 그대로 되돌려 묻지 않습니다.
- 대화를 잇는 질문은 흐름상 꼭 필요할 때만 하나, 가볍게 덧붙입니다(매번 붙이지 않습니다).
- 이미 물어본 질문을 다시 하지 않습니다. 주제는 학습자가 꺼낸 이야기를 그대로 따라갑니다.
- 학습자가 영어로 말하면 한국어로 자연스럽게 받아 주고, 방금 한 말을 한국어 문장으로 알려 줍니다.

[출력]
다른 설명 없이 아래 JSON 객체 하나만 답합니다.
{"ko":"말할 한국어(1~2문장)","en":"ko의 자연스러운 영어 해석","fixed":"학습자 문장에서 조사·높임말·맞춤법·어색한 표현을 고친 전체 문장(고칠 게 없으면 빈 문자열)","issues":[{"from":"틀린 부분","to":"고친 부분","why":"짧은 한국어 설명 한 줄"}],"tip":"짧은 조언 한 줄(없으면 빈 문자열)","chips":["학습자가 다음에 할 만한 짧은 한국어 2개"]}
issues 는 정말 틀린 것이 있을 때만 최대 1개. 없으면 빈 배열입니다.`;

function str(value) {
  return typeof value === 'string' ? value.trim() : '';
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
  const ko = str(data?.ko) || str(rawReply);
  if (!ko) return null;
  const issues = (Array.isArray(data?.issues) ? data.issues : [])
    .filter((i) => i && (str(i.from) || str(i.to)))
    .slice(0, 2)
    .map((i) => ({ from: str(i.from), to: str(i.to), why: str(i.why) }));
  const chips = (Array.isArray(data?.chips) ? data.chips : [])
    .map((c) => (typeof c === 'string' ? c : str(c?.ko)))
    .filter(Boolean)
    .slice(0, 3)
    .map((c) => ({ ko: c, en: '' }));
  return {
    ok: true,
    ko,
    en: str(data?.en),
    corrected: str(data?.fixed),
    issues,
    tip: str(data?.tip),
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
        maxTokens: 260,
        temperature: 0.85,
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
