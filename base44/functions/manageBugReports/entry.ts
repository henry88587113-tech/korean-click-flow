import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { normalizeBugStatus } from "../../shared/bugStatusUtils.ts";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

const VALID_STATUS = ["pending", "in_progress", "resolved", "closed",
  "submitted", "reviewing", "need_info", "planned", "rejected"];
const VALID_SEVERITY = ["low", "medium", "high", "critical"];

// 알림 타입 매핑(상태 전환당)
function bugNotifType(canonical: string): string | null {
  if (canonical === "in_progress") return "bug_report_in_progress";
  if (canonical === "resolved") return "bug_report_resolved";
  if (canonical === "closed") return "bug_report_closed";
  return null;
}

function shortId(id: string) {
  return id && id.length > 8 ? id.slice(-8) : id;
}

// 학생 공개 DTO (admin_note, resolved_by_user_id 등 내부 정보 제거)
function mapBugDtoForOwner(x: any) {
  if (!x) return null;
  const canonical = normalizeBugStatus(x.status);
  return {
    id: x.id,
    report_number: shortId(x.id),
    category: x.category,
    title: x.title,
    description: x.description,
    reproduction_steps: x.reproduction_steps || "",
    severity: x.severity,
    image_urls: safeParseUrls(x.image_urls_json),
    image_meta: safeParseMeta(x.image_meta_json),
    current_path: x.current_path || "",
    game_type: x.game_type || "",
    difficulty: x.difficulty || "",
    session_mode: x.session_mode || "",
    browser_name: x.browser_name || "",
    operating_system: x.operating_system || "",
    device_type: x.device_type || "",
    source: x.source || "",
    language_code: x.language_code || "",
    status: canonical,
    raw_status: x.status,
    public_answer: x.public_answer || x.admin_reply || "",
    resolution_summary: x.resolution_summary || "",
    fixed_version: x.fixed_version || "",
    closed_reason: x.closed_reason || "",
    resolved_at: x.resolved_at || null,
    in_progress_at: x.in_progress_at || null,
    created_date: x.created_date || null,
    updated_date: x.updated_date || null,
    student_last_viewed_at: x.student_last_viewed_at || null,
    result_read_at: x.result_read_at || null,
    student_confirmed_resolved: !!x.student_confirmed_resolved,
    student_confirmed_at: x.student_confirmed_at || null,
    follow_up_requested: !!x.follow_up_requested,
    follow_up_message: x.follow_up_message || "",
    follow_up_at: x.follow_up_at || null,
    // admin_note, resolved_by_user_id, resolved_by_name, user_agent, owner_email 등은 학생 비공개
  };
}

// 관리자 DTO (전체)
function mapBugDtoForAdmin(x: any) {
  if (!x) return null;
  return {
    ...mapBugDtoForOwner(x),
    owner_email: x.owner_email || "",
    user_agent: x.user_agent || "",
    app_version: x.app_version || "",
    admin_note: x.admin_note || "",
    admin_reply_legacy: x.admin_reply || "",
    resolved_by_user_id: x.resolved_by_user_id || "",
    resolved_by_name: x.resolved_by_name || "",
    raw_status: x.status,
  };
}

function safeParseUrls(s: string): string[] {
  try { const a = JSON.parse(s || "[]"); return Array.isArray(a) ? a.filter((u) => typeof u === "string") : []; } catch { return []; }
}
function safeParseMeta(s: string): any[] {
  try { const a = JSON.parse(s || "[]"); return Array.isArray(a) ? a : []; } catch { return []; }
}

// 중복 알림 방지: 동일 source_type+source_id+type 조합이 있으면 생성 안 함
async function hasBugNotification(base44: any, bugId: string, notifType: string): Promise<boolean> {
  const found = await base44.asServiceRole.entities.Notification.filter(
    { source_type: "bug_report", source_id: bugId, type: notifType },
    "-created_date", 1, 0,
    ["id"]
  );
  return Array.isArray(found) && found.length > 0;
}

async function createBugNotification(base44: any, bug: any, canonical: string, adminName: string) {
  const notifType = bugNotifType(canonical);
  if (!notifType) return;
  const bugId = String(bug.id);
  if (await hasBugNotification(base44, bugId, notifType)) return;
  const shortN = shortId(bugId);
  let title = "";
  let message = "";
  if (canonical === "in_progress") {
    title = "버그 신고를 확인하고 있습니다";
    message = `신고번호 ${shortN}의 처리가 시작되었습니다.`;
  } else if (canonical === "resolved") {
    title = "버그 신고가 해결되었습니다";
    message = `신고번호 ${shortN}의 처리 결과가 등록되었습니다.`;
  } else {
    title = "버그 신고 처리가 종료되었습니다";
    message = `신고번호 ${shortN}의 종료 결과를 확인해 주세요.`;
  }
  await base44.asServiceRole.entities.Notification.create({
    type: notifType,
    title, message,
    target_type: "individual",
    target_user_ids: [String(bug.owner_user_id)],
    link_url: `/support?tab=bugs&report=${bugId}`,
    source_type: "bug_report",
    source_id: bugId,
    status: "sent",
    sent_at: new Date().toISOString(),
    created_by_name: adminName,
  });
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    let user: any;
    try { user = await base44.auth.me(); } catch { return json({ ok: false, error: "unauthenticated" }, 401); }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    const b: any = await req.json().catch(() => ({}));
    const action = b.action || "list";

    // 관리자 전용
    if (action === "list") {
      if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);
      const rows = await base44.asServiceRole.entities.BugReport.list("-created_date", 500);
      return json({ ok: true, items: (Array.isArray(rows) ? rows : []).map(mapBugDtoForAdmin) });
    }

    // 관리자 상세(전체)
    if (action === "adminGet") {
      if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);
      const id = clean(b.id, 100);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      const found = await base44.asServiceRole.entities.BugReport.filter({ id }, "-created_date", 1, 0);
      const bug = Array.isArray(found) && found.length > 0 ? found[0] : null;
      if (!bug) return json({ ok: false, error: "not_found" }, 404);
      return json({ ok: true, item: mapBugDtoForAdmin(bug) });
    }

    // 관리자 수정 + 알림 생성
    if (action === "update") {
      if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);
      const id = clean(b.id, 100);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      const found = await base44.asServiceRole.entities.BugReport.filter(
        { id }, "-created_date", 1, 0,
        ["id", "owner_user_id", "status", "severity", "public_answer", "admin_reply", "resolved_at", "in_progress_at", "follow_up_requested"]
      );
      const bug = Array.isArray(found) && found.length > 0 ? found[0] : null;
      if (!bug) return json({ ok: false, error: "not_found" }, 404);

      const update: any = {};
      const prevCanonical = normalizeBugStatus(bug.status);
      let nextCanonical = prevCanonical;
      if (b.status !== undefined && VALID_STATUS.includes(b.status)) {
        nextCanonical = normalizeBugStatus(b.status);
        update.status = b.status;
      }
      if (b.severity !== undefined && VALID_SEVERITY.includes(b.severity)) update.severity = b.severity;
      if (b.public_answer !== undefined) update.public_answer = clean(b.public_answer, 3000);
      if (b.resolution_summary !== undefined) update.resolution_summary = clean(b.resolution_summary, 2000);
      if (b.fixed_version !== undefined) update.fixed_version = clean(b.fixed_version, 100);
      if (b.closed_reason !== undefined) update.closed_reason = clean(b.closed_reason, 1000);
      if (b.admin_note !== undefined) update.admin_note = clean(b.admin_note, 3000);

      // 검증: resolved 시 public_answer 필수
      if (nextCanonical === "resolved" && !(update.public_answer || bug.public_answer || bug.admin_reply)) {
        return json({ ok: false, error: "public_answer_required" }, 400);
      }
      // 검증: closed 시 closed_reason 필수
      if (nextCanonical === "closed" && !(update.closed_reason)) {
        return json({ ok: false, error: "closed_reason_required" }, 400);
      }
      // 빈 답변 저장 차단 (공백만 public_answer 방지)
      if (update.public_answer !== undefined && update.public_answer.length === 0 && nextCanonical === "resolved") {
        return json({ ok: false, error: "public_answer_required" }, 400);
      }

      const now = new Date().toISOString();
      const adminName = clean(user.full_name || user.email, 120);
      // 처리 시작일: in_progress_at이 비어 있을 때만 서버 시각 저장(재저장 시 최초 시각 유지)
      if (nextCanonical === "in_progress" && !bug.in_progress_at) {
        update.in_progress_at = now;
      }
      // resolved_at은 최초 해결 시각만 저장(재해결 시 원본 유지, 알림 시각과 역전 금지).
      if (nextCanonical === "resolved" && !bug.resolved_at) {
        update.resolved_at = now;
      }
      if (nextCanonical === "resolved") {
        update.resolved_by_user_id = String(user.id);
        update.resolved_by_name = adminName;
      }
      if (nextCanonical === "closed") {
        if (!bug.resolved_at && !update.resolved_at) update.resolved_at = now;
        if (!update.resolved_by_user_id) update.resolved_by_user_id = String(user.id);
        if (!update.resolved_by_name) update.resolved_by_name = adminName;
      }
      // 상태 전환 시 학생 확인/재확인 플래그 초기화(재처리)
      if (nextCanonical !== prevCanonical) {
        update.student_confirmed_resolved = false;
        update.student_confirmed_at = null;
        update.follow_up_requested = false;
        update.follow_up_message = "";
        update.follow_up_at = null;
      }

      if (Object.keys(update).length === 0) return json({ ok: false, error: "nothing_to_update" }, 400);
      await base44.asServiceRole.entities.BugReport.update(id, update);

      // 상태 전환 알림(동일 상태 재저장 시 중복 금지)
      if (nextCanonical !== prevCanonical) {
        try { await createBugNotification(base44, { id, owner_user_id: bug.owner_user_id }, nextCanonical, adminName); } catch {}
      }
      return json({ ok: true });
    }

    // 학생: 본인 목록
    if (action === "listMine") {
      const rows = await base44.asServiceRole.entities.BugReport.list("-created_date", 200);
      const mine = (Array.isArray(rows) ? rows : []).filter((x: any) => String(x.owner_user_id) === String(user.id));
      return json({ ok: true, items: mine.map(mapBugDtoForOwner) });
    }

    // 학생: 본인 상세 (owner 검증 + student_last_viewed_at 갱신)
    if (action === "get") {
      const id = clean(b.id, 100);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      const found = await base44.asServiceRole.entities.BugReport.filter({ id }, "-created_date", 1, 0);
      const bug = Array.isArray(found) && found.length > 0 ? found[0] : null;
      if (!bug) return json({ ok: false, error: "not_found" }, 404);
      if (String(bug.owner_user_id) !== String(user.id)) return json({ ok: false, error: "forbidden" }, 403);
      await base44.asServiceRole.entities.BugReport.update(id, { student_last_viewed_at: new Date().toISOString() });
      return json({ ok: true, item: mapBugDtoForOwner(bug) });
    }

    // 학생: 처리 결과 읽음 처리 (result_read_at + 연결 알림 NotificationRead)
    if (action === "markResultRead") {
      const id = clean(b.id, 100);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      const found = await base44.asServiceRole.entities.BugReport.filter(
        { id }, "-created_date", 1, 0,
        ["id", "owner_user_id", "status", "result_read_at"]
      );
      const bug = Array.isArray(found) && found.length > 0 ? found[0] : null;
      if (!bug) return json({ ok: false, error: "not_found" }, 404);
      if (String(bug.owner_user_id) !== String(user.id)) return json({ ok: false, error: "forbidden" }, 403);
      const now = new Date().toISOString();
      const upd: any = { student_last_viewed_at: now };
      if (!bug.result_read_at) upd.result_read_at = now;
      await base44.asServiceRole.entities.BugReport.update(id, upd);
      // 연결된 버그 알림들 NotificationRead 읽음(중복 방지)
      try {
        const notifs = await base44.asServiceRole.entities.Notification.filter(
          { source_type: "bug_report", source_id: id, status: "sent" },
          "-created_date", 10, 0,
          ["id"]
        );
        for (const n of (Array.isArray(notifs) ? notifs : [])) {
          const nid = String(n.id);
          const existing = await base44.entities.NotificationRead.filter(
            { notification_id: nid }, "-created_date", 1, 0
          );
          if (!Array.isArray(existing) || existing.length === 0) {
            await base44.entities.NotificationRead.create({ notification_id: nid, read_at: now });
          }
        }
      } catch {}
      return json({ ok: true });
    }

    // 학생: 해결 확인
    if (action === "confirmResolved") {
      const id = clean(b.id, 100);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      const found = await base44.asServiceRole.entities.BugReport.filter(
        { id }, "-created_date", 1, 0,
        ["id", "owner_user_id", "status", "student_confirmed_resolved"]
      );
      const bug = Array.isArray(found) && found.length > 0 ? found[0] : null;
      if (!bug) return json({ ok: false, error: "not_found" }, 404);
      if (String(bug.owner_user_id) !== String(user.id)) return json({ ok: false, error: "forbidden" }, 403);
      if (normalizeBugStatus(bug.status) !== "resolved") return json({ ok: false, error: "not_resolved" }, 400);
      if (bug.student_confirmed_resolved) return json({ ok: true, already: true });
      await base44.asServiceRole.entities.BugReport.update(id, {
        student_confirmed_resolved: true,
        student_confirmed_at: new Date().toISOString(),
      });
      return json({ ok: true });
    }

    // 학생: 재확인 요청(아직 해결되지 않았어요) — 상태 자동 변경 없음
    if (action === "requestFollowUp") {
      const id = clean(b.id, 100);
      const msg = clean(b.follow_up_message, 1000);
      if (!id) return json({ ok: false, error: "validation_error" }, 400);
      if (!msg) return json({ ok: false, error: "follow_up_message_required" }, 400);
      const found = await base44.asServiceRole.entities.BugReport.filter(
        { id }, "-created_date", 1, 0,
        ["id", "owner_user_id", "status", "follow_up_requested"]
      );
      const bug = Array.isArray(found) && found.length > 0 ? found[0] : null;
      if (!bug) return json({ ok: false, error: "not_found" }, 404);
      if (String(bug.owner_user_id) !== String(user.id)) return json({ ok: false, error: "forbidden" }, 403);
      if (normalizeBugStatus(bug.status) !== "resolved") return json({ ok: false, error: "not_resolved" }, 400);
      if (bug.follow_up_requested) return json({ ok: true, already: true });
      await base44.asServiceRole.entities.BugReport.update(id, {
        follow_up_requested: true,
        follow_up_message: msg,
        follow_up_at: new Date().toISOString(),
      });
      return json({ ok: true });
    }

    return json({ ok: false, error: "invalid_action" }, 400);
  } catch {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}