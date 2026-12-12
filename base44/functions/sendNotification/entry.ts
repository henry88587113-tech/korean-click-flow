import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  validateNotificationPayload,
  filterIndividualTargetUserIds,
} from "../../shared/notificationUtils.ts";
import {
  isNotificationSegment,
  resolveSegmentRecipients,
  type NotificationSegment,
} from "../../shared/notificationSegmentUtils.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 관리자 전용 알림 발송/초안 저장 함수.
 *
 * 보안:
 * - 서버에서 base44.auth.me()로 현재 사용자 확인 후 user.role === "admin" 검증.
 * - 클라이언트가 전달한 role/isAdmin 값을 전혀 신뢰하지 않는다.
 * - 관리자가 아니면 403 forbidden.
 * - 모든 입력값을 서버에서 검증(validateNotificationPayload).
 * - linkUrl의 javascript:/data:/vbscript:/blob: 및 http:// 차단.
 * - targetLevels는 beginner/intermediate/advanced 외 값 거부.
 * - id가 전달된 경우 기존 draft 알림만 수정 허용(sent/cancelled 수정 차단).
 * - Notification 생성/수정은 asServiceRole로 수행(이미 서버에서 관리자 검증 완료).
 * - 응답은 안전한 공개 필드만 반환(관리자 이메일/내부 인증 ID 미포함).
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

    // 서버 권한 검증 — 클라이언트 role/isAdmin 신뢰 안 함
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    let payload: any = {};
    try {
      payload = await req.json();
    } catch {
      payload = {};
    }

    // 화면·서버 필드 통일: 스네이크케이스 우선, 카멜케이스 하위 호환
    let targetTypeRaw = payload.target_type ?? payload.targetType;
    const targetSegmentRaw = String(payload.target_segment ?? payload.targetSegment ?? "");
    const includeAdmins = payload.include_admins === true || payload.includeAdmins === true;

    // 회원 자격별(segment) 발송: 서버에서 대상 회원을 다시 계산(클라이언트 목록 신뢰 안 함).
    // 해석 결과를 target_type=individual + target_user_ids로 변환해 기존 개인 발송 경로를 재사용한다.
    // 학생 알림 표시 로직(filterVisibleNotifications)은 변경 없이 individual 경로 그대로 동작.
    let segmentMeta: {
      target_segment: string;
      target_filter_json: string;
      recipient_count: number;
      excluded_admin_count: number;
    } | null = null;
    if (targetTypeRaw === "segment") {
      if (!isNotificationSegment(targetSegmentRaw)) {
        return json(
          {
            ok: false,
            error: "validation_error",
            errors: { targetSegment: "회원 자격 대상을 선택해 주세요." },
          },
          400
        );
      }
      let users: any[] = [];
      try {
        const listed = await base44.asServiceRole.entities.User.list("-created_date", 1000);
        users = Array.isArray(listed) ? listed : [];
      } catch {
        users = [];
      }
      let statuses: any[] = [];
      try {
        const listed = await base44.asServiceRole.entities.UserAccountStatus.list(
          "-created_date",
          1000
        );
        statuses = Array.isArray(listed) ? listed : [];
      } catch {
        statuses = [];
      }
      const statusByOwner: Record<string, any> = {};
      for (const s of statuses) {
        if (s && s.owner_user_id) statusByOwner[String(s.owner_user_id)] = s;
      }
      const resolved = resolveSegmentRecipients(
        users,
        statusByOwner,
        targetSegmentRaw as NotificationSegment,
        includeAdmins,
        Date.now()
      );
      // 세그먼트 발송은 individual로 저장(학생 표시 로직 재사용)
      targetTypeRaw = "individual";
      payload.target_type = "individual";
      payload.target_user_ids = resolved.recipients;
      segmentMeta = {
        target_segment: targetSegmentRaw,
        target_filter_json: JSON.stringify({ segment: targetSegmentRaw, include_admins: includeAdmins }),
        recipient_count: resolved.recipients.length,
        excluded_admin_count: resolved.excludedAdminCount,
      };
      // 수신자 0명이면 최종 발송 차단(임시저장은 허용)
      if (payload.status !== "draft" && resolved.recipients.length === 0) {
        return json(
          {
            ok: false,
            error: "validation_error",
            errors: { targetSegment: "해당 조건의 수신자가 없습니다." },
          },
          400
        );
      }
    }

    const result = validateNotificationPayload({
      type: payload.type,
      title: payload.title,
      message: payload.message,
      targetType: targetTypeRaw,
      targetLevels: payload.target_levels ?? payload.targetLevels,
      targetUserIds: payload.target_user_ids ?? payload.targetUserIds,
      linkUrl: payload.link_url ?? payload.linkUrl,
      imageUrl: payload.image_url ?? payload.imageUrl,
      youtubeUrl: payload.youtube_url ?? payload.youtubeUrl,
      startsAt: payload.starts_at ?? payload.startsAt,
      expiresAt: payload.expires_at ?? payload.expiresAt,
      status: payload.status,
      sendMethod: payload.send_method ?? payload.sendMethod,
      scheduledAt: payload.scheduled_at ?? payload.scheduledAt,
      id: payload.id,
    });
    if (!result.ok) {
      return json({ ok: false, error: "validation_error", errors: result.errors }, 400);
    }

    const n = result.normalized;

    // 개인 발송 대상 검증: 존재하는 사용자만 허용, 관리자 계정 제외, 중복/빈 값 제거
    if (n.targetType === "individual") {
      let users: any[] = [];
      try {
        const listed = await base44.asServiceRole.entities.User.list("-created_date", 500);
        users = Array.isArray(listed) ? listed : [];
      } catch {
        users = [];
      }
      const validSet = new Set<string>(
        users.filter((u: any) => u && u.role !== "admin" && u.id).map((u: any) => String(u.id))
      );
      n.targetUserIds = filterIndividualTargetUserIds(n.targetUserIds, validSet);
      if ((n.status === "sent" || n.status === "scheduled") && n.targetUserIds.length === 0) {
        return json(
          {
            ok: false,
            error: "validation_error",
            errors: {
              targetUserIds: "선택한 학습자 정보를 확인할 수 없습니다. 다시 선택해 주세요.",
            },
          },
          400
        );
      }
    }

    const record: any = {
      type: n.type,
      title: n.title,
      message: n.message,
      target_type: n.targetType,
      target_levels: n.targetLevels,
      target_user_ids: n.targetUserIds || [],
      status: n.status,
      created_by_name: user.full_name || user.email || "관리자",
    };
    if (n.linkUrl) record.link_url = n.linkUrl;
    if (n.imageUrl) record.image_url = n.imageUrl;
    if (n.youtubeUrl) record.youtube_url = n.youtubeUrl;
    if (n.startsAt) record.starts_at = n.startsAt;
    if (n.expiresAt) record.expires_at = n.expiresAt;
    // 발송 방식·예약 시각·실패 메시지(예약 발송: status=scheduled, sent_at 미설정)
    record.send_method = n.sendMethod || "immediate";
    if (n.status === "scheduled" && n.scheduledAt) {
      record.scheduled_at = n.scheduledAt;
    } else {
      record.scheduled_at = null;
    }
    if (n.status === "sent") record.sent_at = new Date().toISOString();
    // 예약/발송 재시도 시 이전 실패 메시지 초기화
    record.error_message = null;
    // 발송 관리자 감사 ID(서버 인증 기준)
    record.created_by_user_id = String(user.id || "");
    // 회원 자격별 발송 감사 메타 저장
    if (segmentMeta) {
      record.target_segment = segmentMeta.target_segment;
      record.target_filter_json = segmentMeta.target_filter_json;
      record.recipient_count = segmentMeta.recipient_count;
      record.excluded_admin_count = segmentMeta.excluded_admin_count;
    }

    let saved: any;
    if (n.id) {
      // 기존 draft 알림만 수정 허용
      const existing = await base44.asServiceRole.entities.Notification.filter(
        { id: n.id },
        "-created_date",
        1,
        0,
        ["id", "status"]
      );
      const ex = Array.isArray(existing) && existing.length > 0 ? (existing[0] as any) : null;
      if (!ex) return json({ ok: false, error: "not_found" }, 404);
      if (ex.status !== "draft" && ex.status !== "scheduled")
        return json({ ok: false, error: "not_editable" }, 403);
      saved = await base44.asServiceRole.entities.Notification.update(n.id, record);
    } else {
      saved = await base44.asServiceRole.entities.Notification.create(record);
    }

    const safe = {
      id: (saved && saved.id) || n.id || null,
      type: record.type,
      title: record.title,
      message: record.message,
      target_type: record.target_type,
      target_levels: record.target_levels,
      target_user_ids: record.target_user_ids || [],
      link_url: record.link_url || null,
      image_url: record.image_url || null,
      youtube_url: record.youtube_url || null,
      starts_at: record.starts_at || null,
      expires_at: record.expires_at || null,
      status: record.status,
      sent_at: record.sent_at || null,
      send_method: record.send_method || null,
      scheduled_at: record.scheduled_at || null,
      error_message: record.error_message || null,
      target_segment: record.target_segment || null,
      target_filter_json: record.target_filter_json || null,
      recipient_count: record.recipient_count ?? null,
      excluded_admin_count: record.excluded_admin_count ?? null,
      created_date: (saved && saved.created_date) || null,
    };

    return json({ ok: true, notification: safe });
  } catch (error) {
    return json(
      {
        ok: false,
        error: "internal_error",
        message: error instanceof Error ? error.message : "unknown",
      },
      500
    );
  }
}