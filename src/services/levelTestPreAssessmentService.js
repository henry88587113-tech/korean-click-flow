import { base44 } from "@/api/base44Client";
import { preAssessmentFromProfile } from "@/lib/levelTestPreAssessment";

// 레벨테스트 사전 학습 경험 확인 저장/조회.
// 저장 위치는 기존 UserProfile(사용자 정보)이며, 쓰기는 서버 함수(saveLevelTestPreAssessment)만 수행한다.
// 최초 응답은 서버가 최초 1회만 기록하고 이후 '답변 수정'은 최근 응답만 갱신한다.

export async function loadMyPreAssessment(user) {
  const userId = user?.id;
  if (!userId) return preAssessmentFromProfile(null);
  const rows = await base44.entities.UserProfile.list("-created_date", 100);
  const mine =
    (Array.isArray(rows) ? rows : []).find(
      (r) =>
        String(r.created_by_id || "") === String(userId) ||
        String(r.owner_user_id || "") === String(userId) ||
        String(r.user_id || "") === String(userId)
    ) || null;
  return preAssessmentFromProfile(mine);
}

export async function savePreAssessment(answers) {
  const res = await base44.functions.invoke("saveLevelTestPreAssessment", { answers });
  const data = res?.data ?? res;
  if (!data || data.ok === false) {
    throw new Error(data?.error || "save_failed");
  }
  return preAssessmentFromProfile(data.profile);
}