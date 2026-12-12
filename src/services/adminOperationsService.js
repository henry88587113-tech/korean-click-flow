import { base44 } from "@/api/base44Client";
const unwrap = (r) => r?.data ?? r;
export async function sendVisitorHeartbeat(payload){ return unwrap(await base44.functions.invoke("trackVisitorPresence", payload)); }
export async function submitSupportInquiry(payload){ return unwrap(await base44.functions.invoke("submitSupportInquiry", payload)); }
export async function manageSupportInquiries(payload={action:"list"}){ return unwrap(await base44.functions.invoke("manageSupportInquiries", payload)); }
export async function submitQuestionIssue(payload){ return unwrap(await base44.functions.invoke("submitQuestionIssue", payload)); }
export async function manageQuestionIssues(payload={action:"list"}){ return unwrap(await base44.functions.invoke("manageQuestionIssues", payload)); }
