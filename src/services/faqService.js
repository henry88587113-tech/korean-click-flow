import { base44 } from "@/api/base44Client";
const unwrap = (r) => r?.data ?? r;

export function searchFaqKnowledge(payload) {
  return unwrap(base44.functions.invoke("manageFaqKnowledge", { action: "search", ...payload }));
}
export function listFaqKnowledge() {
  return unwrap(base44.functions.invoke("manageFaqKnowledge", { action: "list" }));
}
export function createFaqKnowledge(payload) {
  return unwrap(base44.functions.invoke("manageFaqKnowledge", { action: "create", ...payload }));
}
export function updateFaqKnowledge(id, payload) {
  return unwrap(base44.functions.invoke("manageFaqKnowledge", { action: "update", id, ...payload }));
}
export function archiveFaqKnowledge(id) {
  return unwrap(base44.functions.invoke("manageFaqKnowledge", { action: "archive", id }));
}
export function promoteInquiryToFaq(payload) {
  return unwrap(base44.functions.invoke("manageFaqKnowledge", { action: "promote_from_inquiry", ...payload }));
}
export function importFaqCsv(rows) {
  return unwrap(base44.functions.invoke("importFaqCsv", { rows }));
}