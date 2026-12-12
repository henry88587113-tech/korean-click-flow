import { createClientFromRequest } from "npm:@base44/sdk@0.8.44";
import {
  normalizeSchemaVersion,
  validateSurveyAnswers,
  mapSurveyAnswersToPayload,
  logSurveyStage,
} from "../../shared/surveyValidation.ts";
import { filterByOwner } from "../../shared/ownerId.ts";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });

// 서버에서 직접 필터 조회 — 전체 세션을 가져온 뒤 JS로 사용자 필터링하지 않는다.
// 조건: 소유자(legacy created_by_id 또는 new owner_user_id) = 현재 user.id AND completion_status = completed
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

async function findSurvey(base44: any, idOrSlug: string) {
  let survey: any = null;
  try { survey = await base44.asServiceRole.entities.Survey.get(idOrSlug); } catch {}
  if (!survey) {
    const bySlug = await base44.asServiceRole.entities.Survey.filter({ link_slug: idOrSlug }, "-created_date", 1, 0);
    survey = Array.isArray(bySlug) && bySlug[0] ? bySlug[0] : null;
  }
  return survey;
}

async function findCompleted(base44: any, userId: string, surveyId: string) {
  const res = await base44.asServiceRole.entities.SurveyResponse.filter(
    { owner_user_id: userId, survey_id: surveyId, status: "completed" },
    "-created_date", 5, 0, ["id"]
  );
  return Array.isArray(res) ? res : [];
}

async function findInProgress(base44: any, userId: string, surveyId: string) {
  const res = await base44.asServiceRole.entities.SurveyResponse.filter(
    { owner_user_id: userId, survey_id: surveyId, status: "in_progress" },
    "-created_date", 5, 0, ["id", "started_at"]
  );
  return Array.isArray(res) ? res : [];
}

// DB 재조회 후 status=completed + completed_at이 실제 확인된 경우에만 true
async function verifyCompleted(base44: any, responseId: string): Promise<boolean> {
  try {
    const rec: any = await base44.asServiceRole.entities.SurveyResponse.get(responseId);
    return !!rec && rec.status === "completed" && !!rec.completed_at;
  } catch {
    return false;
  }
}

export default async function (req: Request): Promise<Response> {
  const requestId = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const answers = body?.answers && typeof body.answers === "object" ? body.answers : {};
    const clientSchemaVersion = normalizeSchemaVersion(body?.client_schema_version);
    const action = body?.action === "autosave" ? "autosave" : "submit";

    // stage: auth
    let user: any = null;
    try { user = await base44.auth.me(); } catch {}
    const log = (stage: string, extra: Record<string, unknown> = {}) =>
      logSurveyStage(stage, {
        request_id: requestId,
        user_id: user?.id || null,
        survey_id: String(body?.survey_id || ""),
        client_schema_version: clientSchemaVersion,
        action,
        ...extra,
      });

    if (!user?.id) {
      log("auth", { error_code: "unauthenticated" });
      return json({ ok: false, error: "unauthenticated", stage: "auth" }, 401);
    }

    const surveyId = String(body?.survey_id || "");
    if (!surveyId) return json({ ok: false, error: "survey_id_required", stage: "survey_lookup" }, 400);

    // stage: survey_lookup
    const survey = await findSurvey(base44, surveyId);
    if (!survey) {
      log("survey_lookup", { error_code: "survey_not_found" });
      return json({ ok: false, error: "survey_not_found", stage: "survey_lookup" }, 404);
    }
    if (survey.status !== "active") {
      log("survey_lookup", { error_code: "survey_closed" });
      return json({ ok: false, error: "survey_closed", stage: "survey_lookup" }, 400);
    }

    const completed = await findCompleted(base44, user.id, survey.id);
    const alreadyCompleted = completed.length > 0;

    // === 임시저장(autosave) — 자격·필수 검증 없이 단일 in_progress만 유지.
    // 완료 응답이 있으면 임시저장하지 않는다(기존 completed 보호).
    if (action === "autosave") {
      if (alreadyCompleted) {
        return json({ ok: true, saved: false, already_completed: true });
      }
      const now = new Date().toISOString();
      const inProgress = await findInProgress(base44, user.id, survey.id);
      const startedAt = inProgress[0]?.started_at ? inProgress[0].started_at : now;
      const payload = mapSurveyAnswersToPayload(answers, {
        ownerUserId: user.id,
        surveyId: survey.id,
        status: "in_progress",
        startedAt,
        now,
        gameCount: 0,
      });
      if (inProgress[0]?.id) {
        await base44.asServiceRole.entities.SurveyResponse.update(inProgress[0].id, payload);
        return json({ ok: true, saved: true, draft_id: inProgress[0].id });
      }
      const rec = await base44.asServiceRole.entities.SurveyResponse.create(payload);
      log("response_create", { via: "draft" });
      return json({ ok: true, saved: true, draft_id: rec.id });
    }

    // stage: eligibility
    const min = Number(survey.target_min_game_count) || 3;
    const gameCount = await countUserGames(base44, user.id);
    if (gameCount < min) {
      log("eligibility", { error_code: "not_eligible", game_count: gameCount, min });
      return json({ ok: false, error: "not_eligible", stage: "eligibility", gameCount, min }, 403);
    }

    // 중복 제출 안전 처리: 이미 완료한 사용자의 재제출(연타 포함)은 오류가 아닌 성공으로 응답.
    // completed 응답은 절대 수정·삭제하지 않는다.
    if (alreadyCompleted) {
      log("eligibility", { error_code: "already_completed" });
      return json({ ok: true, already_completed: true, response_id: completed[0]?.id || null });
    }

    // stage: validation — 타입별 검증(false/0/optional 빈값은 정상 답변).
    // legacy(client_schema_version<2) 제출은 V2 문항 누락을 실패로 처리하지 않는다.
    const validation = validateSurveyAnswers(answers, clientSchemaVersion);
    if (!validation.ok) {
      log("validation", { error_code: validation.error, field: validation.field });
      return json({ ok: false, error: validation.error, field: validation.field, stage: "validation" }, 400);
    }

    const now = new Date().toISOString();
    const inProgress = await findInProgress(base44, user.id, survey.id);
    const startedAt = inProgress[0]?.started_at ? inProgress[0].started_at : now;
    const payload = mapSurveyAnswersToPayload(answers, {
      ownerUserId: user.id,
      surveyId: survey.id,
      status: "completed",
      startedAt,
      now,
      gameCount,
    });

    // stage: response_update — 기존 in_progress를 completed로 전환
    if (inProgress[0]?.id) {
      await base44.asServiceRole.entities.SurveyResponse.update(inProgress[0].id, payload);
      // stage: verification — DB 재조회로 실제 저장 확인 전에는 성공 응답하지 않는다
      if (!(await verifyCompleted(base44, inProgress[0].id))) {
        log("verification", { error_code: "verification_failed", via: "update" });
        return json({ ok: false, error: "verification_failed", stage: "verification" }, 500);
      }
      log("verification", { via: "update" });
      return json({ ok: true, response_id: inProgress[0].id, action: "completed" });
    }

    // stage: response_create — 생성 직전 중복 재확인(더블클릭/동시 요청 방어)
    const completedAgain = await findCompleted(base44, user.id, survey.id);
    if (completedAgain.length > 0) {
      log("response_create", { error_code: "already_completed" });
      return json({ ok: true, already_completed: true, response_id: completedAgain[0]?.id || null });
    }
    const created = await base44.asServiceRole.entities.SurveyResponse.create(payload);
    // stage: verification — 생성 후 DB 재조회 확인
    if (!(await verifyCompleted(base44, created.id))) {
      log("verification", { error_code: "verification_failed", via: "create" });
      return json({ ok: false, error: "verification_failed", stage: "verification" }, 500);
    }
    log("verification", { via: "create" });
    return json({ ok: true, response_id: created.id, action: "created" });
  } catch (e) {
    // 개인정보·답변 내용은 로그에 남기지 않는다
    return json(
      { ok: false, error: "internal_error", stage: "unexpected", message: e instanceof Error ? e.message : "unknown" },
      500
    );
  }
}