import { base44 } from "@/api/base44Client";

async function invoke(name, payload) {
  const res = await base44.functions.invoke(name, payload);
  const data = res?.data ?? res;
  if (!data || data.ok === false) {
    throw new Error(data?.error || "요청 실패");
  }
  return data;
}

export async function submitReview({ review_scope, game_type, rating, title, content }) {
  return invoke("submitReview", { review_scope, game_type, rating, title, content });
}

export async function manageReview({ action, review_id, moderation_note }) {
  return invoke("manageReview", { action, review_id, moderation_note });
}

export async function submitReviewReport({ review_id, reason_type, description }) {
  return invoke("submitReviewReport", { review_id, reason_type, description });
}

export async function manageReviewReport({ report_id, action, admin_note }) {
  return invoke("manageReviewReport", { report_id, action, admin_note });
}

export async function fetchPublicReviews({ scope, game_type, rating, sort, search, page, limit } = {}) {
  return invoke("getPublicReviews", { review_scope: scope, game_type, rating, sort, search, page, limit });
}

export async function fetchReviewSummary() {
  return invoke("getReviewSummary", {});
}