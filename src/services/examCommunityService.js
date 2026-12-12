import { base44 } from "@/api/base44Client";
import { getVisitorKey } from "@/lib/examShare";

// 시험 후기·공유 서비스 — 쓰기/자격 판정은 모두 서버 함수에서 수행하고,
// 화면은 결과만 받아 그린다(정답·개인정보는 내려오지 않는다).
async function invoke(name, payload) {
  const res = await base44.functions.invoke(name, payload);
  return res.data;
}

export function getExamReviewData(examId) {
  return invoke("getExamReviews", { exam_id: examId });
}

export async function getExamReviewSummaries(examIds = []) {
  const ids = (examIds || []).filter((id) => typeof id === "string" && id);
  if (!ids.length) return {};
  const data = await invoke("getExamReviews", { exam_ids: ids });
  return data?.summaries || {};
}

export function submitExamReview({ examId, rating, content }) {
  return invoke("submitExamReview", { exam_id: examId, rating, content });
}

export function reportExamReview({ reviewId, reasonType, description }) {
  return invoke("reportExamReview", {
    exam_review_id: reviewId,
    reason_type: reasonType,
    description: description || "",
  });
}

export function manageExamReview(payload) {
  return invoke("manageExamReview", payload);
}

export function trackExamShare({ examId, eventType, channel = "direct" }) {
  return invoke("trackExamShare", {
    exam_id: examId,
    event_type: eventType,
    channel,
    visitor_key: getVisitorKey(),
  });
}

export function getExamShareConfig() {
  return invoke("getExamShareConfig", {});
}