import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

/** 실제 누적 게임 이용 횟수 → 구간 라벨(submitSurveyResponse와 동일 기준) */
function bucketGameCount(n: any): string {
  const v = Number(n);
  if (!Number.isFinite(v)) return "";
  if (v <= 5) return "3~5회";
  if (v <= 10) return "6~10회";
  if (v <= 20) return "11~20회";
  return "20회 이상";
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    const body = await req.json().catch(() => ({}));
    const surveyId = String(body.survey_id || "");
    if (!surveyId) return json({ ok: false, error: "survey_id_required" }, 400);

    let survey: any = null;
    try { survey = await base44.asServiceRole.entities.Survey.get(surveyId); } catch {}
    if (!survey) return json({ ok: false, error: "survey_not_found" }, 404);

    const responses = await base44.asServiceRole.entities.SurveyResponse.filter(
      { survey_id: survey.id, status: "completed" },
      "-completed_at", 5000, 0
    );
    let rows = Array.isArray(responses) ? responses : [];

    // 필터 적용(서버 사이드 후필터)
    const f = body.filters && typeof body.filters === "object" ? body.filters : {};
    if (f.country) rows = rows.filter((r: any) => r.country_code === f.country || r.country === f.country);
    if (f.age_group) rows = rows.filter((r: any) => r.age_group === f.age_group);
    if (f.korean_level) rows = rows.filter((r: any) => r.korean_level === f.korean_level);
    if (f.game_play_count) rows = rows.filter((r: any) => (bucketGameCount(r.game_play_count_at_survey) || r.game_play_count || "") === f.game_play_count);
    if (f.paid_willingness) rows = rows.filter((r: any) => r.paid_willingness === f.paid_willingness);
    if (f.battlelingo_willingness) rows = rows.filter((r: any) => r.battlelingo_willingness === f.battlelingo_willingness);
    if (f.date_from) rows = rows.filter((r: any) => (r.completed_date || "") >= f.date_from);
    if (f.date_to) rows = rows.filter((r: any) => (r.completed_date || "") <= f.date_to);

    return json({
      ok: true,
      survey: {
        id: survey.id,
        title: survey.title,
        description: survey.description,
        status: survey.status,
        is_required: survey.is_required,
        link_slug: survey.link_slug,
        target_min_game_count: survey.target_min_game_count,
        created_at: survey.created_at,
      },
      responses: rows,
      total: rows.length,
    });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}