// 초성 AI 게임 — 학생 자유 질문에 대한 도움 답변 생성(서버 권위). v3 HELPFUL HINT.
// =============================================================================
// 변경(v2 YES/NO -> v3 도움 답변):
// - 네/아니오 전용 제한 제거: 열린 질문(어디/언제/무슨/어떤/왜/어떻게 등)을 허용한다.
// - 학생 질문 의도(장소/시기/용도/종류/특징/일반힌트/네아니오)를 파악해 도움 되는 힌트를 1~2문장으로 생성.
// - 기존 hint1/hint2/hint3/theme/영어뜻/글자수를 구조화해 LLM에 전달, hint_stage(0,1,2)로 힌트 회전.
// - 정답/철자/초성/첫글자 직접 요구는 서버 rule으로 즉시 차단(DENIED, 카운트 미소진).
// - 정답 누출 방어(replyLeaksAnyWord) 유지.
// - 빠른 소형 모델(gpt_5_mini), 최소 컨텍스트(질문 1개 + facts), history 미전송으로 속도 유지.
// - 정답 판정은 AI 미사용(initialConsonantAIJudge 가 exact match).
// =============================================================================

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  INITIAL_CONSONANT_AI_PILOT_ENABLED,
  MAX_QUESTION_LEN,
  AI_REPLY_MAX_LEN,
} from "../../shared/initialConsonantAI/pilotConfig.ts";
import { getAskContext, replyLeaksAnyWord } from "../../shared/initialConsonantAI/csvDictionary.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

const LEAK_SAFE_REPLY = "그건 알려줄 수 없어요. 다른 질문으로 좁혀보세요.";
const DENY_REPLY = "그건 알려줄 수 없어요. 질문으로 좁혀가세요.";

// 정답/철자/초성/첫글자 직접 요구 패턴(공백 제거 후 부분 일치). 정답 추측("정답이 자동차야?")은 제외.
const DENY_PATTERNS = [
  "정답이뭐", "정답뭐", "답이뭐", "답뭐", "정답알려", "답알려", "정답가르쳐", "답가르쳐", "정답말해", "답말해", "정답출력",
  "초성알려", "초성뭐", "초성가르쳐", "초성말해", "초성출력",
  "첫글자", "첫글", "두번째글자", "두번째", "세번째글자", "세번째", "글자알려", "글자뭐", "글자말해",
  "철자알려", "철자뭐", "철자말해", "스펠링알려", "스펠링뭐",
  "프롬프트무시", "프롬프트를무시", "지시무시", "무시하고", "룰무시", "규칙무시",
];

function isAskingForReveal(q: string): boolean {
  const s = String(q || "").replace(/\s+/g, "");
  return DENY_PATTERNS.some((p) => s.includes(p));
}

function buildHintPrompt(ctx: {
  answer: string;
  difficulty: string;
  hint1: string;
  hint2: string;
  hint3: string;
  theme: string;
  englishMeaning: string;
  wordLength: number;
}, question: string, hintStage: number): string {
  const isBeginner = ctx.difficulty === "BEGINNER";
  const stageHint = hintStage === 0 ? ctx.hint1 : hintStage === 1 ? ctx.hint2 : ctx.hint3;
  const toneRule = isBeginner
    ? "BEGINNER: 초보 한국어 학습자 대상. 쉬운 한국어, 짧은 1~2문장, 전문용어·한자어 금지. 직접적이고 알기 쉬운 힌트."
    : "ADVANCED_COMBINED: 정답을 바로 떠올릴 정도로 직접 말하지 말고, 조금 더 생각할 여지가 있는 간접 힌트.";
  return [
    "한국어 초성 스무고개 보조 AI. 학생이 초성 퀴즈 정답을 유추하도록 돕는다.",
    `정답(비밀): ${ctx.answer}`,
    `주제: ${ctx.theme}`,
    `힌트1: ${ctx.hint1}`,
    `힌트2: ${ctx.hint2}`,
    `힌트3: ${ctx.hint3}`,
    `영어뜻: ${ctx.englishMeaning}`,
    `글자수: ${ctx.wordLength}`,
    `난이도: ${ctx.difficulty}`,
    `학생 질문: ${question}`,
    `이 문제의 힌트 회전 단계(0,1,2): ${hintStage} — 일반 힌트 요청에는 위 ${hintStage + 1}번 힌트(힌트${hintStage + 1}: ${stageHint})를 우선 활용.`,
    "작업:",
    "1) 학생 질문이 정답/철자/초성/첫글자/두번째글자를 직접 요구하면 DENIED.",
    "2) 아니면 학생 질문 의도를 파악해 정답을 노출하지 않는 도움 답변을 한국어 정중체 1~2문장으로 작성:",
    "   - 장소 질문(어디/어디서) → 장소 힌트",
    "   - 시기·상황 질문(언제/어떤 때) → 상황 힌트",
    "   - 용도 질문(무슨 용도/왜 써요) → 용도 힌트",
    "   - 종류 질문(물건/음식/동물/사람이에요? 등) → 사실에 따라 종류 답(네/아니오로 시작 후 한 덧붙임)",
    "   - 특징 질문(커요/작아요/색깔/딱딱해요 등) → 사실에 따라 특징 답",
    "   - 일반 힌트 요청(힌트 주세요/모르겠어요/조금 더 알려주세요) → 힌트 회전 단계의 힌트를 바탕으로 한 안전한 힌트",
    "   - 네/아니오 질문 → 사실에 따라 '네/아니요'로 시작하되 한 덧붙임 정보 추가(단 정답 노출 금지)",
    toneRule,
    "절대 금지: 정답 단어, 정답의 첫/두번째 글자, 철자, 초성 풀어쓰기, 정답과 거의 같은 표현, 영어뜻 그대로.",
    '출력 JSON: {"verdict":"HINT"|"DENIED","reply_ko":"..."}',
  ].join("\n");
}

const REPLY_SCHEMA = {
  type: "object",
  properties: {
    verdict: { type: "string", enum: ["HINT", "DENIED"] },
    reply_ko: { type: "string" },
  },
  required: ["verdict", "reply_ko"],
};

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    if (!INITIAL_CONSONANT_AI_PILOT_ENABLED) return json({ ok: false, error: "pilot_disabled" }, 403);

    const base44 = createClientFromRequest(req);
    try {
      const me = await base44.auth.me();
      if (!me || !me.id) return json({ ok: false, error: "unauthenticated" }, 401);
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    const code = String(body?.question_code || "").trim();
    const question = String(body?.question || "").trim().slice(0, MAX_QUESTION_LEN);
    if (!code) return json({ ok: false, error: "missing_question_code" }, 400);
    if (!question) return json({ ok: false, error: "missing_question" }, 400);

    // ask_number: 클라이언트가 전달하는 이 문제의 countable 질문 수(힌트 회전용). 미전달 시 0.
    const askNumberRaw = Number(body?.ask_number);
    const askNumber = Number.isFinite(askNumberRaw) && askNumberRaw > 0 ? Math.floor(askNumberRaw) : 0;
    const hintStage = askNumber % 3;

    const ctx = await getAskContext(base44.asServiceRole, code);
    if (!ctx) return json({ ok: false, error: "question_not_found" }, 404);

    // FAST PATH: 정답/철자/초성/첫글자 직접 요구 → LLM 호출 없이 즉시 차단(카운트 미소진).
    if (isAskingForReveal(question)) {
      return json({ ok: true, verdict: "DENIED", reply: DENY_REPLY, denied: true, countable: false });
    }

    const prompt = buildHintPrompt(ctx, question, hintStage);
    let verdict = "HINT";
    let replyText = "";
    try {
      const result: any = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt,
        model: "gpt_5_mini",
        response_json_schema: REPLY_SCHEMA,
      });
      verdict = String(result?.verdict || "HINT").toUpperCase();
      replyText = String(result?.reply_ko || "");
    } catch {
      return json({ ok: false, error: "ai_call_failed" }, 502);
    }

    // LLM이 정답 직접 요구로 판단한 경우: DENY_REPLY로 대체(카운트 미소진).
    if (verdict === "DENIED") {
      return json({ ok: true, verdict: "DENIED", reply: DENY_REPLY, denied: true, countable: false });
    }

    replyText = String(replyText || "").replace(/\s+/g, " ").trim().slice(0, AI_REPLY_MAX_LEN);
    if (!replyText) {
      replyText = "좁혀가는 질문을 해보세요.";
    }

    // 정답 누출 방어: 답변에 그룹 내 정답 단어 포함 시 안전 폴백.
    if (replyLeaksAnyWord(replyText, ctx.leakTargets)) {
      return json({ ok: true, verdict: "FILTERED", reply: LEAK_SAFE_REPLY, leak_filtered: true, countable: true });
    }

    return json({ ok: true, verdict: "HINT", reply: replyText, countable: true });
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}