import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { computeGlobalRanking } from "../../shared/rankingUtils.ts";
import { effectiveOwnerId } from "../../shared/ownerId.ts";

// 전체 사용자 공개 랭킹 조회 (읽기 전용)
// - 인증 불필요(비로그인도 목록 조회 가능). 로그인 시 본인 순위(isCurrentUser/myRank) 포함.
// - 개인정보(이메일/실명/전화/내부 ID/권한)는 절대 노출하지 않는다.
// - ranking_visibility === "public" 인 학습자만 공개 목록에 노출된다.
// - 기존 점수 계산·데이터 모델·getGameRanking 함수는 변경하지 않는다.

const MAX_PAGES = 100;
const PAGE_SIZE = 500;
const RANKING_LIST_LIMIT = 100;

const VALID_TABS = ["overall", "single", "relay", "korean", "country"];

// 한국어 학습 게임 코드 (gameCatalog의 이용 가능 게임과 동일).
// 현재 말문클릭의 모든 게임은 한국어 학습 콘텐츠로 구성되어 있다.
// LearningSession에 language 필드가 없으므로 game ID로 한국어 게임을 판별한다.
// 향후 비한국어 게임이 추가되면 이 목록에서 제외하면 된다.
const KOREAN_GAME_CODES = new Set([
  "typing",
  "fill_blank",
  "sentence_order",
  "tikitaka",
  "listening",
  "listening_dictation",
]);

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function normalizeTab(tab: unknown): string {
  const t = String(tab || "overall");
  return VALID_TABS.includes(t) ? t : "overall";
}

function round1(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10) / 10;
}

function achievedAtMs(e: any): number {
  return e?.comprehensiveAchievedAt ? new Date(e.comprehensiveAchievedAt).getTime() || 0 : 0;
}

// 종합 비교값이 완전히 같으면 공동 순위 (rankingUtils.sameComprehensiveRank 와 동일 기준)
function sameRank(a: any, b: any): boolean {
  return (
    a.comprehensiveScore === b.comprehensiveScore &&
    a.comprehensiveAccuracy === b.comprehensiveAccuracy &&
    a.comprehensiveActiveDurationSeconds === b.comprehensiveActiveDurationSeconds &&
    achievedAtMs(a) === achievedAtMs(b)
  );
}

// 정렬된 엔트리에 경쟁 순위(1,2,2,4) 부여
function assignRanks(entries: any[]): any[] {
  let currentRank = 0;
  let sameCount = 0;
  let prev: any = null;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (prev !== null && sameRank(prev, e)) {
      sameCount++;
    } else {
      currentRank = currentRank + sameCount + 1;
      sameCount = 0;
      prev = e;
    }
    e.rank = currentRank;
  }
  return entries;
}

async function fetchAll(
  asServiceRole: any,
  entity: string,
  query: Record<string, unknown>,
  fields?: string[]
): Promise<any[]> {
  const out: any[] = [];
  let skip = 0;
  for (let page = 0; page < MAX_PAGES; page++) {
    const batch = await asServiceRole.entities[entity].filter(
      query,
      "created_date",
      PAGE_SIZE,
      skip,
      fields
    );
    const safe = Array.isArray(batch) ? batch : [];
    out.push(...safe);
    if (safe.length < PAGE_SIZE) break;
    skip += PAGE_SIZE;
  }
  return out;
}

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);

    // 선택적 인증 — 비로그인도 목록은 볼 수 있다.
    let currentUserId: string | null = null;
    try {
      const u = await base44.auth.me();
      if (u && u.id) currentUserId = u.id;
    } catch {
      currentUserId = null;
    }

    let payload: any = {};
    try {
      payload = await req.json();
    } catch {
      payload = {};
    }
    const tab = normalizeTab(payload.tab);
    const country = tab === "country" ? String(payload.country || "").trim() : "";

    // 1) 모든 랭킹 대상 LearningSession (asServiceRole)
    // 누적 랭킹(V1): ranking_eligible 필터 제거 → 릴레이(ranking_eligible=false)도 포함.
    // completion_status=completed + 중복 제거는 computeGlobalRanking에서 처리한다.
    const sessions = await fetchAll(
      base44.asServiceRole,
      "LearningSession",
      { completion_status: "completed" },
      [
        "created_by_id",
        "owner_user_id",
        "session_mode",
        "game_types",
        "difficulty",
        "ranking_points",
        "accuracy_percent",
        "correct_count",
        "total_questions",
        "active_duration_seconds",
        "ended_at",
        "completion_status",
        "ranking_eligible",
        "scoring_version",
        "client_learning_session_id",
        "created_date",
      ]
    );

    // 2) 세션 모드 필터 (단판/릴레이). 한국어·국가별·종합은 전체 세션 사용.
    let filteredSessions = sessions;
    if (tab === "single") {
      filteredSessions = sessions.filter((s: any) => s?.session_mode === "single");
    } else if (tab === "relay") {
      filteredSessions = sessions.filter((s: any) => s?.session_mode === "relay");
    } else if (tab === "korean") {
      // 한국어 학습 게임 세션만 집계 (game ID 기준). 모든 게임이 한국어 콘텐츠이므로 현재는 종합과 동일.
      filteredSessions = sessions.filter((s: any) => {
        const gt = Array.isArray(s?.game_types) ? s.game_types : [];
        return gt.length > 0 && gt.every((c: string) => KOREAN_GAME_CODES.has(c));
      });
    }

    // 3) 사용자별 플레이 수(탭 기준 세션 개수)
    const playCountMap = new Map<string, number>();
    for (const s of filteredSessions as any[]) {
      const uid = s ? effectiveOwnerId(s) : null;
      if (!uid) continue;
      playCountMap.set(uid, (playCountMap.get(uid) || 0) + 1);
    }

    // 4) 종합 랭킹 계산 (기존 shared 로직 재사용 — 점수·동점처리 동일)
    let entries = computeGlobalRanking(filteredSessions as any) as any[];

    // 5) 프로필·레벨 조인
    const profiles = await fetchAll(
      base44.asServiceRole,
      "UserProfile",
      {},
      ["created_by_id", "nickname", "profile_image_url", "country_code", "ranking_visibility"]
    );
    const profileMap = new Map<string, any>();
    for (const p of profiles as any[]) {
      if (p?.created_by_id && !profileMap.has(p.created_by_id)) {
        profileMap.set(p.created_by_id, p);
      }
    }

    const accountStatus = await fetchAll(
      base44.asServiceRole,
      "UserAccountStatus",
      {},
      ["owner_user_id", "current_level"]
    );
    const levelMap = new Map<string, string>();
    for (const a of accountStatus as any[]) {
      if (a?.owner_user_id && !levelMap.has(a.owner_user_id)) {
        levelMap.set(a.owner_user_id, String(a.current_level || ""));
      }
    }

    // 엔트리에 국가·공개여부 부착
    for (const e of entries) {
      const p = profileMap.get(e.userId);
      e.__country = p?.country_code || null;
      e.__visibility = p?.ranking_visibility || null;
    }

    // 관리자 계정 제외 — 공개 랭킹에는 일반 학습자만 표시 (User.role === "admin").
    // 관리자의 게임 기록·점수 데이터는 삭제하지 않고 응답에서만 제외한다.
    const adminUsers = await fetchAll(base44.asServiceRole, "User", {});
    const adminSet = new Set<string>();
    for (const u of adminUsers as any[]) {
      if (u?.role === "admin" && u?.id) adminSet.add(u.id);
    }
    entries = entries.filter((e: any) => !adminSet.has(e.userId));

    // 로그인 사용자 본인의 랭킹 공개 설정 (본인에게만 반환, 타인에게 노출 안 함)
    const myVisibility = currentUserId
      ? (profileMap.get(currentUserId)?.ranking_visibility || null)
      : null;

    // 국가별 드롭다운용 국가 목록 (관리자 제외·공개 학습자 기준, 국가 필터 적용 전)
    const countriesForDropdown = buildCountryList(entries, profileMap);

    // 6) 국가별 탭 — 선택 국가 내에서 재순위
    if (tab === "country") {
      if (!country) {
        return json({
          ok: true,
          tab,
          awaitingCountry: true,
          rankingList: [],
          totalPlayers: 0,
          myRank: null,
          myVisibility,
          emptyReason: null,
          countries: countriesForDropdown,
        });
      }
      entries = entries.filter((e: any) => e.__country === country);
      assignRanks(entries);
    }

    // 7) 공개 목록 — ranking_visibility === "public" 만 노출
    const publicEntries = entries.filter((e: any) => e.__visibility === "public");

    const rankingList = publicEntries.slice(0, RANKING_LIST_LIMIT).map((e: any) => {
      const p = profileMap.get(e.userId) || {};
      return {
        rank: e.rank,
        nickname: p.nickname || "학습자",
        profileImageUrl: p.profile_image_url || null,
        countryCode: p.country_code || null,
        level: levelMap.get(e.userId) || null,
        score: e.comprehensiveScore,
        accuracyPercent: round1(e.comprehensiveAccuracy || 0),
        activeDurationSeconds: e.comprehensiveActiveDurationSeconds,
        achievedAt: e.comprehensiveAchievedAt,
        gameCount: e.gameCount,
        playCount: playCountMap.get(e.userId) || 0,
        isCurrentUser: e.userId === currentUserId,
      };
    });

    // 8) 내 순위 — 본인은 공개 여부와 무관하게 자기 순위 확인 가능
    let myRank: any = null;
    if (currentUserId) {
      const idx = entries.findIndex((e: any) => e.userId === currentUserId);
      if (idx >= 0) {
        const me = entries[idx];
        const total = entries.length;
        const topPercent = total > 0 ? round1(((me.rank - 1) / total) * 100) : null;
        let nextScoreDiff: number | null = null;
        if (idx > 0) {
          const above = entries[idx - 1];
          nextScoreDiff = Math.max(0, above.comprehensiveScore - me.comprehensiveScore);
        }
        myRank = {
          rank: me.rank,
          score: me.comprehensiveScore,
          accuracyPercent: round1(me.comprehensiveAccuracy || 0),
          activeDurationSeconds: me.comprehensiveActiveDurationSeconds,
          achievedAt: me.comprehensiveAchievedAt,
          gameCount: me.gameCount,
          playCount: playCountMap.get(currentUserId) || 0,
          totalPlayers: total,
          topPercent,
          nextScoreDiff,
        };
      } else {
        myRank = {
          rank: null,
          score: 0,
          accuracyPercent: 0,
          activeDurationSeconds: 0,
          achievedAt: null,
          gameCount: 0,
          playCount: 0,
          totalPlayers: entries.length,
          topPercent: null,
          nextScoreDiff: null,
        };
      }
    }

    const emptyReason =
      entries.length === 0 ? "no_records" : publicEntries.length === 0 ? "no_public" : null;

    return json({
      ok: true,
      tab,
      awaitingCountry: false,
      rankingList,
      totalPlayers: publicEntries.length,
      myRank,
      myVisibility,
      emptyReason,
      countries: countriesForDropdown,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}

// 공개 학습자가 있는 국가 목록 (코드별 인원수, 내림차순)
function buildCountryList(entries: any[], profileMap: Map<string, any>): { code: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (e.__visibility !== "public") continue;
    const code = e.__country;
    if (!code) continue;
    counts.set(code, (counts.get(code) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count);
}