import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";
import { restoreDraftValuesFromRecord } from "../../shared/surveyValidation.ts";
import { filterByOwner } from "../../shared/ownerId.ts";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

// 서버에서 직접 필터 조회 — 전체 세션을 가져온 뒤 JS로 사용자 필터링하지 않는다.
async function countUserGames(base44: any, userId: string): Promise<number> {
  // 소유자 스코프 dual-filter(legacy created_by_id + new owner_user_id).
  const sessions = await filterByOwner(
    base44.asServiceRole.entities.LearningSession,
    userId,
    { completion_status: "completed" },
    "-created_date", 1000, 0,
    ["id"]
  );
  return sessions.length;
}

async function findUserResponse(base44: any, userId: string, surveyId: string) {
  const res = await base44.asServiceRole.entities.SurveyResponse.filter(
    { owner_user_id: userId, survey_id: surveyId, status: "completed" },
    "-created_date", 10, 0
  );
  const arr = Array.isArray(res) ? res : [];
  return arr[0] || null;
}

async function findUserDraft(base44: any, userId: string, surveyId: string) {
  const res = await base44.asServiceRole.entities.SurveyResponse.filter(
    { owner_user_id: userId, survey_id: surveyId, status: "in_progress" },
    "-created_date", 1, 0
  );
  const arr = Array.isArray(res) ? res : [];
  return arr[0] || null;
}

async function findSurvey(base44: any, idOrSlug: string) {
  let survey: any = null;
  try { survey = await base44.asServiceRole.entities.Survey.get(idOrSlug); } catch {}
  if (!survey) {
    const bySlug = await base44.asServiceRole.entities.Survey.filter({ link_slug: idOrSlug }, "-created_date", 1, 0);
    survey = Array.isArray(bySlug) && bySlug[0] ? bySlug[0] : null;
  }
  return survey;
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    let user: any = null;
    try { user = await base44.auth.me(); } catch {}
    const isAuthed = !!user?.id;

    const body = await req.json().catch(() => ({}));

    // 게임 시작 전 필수 설문 확인(로그인 필요).
    // 이 조회 자체가 실패하면 게임 차단이 아닌 pending=false(진입 허용)로 응답하는
    // 것은 프론트 게이트(usePendingSurvey)의 fail-open 정책이 담당한다.
    if (body.check_pending_required === true) {
      if (!isAuthed) return json({ ok: false, error: "unauthenticated" }, 401);
      const surveys = await base44.asServiceRole.entities.Survey.filter(
        { status: "active", is_required: true },
        "-created_date", 50, 0
      );
      const arr = Array.isArray(surveys) ? surveys : [];
      const gameCount = await countUserGames(base44, user.id);
      for (const sv of arr) {
        const min = Number(sv.target_min_game_count) || 3;
        if (gameCount < min) continue;
        const completed = await findUserResponse(base44, user.id, sv.id);
        if (!completed) {
          return json({
            ok: true,
            pending: true,
            survey: { id: sv.id, title: sv.title, link_slug: sv.link_slug, is_required: sv.is_required, target_min_game_count: min },
            gameCount,
            eligible: true,
          });
        }
      }
      return json({ ok: true, pending: false, gameCount });
    }

    // 특정 설문 상태(설문 페이지 로드) — 임시저장(in_progress) 복원 정보 포함
    const ref = String(body.survey_id || body.slug || "");
    if (!ref) return json({ ok: false, error: "survey_id_required" }, 400);
    const survey = await findSurvey(base44, ref);
    if (!survey) return json({ ok: false, error: "survey_not_found" }, 404);

    const min = Number(survey.target_min_game_count) || 3;
    if (!isAuthed) {
      return json({
        ok: true,
        survey: { id: survey.id, title: survey.title, description: survey.description, link_slug: survey.link_slug, is_required: survey.is_required, target_min_game_count: min, status: survey.status },
        gameCount: 0,
        eligible: false,
        alreadyCompleted: false,
        draft: null,
      });
    }
    const gameCount = await countUserGames(base44, user.id);
    const myResponse = await findUserResponse(base44, user.id, survey.id);
    // 임시저장 복원 — completed가 있으면 draft를 노출하지 않는다(기존 응답 보호)
    const draft = myResponse ? null : await findUserDraft(base44, user.id, survey.id);

    return json({
      ok: true,
      survey: { id: survey.id, title: survey.title, description: survey.description, link_slug: survey.link_slug, is_required: survey.is_required, target_min_game_count: min, status: survey.status },
      gameCount,
      eligible: gameCount >= min,
      alreadyCompleted: !!myResponse,
      draft: draft
        ? { started_at: draft.started_at || null, values: restoreDraftValuesFromRecord(draft) }
        : null,
    });
  } catch (e) {
    return json({ ok: false, error: "internal_error", message: e instanceof Error ? e.message : "unknown" }, 500);
  }
}