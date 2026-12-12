import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import {
  buildPreAssessment,
  validatePreAnswers,
} from "../../shared/levelTestPreAssessment.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 레벨테스트 사전 학습 경험 확인 저장(서버 권위).
 * - 저장 위치: 기존 UserProfile(사용자 정보) — 신규 엔티티를 만들지 않는다.
 * - 최초 응답(level_test_pre_first_json)은 최초 1회만 기록하고, 이후에는 최근 응답만 갱신한다.
 * - 응답 일시는 클라이언트 값을 신뢰하지 않고 서버 시각으로 기록한다.
 * - 시험 응시·채점·레벨 판정에는 어떤 값도 전달하지 않는다.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);
    const me = await base44.auth.me().catch(() => null);
    if (!me?.id) return json({ ok: false, error: "unauthenticated" }, 401);

    const body: any = await req.json().catch(() => ({}));
    const checked = validatePreAnswers(body?.answers);
    if (!checked.ok) return json({ ok: false, error: checked.error }, 400);

    const answeredAt = new Date().toISOString();
    const latest = { ...checked.answers, answeredAt };

    // 본인 프로필만 사용(관리자 계정은 전체가 반환될 수 있으므로 created_by_id로 고정)
    const all = await base44.entities.UserProfile.list("-created_date", 100);
    const before =
      (Array.isArray(all) ? all : []).find(
        (p: any) => String(p.created_by_id || "") === String(me.id)
      ) || null;

    const payload: Record<string, any> = {
      level_test_pre_answers_json: JSON.stringify(latest),
      level_test_pre_answered_at: answeredAt,
    };
    if (!before?.level_test_pre_first_json) {
      payload.level_test_pre_first_json = JSON.stringify(latest);
    }

    let saved: any;
    if (before) {
      saved = await base44.entities.UserProfile.update(before.id, payload);
    } else {
      // 프로필이 아직 없는 회원: 사전 확인 값만 담은 최소 프로필을 생성한다.
      saved = await base44.entities.UserProfile.create({
        nickname: "",
        ui_language: "ko",
        ranking_visibility: "public",
        profile_completed: false,
        schema_version: 1,
        ...payload,
      });
    }

    return json({
      ok: true,
      preAssessment: buildPreAssessment({
        latestJson: saved?.level_test_pre_answers_json,
        firstJson: saved?.level_test_pre_first_json,
        answeredAt: saved?.level_test_pre_answered_at,
      }),
      profile: saved,
    });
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