// 개인 학습 성장 리포트 조회.
// - payload.userId 없음: 본인 리포트 (로그인 필수)
// - payload.userId 있음: 관리자만 해당 학생 리포트 조회 가능
// 응답: growth(전체/그룹 성장) / timeline(시계열) / periods(7일·30일·전체 요약)

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  GROWTH_CONFIG,
  computeUserGrowth,
  buildTimeline,
  computePeriodSummaries,
} from "../../shared/learningGrowth.ts";

async function fetchAllPages(fetchPage) {
  const all = [];
  const seen = new Set();
  for (let page = 0; page < GROWTH_CONFIG.MAX_PAGES; page++) {
    const batch = await fetchPage(page * GROWTH_CONFIG.PAGE_SIZE);
    const arr = Array.isArray(batch) ? batch : [];
    for (const item of arr) {
      if (item?.id && !seen.has(item.id)) {
        seen.add(item.id);
        all.push(item);
      }
    }
    if (arr.length < GROWTH_CONFIG.PAGE_SIZE) break;
  }
  return all;
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me();
    if (!me) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    let targetId = String(me.id);
    let targetName = me.full_name || me.email || "";

    if (body?.userId && String(body.userId) !== String(me.id)) {
      if (me.role !== "admin") {
        return Response.json({ ok: false, error: "forbidden" }, { status: 403 });
      }
      targetId = String(body.userId);
      const found = await base44.asServiceRole.entities.User.filter(
        { id: targetId }, "created_date", 1, 0
      );
      const u = Array.isArray(found) && found[0] ? found[0] : null;
      targetName = u ? (u.full_name || u.email || "") : "";
    }

    // 소유자 스코프 dual-filter: legacy(created_by_id) + new(owner_user_id) 세션을
    // 모두 페이징 조회한다(service-role, owner-scoped 쿼리라 데이터 누출 없음).
    const [legacySessions, ownerSessions] = await Promise.all([
      fetchAllPages((skip) =>
        base44.asServiceRole.entities.GameSession.filter(
          { created_by_id: targetId, completion_status: GROWTH_CONFIG.COMPLETION_STATUS },
          "created_date",
          GROWTH_CONFIG.PAGE_SIZE,
          skip
        )
      ),
      fetchAllPages((skip) =>
        base44.asServiceRole.entities.GameSession.filter(
          { owner_user_id: targetId, completion_status: GROWTH_CONFIG.COMPLETION_STATUS },
          "created_date",
          GROWTH_CONFIG.PAGE_SIZE,
          skip
        )
      ),
    ]);
    const seenSessionIds = new Set<string>();
    const sessions: any[] = [];
    for (const arr of [legacySessions, ownerSessions]) {
      for (const item of Array.isArray(arr) ? arr : []) {
        if (item?.id && !seenSessionIds.has(item.id)) {
          seenSessionIds.add(item.id);
          sessions.push(item);
        }
      }
    }

    const growth = computeUserGrowth(sessions);
    const timeline = buildTimeline(sessions);
    const periods = computePeriodSummaries(growth, sessions);

    return Response.json({ ok: true, name: targetName, growth, timeline, periods });
  } catch (error) {
    return Response.json({ ok: false, error: error?.message || "internal_error" }, { status: 500 });
  }
}