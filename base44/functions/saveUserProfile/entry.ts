import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  isProfileCompleteServer,
  shouldNotifyProfileCompletion,
  buildProfileCompletedNotification,
} from "../../shared/profileCompletionNotify.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 학생 프로필 저장(서버 권위).
 * - 본인 기존 UserProfile 조회 → update(있음) / create(없음) → 중복 생성 방지
 * - 서버에서 프로필 완성 판정(isProfileCompleteServer) 후 profile_completed 저장
 * - 최초 완료 전환(미완료→완료) && 일반 사용자일 때 관리자 알림 1회 생성(중복 방지)
 * - 관리자는 알림 생성 제외
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);

    let user: any;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    let body: any = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const data: any =
      body && typeof body === "object" && body.profileData && typeof body.profileData === "object"
        ? body.profileData
        : {};

    if (!data || typeof data !== "object" || Object.keys(data).length === 0) {
      return json({ ok: false, error: "invalid_payload" }, 400);
    }

    // 본인 기존 프로필 조회(user-scope: RLS로 본인 기록만 반환; 관리자는 전체 → created_by_id 필터)
    const all = await base44.entities.UserProfile.list("-created_date", 100);
    const before =
      (Array.isArray(all)
        ? all.find((p: any) => String(p.created_by_id || "") === String(user.id))
        : null) || null;

    // 허용 필드만 저장
    const allowed = [
      "nickname",
      "english_name",
      "country_code",
      "profile_image_url",
      "ui_language",
      "ranking_visibility",
      "native_language",
      "timezone",
      "profile_completed",
      "schema_version",
    ];
    const payload: Record<string, any> = {};
    for (const k of allowed) {
      if (data[k] !== undefined) payload[k] = data[k];
    }

    // 서버 권위 완성 판정(before 병합)
    const merged: any = before ? { ...before, ...payload } : { ...payload };
    payload.profile_completed = isProfileCompleteServer(merged);
    if (!before) payload.schema_version = payload.schema_version ?? 1;

    let saved: any;
    if (before) {
      saved = await base44.entities.UserProfile.update(before.id, payload);
    } else {
      saved = await base44.entities.UserProfile.create(payload);
    }

    // 최초 프로필 완료 전환 → 관리자 알림 1회(중복 방지)
    if (shouldNotifyProfileCompletion(before, payload, user.role)) {
      try {
        const dup = await base44.asServiceRole.entities.Notification.filter(
          { source_type: "user_profile_completed", source_id: user.id },
          "-created_date",
          5,
          0,
          ["id"]
        );
        if (!Array.isArray(dup) || dup.length === 0) {
          const rec = buildProfileCompletedNotification({ user, data: merged });
          await base44.asServiceRole.entities.Notification.create(rec);
        }
      } catch {
        // 알림 생성 실패가 프로필 저장을 막지 않도록 무시
      }
    }

    return json({ ok: true, profile: saved });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}