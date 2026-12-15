import { createClientFromRequest } from "npm:@base44/sdk";

/**
 * 게임 접근 권한 서버 검증 Backend Function.
 * 클라이언트 UI 잠금만으로 끝내지 않고 서버에서도 로그인 여부·프로필 완성·회원 등급·게임 권한을 검증한다.
 * 클라이언트가 넘긴 profile_completed / premium 값을 신뢰하지 않고
 * 실제 UserProfile과 UserAccountStatus를 서버에서 조회해 판정한다.
 *
 * 입력: { game_code: string }
 * 응답:
 *   - 게스트: { ok, allowed, membership:"GUEST", profile_complete:false, guest_allowed_games, reason? }
 *   - 로그인: { ok, allowed, membership, profile_complete, missing_fields?, reason? }
 *     - 프로필 미완료: allowed=false, reason="PROFILE_INCOMPLETE", missing_fields
 *     - 완료: allowed=true
 */

const GUEST_ALLOWED_GAMES = [
  "typing",
  "sentence_order",
  "fill_blank",
  "tikitaka",
  "listening",
  "topik_exam",
];

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
    const base44 = createClientFromRequest(req);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    const gameCode = String(body?.game_code || "").toLowerCase();
    if (!gameCode) return json({ ok: false, error: "game_code_required" }, 400);

    // 1. 로그인 여부
    let user: any = null;
    try {
      user = await base44.auth.me();
    } catch {
      user = null;
    }

    // 2. 게스트 — 5판 제한은 클라이언트(localStorage) 기반(서버 계정이 없으므로).
    //    서버는 허용 게임 목록만 판정한다.
    if (!user || !user.id) {
      const allowed = GUEST_ALLOWED_GAMES.includes(gameCode);
      return json({
        ok: true,
        allowed,
        membership: "GUEST",
        profile_complete: false,
        reason: allowed ? null : "GUEST_GAME_NOT_ALLOWED",
        guest_allowed_games: GUEST_ALLOWED_GAMES,
      });
    }

    // 3. 로그인 회원 — 서버 권위 조회(asServiceRole)
    const [profiles, statuses] = await Promise.all([
      base44.asServiceRole.entities.UserProfile.filter(
        { created_by_id: user.id },
        "-created_date",
        10,
        0
      ),
      base44.asServiceRole.entities.UserAccountStatus.filter(
        { owner_user_id: user.id },
        "-created_date",
        10,
        0
      ),
    ]);

    const profile = (profiles as Record<string, unknown>[])[0] || null;
    const accountStatus = (statuses as Record<string, unknown>[])[0] || null;

    // 4. 회원 등급 (서버 판정)
    let membership = "FREE";
    if (user.role === "admin") membership = "ADMIN";
    else if (accountStatus && accountStatus.free_education_student) membership = "FREE_EDUCATION";
    else if (accountStatus && accountStatus.premium_status === "premium") membership = "PREMIUM";

    // 관리자는 프로필 필수 입력 과정에서 제외한다.
    if (membership === "ADMIN") {
      return json({
        ok: true,
        allowed: true,
        membership: "ADMIN",
        profile_complete: true,
        reason: null,
      });
    }

    // 5. 프로필 완성 (서버 판정, 클라이언트 값 신뢰 금지)
    const missing: string[] = [];
    if (!profile || !String(profile.profile_image_url || "").trim()) {
      missing.push("profile_image");
    }
    const officialName = String(
      (profile as any)?.english_name || (profile as any)?.nickname || ""
    ).trim();
    if (!officialName) missing.push("official_name");
    if (!profile || !String(profile.country_code || "").trim()) {
      missing.push("country");
    }
    // native_language·ui_language는 게임 시작 선택 항목(저장·동기화는 유지).
    const profileComplete = missing.length === 0;

    // 6. 프로필 미완료 → 게임 시작 차단
    if (!profileComplete) {
      return json({
        ok: true,
        allowed: false,
        membership,
        profile_complete: false,
        missing_fields: missing,
        reason: "PROFILE_INCOMPLETE",
      });
    }

    // 7. 프로필 완료 → 허용 (현재 모든 게임은 무료 회원에게 개방;
    //    프리미엄 전용 게임은 없으므로 게임 단위 프리미엄 판정은 생략)
    return json({
      ok: true,
      allowed: true,
      membership,
      profile_complete: true,
      reason: null,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}