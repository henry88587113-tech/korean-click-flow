// 말문클릭 통합 학습 여정 조회.
// ── 재사용 원칙: 새로운 학습 기록 엔티티를 만들지 않고 이미 쌓인 기록만 읽는다.
//   · 한국어 시험  → ExamAttempt(채점 완료, 관리자 테스트 응시 제외)
//   · 레벨테스트   → LevelAssessment(기존 9단계 진단 기록)
//   · 교재 학습    → TextbookLearningProgress
//   · 듣고 따라 말하기 → ListenRepeatProgress
//   · 게임 학습    → 기존 getGrowthReport / 학습 종합 컴포넌트에서 표시(중복 집계 금지)
// ── 권한: 본인 조회는 로그인 사용자 본인만, 타인 조회는 관리자만(userId 지정).
// ── 성능: 회원 1명 ID 기준 owner 스코프 조회 + 페이지 상한. 전체 회원 원본을 읽지 않는다.

import { createClientFromRequest } from "npm:@base44/sdk@0.8.54";
import {
  deriveLevelTestDecision,
  LEVEL_TEST_POLICY,
  levelTestSlotKey,
} from "../../shared/levelTestDecision.ts";
import { buildPreAssessment } from "../../shared/levelTestPreAssessment.ts";

const LIMITS = {
  examAttempts: 100,
  levels: 50,
  textbooks: 200,
  listen: 200,
  textbookCatalog: 300,
  levelExams: 50,
};

const GROUP_LABEL = { beginner: "초보", intermediate: "중급", advanced: "고급" };

// 레벨테스트 세트 단계(공통 진단/왕초보/초보/중급/고급). 화면 표기용.
const LEVEL_CODE_LABEL = {
  diagnostic: "공통 진단",
  absolute_beginner: "왕초보",
  beginner: "초보",
  intermediate: "중급",
  advanced: "고급",
};

// 레벨 코드 → 교재 레벨(추천 교재용). 수업 자동 배정에는 사용하지 않는다.
const TEXTBOOK_LEVEL_BY_CODE = {
  // 레벨테스트 세트 단계
  diagnostic: "intro",
  absolute_beginner: "intro",
  beginner: "beginner",
  intermediate: "intermediate",
  advanced: "advanced",
  // 기존 9단계 진단 코드
  beginner_1: "intro",
  beginner_2: "beginner",
  beginner_3: "elementary",
  intermediate_1: "intermediate",
  intermediate_2: "intermediate",
  intermediate_3: "intermediate",
  advanced_1: "advanced",
  advanced_2: "advanced",
  advanced_3: "advanced",
};

function levelLabel(code, group, sublevel) {
  if (!code) return null;
  if (GROUP_LABEL[group] && sublevel) return `${GROUP_LABEL[group]} ${sublevel}단계`;
  return String(code);
}

function ts(value) {
  const t = new Date(value || "").getTime();
  return Number.isFinite(t) ? t : 0;
}

function maxIso(list) {
  let best = null;
  for (const v of list) {
    if (!v) continue;
    if (!best || ts(v) > ts(best)) best = v;
  }
  return best;
}

function withinDays(iso, days, now) {
  const t = ts(iso);
  if (!t) return false;
  return now - t <= days * 86400000;
}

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
    const now = Date.now();

    const [examAttempts, levels, textbookProgress, listenProgress, catalog, levelExams, profiles] = await Promise.all([
      svc.entities.ExamAttempt.filter(
        { owner_user_id: targetId },
        "-created_date",
        LIMITS.examAttempts,
        0
      ),
      svc.entities.LevelAssessment.filter(
        { created_by_id: targetId },
        "-created_date",
        LIMITS.levels,
        0
      ),
      svc.entities.TextbookLearningProgress.filter(
        { owner_user_id: targetId },
        "-last_opened_at",
        LIMITS.textbooks,
        0
      ),
      svc.entities.ListenRepeatProgress.filter(
        { owner_user_id: targetId },
        "-last_studied_at",
        LIMITS.listen,
        0
      ),
      svc.entities.Textbook.filter({ is_published: true }, "sort_order", LIMITS.textbookCatalog, 0),
      svc.entities.Exam.filter(
        { is_level_test: true, status: "published" },
        "sort_order",
        LIMITS.levelExams,
        0
      ),
      // 레벨테스트 사전 학습 경험 확인(자기평가) — 기존 UserProfile에 저장된 값만 읽는다.
      svc.entities.UserProfile.filter({ created_by_id: targetId }, "-created_date", 5, 0),
    ]);

    // 레벨테스트 세트 슬롯(응시 가능한 시험만) — 자동 레벨 판정 재사용
    const levelSlotExams = {};
    for (const exam of Array.isArray(levelExams) ? levelExams : []) {
      if (!exam?.level_code) continue;
      levelSlotExams[levelTestSlotKey(exam.level_code, exam.set_label || "")] = {
        id: exam.id,
        title: exam.title || null,
        question_count: exam.question_count || 0,
        duration_minutes: exam.duration_minutes || 0,
      };
    }

    const textbookMap = {};
    for (const t of Array.isArray(catalog) ? catalog : []) {
      textbookMap[String(t.id)] = t;
    }

    // ── 한국어 시험: 채점 완료 기록만, 관리자 테스트 응시는 운영 통계에서 제외
    // 레벨테스트 세트(is_level_test) 응시 기록은 일반 시험 목록과 섞지 않고 아래 레벨 비교에만 쓴다.
    const gradedAttempts = (Array.isArray(examAttempts) ? examAttempts : []).filter(
      (a) => a.status === "graded" && a.is_test_attempt !== true
    );
    const exams = gradedAttempts
      .filter((a) => a.is_level_test !== true)
      .map((a) => ({
        id: a.id,
        examId: a.exam_id,
        title: a.exam_title || "한국어 시험",
        version: a.exam_version || null,
        score: Number(a.total_score) || 0,
        maxScore: Number(a.max_score) || 0,
        percent: Number(a.score_percent) || 0,
        answeredAt: a.graded_at || a.submitted_at || a.created_date || null,
      }))
      .sort((a, b) => ts(a.answeredAt) - ts(b.answeredAt));

    // 시험별 점수 변화(같은 시험을 2회 이상 본 경우만 비교 — 서로 다른 시험 합산 금지)
    const examHistory = {};
    for (const e of exams) {
      const key = String(e.examId);
      if (!examHistory[key]) examHistory[key] = [];
      examHistory[key].push(e);
    }
    const examChanges = Object.entries(examHistory)
      .filter(([, list]) => list.length >= 2)
      .map(([examId, list]) => ({
        examId,
        title: list[list.length - 1].title,
        attempts: list.length,
        firstPercent: list[0].percent,
        latestPercent: list[list.length - 1].percent,
        change: Math.round((list[list.length - 1].percent - list[0].percent) * 10) / 10,
        latestAt: list[list.length - 1].answeredAt,
      }));

    // ── 레벨테스트: 레벨테스트 세트 응시 결과 우선, 없으면 기존 9단계 진단 기록(둘을 합산하지 않음)
    const levelTestRecords = gradedAttempts
      .filter((a) => a.is_level_test === true && a.level_code)
      .map((a) => {
        const questionCount = Number(a.question_count) || 0;
        const correct = Number(a.correct_count) || 0;
        const setLabel = a.set_label || "";
        return {
          id: a.id,
          source: "level_test",
          type: a.level_code === "diagnostic" ? "diagnostic" : "stage",
          levelCode: a.level_code,
          levelGroup: null,
          sublevel: null,
          setLabel,
          label: `${LEVEL_CODE_LABEL[a.level_code] || a.level_code}${setLabel ? ` ${setLabel}세트` : ""}`,
          accuracy: questionCount > 0 ? Math.round((correct / questionCount) * 1000) / 10 : 0,
          scorePercent: Number(a.score_percent) || 0,
          finishedAt: a.graded_at || a.submitted_at || a.created_date || null,
        };
      })
      .sort((a, b) => ts(a.finishedAt) - ts(b.finishedAt));

    const legacyLevelRecords = (Array.isArray(levels) ? levels : [])
      .filter((l) => l.completion_status === "completed" && l.final_level_code && l.final_level_code !== "pending")
      .map((l) => ({
        id: l.id,
        source: "assessment",
        type: l.assessment_type || "initial",
        levelCode: l.final_level_code,
        levelGroup: l.final_level_group || null,
        sublevel: l.final_sublevel || null,
        setLabel: "",
        label: levelLabel(l.final_level_code, l.final_level_group, l.final_sublevel),
        accuracy: Number(l.accuracy_percent) || 0,
        finishedAt: l.ended_at || l.started_at || l.created_date || null,
      }))
      .sort((a, b) => ts(a.finishedAt) - ts(b.finishedAt));

    const levelRecords = levelTestRecords.length > 0 ? levelTestRecords : legacyLevelRecords;

    // ── 자동 레벨 판정(서버 계산) — 최초/최근 진단, 응시 이력, 최종 추천/추가 확인 필요를 한 번에 연결
    const levelTestDecision = deriveLevelTestDecision({
      attempts: gradedAttempts,
      slotExams: levelSlotExams,
      policy: LEVEL_TEST_POLICY,
    });

    // ── 사전 학습 경험 확인(자기평가) — 최초/최근 응답만 표시하고 시험 점수와 섞지 않는다.
    const profileRecord = (Array.isArray(profiles) ? profiles : [])[0] || null;
    const preAssessment = buildPreAssessment({
      latestJson: profileRecord?.level_test_pre_answers_json,
      firstJson: profileRecord?.level_test_pre_first_json,
      answeredAt: profileRecord?.level_test_pre_answered_at,
    });

    const firstLevel = levelRecords[0] || null;
    const latestLevel = levelRecords[levelRecords.length - 1] || null;

    // ── 교재 학습: 교재별 최신 진도(중복 레코드는 최댓값만 사용)
    const bookAgg = {};
    for (const p of Array.isArray(textbookProgress) ? textbookProgress : []) {
      const key = String(p.textbook_id || p.textbook_slug || p.id);
      const meta = textbookMap[String(p.textbook_id)] || null;
      const cur = bookAgg[key] || {
        textbookId: p.textbook_id || null,
        slug: meta?.slug || p.textbook_slug || null,
        title: meta?.title || p.textbook_slug || "교재",
        progressPercent: 0,
        activeSeconds: 0,
        lastOpenedAt: null,
      };
      cur.progressPercent = Math.max(cur.progressPercent, Number(p.progress_percent) || 0);
      cur.activeSeconds = Math.max(cur.activeSeconds, Number(p.total_active_seconds) || 0);
      cur.lastOpenedAt = maxIso([cur.lastOpenedAt, p.last_opened_at]);
      bookAgg[key] = cur;
    }
    const textbooks = Object.values(bookAgg).sort((a, b) => ts(b.lastOpenedAt) - ts(a.lastOpenedAt));

    // ── 듣고 따라 말하기: 교재별 누적 연습량
    const listenBooks = (Array.isArray(listenProgress) ? listenProgress : [])
      .map((r) => ({
        bookId: r.book_id,
        title: r.textbook_title || "듣기 교재",
        listenedSeconds: Number(r.listened_seconds) || 0,
        sentencePlays: Number(r.sentence_play_count) || 0,
        uniqueSentences: Number(r.studied_unique_sentence_count) || 0,
        completedPages: Array.isArray(r.completed_pages) ? r.completed_pages.length : 0,
        lastStudiedAt: r.last_studied_at || null,
      }))
      .sort((a, b) => ts(b.lastStudiedAt) - ts(a.lastStudiedAt));

    const listen = {
      books: listenBooks.length,
      listenedSeconds: listenBooks.reduce((s, b) => s + b.listenedSeconds, 0),
      uniqueSentences: listenBooks.reduce((s, b) => s + b.uniqueSentences, 0),
      lastStudiedAt: maxIso(listenBooks.map((b) => b.lastStudiedAt)),
    };

    // ── 최근 활동(7일·30일) — 네 영역의 실제 기록 시작 시점 기준
    const domainDates = {
      exam: exams.map((e) => e.answeredAt),
      level: levelRecords.map((l) => l.finishedAt),
      textbook: textbooks.map((t) => t.lastOpenedAt),
      listen: listenBooks.map((b) => b.lastStudiedAt),
    };
    const allDates = Object.values(domainDates).flat();
    const activity = {
      lastStudiedAt: maxIso(allDates),
      activeIn7Days: allDates.some((d) => withinDays(d, 7, now)),
      activeIn30Days: allDates.some((d) => withinDays(d, 30, now)),
      counts7Days: {
        exam: domainDates.exam.filter((d) => withinDays(d, 7, now)).length,
        level: domainDates.level.filter((d) => withinDays(d, 7, now)).length,
        textbook: domainDates.textbook.filter((d) => withinDays(d, 7, now)).length,
        listen: domainDates.listen.filter((d) => withinDays(d, 7, now)).length,
      },
      counts30Days: {
        exam: domainDates.exam.filter((d) => withinDays(d, 30, now)).length,
        level: domainDates.level.filter((d) => withinDays(d, 30, now)).length,
        textbook: domainDates.textbook.filter((d) => withinDays(d, 30, now)).length,
        listen: domainDates.listen.filter((d) => withinDays(d, 30, now)).length,
      },
    };

    // ── 추천 레벨/교재 (최신 진단 결과 기준, 수업 자동 배정 없음)
    const recommendedLevelCode = latestLevel?.levelCode || null;
    const targetBookLevel = recommendedLevelCode
      ? TEXTBOOK_LEVEL_BY_CODE[recommendedLevelCode] || null
      : null;
    const recommendedTextbooks = targetBookLevel
      ? (Array.isArray(catalog) ? catalog : [])
          .filter((t) => t.level === targetBookLevel)
          .slice(0, 3)
          .map((t) => ({ slug: t.slug, title: t.title, level: t.level }))
      : [];

    const levelChange =
      firstLevel && latestLevel && firstLevel.id !== latestLevel.id
        ? {
            fromLabel: firstLevel.label,
            toLabel: latestLevel.label,
            accuracyChange: Math.round((latestLevel.accuracy - firstLevel.accuracy) * 10) / 10,
            days: Math.max(0, Math.round((ts(latestLevel.finishedAt) - ts(firstLevel.finishedAt)) / 86400000)),
          }
        : null;

    return Response.json({
      ok: true,
      exams,
      examChanges,
      examCount: exams.length,
      latestExam: exams[exams.length - 1] || null,
      levels: {
        records: levelRecords,
        first: firstLevel,
        latest: latestLevel,
        change: levelChange,
      },
      // 자동 레벨 판정 결과(기존 회원 기록과 연결 표시용) — 판정 규칙은 shared/levelTestDecision.ts
      levelTest: levelTestDecision,
      // 레벨테스트 사전 학습 경험 확인(자기평가) — 마이페이지·관리자 회원 상세 공용
      preAssessment,
      textbooks: {
        items: textbooks,
        count: textbooks.length,
        totalActiveSeconds: textbooks.reduce((s, t) => s + t.activeSeconds, 0),
        lastOpenedAt: maxIso(textbooks.map((t) => t.lastOpenedAt)),
      },
      listen,
      activity,
      recommendation: {
        levelCode: recommendedLevelCode,
        levelLabel: latestLevel?.label || null,
        textbookLevel: targetBookLevel,
        textbooks: recommendedTextbooks,
      },
      // 기록이 전혀 없는 영역을 화면에서 '데이터 부족'으로 정확히 표시하기 위한 플래그
      dataFlags: {
        hasExams: exams.length > 0,
        hasLevels: levelRecords.length > 0,
        hasTextbooks: textbooks.length > 0,
        hasListen: listenBooks.length > 0,
      },
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return Response.json({ ok: false, error: error?.message || "internal_error" }, { status: 500 });
  }
}