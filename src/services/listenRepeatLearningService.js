import { base44 } from "@/api/base44Client";

// 듣고 따라 말하기 학습이력 service layer. 신규 Backend Function 전용 경로.

function unwrap(resp) {
  if (resp && typeof resp === "object" && "data" in resp) return resp.data;
  return resp;
}

/** 학습 세션 checkpoint 저장(생성/갱신 멱등). 게스트는 {ok:false,error:"unauthorized"}. */
export async function saveListenRepeatSession(payload) {
  const resp = await base44.functions.invoke("saveListenRepeatSession", payload);
  return unwrap(resp);
}

/**
 * 공식 듣기 콘텐츠 조회(서버 권위).
 * - 연결 교재(Textbook)가 있으면 접근권한(public/member/premium)을 서버에서 재판정한다.
 * - 학생은 ListenRepeatStep을 직접 읽지 않고 이 경로로만 문장을 받는다(OCR 없음).
 * - book_id만 보내면 전체 활성 PAGE, pages는 특정 PAGE 목록, step_id는 단일 PAGE.
 */
export async function fetchListenRepeatOfficialContent({ bookId = "", stepId = "", pages = "" } = {}) {
  const payload = {
    book_id: bookId || "",
    step_id: stepId || "",
    pages: pages || "",
  };

  // 서버 함수 재배포 직후/일시적 5xx에서 공식 학습 전체가 막히지 않도록 1회만 안전 재시도.
  // 권한 거절(ok:true, allowed:false)·잘못된 요청 등 정상 응답은 재시도하지 않는다.
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const resp = await base44.functions.invoke("getListenRepeatOfficialContent", payload);
      const result = unwrap(resp);
      if (result && result.ok === false && result.error === "internal_error" && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
      return result;
    } catch (error) {
      lastError = error;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        continue;
      }
    }
  }
  throw lastError || new Error("official_content_load_failed");
}

/** 나의 듣기 학습 통계(요약+교재 진도+최근 이력). */
export async function fetchMyListenRepeatStats() {
  const resp = await base44.functions.invoke("getMyListenRepeatStats", {});
  return unwrap(resp);
}

/** 관리자 듣기 학습 분석(전체 현황/회원 목록, 또는 회원 상세). */
export async function fetchAdminListenRepeatAnalytics({ period = "all", memberId = "" } = {}) {
  const resp = await base44.functions.invoke("getAdminListenRepeatAnalytics", {
    period,
    member_id: memberId,
  });
  return unwrap(resp);
}