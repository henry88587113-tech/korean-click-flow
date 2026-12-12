// 관리자 전용: 전체 학습자 학습 성장 분석 통합 조회 (V2: 분석 대상 필터 지원).
// GameSession(완료 세션) 전체를 서버에서 집계하여 브라우저 계산 부하를 없앤다.
// ── 분석 대상(audience) 분류 정책:
//   - 관리자 명시 지정 태그(AnalyticsUserTag)가 있으면 해당 분류를 따른다.
//   - 태그가 없으면 User.role 기반 자동 분류: role='admin' → 테스트/내부, 그 외 → 실제 학습자.
//   - audience: "learner"(실제 학습자, 기본값) | "all"(전체) | "internal"(테스트/내부)
// 응답: audience/audienceCounts/overview(KPI+표본수 N)/weeklySeries/playBins(N+표본 부족)/rows(학생별 성장표)

import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  GROWTH_CONFIG,
  isValidGrowthSession,
  computeUserGrowth,
  computeCohortOverview,
  buildWeeklySeries,
  buildPlayBinStats,
} from "../../shared/learningGrowth.ts";
import { effectiveOwnerId } from "../../shared/ownerId.ts";

const AUDIENCES = new Set(["learner", "all", "internal"]);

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

// 계정 분류: 명시 태그 우선, 없으면 role 기반 자동 분류
function classifyUser(user, tag) {
  if (tag?.user_type === "internal") return { userType: "internal", source: "tag" };
  if (tag?.user_type === "learner") return { userType: "learner", source: "tag" };
  if (user?.role === "admin") return { userType: "internal", source: "role" };
  return { userType: "learner", source: "default" };
}

export default async function (req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ ok: false, error: "forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const audience = AUDIENCES.has(String(body?.audience)) ? String(body.audience) : "learner";

    const svc = base44.asServiceRole;
    const [sessions, users, profiles, accountStatuses, tags] = await Promise.all([
      fetchAllPages((skip) =>
        svc.entities.GameSession.filter(
          { completion_status: GROWTH_CONFIG.COMPLETION_STATUS },
          "created_date",
          GROWTH_CONFIG.PAGE_SIZE,
          skip
        )
      ),
      fetchAllPages((skip) =>
        svc.entities.User.filter({}, "created_date", GROWTH_CONFIG.PAGE_SIZE, skip)
      ),
      fetchAllPages((skip) =>
        svc.entities.UserProfile.filter({}, "created_date", GROWTH_CONFIG.PAGE_SIZE, skip)
      ),
      fetchAllPages((skip) =>
        svc.entities.UserAccountStatus.filter({}, "created_date", GROWTH_CONFIG.PAGE_SIZE, skip)
      ),
      fetchAllPages((skip) =>
        svc.entities.AnalyticsUserTag.filter({}, "created_date", GROWTH_CONFIG.PAGE_SIZE, skip)
      ),
    ]);

    // 표시 정보 매핑
    const userMap = {};
    for (const u of users) userMap[String(u.id)] = u;
    const profileMap = {};
    for (const p of profiles) profileMap[String(p.created_by_id)] = p;
    const statusMap = {};
    for (const s of accountStatuses) statusMap[String(s.owner_user_id)] = s;
    const tagMap = {};
    for (const t of tags) tagMap[String(t.owner_user_id)] = t;

    // 사용자별 세션 그룹핑
    const sessionsByUser = {};
    for (const s of sessions) {
      const uid = String(effectiveOwnerId(s) || "");
      if (!uid) continue;
      if (!sessionsByUser[uid]) sessionsByUser[uid] = [];
      sessionsByUser[uid].push(s);
    }

    // 계정 분류 및 분석 대상 필터
    const classified = {};
    const audienceCounts = { learner: 0, internal: 0 };
    for (const uid of Object.keys(sessionsByUser)) {
      const c = classifyUser(userMap[uid] || {}, tagMap[uid] || null);
      classified[uid] = c;
      if (c.userType === "internal") audienceCounts.internal += 1;
      else audienceCounts.learner += 1;
    }
    const included = (uid) => {
      if (audience === "all") return true;
      const t = classified[uid]?.userType;
      return audience === "learner" ? t === "learner" : t === "internal";
    };

    const rows = [];
    const growths = [];
    const validByUser = {};
    for (const uid of Object.keys(sessionsByUser)) {
      if (!included(uid)) continue;
      const arr = sessionsByUser[uid];
      const g = computeUserGrowth(arr);
      growths.push(g);
      validByUser[uid] = arr.filter(isValidGrowthSession);

      const u = userMap[uid] || {};
      const p = profileMap[uid] || {};
      const st = statusMap[uid] || {};
      const c = classified[uid];
      const games = new Set();
      const difficulties = new Set();
      for (const s of arr) {
        for (const gm of Array.isArray(s.game_types) ? s.game_types : []) games.add(gm);
        if (s.difficulty) difficulties.add(s.difficulty);
      }
      rows.push({
        userId: uid,
        name: u.full_name || p.nickname || u.email || "학습자",
        email: u.email || "",
        country: p.country_code || "",
        level: st.current_level || "",
        userType: c.userType,
        userTypeSource: c.source,
        games: [...games],
        difficulties: [...difficulties],
        totalPlays: g.totalPlays,
        learningDays: g.learningDays,
        firstDate: g.firstDate,
        lastDate: g.lastDate,
        periodDays: g.periodDays,
        baselineScore: g.baseline.avgScore,
        currentScore: g.current.avgScore,
        scoreChange: g.scoreChange,
        baselineAcc: g.baseline.avgAcc,
        currentAcc: g.current.avgAcc,
        accChange: g.accChange,
        baselineSecPerQ: g.baseline.avgSecPerQ,
        currentSecPerQ: g.current.avgSecPerQ,
        secChange: g.secChange,
        status: g.status,
        ceiling: g.ceiling,
        comparableGroups: g.comparableGroups,
        confidence: g.confidence,
      });
    }

    // 최근 학습 순 기본 정렬
    rows.sort((a, b) => (b.lastDate || "").localeCompare(a.lastDate || ""));

    const overview = computeCohortOverview(growths);
    const weeklySeries = buildWeeklySeries(validByUser);
    const playBins = buildPlayBinStats(growths);

    return Response.json({
      ok: true,
      audience,
      audienceCounts,
      overview,
      weeklySeries,
      playBins,
      rows,
      totalMembers: users.length,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json({ ok: false, error: error?.message || "internal_error" }, { status: 500 });
  }
}