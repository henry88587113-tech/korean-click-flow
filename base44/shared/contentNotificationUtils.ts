/**
 * 공지사항·홍보영상 자동 "새 소식" 알림 생성(shared 단일 원본).
 *
 * - 공지사항(Notice) 또는 홍보영상(PromotionVideo)이 처음 공개되는 순간
 *   Notification(target_type=all, status=sent)을 1건 생성한다.
 * - 같은 source_type + source_id 조합은 한 번만 생성(중복 방지).
 * - 임시저장(draft)·비공개(isPublished=false)·미래 예약 공개(publishAt > now)는 생성하지 않는다.
 * - asServiceRole로 생성하므로 호출자 권한과 무관하게 "이미 공개된 공개 콘텐츠"에 대해서만
 *   고정 제목/내용의 알림을 만든다(임의 내용 주입 불가).
 *
 * 호출처:
 * - 관리자 공개 저장 후 즉시 반영(ensureContentNotifications 백엔드 함수, force=true)
 * - getMyNotifications / markNewsNotificationsRead 내부(지연 생성, throttle)
 *   -> 예약 공개(publishAt)가 도달한 공지를 학습자 조회 시점에 잡아낸다.
 */
import { isActiveNotification, isNotificationForLevel } from "./notificationUtils.ts";

export const CONTENT_SOURCE_NOTICE = "notice";
export const CONTENT_SOURCE_PROMOTION_VIDEO = "promotion_video";

export const NOTICE_AUTO_TITLE = "새로운 공지사항이 등록되었습니다.";
export const PROMO_AUTO_TITLE = "새로운 홍보영상이 등록되었습니다.";

const ENSURE_THROTTLE_MS = 60000;
let lastEnsureMs = 0;

function isNoticeLive(n: any, nowMs: number): boolean {
  if (!n) return false;
  if (n.status === "draft") return false;
  if (!n.isPublished) return false;
  if (n.publishAt) {
    const t = new Date(n.publishAt).getTime();
    if (Number.isFinite(t) && t > nowMs) return false;
  }
  return true;
}

function isPromoLive(v: any): boolean {
  if (!v) return false;
  if (v.status === "draft") return false;
  if (!v.isPublished) return false;
  return true;
}

function dedupeKey(sourceType: string, sourceId: string): string {
  return `${sourceType}|${sourceId}`;
}

export interface EnsureResult {
  created: number;
  throttled?: boolean;
}

/**
 * 공개된 공지/홍보영상 중 아직 알림이 없는 것을 찾아 자동 알림을 생성한다(멱등).
 * force=false면 인스턴스 단위 60초 throttle(예약 공개 지연 생성용 폴링 비용 절감).
 */
export async function ensureContentNotifications(
  base44: any,
  opts?: { force?: boolean }
): Promise<EnsureResult> {
  const now = Date.now();
  if (!opts?.force && now - lastEnsureMs < ENSURE_THROTTLE_MS) {
    return { created: 0, throttled: true };
  }
  lastEnsureMs = now;

  const svc = base44.asServiceRole;
  const nowMs = Date.now();

  let notices: any[] = [];
  let promos: any[] = [];
  let existing: any[] = [];
  try {
    notices = (await svc.entities.Notice.list("-created_date", 50)) || [];
  } catch {
    notices = [];
  }
  try {
    promos = (await svc.entities.PromotionVideo.list("-created_date", 50)) || [];
  } catch {
    promos = [];
  }
  try {
    existing = (await svc.entities.Notification.list("-created_date", 500)) || [];
  } catch {
    existing = [];
  }

  const dedupe = new Set<string>();
  for (const n of existing as any[]) {
    const st = String((n as any).source_type || "");
    const sid = String((n as any).source_id || "");
    if (st && sid) dedupe.add(dedupeKey(st, sid));
  }

  let created = 0;

  const liveNotices = (notices as any[]).filter((n) => isNoticeLive(n, nowMs));
  for (const n of liveNotices) {
    const sid = String(n.id || "");
    if (!sid) continue;
    const key = dedupeKey(CONTENT_SOURCE_NOTICE, sid);
    if (dedupe.has(key)) continue;
    try {
      await svc.entities.Notification.create({
        type: "general",
        title: NOTICE_AUTO_TITLE,
        message: String(n.title || "").slice(0, 500),
        target_type: "all",
        target_levels: [],
        target_user_ids: [],
        status: "sent",
        source_type: CONTENT_SOURCE_NOTICE,
        source_id: sid,
        link_url: `/notices/${sid}`,
        sent_at: new Date().toISOString(),
      });
      dedupe.add(key);
      created++;
    } catch {
      // 생성 실패 시 무시(다음 폴링에서 재시도). 중복은 다음 dedupe 조회로 막힘.
    }
  }

  const livePromos = (promos as any[]).filter((v) => isPromoLive(v));
  for (const v of livePromos) {
    const sid = String(v.id || "");
    if (!sid) continue;
    const key = dedupeKey(CONTENT_SOURCE_PROMOTION_VIDEO, sid);
    if (dedupe.has(key)) continue;
    try {
      await svc.entities.Notification.create({
        type: "general",
        title: PROMO_AUTO_TITLE,
        message: String(v.title || "").slice(0, 500),
        target_type: "all",
        target_levels: [],
        target_user_ids: [],
        status: "sent",
        source_type: CONTENT_SOURCE_PROMOTION_VIDEO,
        source_id: sid,
        link_url: "/",
        sent_at: new Date().toISOString(),
      });
      dedupe.add(key);
      created++;
    } catch {
      // 무시
    }
  }

  return { created };
}

/**
 * 테스트 전용 throttle 리셋.
 */
export function __resetEnsureThrottleForTests(): void {
  lastEnsureMs = 0;
}

// (isActiveNotification/isNotificationForLevel 재내보내: markNewsNotificationsRead에서 사용)
export { isActiveNotification, isNotificationForLevel };