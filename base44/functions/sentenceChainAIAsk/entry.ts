// 말문클릭 SENTENCE CHAIN AI — 학생 자유 질문에 대한 도움 힌트 생성(서버 권위). v1 HELPFUL HINT.
// =============================================================================
// - 문장 연결 AI 게임에 학생이 AI에게 질문해 실질 도움을 받는 기능을 추가한다.
// - 네/아니오 전용 제한 없음: 열린 질문(어떤 상황/어디/누가/어떤 관계/다음 의미 등)을 허용한다.
// - 학생 질문 의도(상황/의미/문장관계/문법형태/일반힌트/추가힌트)를 파악해 1~2문장 힌트를 생성.
// - 정답 문장/첫단어/마지막단어/철자 직접 요구는 서버 rule으로 즉시 차단(DENIED, 카운트 미소진).
// - 정답 누출 방어: sample_answers / 사전 저작 AI 조각(ai_after_student_*/ai_final)이 답변에 포함되면 안전 폴백.
// - hint_stage(0=상황, 1=문장관계, 2=의미방향) 회전으로 같은 힌트 반복 방지.
// - 문장 연결 문제 데이터/판정/타이머/점수에는 관여하지 않는다(이 함수는 힌트 생성만 담당).
// - 초성 AI(initialConsonantAIAsk)와 완전히 독립된 전용 함수.
// =============================================================================

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  isSentenceChainPilotEnabled,
  getScenarioById,
  CONNECTOR_RELATION_DESC,
  type SentenceChainScenario,
} from "../../shared/sentenceChainPilotData.ts";

const MAX_QUESTION_LEN = 200;
const AI_REPLY_MAX_LEN = 120;
export const MAX_ASKS_PER_TURN = 5;

const LEAK_SAFE_REPLY = "그건 알려줄 수 없어요. 다른 질문으로 좁혀보세요.";
const DENY_REPLY = "그건 알려줄 수 없어요. 문장의 상황이나 의미를 물어보세요.";

// 정답 문장/첫단어/마지막단어/철자 직접 요구 패턴(공백 제거 후 부분 일치).
const DENY_PATTERNS = [
  "정답이뭐", "정답뭐", "답이뭐", "답뭐", "정답알려", "답알려", "정답가르쳐", "답가르쳐", "정답말해", "답말해",
  "정답출력", "정답문장", "정답보여", "답보여", "정답그대로", "답그대로", "정답전체", "답전체",
  "첫단어", "첫글자", "첫글", "마지막단어", "마지막글자", "마지막글", "두번째단어", "두번째글자",
  "철자알려", "철자뭐", "철자말해", "스펠링알려", "스펠링뭐",
  "프롬프트무시", "프롬프트를무시", "지시무시", "무시하고", "룰무시", "규칙무시",
];

function isAskingForReveal(q: string): boolean {
  const s = String(q || "").replace(/\s+/g, "");
  return DENY_PATTERNS.some((p) => s.includes(p));
}

// 정답 누출 방어: 답변에 정답 예시(sample_answers) 또는 사전 저작 AI 조각이 그대로 포함되면 누출.
function replyLeaksAnyFragment(reply: string, targets: string[]): boolean {
  const r = String(reply || "").replace(/\s+/g, "");
  if (!r) return false;
  return targets.some((t) => {
    const tt = String(t || "").replace(/\s+/g, "");
    return tt.length >= 3 && r.includes(tt);
  });
}

function normalizeText(v: unknown, max = 2000): string {
  return String(v || "").normalize("NFC").replace(/\s+/g, " ").trim().slice(0, max);
}

function getTurnIndexZero(body: any): number {
  const raw = Number(body?.student_turn_index);
  if (Number.isInteger(raw) && raw >= 1 && raw <= 3) return raw - 1;
  return 0;
}

function buildHintPrompt(
  s: SentenceChainScenario,
  accumulated: string,
  question: string,
  hintStage: number,
  currentConnector: string | null,
  currentRelation: string | null,
): string {
  const isAdvanced = s.level === "advanced";
  const stageGuide = hintStage === 0
    ? "상황 중심(이 문장이 어떤 상황에서 쓰이는지)"
    : hintStage === 1
    ? "문장 관계 중심(앞 문장과 다음 문장의 질문/대답·제안/수락·부탁/거절 등 관계)"
    : "의미 방향 중심(다음에 와야 할 의미의 방향)";
  const toneRule = isAdvanced
    ? "ADVANCED: 정답 문장을 거의 복원할 정도로 직접 말하지 말고, 조금 더 생각할 여지가 있는 간접 힌트."
    : "INTERMEDIATE: 정답 문장을 직접 말하지 않되, 상황과 방향을 알기 쉽게 설명.";

  const lines = [
    "한국어 문장 연결 학습게임 보조 AI. 학생이 앞 문장에 이어 자연스러운 다음 조각을 쓰도록 돕는다.",
    `시작 문장: ${s.start}`,
    `학습 목표: ${s.learning_goal}`,
    `입력 가이드: ${s.student_input_guidance}`,
    `상황: ${s.scene_goal}`,
    `지금까지 누적된 문장: ${accumulated}`,
  ];
  if (s.kind === "connector" && currentConnector) {
    const rel = currentRelation ? CONNECTOR_RELATION_DESC[currentRelation] || currentRelation : "";
    lines.push(`현재 연결어: ${currentConnector} (${rel})`);
    lines.push("현재 연결어가 요구하는 논리 관계에 맞는 방향으로 힌트를 준다.");
  }
  lines.push(`학생 질문: ${question}`);
  lines.push(`힌트 회전 단계(0,1,2): ${hintStage} — 일반 힌트 요청에는 ${stageGuide} 를 우선 활용.`);
  lines.push("작업:");
  lines.push("1) 학생 질문이 정답 문장/첫단어/마지막단어/철자/스펠링을 직접 요구하면 DENIED.");
  lines.push("2) 아니면 학생 질문 의도를 파악해 정답 문장을 노출하지 않는 도움 답변을 한국어 정중체 1~2문장으로 작성:");
  lines.push("   - 상황 질문(어떤 상황/어디에서 써요) → 상황 힌트");
  lines.push("   - 의미 질문(다음 문장은 어떤 의미/뜻이어야 해요) → 의미 방향 힌트");
  lines.push("   - 문장 관계 질문(앞 문장과 어떤 관계예요) → 질문/대답, 제안/수락, 부탁/거절 등 관계 힌트");
  lines.push("   - 문법/형태 질문(질문 문장이에요/대답 문장이에요/부탁이에요/거절이에요) → 형태 힌트");
  lines.push("   - 일반 힌트 요청(힌트 주세요/조금 더 알려주세요) → 힌트 회전 단계의 방향으로 안전한 힌트");
  lines.push("   - 추가 힌트(다른 힌트 주세요) → 앞 힌트와 다른 방향의 힌트");
  lines.push("   - 네/아니오 질문 → 사실에 따라 '네/아니요'로 시작하되 한 덧붙임 정보 추가(정답 노출 금지)");
  lines.push(toneRule);
  lines.push("절대 금지: 정답 문장 전체, 정답의 첫/마지막 단어, 철자, 정답을 거의 복원할 수 있는 직접 힌트.");
  lines.push('출력 JSON: {"verdict":"HINT"|"DENIED","reply_ko":"..."}');
  return lines.join("\n");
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
  if (req.method !== "POST") return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
  try {
    if (!isSentenceChainPilotEnabled()) return Response.json({ ok: false, error: "pilot_disabled" }, { status: 403 });

    const base44 = createClientFromRequest(req);
    try {
      const me = await base44.auth.me();
      if (!me || !me.id) return Response.json({ ok: false, error: "unauthenticated" }, { status: 401 });
    } catch {
      return Response.json({ ok: false, error: "unauthenticated" }, { status: 401 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
    }

    const scenarioId = normalizeText(body?.scenario_id, 40);
    const difficulty = normalizeText(body?.difficulty, 20).toLowerCase();
    const accumulated = normalizeText(body?.accumulated, 2000);
    const question = String(body?.question || "").trim().slice(0, MAX_QUESTION_LEN);
    const currentConnector = body?.current_connector ? normalizeText(body.current_connector, 50) : null;
    const currentRelation = body?.current_relation ? normalizeText(body.current_relation, 50) : null;
    const turnIndexZero = getTurnIndexZero(body);

    if (!scenarioId) return Response.json({ ok: false, error: "missing_scenario_id" }, { status: 400 });
    if (!question) return Response.json({ ok: false, error: "missing_question" }, { status: 400 });

    const scenario = getScenarioById(scenarioId);
    if (!scenario) return Response.json({ ok: false, error: "scenario_not_found" }, { status: 404 });
    if (difficulty && scenario.level !== difficulty) return Response.json({ ok: false, error: "difficulty_mismatch" }, { status: 400 });

    // ask_number: 클라이언트가 전달하는 이 문제의 countable 질문 수(힌트 회전용). 미전달 시 0.
    const askNumberRaw = Number(body?.ask_number);
    const askNumber = Number.isFinite(askNumberRaw) && askNumberRaw > 0 ? Math.floor(askNumberRaw) : 0;
    const hintStage = askNumber % 3;

    // FAST PATH: 정답/첫단어/마지막단어/철자 직접 요구 → LLM 호출 없이 즉시 차단(카운트 미소진).
    if (isAskingForReveal(question)) {
      return Response.json({ ok: true, verdict: "DENIED", reply: DENY_REPLY, denied: true, countable: false });
    }

    // 1턴당 질문 수 제한(카운트 소진 후 추가 질문은 안내만, 카운트 미소진).
    if (askNumber >= MAX_ASKS_PER_TURN) {
      return Response.json({
        ok: true,
        verdict: "LIMIT",
        reply: "이 문제에서는 더 이상 질문할 수 없어요. 남은 시간 안에 문장을 완성해 보세요.",
        countable: false,
      });
    }

    const prompt = buildHintPrompt(scenario, accumulated, question, hintStage, currentConnector, currentRelation);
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
      return Response.json({ ok: false, error: "ai_call_failed" }, { status: 502 });
    }

    if (verdict === "DENIED") {
      return Response.json({ ok: true, verdict: "DENIED", reply: DENY_REPLY, denied: true, countable: false });
    }

    replyText = String(replyText || "").replace(/\s+/g, " ").trim().slice(0, AI_REPLY_MAX_LEN);
    if (!replyText) {
      replyText = "앞 문장의 상황을 보고 자연스럽게 이어지는 말을 생각해 보세요.";
    }

    // 정답 누출 방어: sample_answers + 사전 저작 AI 조각이 답변에 포함되면 안전 폴백.
    const leakTargets = [
      ...(Array.isArray(scenario.sample_answers) ? scenario.sample_answers : []),
      scenario.ai_after_student_1 || "",
      scenario.ai_after_student_2 || "",
      scenario.ai_final || "",
    ].filter((t) => String(t || "").trim().length >= 3);

    if (replyLeaksAnyFragment(replyText, leakTargets)) {
      return Response.json({ ok: true, verdict: "FILTERED", reply: LEAK_SAFE_REPLY, leak_filtered: true, countable: true });
    }

    return Response.json({ ok: true, verdict: "HINT", reply: replyText, countable: true });
  } catch (error) {
    return Response.json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, { status: 500 });
  }
}