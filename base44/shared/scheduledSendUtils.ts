/**
 * 예약 알림 자동 발송 공통 헬퍼(shared 단일 원본).
 * 워크플로우(processScheduledNotifications)와 관리자 즉시 발송(sendNotificationNow)이
 * 동일한 전환 로직을 사용한다.
 *
 * 안전장치:
 * - status가 scheduled인 경우에만 sent로 전환한다(updateMany 조건부).
 * - 이미 sent/failed/cancelled/draft이면 전환하지 않는다(중복 발송·취소 후 발송 금지).
 * - 개인/세그먼트 발송(target_type=individual)은 수신자가 없으면 failed로 마킹한다.
 *
 * 본 모듈은 React/SDK 클라이언트에 의존하지 않는 순수 서버 유틸이다.
 */

export interface ClaimResult {
  sent: boolean;
  reason?: "not_found" | "not_scheduled" | "no_recipients" | "failed";
}

export async function claimScheduledSend(base44: any, id: string): Promise<ClaimResult> {
  if (!id) return { sent: false, reason: "not_found" };
  const found = await base44.asServiceRole.entities.Notification.filter(
    { id },
    "-created_date",
    1,
    0,
    ["id", "status", "target_type", "target_user_ids"]
  );
  const n = Array.isArray(found) && found.length > 0 ? (found[0] as any) : null;
  if (!n) return { sent: false, reason: "not_found" };
  if (n.status !== "scheduled") return { sent: false, reason: "not_scheduled" };

  // 개인/세그먼트 발송: 수신자 없으면 실패 처리(전체/레벨 발송은 조회 시점에 판별하므로 대상 수 미검증)
  if (n.target_type === "individual") {
    const ids = Array.isArray(n.target_user_ids) ? n.target_user_ids : [];
    if (ids.length === 0) {
      try {
        await base44.asServiceRole.entities.Notification.updateMany(
          { id, status: "scheduled" },
          {
            $set: {
              status: "failed",
              error_message: "예약 발송 시점에 수신자가 없습니다.",
            },
          }
        );
      } catch {
        // 실패 마킹 실패는 무시(다음 워크플로우 틱에서 재시도)
      }
      return { sent: false, reason: "no_recipients" };
    }
  }

  const now = new Date().toISOString();
  // 조건부 전환: status가 여전히 scheduled일 때만 sent로 변경
  // (관리자가 예약 취소한 경우거나 중복 실행이면 조건이 매칭되지 않아 전환되지 않음)
  try {
    await base44.asServiceRole.entities.Notification.updateMany(
      { id, status: "scheduled" },
      { $set: { status: "sent", sent_at: now, error_message: null } }
    );
  } catch (e) {
    return { sent: false, reason: "failed" };
  }
  return { sent: true };
}