import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user?.id) return json({ ok: false, error: "unauthenticated" }, 401);
    if (user.role !== "admin") return json({ ok: false, error: "forbidden" }, 403);

    const surveys = await base44.asServiceRole.entities.Survey.list("-created_date", 100, 0);
    const list = Array.isArray(surveys) ? surveys : [];

    // 각 설문별 완료 응답 수 집계
    const result = [];
    for (const sv of list) {
      const allForCount = await base44.asServiceRole.entities.SurveyResponse.filter(
        { survey_id: sv.id, status: "completed" },
        "-created_date", 2000, 0,
        ["id"]
      );
      const count = Array.isArray(allForCount) ? allForCount.length : 0;
      result.push({
        id: sv.id,
        title: sv.title,
        description: sv.description,
        status: sv.status,
        is_required: sv.is_required,
        link_slug: sv.link_slug,
        target_min_game_count: sv.target_min_game_count,
        created_at: sv.created_at,
        created_by_name: sv.created_by_name,
        response_count: count,
      });
      // response_count 필드 동기화(최소한의 보정)
      if (sv.response_count !== count) {
        try { await base44.asServiceRole.entities.Survey.update(sv.id, { response_count: count }); } catch {}
      }
    }

    return json({ ok: true, surveys: result });
  } catch (e) {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}