/**
 * 레벨테스트 자동 판정 테스트 (base44/shared/levelTestDecision.ts)
 * - 실제 문항이 아직 등록되지 않았으므로, 가상의 응시 기록(인메모리)으로만 판정 규칙을 검증한다.
 * - DB에 아무것도 쓰지 않으므로 운영 학습 기록에는 테스트 결과가 남지 않는다.
 */
import { describe, it, expect } from "vitest";

const {
  LEVEL_TEST_POLICY,
  TEXTBOOK_LEVELS_BY_LEVEL_TEST,
  LEVEL_TEST_LEVELS,
  deriveLevelTestDecision,
  startLevelFromDiagnostic,
  levelTestSlotKey,
  mergeLevelTestPolicy,
} = await import(/* @vite-ignore */ "../../base44/shared/levelTestDecision.ts");

let tick = 0;
function attempt(levelCode, setLabel, score, extra = {}) {
  tick += 1;
  return {
    id: `attempt-${tick}`,
    exam_id: `exam-${levelCode}-${setLabel || "none"}`,
    level_code: levelCode,
    set_label: setLabel || "",
    score_percent: score,
    correct_count: Math.round((Number(score) / 100) * 12),
    question_count: 12,
    status: "graded",
    is_test_attempt: false,
    graded_at: new Date(Date.UTC(2026, 0, 1 + tick)).toISOString(),
    ...extra,
  };
}

function slots(...pairs) {
  const map = {};
  for (const [levelCode, setLabel] of pairs) {
    map[levelTestSlotKey(levelCode, setLabel)] = {
      id: `exam-${levelCode}-${setLabel}`,
      title: `${levelCode}-${setLabel}`,
      question_count: 12,
      duration_minutes: 30,
    };
  }
  return map;
}

const ALL_STAGE_SETS = slots(
  ["absolute_beginner", "A"],
  ["absolute_beginner", "B"],
  ["beginner", "A"],
  ["beginner", "B"],
  ["intermediate", "A"],
  ["intermediate", "B"],
  ["advanced", "A"],
  ["advanced", "B"]
);

describe("공통 진단 → 첫 본시험 시작 레벨", () => {
  it("12문항 점수 구간으로 왕초보·초보·중급·고급을 추천한다", () => {
    expect(startLevelFromDiagnostic(25)).toBe("absolute_beginner"); // 3/12
    expect(startLevelFromDiagnostic(50)).toBe("beginner"); // 6/12
    expect(startLevelFromDiagnostic(75)).toBe("intermediate"); // 9/12
    expect(startLevelFromDiagnostic(92)).toBe("advanced"); // 11/12
  });

  it("공통 진단만으로는 최종 레벨을 확정하지 않는다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 75)],
      slotExams: ALL_STAGE_SETS,
      policy: LEVEL_TEST_POLICY,
    });
    expect(decision.diagnostic.startLevelCode).toBe("intermediate");
    expect(decision.status).toBe("need_exam");
    expect(decision.confirmed).toBe(false);
    expect(decision.confirmedLevelCode).toBeNull();
    expect(decision.nextExam.levelCode).toBe("intermediate");
    expect(decision.nextExam.setLabel).toBe("A");
  });

  it("공통 진단 기록이 없으면 판정하지 않는다", () => {
    const decision = deriveLevelTestDecision({ attempts: [], slotExams: ALL_STAGE_SETS });
    expect(decision.status).toBe("no_diagnostic");
    expect(decision.confirmed).toBe(false);
    expect(decision.nextExam).toBeNull();
  });
});

describe("본시험 점수에 따른 자동 판정", () => {
  it("80점 이상이면 상위 레벨 확인 시험을 추천한다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 50), attempt("beginner", "A", 85)],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.status).toBe("need_exam");
    expect(decision.confirmed).toBe(false);
    expect(decision.recommendedLevelCode).toBe("intermediate");
    expect(decision.nextExam).toMatchObject({ levelCode: "intermediate", setLabel: "A" });
  });

  it("50~79점은 현재 레벨로 판정한다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 75), attempt("intermediate", "A", 65)],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.status).toBe("confirmed");
    expect(decision.confirmedLevelCode).toBe("intermediate");
    expect(decision.boundary).toBe(false);
    expect(decision.nextExam).toBeNull();
    expect(decision.textbookLevels).toEqual(["intermediate"]);
  });

  it("경계 점수(예: 76점)는 B세트 추가 확인을 안내한다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 50), attempt("beginner", "A", 76)],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.confirmedLevelCode).toBe("beginner");
    expect(decision.boundary).toBe(true);
    expect(decision.nextExam).toMatchObject({ levelCode: "beginner", setLabel: "B" });
  });

  it("49점 이하이면 하위 레벨 확인 시험을 추천한다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 75), attempt("intermediate", "A", 40)],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.status).toBe("need_exam");
    expect(decision.confirmed).toBe(false);
    expect(decision.nextExam).toMatchObject({ levelCode: "beginner", setLabel: "A" });
  });

  it("최고 단계(고급)에는 상위 이동을 만들지 않는다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 92), attempt("advanced", "A", 95)],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.status).toBe("confirmed");
    expect(decision.confirmedLevelCode).toBe("advanced");
    expect(decision.nextExam).toBeNull();
  });

  it("최저 단계(왕초보) 49점 이하도 하위 시험 없이 유지한다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 20), attempt("absolute_beginner", "A", 30)],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.confirmedLevelCode).toBe("absolute_beginner");
    expect(decision.textbookLevels).toEqual(TEXTBOOK_LEVELS_BY_LEVEL_TEST.absolute_beginner);
  });
});

describe("확인 시험 미등록 처리(임의 확정 금지)", () => {
  it("상위 확인 시험이 미등록이면 '추가 확인 필요'로 표시하고 확정하지 않는다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 50), attempt("beginner", "A", 88)],
      slotExams: slots(["beginner", "A"]),
    });
    expect(decision.status).toBe("need_more");
    expect(decision.confirmed).toBe(false);
    expect(decision.nextExam).toBeNull();
    expect(decision.note).toContain("추가 확인 필요");
  });

  it("경계 점수인데 B세트가 미등록이면 확정하지 않는다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 50), attempt("beginner", "A", 78)],
      slotExams: slots(["beginner", "A"]),
    });
    expect(decision.status).toBe("need_more");
    expect(decision.confirmed).toBe(false);
    expect(decision.boundary).toBe(true);
  });

  it("첫 본시험 세트 자체가 미등록이면 응시 대신 '추가 확인 필요'", () => {
    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 75)],
      slotExams: {},
    });
    expect(decision.status).toBe("need_more");
    expect(decision.confirmed).toBe(false);
    expect(decision.nextExam).toBeNull();
  });
});

describe("기록 연결 · 제외 규칙", () => {
  it("관리자 테스트 응시는 판정과 이력에서 제외한다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [
        attempt("diagnostic", "", 50),
        attempt("beginner", "A", 60),
        attempt("beginner", "B", 99, { is_test_attempt: true }),
      ],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.confirmedLevelCode).toBe("beginner");
    expect(decision.history.some((row) => row.scorePercent === 99)).toBe(false);
  });

  it("미채점(진행중) 기록은 판정에 쓰지 않는다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [
        attempt("diagnostic", "", 50),
        attempt("beginner", "A", 60),
        attempt("intermediate", "A", 95, { status: "in_progress" }),
      ],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.confirmedLevelCode).toBe("beginner");
  });

  it("B세트를 나중에 보면 최신 결과로 다시 판정한다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [
        attempt("diagnostic", "", 50),
        attempt("beginner", "A", 55),
        attempt("beginner", "B", 85),
      ],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.confirmed).toBe(false);
    expect(decision.nextExam).toMatchObject({ levelCode: "intermediate", setLabel: "A" });
  });

  it("최초·최근 진단과 응시 이력을 함께 돌려준다", () => {
    const decision = deriveLevelTestDecision({
      attempts: [
        attempt("diagnostic", "", 40),
        attempt("beginner", "A", 60),
        attempt("diagnostic", "", 70),
      ],
      slotExams: ALL_STAGE_SETS,
    });
    expect(decision.diagnostic.taken).toBe(2);
    expect(decision.diagnostic.first.scorePercent).toBe(40);
    expect(decision.diagnostic.latest.scorePercent).toBe(70);
    expect(decision.diagnostic.change).toBe(30);
    expect(decision.history).toHaveLength(3);
    // 최근 진단(70%) 기준으로 시작 레벨을 다시 계산한다(최초 40% 아님)
    expect(decision.diagnostic.startLevelCode).toBe("intermediate");
  });
});

describe("점수 기준 관리자 조정 가능성", () => {
  it("정책 값을 덮어쓰면 판정 기준이 그대로 따라 바뀐다", () => {
    const strict = mergeLevelTestPolicy({ promoteAt: 90, holdAt: 60, boundaryMargin: 3 });
    expect(strict.promoteAt).toBe(90);

    const decision = deriveLevelTestDecision({
      attempts: [attempt("diagnostic", "", 50), attempt("beginner", "A", 82)],
      slotExams: ALL_STAGE_SETS,
      policy: strict,
    });
    // 90점 미만이라 상위 확인 없이 초보 유지(경계 87~89도 아님)
    expect(decision.confirmedLevelCode).toBe("beginner");
    expect(decision.boundary).toBe(false);
    expect(decision.policy.promoteAt).toBe(90);
  });

  it("레벨 순서는 왕초보 → 초보 → 중급 → 고급 고정", () => {
    expect(LEVEL_TEST_LEVELS).toEqual(["absolute_beginner", "beginner", "intermediate", "advanced"]);
  });
});