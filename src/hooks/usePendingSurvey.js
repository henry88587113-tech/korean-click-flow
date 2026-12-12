import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

/**
 * 설문 상태 조회 실패(survey_check_error) 기록 — 게임 진입 차단 없이 최소 코드만 남긴다.
 * 개인정보·설문 답변 내용은 기록하지 않는다.
 */
function trackSurveyCheckError(code) {
  try {
    base44.analytics.track({
      eventName: "survey_check_error",
      properties: { error_code: String(code || "unknown").slice(0, 64) },
    });
  } catch {
    // 추적 실패가 게임 진입을 방해하지 않는다
  }
}

/**
 * 게임 시작 전 필수 설문 미참여 여부 확인.
 * 미참여 필수 설문이 있으면 { survey, pending:true } 반환.
 *
 * fail-open 정책: getSurveyState가 500/timeout/네트워크 오류/예외로 실패하면
 * 설문 오류 때문에 게임을 차단하지 않고 해당 세션은 임시 진입을 허용한다(fail-open).
 */
export function usePendingSurvey() {
  const [state, setState] = useState({ loading: true, pending: false, survey: null });

  useEffect(() => {
    let alive = true;
    const failOpen = () => {
      if (alive) setState({ loading: false, pending: false, survey: null });
    };
    (async () => {
      try {
        const res = await base44.functions.invoke("getSurveyState", { check_pending_required: true });
        const d = res.data;
        if (!alive) return;
        if (d && d.ok === true && d.pending && d.survey) {
          setState({ loading: false, pending: true, survey: d.survey });
        } else {
          // ok=false(서버 내부 오류 포함)도 게임 차단 없이 진입 허용 + 오류 코드 기록
          if (!d || d.ok !== true) trackSurveyCheckError(d?.error || "survey_state_error");
          failOpen();
        }
      } catch (e) {
        trackSurveyCheckError("network_or_server_error");
        failOpen();
      }
    })();
    return () => { alive = false; };
  }, []);

  return state;
}