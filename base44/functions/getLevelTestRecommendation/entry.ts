/**
 * 나의 한국어 레벨테스트 — 자동 레벨 판정 (서버 계산 전용)
 *
 * ── 판정은 이 서버 함수에서만 계산하고, 화면은 결과를 표시만 한다.
 * ── 기존 구조만 재사용한다.
 *   · 응시 기록   → ExamAttempt(is_level_test=true, 채점 완료, 관리자 테스트 응시 제외)
 *   · 세트 등록   → Exam(is_level_test=true, status=published) — 미등록/비공개 세트는 '추가 확인 필요'
 *   · 추천 교재   → Textbook(이미 등록된 교재의 level 값으로만 조회, 새로 생성하지 않음)
 * ── 규칙은 shared/levelTestDecision.ts 한 곳에만 있다(점수 기준 조정도 그 파일에서).
 * ── 권한: 본인 조회만, 타인은 관리자만(userId 지정).
 */

import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import {
  deriveLevelTestDecision,
  LEVEL_TEST_POLICY,
  levelTestSlotKey,
  TEXTBOOK_LEVELS_BY_LEVEL_TEST,
} from "../../shared/levelTestDecision.ts";

const LIMITS = { attempts: 200, exams: 50, textbooks: 300 };

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const me = await base44.auth
      .me()
      .catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!me) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const targetId = String(body?.userId || me.id);
    if (targetId !== String(me.id) && me.role !== "admin") {
      return Response.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const svc = base44.asServiceRole;
    const [attempts, exams, textbooks] = await Promise.all([
      svc.entities.ExamAttempt.filter(
        { owner_user_id: targetId, is_level_test: true },
        "-created_date",
        LIMITS.attempts,
        0
      ),
      svc.entities.Exam.filter(
        { is_level_test: true, status: "published" },
        "sort_order",
        LIMITS.exams,
        0
      ),
      svc.entities.Textbook.filter({ is_published: true }, "sort_order", LIMITS.textbooks, 0),
    ]);

    // 응시 가능한 세트만 슬롯에 넣는다. 미등록/비공개는 판정에서 '추가 확인 필요'가 된다.
    const slotExams: Record<string, any> = {};
    for (const exam of Array.isArray(exams) ? exams : []) {
      if (!exam?.level_code) continue;
      slotExams[levelTestSlotKey(exam.level_code, exam.set_label || "")] = {
        id: exam.id,
        title: exam.title || null,
        question_count: exam.question_count || 0,
        duration_minutes: exam.duration_minutes || 0,
      };
    }

    const decision = deriveLevelTestDecision({
      attempts: Array.isArray(attempts) ? attempts : [],
      slotExams,
      policy: LEVEL_TEST_POLICY,
    });

    // 추천 레벨에 맞는 기존 교재만 (없으면 빈 목록 — 교재를 만들지 않는다)
    const targetLevels = decision.textbookLevels.length
      ? decision.textbookLevels
      : decision.recommendedLevelCode
        ? TEXTBOOK_LEVELS_BY_LEVEL_TEST[decision.recommendedLevelCode] || []
        : [];
    const recommendedTextbooks = (Array.isArray(textbooks) ? textbooks : [])
      .filter((t) => targetLevels.includes(String(t.level || "")))
      .slice(0, 6)
      .map((t) => ({
        id: t.id,
        slug: t.slug || null,
        title: t.title || "교재",
        level: t.level || null,
        levelLabel: t.level_label || null,
        coverImageUrl: t.cover_image_url || null,
        accessType: t.access_type || null,
        bookType: t.book_type || null,
      }));

    return Response.json({
      ok: true,
      decision,
      recommendedTextbooks,
      evaluatedForUserId: targetId,
    });
  } catch (error) {
    return Response.json(
      { ok: false, error: String((error as any)?.message || error) },
      { status: 500 }
    );
  }
}