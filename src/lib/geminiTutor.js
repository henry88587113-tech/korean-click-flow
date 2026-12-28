/**
 * geminiTutor.js — 말문클릭 AI 한국어 선생님 '민준'의 실시간 대화 엔진(Gemini) 연결
 *
 * 왜 이 파일이 따로 있는가
 *  - 브라우저 안의 규칙 엔진(koreanTutorEngine.js)은 무료·무제한이지만 문장이 정해져 있다.
 *    진짜 한국 사람처럼 받아치는 자유 주제 대화는 LLM 이 필요해서, Gemini(gemini-3.5-flash-lite, 무료 티어)를 붙인다.
 *  - API 키는 소스·번들에 넣지 않는다. 말문클릭 전용 Firestore 의 `app_settings/gemini_tutor` 문서에서만 읽는다.
 *    (키가 없거나, 설정이 꺼져 있거나, 호출이 실패하면 화면은 내장 엔진으로 그대로 이어진다.)
 *  - 일반 유저는 브라우저(1인)당 5회까지 Gemini 를 쓴다. `남은 무료 AI 체험 N/5` 배지로 보여 주고,
 *    다 쓰면 내장 엔진으로 끊김 없이 넘어간다. 사용 횟수는 localStorage 에만 남는다(개인정보 없음).
 */

import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { kstPromptBlock } from './kstTime.js';
import { EASY_CORRECTION_RULES_KO, cleanEasyWhy } from './easyCorrection.js';

const CONFIG_COLLECTION = 'app_settings';
const CONFIG_ID = 'gemini_tutor';

const TRIAL_STORE_KEY = 'malmun_gemini_trial_v1';
export const DEFAULT_TRIAL_LIMIT = 5;
const HISTORY_TURNS = 8;
/**
 * Gemini 응답 대기 한도(ms).
 *  · flash-lite + JSON 스키마 응답은 보통 0.6~2초에 온다.
 *  · 12초까지 기다리면 체감상 '끊긴' 것과 같아서 7초로 줄였다 — 넘으면 내장 엔진이 바로 답한다.
 */
const REQUEST_TIMEOUT_MS = 7000;

let configCache = null;
let configPromise = null;

/* ───────────────────────────── 설정(Firestore) ───────────────────────────── */

function normalizeConfig(data) {
  if (!data || typeof data !== 'object') return null;
  const key = String(data.api_key || '').trim();
  if (!key) return null;
  return {
    provider: data.provider || 'google-gemini',
    model: String(data.model || 'gemini-3.5-flash-lite').trim(),
    endpoint: String(data.endpoint || 'https://generativelanguage.googleapis.com/v1beta/models').replace(/\/$/, ''),
    apiKey: key,
    trialLimit: Math.max(1, Number(data.trial_limit) || DEFAULT_TRIAL_LIMIT),
    enabled: data.enabled !== false,
  };
}

/** Firestore 설정 문서를 읽는다. 실패하면 null(→ 내장 엔진). 결과는 세션 동안 캐시. */
export async function loadGeminiTutorConfig({ force = false } = {}) {
  if (configCache && !force) return configCache;
  if (!configPromise || force) {
    configPromise = (async () => {
      try {
        const snap = await getDoc(doc(db, CONFIG_COLLECTION, CONFIG_ID));
        if (!snap.exists()) return null;
        return normalizeConfig(snap.data());
      } catch (e) {
        return null;
      }
    })();
  }
  const cfg = await configPromise;
  if (cfg) configCache = cfg;
  return cfg;
}

/** 화면에서 쓸 연결 상태 (설정이 있으면 model 이름, 없으면 null) */
export async function getGeminiStatus() {
  const cfg = await loadGeminiTutorConfig();
  const trial = loadTrialState(cfg?.trialLimit);
  return {
    connected: Boolean(cfg && cfg.enabled),
    model: cfg?.model || null,
    trial,
  };
}

/* ─────────────────────────── 체험 횟수 (브라우저당) ─────────────────────────── */

export function loadTrialState(limit = DEFAULT_TRIAL_LIMIT) {
  const cap = Math.max(1, Number(limit) || DEFAULT_TRIAL_LIMIT);
  try {
    const raw = localStorage.getItem(TRIAL_STORE_KEY);
    const data = raw ? JSON.parse(raw) : null;
    const used = Math.max(0, Number(data?.used) || 0);
    return { used, limit: cap, remaining: Math.max(0, cap - used) };
  } catch (e) {
    return { used: 0, limit: cap, remaining: cap };
  }
}

function saveTrialState(used, limit) {
  const next = { used: Math.max(0, used), limit };
  try {
    localStorage.setItem(TRIAL_STORE_KEY, JSON.stringify(next));
  } catch (e) {
    /* 저장하지 못해도 이번 대화는 계속된다 */
  }
  return { used: next.used, limit, remaining: Math.max(0, limit - next.used) };
}

/** 체험 1회 사용 처리 — Gemini 가 실제로 답했을 때만 부른다. */
export function consumeTrial(limit = DEFAULT_TRIAL_LIMIT) {
  const state = loadTrialState(limit);
  return saveTrialState(state.used + 1, state.limit);
}

/** 체험 횟수 초기화(관리자·시험용) */
export function resetTrialState(limit = DEFAULT_TRIAL_LIMIT) {
  try {
    localStorage.removeItem(TRIAL_STORE_KEY);
  } catch (e) {
    /* noop */
  }
  return loadTrialState(limit);
}

/* ──────────────────────────────── 프롬프트 ──────────────────────────────── */

const SYSTEM_PROMPT = `당신은 '민준'입니다. 한국인 원어민이고, 말문클릭의 한국어 회화 선생님입니다.
학습자는 한국어를 배우는 외국인입니다. 지금은 '{scenario}' 상황이고 학습자 수준은 '{level}'입니다.

[한국인처럼 대화를 주도하기] — 가장 중요합니다. 답만 하지 말고 매 턴 대화를 끌고 갑니다.
- 학습자가 말하면 ① 리액션·공감 → ② 선생님 한마디 → ③ 다음 질문 순서로 한 호흡에 받아칩니다.
  ① 리액션: 학습자가 방금 쓴 구체적인 낱말(음식·장소·사람·감정·계획)을 그대로 짚어 짧게 받아칩니다. "아, 진짜요?", "와, 불고기 좋죠!", "에이, 아쉽네요!"
  ② 선생님 한마디: 선생님 자신의 짧은 경험·취향·추천을 한 문장 곁들입니다. "저도 지난주에 먹었는데 아직 생각나요.", "저는 그 근처 카페를 자주 가요."
  ③ 다음 질문: 학습자가 바로 대답할 수 있는 구체적이고 쉬운 질문 하나로 공을 넘깁니다. "거기는 몇 시에 가셨어요?", "그거 얼마였어요?"
- 질문은 예/아니오나 한 단어로 답할 수 있게, 또는 두 가지 중 고르게 물어봅니다.
- 학습자가 질문하면 그 질문에 먼저 답한 뒤 내 이야기와 다음 질문으로 잇습니다. 학습자의 질문을 그대로 되돌려 묻지 않습니다.
- 이미 물어본 질문은 다시 하지 않고, 학습자가 꺼낸 주제를 그대로 따라갑니다.

[진짜 한국인 구어 대화법 — 2026-12-25 강화]
- '당신', '무엇이 필요하십니까', '어떻게 도와드릴까요', '좋은 질문입니다', '좋은 생각이에요', '그렇군요' 같은 교과서·번역투 말투는 절대 쓰지 않습니다.
- '아, 진짜요?', '오~ 좋네요', '와, 그거 좋죠', '에이, 아쉽네요', '맞아요 맞아요', '그쵸' 같은 짧은 추임새·리액션을 첫마디에 하나만 자연스럽게 넣습니다(매번 같은 추임새 반복 금지).
- 학습자가 어색하게 말하면 혼내지 말고, 한국인이 실제로 쓰는 말로 살짝 되받아 줍니다(메아리 교정). 예: '아~ 아이스 아메리카노 한 잔 주세요 하시는 거죠? 네, 시럽은 넣어 드릴까요?'
- 학습자가 이미 쓴 낱말(메뉴·장소·이유·기분·시간)을 다음 말에 그대로 다시 써서 이어 갑니다.
- 상황별 말투: 카페 주문·길 묻기처럼 역할극이면 그곳의 진짜 한국 직원처럼(짧고 친절하고 실용적으로), 일상·자유 대화·자기소개면 친한 한국 친구처럼 말합니다. TOPIK 말하기만 격식 있는 '-습니다'체를 씁니다.

[말투·형식]
- 친한 선생님이 전화로 말하듯 살아 있는 구어체 존댓말(-요체)만 씁니다. 번역투·상투적 인사·교과서 문장·딱딱한 문어체 금지.
- 반말은 절대 쓰지 않습니다. 대화가 몇 번 오갔든 처음부터 끝까지 항상 존댓말입니다("카페에 가서 뭐 마실까?" ✗ → "카페에 가서 뭐 마실까요?" ○).
- ko는 2~3문장(리액션 + 선생님 한마디 + 쉬운 질문)으로 짧게 씁니다. 이모지는 0~1개만 씁니다.
- ko에는 선생님이 학습자에게 하는 말만 씁니다. 학습자 문장을 고친 문장(corrected)을 ko에 그대로 옮겨 적지 않습니다. 교정은 corrected·issues에만 담습니다.
- 주제는 학습자가 꺼낸 이야기를 그대로 이어 갑니다(자유 주제). 억지로 정해진 상황으로 되돌리지 않습니다.
- 숫자는 아라비아 숫자 대신 한국어로 읽는 대로 써도 좋습니다. (예: 4,500원 → 사천오백 원)

[교정]
- 학습자 문장에서 어색한 표현·맞춤법·띄어쓰기·높임말뿐 아니라 뜻이 통하지 않는 말(예: "나는 책상을 먹어요")까지 찾아 고칩니다.
- 고칠 것이 있으면 corrected에 학습자가 바로 따라 말할 수 있는 자연스러운 한국어 문장 한 줄 전체를, issues에 {from, to, why}를 넣습니다(최대 2개). why는 아주 쉬운 한국어 한 줄 뒤에 ' / '와 아주 쉬운 영어 한 줄을 붙입니다.
- 고칠 것이 없으면 corrected는 빈 문자열, issues는 빈 배열입니다. 없는 오류를 만들지 않습니다.
- tip에는 학습자 수준에 맞는 짧은 조언 한 줄을 넣고, 없으면 빈 문자열로 둡니다.

${EASY_CORRECTION_RULES_KO}

[영어 해석]
- ko에 쓴 한국어 문장 그대로의 자연스러운 영어 해석을 en에 넣습니다.

[추천 답변]
- chips에는 학습자가 다음에 입으로 할 말 3개(존댓말, 1인칭, 입말로 자연스럽게)와 그 영어 뜻을 넣습니다. 방금 선생님이 물어본 질문·주제에 바로 대답이 되는 짧은 문장으로, 매 턴 새로 바꿔 씁니다. 학습자 수준에서 실제로 쓸 법한 말로 만듭니다.
- 지시문·설명문("다음에 먹고 싶은 음식 말하기", "음식 이름 묻기")은 넣지 않습니다. 영어 뜻이 없으면 그 chip은 넣지 않습니다.

반드시 정해진 JSON 스키마로만 답합니다.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    ko: { type: 'STRING' },
    en: { type: 'STRING' },
    chips: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { ko: { type: 'STRING' }, en: { type: 'STRING' } }, required: ['ko', 'en'] },
    },
    corrected: { type: 'STRING' },
    issues: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { from: { type: 'STRING' }, to: { type: 'STRING' }, why: { type: 'STRING' } },
        required: ['from', 'to', 'why'],
      },
    },
    tip: { type: 'STRING' },
  },
  required: ['ko', 'en', 'chips', 'corrected', 'issues', 'tip'],
  propertyOrdering: ['ko', 'en', 'chips', 'corrected', 'issues', 'tip'],
};

function buildContents(history, userText) {
  const turns = Array.isArray(history) ? history : [];
  const trimmed = turns
    .filter((t) => t && typeof t.ko === 'string' && t.ko.trim())
    .slice(-HISTORY_TURNS * 2)
    .map((t) => ({ role: t.role === 'learner' ? 'user' : 'model', text: String(t.ko).trim() }));

  // 같은 role 이 연달아 오면 한 덩어리로 합친다(Gemini 는 user/model 교대를 기대한다).
  const merged = [];
  for (const item of trimmed) {
    const last = merged[merged.length - 1];
    if (last && last.role === item.role) last.text += `\n${item.text}`;
    else merged.push({ ...item });
  }
  // 대화는 반드시 user 발화로 시작한다.
  if (!merged.length || merged[0].role !== 'user') merged.unshift({ role: 'user', text: '(수업을 시작합니다)' });

  merged.push({ role: 'user', text: String(userText || '').trim() });
  return merged.map((m) => ({ role: m.role, parts: [{ text: m.text }] }));
}

function parseReply(raw) {
  let text = String(raw || '').trim();
  if (!text) return null;
  // 모델이 코드블록으로 감싸 보내는 경우를 대비
  if (text.startsWith('```')) text = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      data = JSON.parse(text.slice(start, end + 1));
    } catch (e2) {
      return null;
    }
  }
  const ko = String(data?.ko || '').trim();
  if (!ko) return null;
  const chips = (Array.isArray(data?.chips) ? data.chips : [])
    .filter((c) => c && String(c.ko || '').trim())
    .slice(0, 3)
    .map((c) => ({ ko: String(c.ko).trim(), en: String(c.en || '').trim() }));
  const issues = (Array.isArray(data?.issues) ? data.issues : [])
    .filter((i) => i && String(i.from || '').trim() && String(i.to || '').trim())
    .slice(0, 2)
    .map((i) => ({ from: String(i.from).trim(), to: String(i.to).trim(), why: cleanEasyWhy(i.why) }));
  const soften = (v) => {
    let out = String(v || '');
    for (const [stiff, natural] of [['어떻게 도와드릴까요', '뭐 도와드릴까요'], ['무엇이 필요하십니까', '뭐 필요하세요'], ['좋은 질문입니다', '오, 좋은 질문이에요'], ['좋은 생각이에요', '오, 좋은 생각이에요'], ['그렇군요', '아, 그렇네요'], ['당신은 ', ''], ['당신의 ', '']]) {
      out = out.split(stiff).join(natural);
    }
    return out;
  };
  return {
    ko: soften(ko),
    en: String(data?.en || '').trim(),
    chips,
    corrected: String(data?.corrected || '').trim(),
    issues,
    tip: cleanEasyWhy(data?.tip),
  };
}

/* ──────────────────────────────── 호출 ──────────────────────────────── */

/**
 * Gemini 에 학습자 발화를 보내고 선생님 응답을 받는다.
 * @param {{scenarioTitle?:string, level?:string, history?:Array<{role:string,ko:string}>, userText:string}} payload
 * @returns {Promise<{ok:true, ko:string, en:string, chips:Array, corrected:string, issues:Array, tip:string, trial:object, model:string}
 *   | {ok:false, reason:string, trial:object}>}
 */
export async function askGeminiTutor({ scenarioTitle = '자유 대화', level = '중급~고급', history = [], userText = '', bypassLimit = false } = {}) {
  const cfg = await loadGeminiTutorConfig();
  const trialBefore = loadTrialState(cfg?.trialLimit);

  if (!cfg || !cfg.enabled) return { ok: false, reason: 'not_configured', trial: trialBefore };
  // 예약·배정·관리자 통화(bypassLimit)는 5회 체험 컷오프 없이 항상 Gemini 티키타카로 답한다.
  if (!bypassLimit && trialBefore.remaining <= 0) return { ok: false, reason: 'limit_reached', trial: trialBefore };
  if (!String(userText || '').trim()) return { ok: false, reason: 'empty', trial: trialBefore };

  const system = SYSTEM_PROMPT.replace('{scenario}', scenarioTitle).replace('{level}', level) + '\n\n' + kstPromptBlock();
  const url = `${cfg.endpoint}/${encodeURIComponent(cfg.model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: buildContents(history, userText),
    generationConfig: {
      temperature: 0.75,
      // 답은 1~2문장 + 교정 1~2개면 충분하다. 출력 토큰을 줄이면 생성이 그만큼 빨리 끝난다.
      maxOutputTokens: 480,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
    },
  };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : 0;
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    return { ok: false, reason: e?.name === 'AbortError' ? 'timeout' : 'network', trial: trialBefore };
  }
  clearTimeout(timer);

  if (!res.ok) {
    return { ok: false, reason: `http_${res.status}`, trial: trialBefore };
  }

  let data;
  try {
    data = await res.json();
  } catch (e) {
    return { ok: false, reason: 'bad_response', trial: trialBefore };
  }
  if (data?.error) return { ok: false, reason: `api_${data.error.status || data.error.code || 'error'}`, trial: trialBefore };

  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const raw = parts.map((p) => p?.text || '').join('').trim();
  const reply = parseReply(raw);
  if (!reply) return { ok: false, reason: 'unparsed', trial: trialBefore };

  // 통화(bypassLimit)에서는 브라우저의 5회 체험 횟수를 깎지 않는다(통화 사용량은 관리자 게이지에 따로 쌓인다).
  const trial = bypassLimit ? trialBefore : consumeTrial(cfg.trialLimit);
  return { ok: true, ...reply, trial, model: cfg.model };
}

/** 실패 이유를 화면 문구로 */
export function reasonMessage(reason) {
  switch (reason) {
    case 'limit_reached':
      return '무료 AI 테스트 5회를 모두 사용했어요. 계속 실시간 AI 대화를 쓰시려면 유료 플랜이 필요합니다.';
    case 'not_configured':
      return '지금은 내장 한국어 선생님이 대화를 이어 갑니다.';
    case 'timeout':
    case 'network':
      return 'AI 연결이 잠시 느려서 내장 선생님이 답했어요.';
    case 'http_402':
    case 'http_429':
      return 'AI 체험 사용량이 잠시 막혀서 내장 선생님이 답했어요.';
    default:
      return 'AI 연결이 잠시 안 되어 내장 선생님이 답했어요.';
  }
}
