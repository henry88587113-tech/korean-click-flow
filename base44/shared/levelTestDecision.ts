/**
 * 말문클릭 '나의 한국어 레벨테스트' 자동 레벨 판정 (shared 단일 원본)
 * ── 원칙
 *   · 판정은 서버(Backend Function)에서만 계산한다. 화면은 결과를 표시만 한다.
 *   · 공통 진단 결과는 '첫 본시험 시작 레벨' 추천에만 쓰고, 최종 레벨은 확정하지 않는다.
 *   · 시험 엔진·응시 기록은 기존 Exam / ExamAttempt 를 그대로 사용한다(새 엔티티 없음).
 *   · 관리자 테스트 응시(is_test_attempt)와 미채점 기록은 판정·이력에서 완전히 제외한다.
 *   · 점수 기준은 이 파일의 LEVEL_TEST_POLICY 한 곳에서만 정의한다(scoringConfig.ts 와 같은 방식).
 *     관리자가 조정할 때는 mergeLevelTestPolicy() 로 값을 넘기면 되고, 아래 규칙 로직은 그대로 쓴다.
 */

export type LevelTestLevelCode = "absolute_beginner" | "beginner" | "intermediate" | "advanced";
export type LevelTestSetLabel = "A" | "B";

/** 왕초보 → 초보 → 중급 → 고급 (상위/하위 이동 순서) */
export const LEVEL_TEST_LEVELS: LevelTestLevelCode[] = [
  "absolute_beginner",
  "beginner",
  "intermediate",
  "advanced",
];

export const LEVEL_TEST_LEVEL_LABEL: Record<string, string> = {
  diagnostic: "공통 진단",
  absolute_beginner: "왕초보",
  beginner: "초보",
  intermediate: "중급",
  advanced: "고급",
};

/**
 * 추천 레벨 → 기존 교재(Textbook.level) 분류.
 * 교재를 새로 만들지 않고, 이미 등록된 교재의 수준 값으로만 조회한다.
 */
export const TEXTBOOK_LEVELS_BY_LEVEL_TEST: Record<LevelTestLevelCode, string[]> = {
  absolute_beginner: ["intro", "elementary"],
  beginner: ["beginner"],
  intermediate: ["intermediate"],
  advanced: ["advanced"],
};

export type LevelTestPolicy = {
  version: string;
  /** 공통 진단 점수(%) → 첫 본시험 시작 레벨. maxScorePercent 는 그 구간의 상한(포함) */
  diagnosticBands: { maxScorePercent: number; levelCode: LevelTestLevelCode }[];
  /** A(또는 B) 세트가 이 점수 이상이면 상위 레벨 확인 */
  promoteAt: number;
  /** 이 점수 이상 ~ promoteAt 미만이면 현재 레벨 유지 */
  holdAt: number;
  /** 경계 점수 폭(점): holdAt ~ holdAt+margin-1, promoteAt-margin ~ promoteAt-1 구간은 B세트 추가 확인 안내 */
  boundaryMargin: number;
};

/** 초기 운영 기준 */
export const LEVEL_TEST_POLICY: LevelTestPolicy = {
  version: "level_test_policy_v1_2026",
  diagnosticBands: [
    { maxScorePercent: 34, levelCode: "absolute_beginner" },
    { maxScorePercent: 59, levelCode: "beginner" },
    { maxScorePercent: 84, levelCode: "intermediate" },
    { maxScorePercent: 100, levelCode: "advanced" },
  ],
  promoteAt: 80,
  holdAt: 50,
  boundaryMargin: 5,
};

function clampPercent(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n * 10) / 10));
}

/** 관리자 기준 조정용 — 넘긴 값만 덮어쓴 정책을 돌려준다(규칙 로직은 그대로). */
export function mergeLevelTestPolicy(overrides?: Partial<LevelTestPolicy> | null): LevelTestPolicy {
  const base = LEVEL_TEST_POLICY;
  const p = overrides || {};
  const bands =
    Array.isArray(p.diagnosticBands) && p.diagnosticBands.length > 0
      ? [...p.diagnosticBands].sort((a, b) => Number(a.maxScorePercent) - Number(b.maxScorePercent))
      : base.diagnosticBands;
  const promoteAt = Number.isFinite(Number(p.promoteAt)) ? Number(p.promoteAt) : base.promoteAt;
  const holdAt = Number.isFinite(Number(p.holdAt)) ? Number(p.holdAt) : base.holdAt;
  const boundaryMargin = Number.isFinite(Number(p.boundaryMargin))
    ? Math.max(0, Number(p.boundaryMargin))
    : base.boundaryMargin;
  return {
    version: p.version || base.version,
    diagnosticBands: bands,
    promoteAt,
    holdAt: Math.min(holdAt, promoteAt),
    boundaryMargin,
  };
}

export function levelTestLabel(code?: string | null, setLabel?: string | null): string {
  if (!code) return "-";
  const label = LEVEL_TEST_LEVEL_LABEL[code] || code;
  return setLabel ? `${label} ${setLabel}세트` : label;
}

export function levelTestSlotKey(code?: string | null, setLabel?: string | null): string {
  return `${code || ""}|${setLabel || ""}`;
}

/** 공통 진단 점수(%) → 첫 본시험 시작 레벨 */
export function startLevelFromDiagnostic(scorePercent: unknown, policy?: Partial<LevelTestPolicy> | null): LevelTestLevelCode {
  const p = mergeLevelTestPolicy(policy);
  const score = clampPercent(scorePercent);
  for (const band of p.diagnosticBands) {
    if (score <= Number(band.maxScorePercent)) return band.levelCode;
  }
  return p.diagnosticBands[p.diagnosticBands.length - 1]?.levelCode || "beginner";
}

export type LevelTestAttemptRecord = {
  id?: string;
  exam_id?: string | null;
  level_code?: string | null;
  set_label?: string | null;
  score_percent?: number | null;
  correct_count?: number | null;
  question_count?: number | null;
  status?: string | null;
  is_test_attempt?: boolean | null;
  graded_at?: string | null;
  submitted_at?: string | null;
  created_date?: string | null;
};

export type LevelTestSlotExamRecord = {
  id: string;
  title?: string | null;
  question_count?: number | null;
  duration_minutes?: number | null;
};

export type LevelTestNextExam = {
  levelCode: LevelTestLevelCode;
  levelLabel: string;
  setLabel: LevelTestSetLabel;
  examId: string;
  title: string | null;
  questionCount: number;
  durationMinutes: number;
  reason: string;
};

export type LevelTestHistoryRow = {
  id: string | null;
  label: string;
  levelCode: string;
  setLabel: string;
  scorePercent: number;
  accuracy: number;
  finishedAt: string | null;
};

export type LevelTestDecision = {
  policyVersion: string;
  policy: { promoteAt: number; holdAt: number; boundaryMargin: number };
  /** no_diagnostic | need_exam | need_more | confirmed */
  status: "no_diagnostic" | "need_exam" | "need_more" | "confirmed";
  diagnostic: {
    taken: number;
    first: LevelTestHistoryRow | null;
    latest: LevelTestHistoryRow | null;
    change: number | null;
    startLevelCode: LevelTestLevelCode | null;
    startLevelLabel: string | null;
  };
  recommendedLevelCode: LevelTestLevelCode | null;
  recommendedLevelLabel: string | null;
  confirmed: boolean;
  confirmedLevelCode: LevelTestLevelCode | null;
  confirmedLevelLabel: string | null;
  boundary: boolean;
  nextExam: LevelTestNextExam | null;
  note: string;
  path: {
    levelCode: LevelTestLevelCode;
    levelLabel: string;
    setLabel: string | null;
    scorePercent: number | null;
    status: "promote" | "hold" | "demote" | "not_taken";
  }[];
  history: LevelTestHistoryRow[];
  textbookLevels: string[];
};

function timeOf(value?: string | null): number {
  const t = new Date(value || "").getTime();
  return Number.isFinite(t) ? t : 0;
}

function toRow(a: Record<string, any>): LevelTestHistoryRow {
  const questionCount = Number(a.question_count) || 0;
  const correct = Number(a.correct_count) || 0;
  return {
    id: a.id || null,
    label: levelTestLabel(a.level_code, a.set_label),
    levelCode: String(a.level_code || ""),
    setLabel: a.set_label ? String(a.set_label) : "",
    scorePercent: clampPercent(a.score_percent),
    accuracy: questionCount > 0 ? Math.round((correct / questionCount) * 1000) / 10 : 0,
    finishedAt: a.graded_at || a.submitted_at || a.created_date || null,
  };
}

export function deriveLevelTestDecision({
  attempts,
  slotExams,
  policy,
}: {
  attempts: LevelTestAttemptRecord[];
  /** `${levelCode}|${setLabel}` → 등록된(응시 가능한) 시험 */
  slotExams?: Record<string, LevelTestSlotExamRecord> | null;
  policy?: Partial<LevelTestPolicy> | null;
}): LevelTestDecision {
  const p = mergeLevelTestPolicy(policy);
  const slots = slotExams || {};

  // 채점 완료 · 관리자 테스트 응시 제외 · 레벨테스트 분류가 있는 기록만
  const usable = (Array.isArray(attempts) ? attempts : [])
    .filter((a) => a && a.is_test_attempt !== true)
    .filter((a) => (a.status ? a.status === "graded" : true))
    .filter((a) => typeof a.level_code === "string" && a.level_code)
    .map((a) => ({ ...a, finishedAt: a.graded_at || a.submitted_at || a.created_date || null }))
    .sort((a, b) => timeOf(a.finishedAt) - timeOf(b.finishedAt));

  const history = usable.map((a) => toRow(a));

  const diagnostics = usable.filter((a) => a.level_code === "diagnostic");
  const firstDiagnostic = diagnostics[0] || null;
  const latestDiagnostic = diagnostics[diagnostics.length - 1] || null;
  const diagnosticRowFirst = firstDiagnostic ? toRow(firstDiagnostic) : null;
  const diagnosticRowLatest = latestDiagnostic ? toRow(latestDiagnostic) : null;
  const diagnosticChange =
    diagnosticRowFirst && diagnosticRowLatest && firstDiagnostic !== latestDiagnostic
      ? Math.round((diagnosticRowLatest.scorePercent - diagnosticRowFirst.scorePercent) * 10) / 10
      : null;

  const base = {
    policyVersion: p.version,
    policy: { promoteAt: p.promoteAt, holdAt: p.holdAt, boundaryMargin: p.boundaryMargin },
    diagnostic: {
      taken: diagnostics.length,
      first: diagnosticRowFirst,
      latest: diagnosticRowLatest,
      change: diagnosticChange,
      startLevelCode: null as LevelTestLevelCode | null,
      startLevelLabel: null as string | null,
    },
    recommendedLevelCode: null as LevelTestLevelCode | null,
    recommendedLevelLabel: null as string | null,
    confirmed: false,
    confirmedLevelCode: null as LevelTestLevelCode | null,
    confirmedLevelLabel: null as string | null,
    boundary: false,
    nextExam: null as LevelTestNextExam | null,
    path: [] as LevelTestDecision["path"],
    history,
    textbookLevels: [] as string[],
  };

  if (!latestDiagnostic) {
    return {
      ...base,
      status: "no_diagnostic",
      note: "공통 진단을 먼저 응시해야 첫 본시험 레벨을 추천할 수 있습니다.",
    };
  }

  const startLevel = startLevelFromDiagnostic(latestDiagnostic.score_percent, p);
  const diagnostic = {
    ...base.diagnostic,
    startLevelCode: startLevel,
    startLevelLabel: LEVEL_TEST_LEVEL_LABEL[startLevel],
  };

  const makeNextExam = (
    levelCode: LevelTestLevelCode,
    setLabel: LevelTestSetLabel,
    exam: LevelTestSlotExamRecord,
    reason: string
  ): LevelTestNextExam => ({
    levelCode,
    levelLabel: LEVEL_TEST_LEVEL_LABEL[levelCode],
    setLabel,
    examId: exam.id,
    title: exam.title || null,
    questionCount: Number(exam.question_count) || 0,
    durationMinutes: Number(exam.duration_minutes) || 0,
    reason,
  });

  const slotOf = (levelCode: LevelTestLevelCode, setLabel: LevelTestSetLabel) =>
    slots[levelTestSlotKey(levelCode, setLabel)] || null;

  const finish = (partial: Partial<LevelTestDecision> & { status: LevelTestDecision["status"]; note: string }) => {
    const recommendedLevelCode = partial.recommendedLevelCode ?? null;
    return {
      ...base,
      diagnostic,
      ...partial,
      recommendedLevelCode,
      recommendedLevelLabel: recommendedLevelCode ? LEVEL_TEST_LEVEL_LABEL[recommendedLevelCode] : null,
      textbookLevels: recommendedLevelCode ? TEXTBOOK_LEVELS_BY_LEVEL_TEST[recommendedLevelCode] || [] : [],
    } as LevelTestDecision;
  };

  const path: LevelTestDecision["path"] = [];
  const visited: string[] = [];
  let current: LevelTestLevelCode = startLevel;

  for (let guard = 0; guard < 6; guard += 1) {
    if (visited.includes(current)) {
      return finish({
        status: "need_more",
        recommendedLevelCode: current,
        path,
        note: "확인 시험 결과가 엇갈려 레벨을 확정하지 않았습니다(추가 확인 필요).",
      });
    }
    visited.push(current);

    // 같은 레벨의 A/B 중 가장 최근 결과로 판정한다(경계 점수에서 B를 보면 B가 반영됨)
    const levelAttempts = usable.filter((a) => a.level_code === current);
    const decided = levelAttempts[levelAttempts.length - 1] || null;
    const levelLabel = LEVEL_TEST_LEVEL_LABEL[current];

    if (!decided) {
      const exam = slotOf(current, "A");
      path.push({
        levelCode: current,
        levelLabel,
        setLabel: null,
        scorePercent: null,
        status: "not_taken",
      });
      return finish({
        status: exam ? "need_exam" : "need_more",
        recommendedLevelCode: current,
        path,
        nextExam: exam ? makeNextExam(current, "A", exam, "첫 본시험 응시") : null,
        note: exam
          ? `${levelLabel} A세트를 응시하면 레벨을 판정합니다.`
          : `${levelLabel} A세트가 아직 등록되지 않아 레벨을 확정할 수 없습니다(추가 확인 필요).`,
      });
    }

    const score = clampPercent(decided.score_percent);
    const setLabel = (decided.set_label === "B" ? "B" : "A") as LevelTestSetLabel;
    const promote = score >= p.promoteAt;
    const hold = score >= p.holdAt;
    path.push({
      levelCode: current,
      levelLabel,
      setLabel,
      scorePercent: score,
      status: promote ? "promote" : hold ? "hold" : "demote",
    });

    const index = LEVEL_TEST_LEVELS.indexOf(current);

    if (promote) {
      // 최고 단계(고급)에는 상위 이동을 만들지 않는다.
      if (index === LEVEL_TEST_LEVELS.length - 1) {
        return finish({
          status: "confirmed",
          recommendedLevelCode: current,
          confirmed: true,
          confirmedLevelCode: current,
          confirmedLevelLabel: levelLabel,
          path,
          note: `${levelLabel} ${setLabel}세트 ${score}점 — 최고 단계로 상위 확인 시험은 없습니다.`,
        });
      }
      const higher = LEVEL_TEST_LEVELS[index + 1];
      const higherLabel = LEVEL_TEST_LEVEL_LABEL[higher];
      const exam = slotOf(higher, "A");
      return finish({
        status: exam ? "need_exam" : "need_more",
        recommendedLevelCode: higher,
        path,
        nextExam: exam ? makeNextExam(higher, "A", exam, "상위 레벨 확인 시험") : null,
        note: exam
          ? `${levelLabel} ${setLabel}세트 ${score}점 — ${higherLabel} A세트로 상위 레벨을 확인합니다.`
          : `${levelLabel} ${setLabel}세트 ${score}점이지만 ${higherLabel} A세트가 미등록이라 상위 레벨을 확정할 수 없습니다(추가 확인 필요).`,
      });
    }

    if (hold) {
      const boundaryLow = score <= p.holdAt + (p.boundaryMargin - 1);
      const boundaryHigh = score >= p.promoteAt - p.boundaryMargin;
      const boundary = boundaryLow || boundaryHigh;
      const bExam = slotOf(current, "B");

      // 경계 점수인데 추가 확인(B세트)이 없으면 임의 확정하지 않는다.
      if (boundary && !bExam) {
        return finish({
          status: "need_more",
          recommendedLevelCode: current,
          boundary: true,
          path,
          note: `${levelLabel} ${setLabel}세트 ${score}점 — 경계 점수지만 ${levelLabel} B세트가 미등록이라 추가 확인이 필요합니다.`,
        });
      }

      return finish({
        status: "confirmed",
        recommendedLevelCode: current,
        confirmed: true,
        confirmedLevelCode: current,
        confirmedLevelLabel: levelLabel,
        boundary,
        path,
        nextExam: boundary && bExam ? makeNextExam(current, "B", bExam, "경계 점수 — B세트 추가 확인") : null,
        note: boundary
          ? `${levelLabel} ${setLabel}세트 ${score}점 — 현재 레벨을 유지하되, 경계 점수라 B세트 추가 확인을 권장합니다.`
          : `${levelLabel} ${setLabel}세트 ${score}점 — ${levelLabel} 레벨로 판정합니다.`,
      });
    }

    // 49점 이하 → 하위 레벨 확인
    if (index === 0) {
      return finish({
        status: "confirmed",
        recommendedLevelCode: current,
        confirmed: true,
        confirmedLevelCode: current,
        confirmedLevelLabel: levelLabel,
        path,
        note: `${levelLabel} ${setLabel}세트 ${score}점 — 최저 단계라 하위 확인 시험은 없습니다.`,
      });
    }

    const lower = LEVEL_TEST_LEVELS[index - 1];
    const lowerLabel = LEVEL_TEST_LEVEL_LABEL[lower];
    const exam = slotOf(lower, "A");
    return finish({
      status: exam ? "need_exam" : "need_more",
      recommendedLevelCode: lower,
      path,
      nextExam: exam ? makeNextExam(lower, "A", exam, "하위 레벨 확인 시험") : null,
      note: exam
        ? `${levelLabel} ${setLabel}세트 ${score}점 — ${lowerLabel} A세트로 하위 레벨을 확인합니다.`
        : `${levelLabel} ${setLabel}세트 ${score}점이지만 ${lowerLabel} A세트가 미등록이라 하위 레벨을 확정할 수 없습니다(추가 확인 필요).`,
    });
  }

  return finish({
    status: "need_more",
    recommendedLevelCode: current,
    path,
    note: "확인 단계가 많아 레벨을 확정하지 않았습니다(추가 확인 필요).",
  });
}