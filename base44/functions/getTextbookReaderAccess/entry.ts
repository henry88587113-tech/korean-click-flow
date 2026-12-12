import { createClientFromRequest } from "npm:@base44/sdk@0.8.52";
import {
  judgeTextbookAccess,
  shouldRecordView,
} from "../../shared/textbookCatalog.ts";
import {
  getActiveListenRepeatBookMap,
  getActiveListenRepeatStepsFlat,
  summarizeStepsByBook,
  buildListenRepeatAvailability,
} from "../../shared/listenRepeatTextbook.ts";

/**
 * 교재 Reader 접근 Backend Function.
 * 1) slug로 published 교재 조회(asServiceRole — 일반 사용자는 Textbook Entity 직접 읽기 불가)
 * 2) 로그인 여부·access_type 확인
 * 3) member/premium 권한을 서버에서 판정(클라이언트 premium 값 신뢰 금지)
 * 4) 허용 시에만 reader_url(외부 뷰어 URL)을 반환하고 실제 열람 기록 처리
 * 5) 거절 시 reason(LOGIN_REQUIRED / PREMIUM_REQUIRED / NOT_FOUND)만 반환
 *
 * 외부 뷰어 URL은 이 응답 외부로는 절대 노출되지 않는다(카탈로그·HTML·query string 금지).
 * 참고: 외부 Heyzine iframe을 사용하는 한 브라우저 개발자도구 수준의 100% 은닉은 불가능하며,
 * 이 기능의 목표는 사이트 주소 유지 + 화면/카탈로그/API 노출 차단이다.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") {
      return Response.json({ ok: false, error: "method_not_allowed" }, { status: 405 });
    }
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const slug = String(body?.slug || "").trim();
    if (!slug) {
      return Response.json({ ok: false, error: "slug_required" }, { status: 400 });
    }

    const records = await base44.asServiceRole.entities.Textbook.filter(
      { slug },
      "-created_date",
      5,
      0
    );
    const textbook = records[0];
    if (!textbook || !textbook.is_published) {
      return Response.json({ ok: true, allowed: false, reason: "NOT_FOUND" });
    }

    let user: any = null;
    try {
      user = await base44.auth.me();
    } catch {
      user = null;
    }

    let accountStatus: any = null;
    if (user && user.id) {
      const statuses = await base44.asServiceRole.entities.UserAccountStatus.filter(
        { owner_user_id: user.id },
        "-created_date",
        1,
        0
      );
      accountStatus = statuses[0] || null;
    }

    const decision = judgeTextbookAccess(textbook, { user, accountStatus });
    if (!decision.allowed) {
      return Response.json({
        ok: true,
        allowed: false,
        reason: decision.reason,
        access_type: textbook.access_type,
      });
    }

    // 실제 열람 기록(30분 중복 방지). 기록 실패는 Reader 제공을 막지 않는다.
    await recordTextbookView(base44, textbook, {
      userId: user?.id ? String(user.id) : "",
      sessionKey: String(body?.viewer_session_key || ""),
    });

    const readerUrl =
      textbook.viewer_type === "heyzine" ? String(textbook.external_embed_url || "") : "";

    // 듣고 따라 말하기 연결 상태(배치 조회). 활성 STEP이 1개 이상일 때만 듣기 가능.
    // 문장 원문은 여기서 절대 반환하지 않는다(official 모드에서 getListenRepeatOfficialContent가
    // 접근권한을 다시 판정한 뒤 제공).
    let listenAvailability: Record<string, unknown> = {};
    try {
      const service = base44.asServiceRole;
      const bookMap = await getActiveListenRepeatBookMap(service, [textbook.id]);
      const steps = await getActiveListenRepeatStepsFlat(
        service,
        [...bookMap.values()].map((b: any) => b.id)
      );
      listenAvailability = buildListenRepeatAvailability(
        textbook.id,
        bookMap,
        summarizeStepsByBook(steps)
      );
    } catch {
      listenAvailability = {};
    }

    return Response.json({
      ok: true,
      allowed: true,
      textbook: {
        id: textbook.id,
        slug: textbook.slug,
        title: textbook.title,
        level: textbook.level,
        level_label: textbook.level_label || "",
        series_name: textbook.series_name || "",
        viewer_type: textbook.viewer_type,
        access_type: textbook.access_type,
        view_count: Number(textbook.view_count || 0),
        ...listenAvailability,
      },
      reader_url: readerUrl,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 }
    );
  }
}

/**
 * 열람 기록 + view_count 증가. 30분 내 동일 사용자(또는 게스트 동일 세션 키)의
 * 반복 열람은 1회로 처리한다. 클라이언트는 view_count를 직접 보낼 수 없다.
 */
async function recordTextbookView(base44: any, textbook: any, opts: { userId: string; sessionKey: string }) {
  try {
    const now = new Date();
    const cutoff = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
    const ownerUserId = opts.userId;

    if (ownerUserId) {
      const recent = await base44.asServiceRole.entities.TextbookView.filter(
        { textbook_id: textbook.id, owner_user_id: ownerUserId, viewed_at: { $gte: cutoff } },
        "-viewed_at",
        1,
        0
      );
      if (recent.length > 0) return;
    } else if (opts.sessionKey) {
      const recent = await base44.asServiceRole.entities.TextbookView.filter(
        {
          textbook_id: textbook.id,
          owner_user_id: "",
          viewer_session_key: opts.sessionKey,
          viewed_at: { $gte: cutoff },
        },
        "-viewed_at",
        1,
        0
      );
      if (recent.length > 0) return;
    }

    await base44.asServiceRole.entities.TextbookView.create({
      textbook_id: textbook.id,
      textbook_slug: textbook.slug,
      owner_user_id: ownerUserId,
      viewer_session_key: ownerUserId ? "" : opts.sessionKey,
      is_authenticated: !!ownerUserId,
      viewed_at: now.toISOString(),
      source: "reader_page",
    });
    await base44.asServiceRole.entities.Textbook.updateMany(
      { id: textbook.id },
      { $inc: { view_count: 1 } }
    );
  } catch {
    // 열람 통계 실패는 무시하고 Reader를 계속 제공한다.
  }
}