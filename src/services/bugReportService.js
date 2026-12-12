import { base44 } from "@/api/base44Client";
const unwrap = (r) => r?.data ?? r;

export async function submitBugReport(payload) {
  const res = await base44.functions.invoke("submitBugReport", payload);
  return unwrap(res);
}
export async function listBugReports() {
  const res = await base44.functions.invoke("manageBugReports", { action: "list" });
  return unwrap(res);
}
export async function adminGetBugReport(id) {
  const res = await base44.functions.invoke("manageBugReports", { action: "adminGet", id });
  return unwrap(res);
}
export async function updateBugReport(id, payload) {
  const res = await base44.functions.invoke("manageBugReports", { action: "update", id, ...payload });
  return unwrap(res);
}
export async function listMyBugReports() {
  const res = await base44.functions.invoke("manageBugReports", { action: "listMine" });
  return unwrap(res);
}
export async function getMyBugReport(id) {
  const res = await base44.functions.invoke("manageBugReports", { action: "get", id });
  return unwrap(res);
}
export async function markBugResultRead(id) {
  const res = await base44.functions.invoke("manageBugReports", { action: "markResultRead", id });
  return unwrap(res);
}
export async function confirmBugResolved(id) {
  const res = await base44.functions.invoke("manageBugReports", { action: "confirmResolved", id });
  return unwrap(res);
}
export async function requestBugFollowUp(id, follow_up_message) {
  const res = await base44.functions.invoke("manageBugReports", { action: "requestFollowUp", id, follow_up_message });
  return unwrap(res);
}