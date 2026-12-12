import { base44 } from "@/api/base44Client";
import { getVisitorKey } from "@/lib/examShare";
import { markPendingTrialSignup } from "@/lib/examTrial";

// 비회원 무료 체험 서비스 — 실제 문제지 + 실제 문항(정답 CSV) 1회 응시.
// 문제지 서명 URL 발급·채점·정답 판정·통계 집계는 모두 서버 함수(examTrial / manageExamTrial)에서만
// 수행하고, 화면은 문항 수·시간·결과(정답 수·점수)만 받는다. 정답 번호는 내려오지 않는다.

function failure(e, fallback) {
  const body = e?.response?.data ?? e?.data ?? null;
  return {
    ok: false,
    code: body?.code || "error",
    error: body?.error || fallback || "요청을 처리하지 못했습니다.",
    errors: Array.isArray(body?.errors) ? body.errors : [],
    status: e?.response?.status || 0,
  };
}

async function invoke(name, payload, fallback) {
  try {
    const res = await base44.functions.invoke(name, payload);
    return res.data;
  } catch (e) {
    return failure(e, fallback);
  }
}

export function getExamTrialStatus(examId) {
  return invoke("examTrial", { action: "status", exam_id: examId }, "체험 정보를 불러오지 못했습니다.");
}

export function startExamTrial(examId) {
  return invoke(
    "examTrial",
    { action: "start", exam_id: examId, visitor_key: getVisitorKey() },
    "체험을 시작하지 못했습니다."
  );
}

export function getExamTrialPaper(sessionId) {
  return invoke(
    "examTrial",
    { action: "paper", session_id: sessionId, visitor_key: getVisitorKey() },
    "문제지를 다시 불러오지 못했습니다."
  );
}

export function submitExamTrial({ sessionId, selections }) {
  return invoke(
    "examTrial",
    {
      action: "submit",
      session_id: sessionId,
      selections,
      visitor_key: getVisitorKey(),
    },
    "채점하지 못했습니다."
  );
}

// 체험 후 로그인·가입으로 이어졌음을 서버에 표시한다(개인정보 없이 1회만 집계).
export function markExamTrialSignup(examId) {
  return invoke(
    "examTrial",
    {
      action: "mark_signup",
      exam_id: examId,
      visitor_key: getVisitorKey(),
    },
    "전환 기록에 실패했습니다."
  );
}

/** 회원가입/로그인 화면으로 넘어가기 직전에 남기는 표시(가입 후 전환 집계용) */
export function rememberTrialSignup(examId) {
  markPendingTrialSignup({ examId, visitorKey: getVisitorKey() });
}

export function getExamTrialSetAdmin(examId) {
  return invoke("manageExamTrial", { action: "get", exam_id: examId }, "체험 설정을 불러오지 못했습니다.");
}

export function saveExamTrialSet({ examId, active, introText }) {
  return invoke(
    "manageExamTrial",
    {
      action: "save",
      exam_id: examId,
      active,
      intro_text: introText,
    },
    "체험 설정을 저장하지 못했습니다."
  );
}

export function getExamTrialStats() {
  return invoke("manageExamTrial", { action: "stats" }, "체험 통계를 불러오지 못했습니다.");
}