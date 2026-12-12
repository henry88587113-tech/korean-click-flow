/**
 * 알림 발송 폼 순수 헬퍼(클라이언트).
 * NotificationSendDialog와 회귀 테스트가 동일한 단일 원본을 사용한다.
 * React/SDK에 의존하지 않는 순수 함수만 포함한다.
 * 로직은 NotificationSendDialog에 있던 것과 바이트 동일(추출만 수행).
 */

import { isValidYouTubeUrl } from "@/lib/youtubeUtils";

export const TITLE_MAX = 60;
export const MESSAGE_MAX = 500;

// 최종 발송 검증(기존 규칙 + 개인 발송)
export function validate(form) {
  const errors = {};
  if (!form.type) errors.type = "알림 종류를 선택해 주세요.";
  const title = form.title.trim();
  if (!title) errors.title = "제목을 입력해 주세요.";
  else if (title.length > TITLE_MAX) errors.title = `제목은 최대 ${TITLE_MAX}자입니다.`;
  const message = form.message.trim();
  if (!message) errors.message = "내용을 입력해 주세요.";
  else if (message.length > MESSAGE_MAX)
    errors.message = `내용은 최대 ${MESSAGE_MAX}자입니다.`;
  if (!form.targetType) errors.targetType = "발송 대상을 선택해 주세요.";
  if (form.targetType === "levels" && form.targetLevels.length === 0)
    errors.targetLevels = "하나 이상의 레벨을 선택해 주세요.";
  if (form.targetType === "individual" && form.targetUserIds.length === 0)
    errors.targetUserIds = "알림을 받을 학습자를 선택해 주세요.";
  if (form.targetType === "segment" && !form.targetSegment)
    errors.targetSegment = "회원 자격 대상을 선택해 주세요.";
  if (
    form.targetType === "segment" &&
    form.targetSegment &&
    form.preview &&
    form.preview.recipientCount === 0
  ) {
    errors.targetSegment = "해당 조건의 수신자가 없습니다.";
  }
  const link = form.linkUrl.trim();
  if (link && !link.startsWith("/") && !link.startsWith("https://")) {
    errors.linkUrl = "내부 경로(/) 또는 https:// 로 시작해야 합니다.";
  }
  const image = (form.imageUrl || "").trim();
  if (image) {
    const lower = image.toLowerCase().replace(/\s+/g, "");
    if (
      lower.startsWith("javascript:") ||
      lower.startsWith("data:") ||
      lower.startsWith("vbscript:") ||
      lower.startsWith("blob:") ||
      lower.startsWith("file:")
    ) {
      errors.imageUrl = "올바른 이미지 링크를 입력해 주세요.";
    } else if (!lower.startsWith("https://") && !lower.startsWith("http://")) {
      errors.imageUrl = "올바른 이미지 링크를 입력해 주세요.";
    }
  }
  const yt = (form.youtubeUrl || "").trim();
  if (yt) {
    const isValidYt = isValidYouTubeUrl(yt);
    if (!isValidYt) errors.youtubeUrl = "올바른 유튜브 영상 링크를 입력해 주세요.";
  }
  if (form.startsAt && form.expiresAt) {
    if (new Date(form.expiresAt).getTime() <= new Date(form.startsAt).getTime()) {
      errors.expiresAt = "종료 시각은 시작 시각보다 이후여야 합니다.";
    }
  }
  // 예약 발송 시각 검증(즉시 발송은 선택하지 않아도 됨)
  if (form.sendMethod === "scheduled") {
    if (!form.scheduledAt) {
      errors.scheduledAt = "예약 발송 시각을 선택해 주세요.";
    } else {
      const ms = new Date(form.scheduledAt).getTime();
      if (!Number.isFinite(ms)) {
        errors.scheduledAt = "유효한 예약 시각을 입력해 주세요.";
      } else if (ms <= Date.now() + 60000) {
        errors.scheduledAt = "예약 시각은 현재보다 최소 1분 이후여야 합니다.";
      }
    }
  }
  return errors;
}

export function buildPayload(form, asDraft, editingId) {
  // 화면·서버 필드 통일: 엔티티와 동일한 스네이크케이스로 발송
  const payload = {
    type: form.type,
    title: form.title.trim(),
    message: form.message.trim(),
    target_type: form.targetType,
    target_levels: form.targetType === "levels" ? [...form.targetLevels].sort() : [],
    target_user_ids:
      form.targetType === "individual"
        ? [...form.targetUserIds].map((id) => String(id || "").trim()).filter(Boolean)
        : [],
    target_segment: form.targetType === "segment" ? form.targetSegment : "",
    include_admins: form.targetType === "segment" ? !!form.includeAdmins : false,
    link_url: form.linkUrl.trim(),
    image_url: (form.imageUrl || "").trim(),
    youtube_url: (form.youtubeUrl || "").trim(),
    starts_at: form.startsAt ? new Date(form.startsAt).toISOString() : "",
    expires_at: form.expiresAt ? new Date(form.expiresAt).toISOString() : "",
    send_method: form.sendMethod === "scheduled" ? "scheduled" : "immediate",
    scheduled_at:
      form.sendMethod === "scheduled" && form.scheduledAt
        ? new Date(form.scheduledAt).toISOString()
        : "",
    status: asDraft ? "draft" : form.sendMethod === "scheduled" ? "scheduled" : "sent",
  };
  if (editingId) payload.id = editingId;
  // created_by_name은 서버에서 인증 사용자 정보로 설정(클라이언트 전달值 신뢰 안 함)
  return payload;
}