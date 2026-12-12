import { useEffect, useRef, useState } from "react";
import { fetchPracticeTypingQuestions } from "@/services/questionMaterialService";

function generateIssuanceId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// 매 렌더링마다 새로운 빈 배열 참조가 생성되어 useEffect가 반복 실행되는 것을 방지합니다.
const EMPTY_FALLBACK_QUESTIONS = Object.freeze([]);

/**
 * 말문클릭 타이핑 계열 공식 출제 규칙에 따른 문제 조회 훅.
 *
 * 우선순위:
 * 1. active CSV 교재 10개 이상 → CSV 문제만 사용 (중복 제거 후 무작위 10문제)
 * 2. active CSV 1~9개 → 하드코딩 fallback 금지, 게임 차단 (insufficient)
 * 3. active CSV 0개 → 일반 타이핑만 하드코딩 fallback 허용 / 동사 타이핑은 부족 안내
 * 4. Backend 논리 오류(ok:false) → 오류 표시, fallback 금지 (운영 오류를 교재 없음으로 오인 금지)
 * 5. 통신 오류(throw) → 개발 환경(import.meta.env.DEV)에서 일반 타이핑만 개발용 fallback 허용.
 *    운영 환경 또는 동사 타이�ing은 fallback 금지, error 상태로 처리.
 *    (정상 응답 + CSV 0개와 통신 오류를 반드시 구분: CSV 0개는 일반 타이핑 fallback 가능,
 *     통신 오류는 개발 환경에서만 일반 타이핑 fallback 가능)
 */
export function usePracticeTypingQuestions({
  gameType,
  language = "korean",
  difficulty,
  count = 10,
  fallbackQuestions = EMPTY_FALLBACK_QUESTIONS,
}) {
  const [state, setState] = useState({
    status: "loading",
    questions: [],
    availableCount: 0,
    source: "loading",
    error: null,
  });

  // issuance_id: 게임 시작(mount+deps) 단위로 1회 생성, 동일 mount 내 재실행(StrictMode/재시도)에는 재사용.
  // 한국어 sentence_order 서버 무중복 cycle의 멱등성 키로 사용. deps 변경 시 새 id.
  const issuanceRef = useRef(null);
  const issuanceSig = `${gameType}|${language}|${difficulty}|${count}`;
  if (!issuanceRef.current || issuanceRef.current.sig !== issuanceSig) {
    issuanceRef.current = { sig: issuanceSig, id: generateIssuanceId("iss") };
  }
  const issuanceId = issuanceRef.current.id;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setState((previous) => ({ ...previous, status: "loading", error: null }));
      try {
        const result = await fetchPracticeTypingQuestions({ gameType, language, difficulty, count, issuanceId });
        if (cancelled) return;

        // Backend 응답 성공 (ok: true)
        if (result?.ok) {
          // 이미지 단어 찾기(image_word_typing): 백엔드·활성화 정책이 1문항 이상 허용.
          // count=10 강제 없이 available>=1 && questions.length>=1 이면 ready로 처리한다.
          if (gameType === "image_word_typing") {
            const iwtQuestions = Array.isArray(result.questions) ? result.questions : [];
            if (iwtQuestions.length >= 1) {
              setState({
                status: "ready",
                questions: iwtQuestions,
                availableCount: Number(result.availableCount || iwtQuestions.length),
                source: "question-bank",
                error: null,
              });
              return;
            }
            setState({
              status: "insufficient",
              questions: [],
              availableCount: Number(result.availableCount || 0),
              source: "none",
              error: result.error || "no_active_questions",
            });
            return;
          }

          // 1. CSV 10개 이상: CSV 문제만 사용, 하드코딩 문제와 섞지 않음
          if (Array.isArray(result.questions) && result.questions.length === count) {
            setState({
              status: "ready",
              questions: result.questions,
              availableCount: Number(result.availableCount || result.questions.length),
              source: "question-bank",
              error: null,
            });
            return;
          }

          const available = Number(result.availableCount || 0);

          // 초급 타이핑 통합 풀(merged)은 일반+동사 통합 출제.
          // 통합 활성 문제가 10개 미만(0~9)이면 하드코딩 fallback 없이 게임 시작을 차단한다.
          if (result.merged && available < count) {
            setState({
              status: "insufficient",
              questions: [],
              availableCount: available,
              source: "none",
              error: result.error || "not_enough_active_questions",
            });
            return;
          }

          // 2. CSV 1~9개: 하드코딩 fallback 금지, 게임 시작 차단
          if (available > 0 && available < count) {
            setState({
              status: "insufficient",
              questions: [],
              availableCount: available,
              source: "none",
              error: result.error || "not_enough_active_questions",
            });
            return;
          }

          // 3. CSV 0개: 일반 타이핑만 하드코딩 fallback 허용 (개발용)
          //    동사 타이핑은 fallback이 없으므로 부족 안내
          const fallback = Array.isArray(fallbackQuestions) ? fallbackQuestions.slice(0, count) : [];
          if (gameType === "typing" && fallback.length === count) {
            setState({
              status: "ready",
              questions: fallback,
              availableCount: 0,
              source: "fallback",
              error: null,
            });
            return;
          }

          setState({
            status: "insufficient",
            questions: [],
            availableCount: 0,
            source: "none",
            error: result.error || "no_active_questions",
          });
          return;
        }

        // 4. ok: false → Backend 논리 오류. 하드코딩 fallback 금지, 오류 표시.
        //    운영 오류를 교재 없음(insufficient)으로 오인하지 않습니다.
        setState({
          status: "error",
          questions: [],
          availableCount: 0,
          source: "none",
          error: result?.error || "backend_error",
        });
      } catch (error) {
        if (cancelled) return;
        // 5. 통신 오류 (Backend 미배포 또는 네트워크 오류).
        //    개발 환경(import.meta.env.DEV === true)이고 일반 타이핑인 경우에만
        //    하드코딩 fallback을 허용합니다.
        //    Backend가 아직 배포되지 않은 로컬 개발 환경에서만 사용하는 임시 fallback이며
        //    운영 환경에서는 사용하지 않는다.
        const isDev = /** @type {any} */ (import.meta).env?.DEV === true;
        const fallback = Array.isArray(fallbackQuestions) ? fallbackQuestions.slice(0, count) : [];
        if (isDev && gameType === "typing" && fallback.length === count) {
          setState({
            status: "ready",
            questions: fallback,
            availableCount: 0,
            source: "fallback",
            error: error instanceof Error ? error.message : "load_failed",
          });
          return;
        }
        setState({
          status: "error",
          questions: [],
          availableCount: 0,
          source: "none",
          error: "교재를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
        });
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [gameType, language, difficulty, count, fallbackQuestions]);

  return state;
}