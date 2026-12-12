import { describe, it, expect, beforeEach } from "vitest";
import {
  ensureContentNotifications,
  __resetEnsureThrottleForTests,
  CONTENT_SOURCE_NOTICE,
  CONTENT_SOURCE_PROMOTION_VIDEO,
  NOTICE_AUTO_TITLE,
  PROMO_AUTO_TITLE,
} from "../../base44/shared/contentNotificationUtils.ts";
import { hasUnreadNews } from "@/lib/notificationUtils";

function makeFakeBase44({ notices = [], promos = [], notifications = [] } = {}) {
  const created: any[] = [];
  return {
    created,
    base44: {
      asServiceRole: {
        entities: {
          Notice: {
            list: async () => notices,
          },
          PromotionVideo: {
            list: async () => promos,
          },
          Notification: {
            list: async () => notifications,
            create: async (rec: any) => {
              created.push(rec);
              return { id: `n-${created.length}`, ...rec };
            },
          },
        },
      },
    },
  };
}

beforeEach(() => {
  __resetEnsureThrottleForTests();
});

describe("ensureContentNotifications — 공지사항 자동 알림", () => {
  it("공개된 새 공지에 대해 알림 1건을 생성한다", async () => {
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "ntc1", title: "여름 대회 안내", status: "published", isPublished: true, publishAt: "" }],
    });
    const r = await ensureContentNotifications(base44, { force: true });
    expect(r.created).toBe(1);
    expect(created.length).toBe(1);
    expect(created[0].source_type).toBe(CONTENT_SOURCE_NOTICE);
    expect(created[0].source_id).toBe("ntc1");
    expect(created[0].title).toBe(NOTICE_AUTO_TITLE);
    expect(created[0].message).toBe("여름 대회 안내");
    expect(created[0].link_url).toBe("/notices/ntc1");
    expect(created[0].target_type).toBe("all");
    expect(created[0].status).toBe("sent");
    expect(created[0].type).toBe("general");
  });

  it("임시저장(draft) 공지는 알림을 생성하지 않는다", async () => {
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "d1", title: "초안", status: "draft", isPublished: false, publishAt: "" }],
    });
    const r = await ensureContentNotifications(base44, { force: true });
    expect(r.created).toBe(0);
    expect(created.length).toBe(0);
  });

  it("비공개(isPublished=false) 공지는 알림을 생성하지 않는다", async () => {
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "u1", title: "비공개", status: "published", isPublished: false, publishAt: "" }],
    });
    await ensureContentNotifications(base44, { force: true });
    expect(created.length).toBe(0);
  });

  it("미래 예약 공개(publishAt > now)는 알림을 생성하지 않는다", async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "f1", title: "예약", status: "published", isPublished: true, publishAt: future }],
    });
    await ensureContentNotifications(base44, { force: true });
    expect(created.length).toBe(0);
  });

  it("과거/즉시 공개(publishAt <= now)는 알림을 생성한다", async () => {
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "p1", title: "과거공개", status: "published", isPublished: true, publishAt: past }],
    });
    await ensureContentNotifications(base44, { force: true });
    expect(created.length).toBe(1);
  });

  it("이미 같은 source_type+source_id 알림이 있으면 중복 생성하지 않는다", async () => {
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "ntc1", title: "공지", status: "published", isPublished: true, publishAt: "" }],
      notifications: [{ source_type: "notice", source_id: "ntc1" }],
    });
    const r = await ensureContentNotifications(base44, { force: true });
    expect(r.created).toBe(0);
    expect(created.length).toBe(0);
  });

  it("같은 공지를 다시 저장해도(force 재호출) 중복 알림이 생기지 않는다", async () => {
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "ntc1", title: "공지", status: "published", isPublished: true, publishAt: "" }],
    });
    await ensureContentNotifications(base44, { force: true });
    // 두 번째 호출: 이미 생성된 알림이 notifications에 반영되었다고 가정
    const fake2 = makeFakeBase44({
      notices: [{ id: "ntc1", title: "공지 수정", status: "published", isPublished: true, publishAt: "" }],
      notifications: [{ source_type: "notice", source_id: "ntc1" }],
    });
    const r2 = await ensureContentNotifications(fake2.base44, { force: true });
    expect(r2.created).toBe(0);
    expect(created.length).toBe(1);
  });
});

describe("ensureContentNotifications — 홍보영상 자동 알림", () => {
  it("공개된 새 홍보영상에 대해 알림 1건을 생성한다", async () => {
    const { base44, created } = makeFakeBase44({
      promos: [{ id: "pv1", title: "1분 학습법", status: "published", isPublished: true }],
    });
    const r = await ensureContentNotifications(base44, { force: true });
    expect(r.created).toBe(1);
    expect(created[0].source_type).toBe(CONTENT_SOURCE_PROMOTION_VIDEO);
    expect(created[0].source_id).toBe("pv1");
    expect(created[0].title).toBe(PROMO_AUTO_TITLE);
    expect(created[0].message).toBe("1분 학습법");
    expect(created[0].link_url).toBe("/");
  });

  it("임시저장/비공개 홍보영상은 알림을 생성하지 않는다", async () => {
    const { base44, created } = makeFakeBase44({
      promos: [
        { id: "d1", title: "초안", status: "draft", isPublished: false },
        { id: "u1", title: "비공개", status: "published", isPublished: false },
      ],
    });
    await ensureContentNotifications(base44, { force: true });
    expect(created.length).toBe(0);
  });

  it("같은 홍보영상을 다시 저장해도 중복 알림이 생기지 않는다", async () => {
    const { base44, created } = makeFakeBase44({
      promos: [{ id: "pv1", title: "영상", status: "published", isPublished: true }],
    });
    await ensureContentNotifications(base44, { force: true });
    const fake2 = makeFakeBase44({
      promos: [{ id: "pv1", title: "영상 제목 수정", status: "published", isPublished: true }],
      notifications: [{ source_type: "promotion_video", source_id: "pv1" }],
    });
    const r2 = await ensureContentNotifications(fake2.base44, { force: true });
    expect(r2.created).toBe(0);
    expect(created.length).toBe(1);
  });
});

describe("ensureContentNotifications — 혼합·throttle", () => {
  it("공지와 홍보영상이 모두 공개되면 2건이 생성된다", async () => {
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "ntc1", title: "공지", status: "published", isPublished: true, publishAt: "" }],
      promos: [{ id: "pv1", title: "영상", status: "published", isPublished: true }],
    });
    const r = await ensureContentNotifications(base44, { force: true });
    expect(r.created).toBe(2);
    expect(created.length).toBe(2);
  });

  it("throttle: force 없이 60초 이내 재호출은 생성을 건너뛴다", async () => {
    const { base44, created } = makeFakeBase44({
      notices: [{ id: "ntc1", title: "공지", status: "published", isPublished: true, publishAt: "" }],
    });
    const r1 = await ensureContentNotifications(base44); // force=false, 첫 호출 실행
    expect(r1.created).toBe(1);
    // 새 공지가 추가되어도 throttle로 인해 60초 이내엔 생성 안 함
    const fake2 = makeFakeBase44({
      notices: [
        { id: "ntc1", title: "공지", status: "published", isPublished: true, publishAt: "" },
        { id: "ntc2", title: "공지2", status: "published", isPublished: true, publishAt: "" },
      ],
      notifications: [{ source_type: "notice", source_id: "ntc1" }],
    });
    const r2 = await ensureContentNotifications(fake2.base44); // force=false, throttled
    expect(r2.throttled).toBe(true);
    expect(r2.created).toBe(0);
    expect(created.length).toBe(1);
  });
});

describe("hasUnreadNews — 공지사항 메뉴 배지 계산(순수)", () => {
  it("알림이 없으면 false", () => {
    expect(hasUnreadNews([])).toBe(false);
    expect(hasUnreadNews(undefined)).toBe(false);
  });

  it("읽지 않은 자동 '새 소식' 알림이 있으면 true", () => {
    expect(hasUnreadNews([{ sourceType: "notice", isRead: false }])).toBe(true);
    expect(hasUnreadNews([{ sourceType: "promotion_video", isRead: false }])).toBe(true);
  });

  it("이미 읽은 자동 알림만 있으면 false", () => {
    expect(hasUnreadNews([{ sourceType: "notice", isRead: true }])).toBe(false);
  });

  it("일반 알림(출처 없음)이 읽지 않아도 배지에 영향 없음", () => {
    expect(hasUnreadNews([{ sourceType: null, isRead: false }])).toBe(false);
    expect(hasUnreadNews([{ isRead: false }])).toBe(false);
  });

  it("자동 알림 1개 미확인 + 일반 알림 여러 개 → true", () => {
    expect(
      hasUnreadNews([
        { sourceType: null, isRead: false },
        { sourceType: null, isRead: true },
        { sourceType: "notice", isRead: false },
      ])
    ).toBe(true);
  });

  it("모두 읽은 상태면 false", () => {
    expect(
      hasUnreadNews([
        { sourceType: "notice", isRead: true },
        { sourceType: "promotion_video", isRead: true },
        { sourceType: null, isRead: false },
      ])
    ).toBe(false);
  });
});