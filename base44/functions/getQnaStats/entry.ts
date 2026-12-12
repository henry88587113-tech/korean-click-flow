import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { normalizeBugStatus } from "../../shared/bugStatusUtils.ts";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

function getDateSeoulStr(dateStr: string) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const seoul = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return seoul.toISOString().slice(0, 10);
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    let user: any;
    try { user = await base44.auth.me(); } catch { return json({ ok: false, error: "unauthenticated" }, 401); }
    if (user?.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    const [inquiries, bugs, faqs] = await Promise.all([
      base44.asServiceRole.entities.SupportInquiry.list("-created_date", 500),
      base44.asServiceRole.entities.BugReport.list("-created_date", 500),
      base44.asServiceRole.entities.FaqKnowledge.list("-created_date", 1000),
    ]);

    const inqArr = Array.isArray(inquiries) ? inquiries : [];
    const bugArr = Array.isArray(bugs) ? bugs : [];
    const faqArr = Array.isArray(faqs) ? faqs : [];

    const today = (() => {
      const now = new Date();
      const seoul = new Date(now.getTime() + 9 * 60 * 60 * 1000);
      return seoul.toISOString().slice(0, 10);
    })();

    // 미답변 문의
    const unansweredInquiries = inqArr.filter((x: any) => x.status === "pending").length;
    // AI 미해결: ai_resolved === false 이고 status === pending 인 문의
    const aiUnresolved = inqArr.filter((x: any) => x.status === "pending" && x.ai_resolved === false && (x.ai_answer || x.turned_to_admin_at)).length;
    // 버그 상태 정규화(shared) 기반 집계
    const norm = (s: string) => normalizeBugStatus(s);
    const bugByCanonical: Record<string, number> = { pending: 0, in_progress: 0, resolved: 0, closed: 0 };
    bugArr.forEach((x: any) => { const c = norm(x.status); bugByCanonical[c] = (bugByCanonical[c] || 0) + 1; });
    const pendingBugs = bugByCanonical.pending + bugByCanonical.in_progress;
    const bugInProgress = bugByCanonical.in_progress;
    const bugResolvedCount = bugByCanonical.resolved;
    const bugClosedCount = bugByCanonical.closed;
    const bugRecheck = bugArr.filter((x: any) => x.follow_up_requested === true).length;
    // 답변 대기 = pending + in_progress (중복 집계 없음)
    const answerWaiting = inqArr.filter((x: any) => x.status === "pending" || x.status === "in_progress").length;
    // 오늘 문의
    const todayInquiries = inqArr.filter((x: any) => getDateSeoulStr(x.created_date) === today).length;
    // FAQ 총 개수
    const faqTotal = faqArr.length;
    // 활성 언어 수 (active 상태인 FAQ의 언어 수)
    const activeLangs = new Set(faqArr.filter((f: any) => f.status === "active").map((f: any) => f.language_code).filter(Boolean));
    const activeLangCount = activeLangs.size;
    // 문의 해결률 = (answered + closed) / 전체 문의 (중복 집계 없음)
    const inqTotal = inqArr.length;
    const inqResolved = inqArr.filter((x: any) => x.status === "answered" || x.status === "closed").length;
    const resolutionRate = inqTotal > 0 ? Math.round((inqResolved / inqTotal) * 100) : 0;
    // 버그 해결률 = (resolved + closed) / 전체 버그
    const bugTotal = bugArr.length;
    const bugResolutionRate = bugTotal > 0 ? Math.round(((bugResolvedCount + bugClosedCount) / bugTotal) * 100) : 0;
    // 학생 확인 해결률 = student_confirmed_resolved / resolved
    const bugStudentConfirmed = bugArr.filter((x: any) => x.student_confirmed_resolved === true).length;
    const bugStudentConfirmRate = bugResolvedCount > 0 ? Math.round((bugStudentConfirmed / bugResolvedCount) * 100) : 0;
    // 오늘 버그 신고
    const todayBugs = bugArr.filter((x: any) => getDateSeoulStr(x.created_date) === today).length;
    // 평균 버그 처리시간 (resolved/closed의 resolved_at - created_date)
    const resolvedBugs = bugArr.filter((x: any) => x.resolved_at && x.created_date && (norm(x.status) === "resolved" || norm(x.status) === "closed"));
    let avgBugResolveMs = 0;
    if (resolvedBugs.length > 0) {
      const totalMs = resolvedBugs.reduce((sum: number, x: any) => {
        const diff = new Date(x.resolved_at).getTime() - new Date(x.created_date).getTime();
        return sum + (diff > 0 ? diff : 0);
      }, 0);
      avgBugResolveMs = Math.round(totalMs / resolvedBugs.length);
    }

    // 카테고리별 문의 수
    const inqByCategory: Record<string, number> = {};
    inqArr.forEach((x: any) => { inqByCategory[x.category] = (inqByCategory[x.category] || 0) + 1; });

    // 언어별 문의 수
    const inqByLanguage: Record<string, number> = {};
    inqArr.forEach((x: any) => {
      const lang = x.language_code || "unknown";
      inqByLanguage[lang] = (inqByLanguage[lang] || 0) + 1;
    });

    // 평균 첫 답변 시간 (answered 문의의 answered_at - created_date)
    const answeredInq = inqArr.filter((x: any) => x.status === "answered" && x.answered_at && x.created_date);
    let avgFirstAnswerMs = 0;
    if (answeredInq.length > 0) {
      const totalMs = answeredInq.reduce((sum: number, x: any) => {
        const diff = new Date(x.answered_at).getTime() - new Date(x.created_date).getTime();
        return sum + (diff > 0 ? diff : 0);
      }, 0);
      avgFirstAnswerMs = Math.round(totalMs / answeredInq.length);
    }

    // AI 자동 해결률 (ai_resolved === true / 전체 문의)
    const aiResolvedCount = inqArr.filter((x: any) => x.ai_resolved === true).length;
    const aiResolutionRate = inqArr.length > 0 ? Math.round((aiResolvedCount / inqArr.length) * 100) : 0;

    // 관리자 전환율 (turned_to_admin_at 있는 문의 / 전체 문의)
    const turnedToAdminCount = inqArr.filter((x: any) => x.turned_to_admin_at).length;
    const adminHandoffRate = inqArr.length > 0 ? Math.round((turnedToAdminCount / inqArr.length) * 100) : 0;

    // 버그 유형별 건수
    const bugByCategory: Record<string, number> = {};
    bugArr.forEach((x: any) => { bugByCategory[x.category] = (bugByCategory[x.category] || 0) + 1; });

    // 사이드바 배지 총합 (aiUnresolved는 unansweredInquiries의 부분집합이므로 중복 집계 방지)
    const sidebarBadge = unansweredInquiries + pendingBugs;

    return json({
      ok: true,
      summary: {
        unansweredInquiries,
        aiUnresolved,
        pendingBugs,
        bugInProgress,
        bugResolvedCount,
        bugRecheck,
        todayBugs,
        avgBugResolveMs,
        bugResolutionRate,
        bugStudentConfirmRate,
        answerWaiting,
        todayInquiries,
        faqTotal,
        activeLangCount,
        resolutionRate,
        sidebarBadge,
      },
      breakdown: {
        inqByCategory,
        inqByLanguage,
        avgFirstAnswerMs,
        aiResolutionRate,
        adminHandoffRate,
        bugByCategory,
        bugByCanonical,
        aiResolvedCount,
        turnedToAdminCount,
        bugResolved: bugResolvedCount,
        bugClosed: bugClosedCount,
        bugStudentConfirmed,
        bugTotal,
        bugResolutionRate,
        inqResolved,
        inqTotal,
      },
    });
  } catch {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}