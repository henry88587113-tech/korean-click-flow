/**
 * 🏛️ TOPIK 실전 모의 시험장 — 순수 로직 + i18n 10개 언어 검사 (브라우저 없이 node 로 실행)
 *   node tests/topik-mock-check.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MOCK_LEVELS,
  MOCK_TYPES,
  MOCK_TYPE_LABEL_KEYS,
  MOCK_SECTION_LABEL_KEYS,
  buildMockExam,
  flattenMock,
  mockGradeForScore,
  mockTotalMinutes,
  mockTotalQuestions,
  mockSeed,
  makeMockAttemptId,
  gradeMock,
  gradeWritingQuestion,
  matchedKeywords,
  countMockAnswered,
  isObjectiveCorrect,
  formatClock,
  LISTEN_PROMPT,
  mockItemPoints,
  mockPointBands,
  mockDifficultyScore,
  computeTopikCalibration,
  mockQuestionBand,
  isBandAllowedForMock,
  MOCK_TOPIK2_BANDS,
  MOCK_PRACTICE_GAMES,
  recommendPracticeDifficulty,
  mockPracticeLink,
  buildWeakPracticeLinks,
} from "../src/lib/topikMock.js";
import { TOPIK_QUESTIONS } from "../src/data/koreanTopikQuestions.js";
import { TOPIK_MOCK_WRITING } from "../src/data/topikMockWriting.js";
import { answerPositionStats } from "../src/lib/choiceSpread.js";
import { buildTopikRound, judgeTopikAnswer } from "../src/lib/topikGameUtils.js";
import { P17_TRANSLATIONS } from "../src/i18n/p17-topik-mock-translations.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let pass = 0;
let fail = 0;
function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`PASS  ${name}`);
  } catch (e) {
    fail += 1;
    console.log(`FAIL  ${name} — ${e.message}`);
  }
}

const readBank = (key) => JSON.parse(fs.readFileSync(path.join(root, "public/content/kcf-bank", `${key}.json`), "utf8"));
const banks = {
  listening: readBank("listening"),
  fill_blank: readBank("fill_blank"),
  sentence_order: readBank("sentence_order"),
};

/* ── 1) 실제 TOPIK과 같은 구성 ── */
check("TOPIK I 실전 = 듣기 30/40분 + 읽기 40/60분 = 70문항·100분·200점", () => {
  const ex = buildMockExam({ level: "topik1", mode: "full", seed: 101, banks });
  assert.equal(ex.sections.length, 2);
  assert.equal(ex.sections[0].id, "listening");
  assert.equal(ex.sections[0].questions.length, 30);
  assert.equal(ex.sections[0].minutes, 40);
  assert.equal(ex.sections[1].id, "reading");
  assert.equal(ex.sections[1].questions.length, 40);
  assert.equal(ex.sections[1].minutes, 60);
  assert.equal(ex.maxScore, 200);
  assert.equal(ex.minutes, 100);
  assert.equal(mockTotalQuestions("topik1", "full"), 70);
});

check("TOPIK II 실전 = 듣기 50/60분 + 읽기 50/70분 + 쓰기 4/50분 = 104문항·180분·300점", () => {
  const ex = buildMockExam({ level: "topik2", mode: "full", seed: 202, banks });
  assert.equal(ex.sections.length, 3);
  assert.deepEqual(ex.sections.map((s) => [s.id, s.questions.length, s.minutes]), [
    ["listening", 50, 60],
    ["reading", 50, 70],
    ["writing", 4, 50],
  ]);
  assert.equal(ex.maxScore, 300);
  assert.equal(ex.minutes, 180);
  assert.equal(mockTotalQuestions("topik2", "full"), 104);
  const wr = ex.sections[2].questions;
  assert.deepEqual(wr.map((q) => q.points), [10, 10, 30, 50]);
});

check("하프 진단 = TOPIK I(10+10, 25분) / TOPIK II(10+10+2, 30분)", () => {
  const a = buildMockExam({ level: "topik1", mode: "half", seed: 1, banks });
  assert.deepEqual(a.sections.map((s) => [s.id, s.questions.length, s.minutes]), [["listening", 10, 10], ["reading", 10, 15]]);
  assert.equal(a.minutes, 25);
  assert.equal(a.maxScore, 200);
  const b = buildMockExam({ level: "topik2", mode: "half", seed: 1, banks });
  assert.deepEqual(b.sections.map((s) => [s.id, s.questions.length, s.minutes]), [["listening", 10, 10], ["reading", 10, 12], ["writing", 2, 8]]);
  assert.equal(b.minutes, 30);
  assert.equal(b.maxScore, 300);
});

check("모든 조합(2급수 × 2모드 × 여러 seed) 문항 수 정확 · id 고유 · 정답 1개", () => {
  for (const lvl of MOCK_LEVELS) {
    for (const mode of ["full", "half"]) {
      for (let s = 1; s <= 12; s += 1) {
        const ex = buildMockExam({ level: lvl.id, mode, seed: s * 7919, banks });
        const flat = flattenMock(ex);
        assert.equal(flat.length, mockTotalQuestions(lvl.id, mode), `${lvl.id}/${mode}/${s}`);
        const ids = new Set(flat.map((q) => q.id));
        assert.equal(ids.size, flat.length, `id 중복 ${lvl.id}/${mode}/${s}`);
        flat.forEach((q) => {
          if (q.kind === "choice") {
            assert.equal(new Set(q.options).size, q.options.length, `보기 중복 ${q.id}`);
            assert.equal(q.options.filter((o) => o === q.answer).length, 1, `정답 1개 아님 ${q.id}`);
            assert.ok(q.why, `해설 없음 ${q.id}`);
          } else if (q.kind === "order") {
            assert.ok(q.tokens.length >= 3, `조각 3개 미만 ${q.id}`);
            assert.notEqual(q.tokens.join(" "), q.correctOrder.join(" "), `이미 정렬됨 ${q.id}`);
            assert.equal([...q.tokens].sort().join("|"), [...q.correctOrder].sort().join("|"), `토큰 불일치 ${q.id}`);
            assert.equal(q.correctOrder.join(" "), q.answer, `정답 불일치 ${q.id}`);
          } else if (q.kind === "writing") {
            assert.ok(q.modelAnswer && q.keywords.length >= 2 && q.guide.length >= 2, `쓰기 자료 부족 ${q.id}`);
          } else {
            assert.fail(`알 수 없는 kind ${q.kind}`);
          }
        });
        // 듣기 문제는 audioText 가 있어야 하고, 보기와 정답이 화면에 그대로 노출될 audioText 와 같다
        flat.filter((q) => q.section === "listening").forEach((q) => {
          assert.equal(q.type, "listening");
          assert.ok(q.audioText && q.answer === q.audioText, `듣기 정답 불일치 ${q.id}`);
          assert.equal(q.prompt, LISTEN_PROMPT);
        });
      }
    }
  }
});

check("보기 셔플 — 정답이 ①~④에 고르게 퍼진다 (45% 이하 · 5연속 없음)", () => {
  for (const lvl of ["topik1", "topik2"]) {
    for (const mode of ["full", "half"]) {
      for (let s = 1; s <= 6; s += 1) {
        const ex = buildMockExam({ level: lvl, mode, seed: s * 9719, banks });
        ex.sections.forEach((sec) => {
          if (sec.id === "writing") return;
          const st = answerPositionStats(sec.questions);
          if (st.total >= 4) assert.ok(st.maxShare <= 0.45, `${lvl}/${mode}/${sec.id}/${s} 쏠림 ${st.counts.join("/")}`);
          if (st.total >= 10) assert.ok(st.maxRun <= 4, `${lvl}/${mode}/${sec.id}/${s} ${st.maxRun}연속`);
        });
      }
    }
  }
});

check("보기 셔플 — 같은 seed 면 보기 순서까지 같다(이어 풀기) · 보기 내용은 그대로", () => {
  const a = buildMockExam({ level: "topik1", mode: "half", seed: 55555, banks });
  const b = buildMockExam({ level: "topik1", mode: "half", seed: 55555, banks });
  const c = buildMockExam({ level: "topik1", mode: "half", seed: 55556, banks });
  assert.deepEqual(
    a.sections.map((s) => s.questions.map((q) => q.options || null)),
    b.sections.map((s) => s.questions.map((q) => q.options || null)),
  );
  const optsA = flattenMock(a).filter((q) => q.kind === "choice").map((q) => q.options.join("|"));
  const optsC = flattenMock(c).filter((q) => q.kind === "choice").map((q) => q.options.join("|"));
  assert.notDeepEqual(optsA, optsC, "seed 마다 보기 순서가 달라야 함");
  flattenMock(a).filter((q) => q.kind === "choice").forEach((q) => {
    assert.equal(new Set(q.options).size, q.options.length, `보기 중복 ${q.id}`);
    assert.equal(q.options.filter((o) => o === q.answer).length, 1, `정답 1개 아님 ${q.id}`);
  });
});

check("TOPIK 실전 게임(#/topik-game) 한 판도 보기 셔플 — 정답 위치 균등", () => {
  for (const lvl of ["topik1", "topik2"]) {
    for (let i = 0; i < 6; i += 1) {
      const round = buildTopikRound(lvl);
      const st = answerPositionStats(round);
      assert.ok(st.total >= 6, `${lvl} 객관식 ${st.total}`);
      assert.ok(st.maxShare <= 0.45, `${lvl} 쏠림 ${st.counts.join("/")}`);
      assert.ok(st.maxRun <= 4, `${lvl} ${st.maxRun}연속`);
      round.filter((q) => Array.isArray(q.options)).forEach((q) => {
        assert.equal(q.options.filter((o) => o === q.answer).length, 1, `정답 1개 아님 ${q.id}`);
        assert.equal(judgeTopikAnswer(q, q.answer).isCorrect, true, `채점 불일치 ${q.id}`);
      });
    }
  }
});

check("보기 셔플 — 셔플 뒤에도 채점·해설이 섞인 보기 순서와 100% 맞는다", () => {
  const ex = buildMockExam({ level: "topik1", mode: "half", seed: 24680, banks });
  const flat = flattenMock(ex);
  const ans = {};
  flat.forEach((q) => {
    if (q.kind === "choice") ans[q.id] = q.answer;
    else if (q.kind === "order") ans[q.id] = q.correctOrder.map((t) => q.tokens.indexOf(t));
  });
  const r = gradeMock(ex, ans, {});
  assert.equal(r.totalScore, 200);
  assert.equal(r.wrong.length, 0);
  // 보기 텍스트로 채점 — 셔플된 options 안의 정답 위치에서 고른 답이 맞아야 한다
  const q = flat.find((x) => x.kind === "choice");
  const shuffledQ = ex.sections.flatMap((s) => s.questions).find((x) => x.id === q.id);
  const picked = shuffledQ.options[shuffledQ.options.indexOf(shuffledQ.answer)];
  assert.equal(isObjectiveCorrect(q, picked), true);
  assert.equal(r.items.find((it) => it.id === q.id).correctAnswer, q.answer);
});

check("고정 더미 아님 — 시도마다(seed 마다) 다른 문제가 나온다", () => {
  const a = flattenMock(buildMockExam({ level: "topik1", mode: "half", seed: mockSeed("u1", "att-a"), banks }));
  const b = flattenMock(buildMockExam({ level: "topik1", mode: "half", seed: mockSeed("u1", "att-b"), banks }));
  assert.notDeepEqual(a.map((q) => q.id), b.map((q) => q.id));
  // 같은 seed 면 같은 시험(이어 풀기)
  const c = flattenMock(buildMockExam({ level: "topik1", mode: "half", seed: mockSeed("u1", "att-a"), banks }));
  assert.deepEqual(a.map((q) => q.id), c.map((q) => q.id));
  assert.ok(/^tmm/.test(makeMockAttemptId()));
});

check("토픽 유형(어휘·문법/빈칸/순서 배열/중심 생각/내용 일치)이 실전 읽기에 모두 들어간다", () => {
  for (const lvl of ["topik1", "topik2"]) {
    const ex = buildMockExam({ level: lvl, mode: "full", seed: 55, banks });
    const types = new Set(ex.sections[1].questions.map((q) => q.type));
    ["vocab", "blank", "order", "main", "match"].forEach((ty) => assert.ok(types.has(ty), `${lvl} ${ty} 없음`));
  }
});

/* ── 2) 급수 판정 ── */
check("TOPIK I 급수: 80+ 1급 · 140+ 2급 · 미만 불합격(부족 점수)", () => {
  assert.equal(mockGradeForScore("topik1", 79).grade, null);
  assert.equal(mockGradeForScore("topik1", 79).passed, false);
  assert.equal(mockGradeForScore("topik1", 79).nextGrade, "1급");
  assert.equal(mockGradeForScore("topik1", 79).shortfall, 1);
  assert.equal(mockGradeForScore("topik1", 80).grade, "1급");
  assert.equal(mockGradeForScore("topik1", 80).nextGrade, "2급");
  assert.equal(mockGradeForScore("topik1", 80).shortfall, 60);
  assert.equal(mockGradeForScore("topik1", 139).grade, "1급");
  assert.equal(mockGradeForScore("topik1", 140).grade, "2급");
  assert.equal(mockGradeForScore("topik1", 140).nextGrade, null);
  assert.equal(mockGradeForScore("topik1", 140).shortfall, 0);
  assert.equal(mockGradeForScore("topik1", 200).grade, "2급");
});

check("TOPIK II 급수: 120 3급 · 150 4급 · 190 5급 · 230 6급 · 미만 불합격", () => {
  assert.equal(mockGradeForScore("topik2", 119).passed, false);
  assert.equal(mockGradeForScore("topik2", 119).nextGrade, "3급");
  assert.equal(mockGradeForScore("topik2", 119).shortfall, 1);
  assert.equal(mockGradeForScore("topik2", 120).grade, "3급");
  assert.equal(mockGradeForScore("topik2", 120).nextGrade, "4급");
  assert.equal(mockGradeForScore("topik2", 120).shortfall, 30);
  assert.equal(mockGradeForScore("topik2", 150).grade, "4급");
  assert.equal(mockGradeForScore("topik2", 189).grade, "4급");
  assert.equal(mockGradeForScore("topik2", 190).grade, "5급");
  assert.equal(mockGradeForScore("topik2", 229).grade, "5급");
  assert.equal(mockGradeForScore("topik2", 230).grade, "6급");
  assert.equal(mockGradeForScore("topik2", 300).grade, "6급");
  assert.equal(mockGradeForScore("topik2", 300).nextGrade, null);
});

/* ── 3) 채점 ── */
function correctAnswers(exam) {
  const ans = {};
  const self = {};
  flattenMock(exam).forEach((q) => {
    if (q.kind === "choice") ans[q.id] = q.answer;
    else if (q.kind === "order") ans[q.id] = q.correctOrder.map((t) => q.tokens.indexOf(t));
    else if (q.kind === "writing") {
      ans[q.id] = q.modelAnswer;
      if (q.writingKind !== "short") self[q.id] = "high";
    }
  });
  return { ans, self };
}

check("TOPIK I 실전 만점 = 200점 · 2급 · 영역별 100/100", () => {
  const ex = buildMockExam({ level: "topik1", mode: "full", seed: 333, banks });
  const { ans, self } = correctAnswers(ex);
  const r = gradeMock(ex, ans, self);
  assert.equal(r.totalScore, 200);
  assert.equal(r.maxScore, 200);
  assert.equal(r.grade.grade, "2급");
  assert.equal(r.grade.passed, true);
  assert.equal(r.grade.nextGrade, null);
  assert.equal(r.sections.length, 2);
  r.sections.forEach((s) => assert.equal(s.score, 100));
  assert.equal(r.wrong.length, 0);
});

check("TOPIK II 실전 만점 = 300점 · 6급 · 쓰기 100/100", () => {
  const ex = buildMockExam({ level: "topik2", mode: "full", seed: 444, banks });
  const { ans, self } = correctAnswers(ex);
  const r = gradeMock(ex, ans, self);
  assert.equal(r.totalScore, 300);
  assert.equal(r.maxScore, 300);
  assert.equal(r.grade.grade, "6급");
  assert.equal(r.sections.find((s) => s.id === "writing").score, 100);
  assert.equal(r.writing.length, 4);
});

check("전부 비우면 0점 · 불합격 · 오답 목록에 모든 객관식 포함", () => {
  const ex = buildMockExam({ level: "topik2", mode: "half", seed: 777, banks });
  const r = gradeMock(ex, {}, {});
  assert.equal(r.totalScore, 0);
  assert.equal(r.grade.passed, false);
  assert.equal(r.grade.nextGrade, "3급");
  assert.equal(r.grade.shortfall, 120);
  const objective = flattenMock(ex).filter((q) => q.kind !== "writing").length;
  assert.equal(r.wrong.length, objective);
  assert.ok(r.wrong.every((w) => w.userAnswer === ""));
});

check("하프 진단 만점 = 200/200 (TOPIK I) · 300/300 (TOPIK II) 환산", () => {
  const a = buildMockExam({ level: "topik1", mode: "half", seed: 11, banks });
  const ra = gradeMock(a, correctAnswers(a).ans, {});
  assert.equal(ra.totalScore, 200);
  assert.equal(ra.grade.grade, "2급");
  const b = buildMockExam({ level: "topik2", mode: "half", seed: 12, banks });
  const cb = correctAnswers(b);
  const rb = gradeMock(b, cb.ans, cb.self);
  assert.equal(rb.totalScore, 300);
  assert.equal(rb.grade.grade, "6급");
  assert.equal(rb.sections.find((s) => s.id === "writing").score, 100);
});

check("절반을 맞히면 가중 배점 비율대로 절반 점수 — 순서 배열·객관식 채점", () => {
  const ex = buildMockExam({ level: "topik1", mode: "half", seed: 13, banks });
  const flat = flattenMock(ex);
  const ans = {};
  const self = {};
  flat.forEach((q, i) => {
    if (q.kind === "choice") ans[q.id] = i % 2 === 0 ? q.answer : "__wrong__";
    else if (q.kind === "order") ans[q.id] = i % 2 === 0 ? q.correctOrder.map((t) => q.tokens.indexOf(t)) : [...q.correctOrder].reverse().map((t) => q.tokens.indexOf(t));
  });
  const r = gradeMock(ex, ans, self);
  // 각 교시: 맞힌 문항의 배점 합 / 전체 배점 합 × 100 (반올림)
  [0, 1].forEach((si) => {
    const secQs = ex.sections[si].questions;
    const earned = secQs.reduce((s, q) => {
      const gi = flat.findIndex((f) => f.id === q.id);
      return s + (gi % 2 === 0 ? q.points : 0);
    }, 0);
    const rawMax = secQs.reduce((s, q) => s + q.points, 0);
    assert.equal(rawMax, 100, `영역 ${si} 배점 합 100`);
    assert.equal(r.sections[si].score, Math.round((earned / rawMax) * 100));
  });
  assert.equal(r.sections[0].score + r.sections[1].score, r.totalScore);
  // 순서 배열: 배열(인덱스) 정답 판정
  const orderQ = flat.find((q) => q.kind === "order");
  assert.equal(isObjectiveCorrect(orderQ, orderQ.correctOrder.map((t) => orderQ.tokens.indexOf(t))), true);
  assert.equal(isObjectiveCorrect(orderQ, [...orderQ.correctOrder].reverse().map((t) => orderQ.tokens.indexOf(t))), false);
});

/* ── 3-b) 번호대별 공식 배점 · 난이도 곡선 ── */
check("번호대별 공식 배점 — 영역 합계 정확히 100점 · 총점 200/300점", () => {
  for (const lvl of MOCK_LEVELS) {
    for (const mode of ["full", "half"]) {
      for (let s = 1; s <= 6; s += 1) {
        const ex = buildMockExam({ level: lvl.id, mode, seed: s * 7919, banks });
        let total = 0;
        ex.sections.forEach((sec) => {
          const sum = sec.questions.reduce((a, q) => a + (Number(q.points) || 0), 0);
          if (sec.id === "writing" && mode === "half") {
            // 하프 쓰기 2문항(단답 10 + 53(30)|54(50))은 비율로 100점 환산
            assert.ok(sum === 40 || sum === 60, `${lvl.id}/${mode}/writing 배점 합 ${sum}`);
          } else {
            assert.equal(sum, 100, `${lvl.id}/${mode}/${sec.id} 배점 합 ${sum}`);
          }
          total += 100; // 영역별 100점 환산
        });
        assert.equal(total, lvl.maxScore, `${lvl.id}/${mode} 총 배점 ${total}`);
      }
    }
  }
  // TOPIK I 듣기 3·4점 · 읽기 2·3점 · TOPIK II 2점 · 쓰기 10·10·30·50
  const t1 = buildMockExam({ level: "topik1", mode: "full", seed: 42, banks });
  assert.deepEqual(t1.sections[0].questions.map((q) => q.points), [...Array(20).fill(3), ...Array(10).fill(4)]);
  assert.deepEqual(t1.sections[1].questions.map((q) => q.points), [...Array(20).fill(2), ...Array(20).fill(3)]);
  const t2 = buildMockExam({ level: "topik2", mode: "full", seed: 42, banks });
  assert.ok(t2.sections[0].questions.every((q) => q.points === 2));
  assert.ok(t2.sections[1].questions.every((q) => q.points === 2));
  assert.deepEqual(t2.sections[2].questions.map((q) => q.points), [10, 10, 30, 50]);
  assert.deepEqual(mockPointBands("topik1", "full", "listening", 30), [{ points: 3, count: 20 }, { points: 4, count: 10 }]);
  assert.deepEqual(mockPointBands("topik1", "full", "reading", 40), [{ points: 2, count: 20 }, { points: 3, count: 20 }]);
  assert.equal(mockItemPoints("topik1", "full", "listening", 0, 30), 3);
  assert.equal(mockItemPoints("topik1", "full", "listening", 29, 30), 4);
});

check("난이도 곡선 — 앞(쉬움) → 뒤(어려움) 단조 증가 · 무작위 섞기 아님", () => {
  for (const lvl of ["topik1", "topik2"]) {
    for (const mode of ["full", "half"]) {
      for (let s = 1; s <= 8; s += 1) {
        const ex = buildMockExam({ level: lvl, mode, seed: s * 104729, banks });
        ex.sections.forEach((sec) => {
          if (sec.id === "writing") return; // 쓰기는 51→52→53→54 고정 순서
          const ds = sec.questions.map((q) => Number(q.difficulty));
          assert.ok(ds.every((d) => Number.isFinite(d)), "difficulty 누락");
          for (let i = 1; i < ds.length; i += 1) {
            assert.ok(ds[i] >= ds[i - 1], `${lvl}/${mode}/${sec.id} seed${s} 난이도 역전 ${i}: ${ds[i - 1]} → ${ds[i]}`);
          }
          if (ds.length >= 4) {
            const half = Math.floor(ds.length / 2);
            const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
            assert.ok(avg(ds.slice(0, half)) <= avg(ds.slice(half)), `${lvl}/${mode}/${sec.id} 앞이 더 어렵다`);
          }
        });
      }
    }
  }
  // 읽기 첫 문제는 어휘(vocab), 마지막 문제는 내용 일치(match) 쪽으로 간다
  const ex = buildMockExam({ level: "topik2", mode: "full", seed: 77, banks });
  const types = ex.sections[1].questions.map((q) => q.type);
  assert.equal(types[0], "vocab");
  assert.equal(types[types.length - 1], "match");
  assert.ok(mockDifficultyScore({ type: "match", passage: "가".repeat(200) }) > mockDifficultyScore({ type: "vocab", passage: "가" }));
});

check("실제 TOPIK 제보 보정표 — N<5 보정 안 함 · N≥5 추정치+±오차 범위", () => {
  const samples4 = [
    { actual_level: "topik1", actual_score: 170, mock_score: 160, mock_max: 200 },
    { actual_level: "topik1", actual_score: 160, mock_score: 160, mock_max: 200 },
    { actual_level: "topik1", actual_score: 150, mock_score: 160, mock_max: 200 },
    { actual_level: "topik1", actual_score: 180, mock_score: 160, mock_max: 200 },
  ];
  const c4 = computeTopikCalibration(samples4, "topik1", 160);
  assert.equal(c4.n, 4);
  assert.equal(c4.ready, false);
  assert.equal(c4.estimate, null);
  const samples5 = [...samples4, { actual_level: "topik1", actual_score: 165, mock_score: 160, mock_max: 200 }];
  const c5 = computeTopikCalibration(samples5, "topik1", 160);
  assert.equal(c5.n, 5);
  assert.equal(c5.ready, true);
  assert.equal(c5.estimate, 165); // 평균 차이 +5
  assert.ok(c5.margin >= 1 && c5.low <= c5.estimate && c5.high >= c5.estimate);
  // 다른 급수 제보는 섞지 않는다
  const mixed = computeTopikCalibration([{ actual_level: "topik2", actual_score: 200, mock_score: 160, mock_max: 200 }], "topik1", 160);
  assert.equal(mixed.n, 0);
  // 모의 만점이 달라도 환산해서 비교(하프 100/200 → 300 환산)
  const halfSamples = [
    { actual_level: "topik2", actual_score: 210, mock_score: 70, mock_max: 100 },
    { actual_level: "topik2", actual_score: 210, mock_score: 70, mock_max: 100 },
    { actual_level: "topik2", actual_score: 210, mock_score: 70, mock_max: 100 },
    { actual_level: "topik2", actual_score: 210, mock_score: 70, mock_max: 100 },
    { actual_level: "topik2", actual_score: 210, mock_score: 70, mock_max: 100 },
  ];
  assert.equal(computeTopikCalibration(halfSamples, "topik2", 210).estimate, 210);
});


check("쓰기 루브릭 — 단답은 핵심어 비율, 설명문·논설문은 핵심어 50% + 자기평가 50%", () => {
  const shortQ = TOPIK_MOCK_WRITING.short[0];
  const w0 = gradeWritingQuestion(shortQ, "", undefined);
  assert.equal(w0.score, 0);
  const partial = gradeWritingQuestion(shortQ, "아홉 시에 시작해요", undefined); // 아홉·시작 2/3
  assert.equal(partial.matched.length, 2);
  assert.equal(partial.score, Math.round(10 * (2 / 3)));
  const e53 = TOPIK_MOCK_WRITING.essay53[0];
  const none = gradeWritingQuestion(e53, "모르겠어요", undefined);
  assert.equal(none.score, 0);
  const kwOnly = gradeWritingQuestion(e53, e53.modelAnswer, undefined);
  assert.equal(kwOnly.matched.length, e53.keywords.length);
  assert.equal(kwOnly.score, Math.round(30 * 0.5));
  const high = gradeWritingQuestion(e53, e53.modelAnswer, "high");
  assert.equal(high.score, 30);
  const mid = gradeWritingQuestion(e53, e53.modelAnswer, "mid");
  assert.equal(mid.score, Math.round(30 * (0.5 + 0.6 * 0.5)));
  const low = gradeWritingQuestion(e53, "", "high");
  assert.equal(low.score, 0);
  assert.equal(matchedKeywords("45%로 가장 높았다", ["45%", "가장", "30%"]).length, 2);
});

check("자기평가를 바꾸면 총점·급수가 바로 바뀐다", () => {
  const ex = buildMockExam({ level: "topik2", mode: "full", seed: 999, banks });
  const ans = {};
  flattenMock(ex).forEach((q) => {
    if (q.kind === "choice") ans[q.id] = "__wrong__";
    else if (q.kind === "order") ans[q.id] = [];
    else if (q.kind === "writing") ans[q.id] = q.modelAnswer;
  });
  const before = gradeMock(ex, ans, {});
  const ids = before.writing.filter((w) => w.writingKind !== "short").map((w) => w.id);
  const self = {};
  ids.forEach((id) => { self[id] = "high"; });
  const after = gradeMock(ex, ans, self);
  assert.ok(after.totalScore > before.totalScore, `${before.totalScore} → ${after.totalScore}`);
});

check("유형별 약점 그래프 — MOCK_TYPES 순서 · 정답률 계산", () => {
  const ex = buildMockExam({ level: "topik2", mode: "full", seed: 2024, banks });
  const r = gradeMock(ex, {}, {});
  const types = r.types.map((t) => t.type);
  assert.deepEqual(types, MOCK_TYPES.filter((ty) => types.includes(ty)));
  assert.ok(types.includes("listening") && types.includes("vocab") && types.includes("writing"));
  r.types.forEach((ty) => {
    assert.equal(ty.total > 0, true);
    assert.equal(ty.accuracy, Math.round((ty.correct / ty.total) * 100));
  });
});

check("응답 수 세기 · 시간 표기", () => {
  const ex = buildMockExam({ level: "topik1", mode: "half", seed: 5, banks });
  const flat = flattenMock(ex);
  const ans = { [flat[0].id]: flat[0].answer };
  const c = countMockAnswered(ex, ans);
  assert.equal(c.total, 20);
  assert.equal(c.answered, 1);
  assert.equal(c.unanswered, 19);
  assert.equal(formatClock(6000), "1:40:00");
  assert.equal(formatClock(595), "9:55");
  assert.equal(formatClock(0), "0:00");
});

/* ── 3-c) 2026-12-26 난이도 정렬 (TOPIK II 초급 혼입 0) ── */
check("TOPIK II 100회 시드 샘플링 — 초급(beginner) 문항 혼입 0건 · 일반 게임 은행 0건", () => {
  let readingTotal = 0;
  let advanced = 0;
  const seen = new Set();
  for (let s = 1; s <= 100; s += 1) {
    for (const mode of ["full", "half"]) {
      const ex = buildMockExam({ level: "topik2", mode, seed: s * 7919, banks });
      const flat = flattenMock(ex);
      flat.forEach((q) => {
        if (q.section !== "reading") return;
        readingTotal += 1;
        const band = mockQuestionBand(q);
        assert.notEqual(band, "beginner", `초급 문항 혼입 ${q.id}`);
        assert.ok(MOCK_TOPIK2_BANDS.includes(band), `허용 구간 밖 ${band} ${q.id}`);
        assert.ok(q.band !== "beginner" && q.srcLevel !== "beginner", `srcLevel 초급 ${q.id}`);
        assert.ok(!String(q.source || "").startsWith("fill_blank:") && !String(q.source || "").startsWith("sentence_order:"), `일반 게임 은행 문항 혼입 ${q.id}`);
        assert.equal(isBandAllowedForMock(band, "topik2"), true, `필터 통과 못 함 ${q.id}`);
        if (band === "advanced") advanced += 1;
        seen.add(q.refId || q.id);
        if (q.kind === "choice") {
          assert.equal(new Set(q.options).size, q.options.length, `보기 중복 ${q.id}`);
          assert.equal(q.options.filter((o) => o === q.answer).length, 1, `정답 1개 아님 ${q.id}`);
        }
      });
    }
  }
  assert.ok(readingTotal >= 5000, `읽기 표본 ${readingTotal}`);
  assert.ok(seen.size >= 60, `TOPIK II 읽기 문항 종류 ${seen.size} — 60종 이상 다양해야 함`);
  const advShare = advanced / readingTotal;
  assert.ok(advShare >= 0.2, `고급(advanced) 비중 ${(advShare * 100).toFixed(1)}% — 20% 이상이어야 함`);
});

check("TOPIK II 문제은행 — 후보 풀이 출제 수보다 넉넉하다(반복 출제 방지) · 초급 band 문항은 출제에서 제외", () => {
  const plans = { vocab: 10, blank: 12, order: 11, main: 8, match: 9 };
  Object.entries(plans).forEach(([type, need]) => {
    const pool = (TOPIK_QUESTIONS.topik2[type] || []).filter((q) => isBandAllowedForMock(mockQuestionBand(q), "topik2"));
    assert.ok(pool.length >= need, `TOPIK II ${type} 후보 ${pool.length} < ${need}`);
    assert.ok(pool.every((q) => q.band !== "beginner"), `TOPIK II ${type} 후보에 초급 혼입`);
  });
  // 기존에 TOPIK II 치고 너무 쉬운 문항은 초급 band 로 표시되어 있다(은행은 보존)
  assert.equal(TOPIK_QUESTIONS.topik2.vocab.filter((q) => q.band === "beginner").length, 2);
});

check("TOPIK I — 1단어 매칭 몰림 완화 (초급 어휘 16문항 — 문장 맥락 없는 단어 문제 50% 미만 · 문장 속 어휘·문법 8문항 이상)", () => {
  const pool = TOPIK_QUESTIONS.topik1.vocab;
  const singleWord = pool.filter((q) => !q.passage && !q.question.includes("( )"));
  const context = pool.filter((q) => q.question.includes("( )"));
  assert.ok(singleWord.length / pool.length < 0.5, `단어 나열형 ${singleWord.length}/${pool.length}`);
  assert.ok(context.length >= 8, `문맥형 어휘 ${context.length}`);
  const ex = buildMockExam({ level: "topik1", mode: "full", seed: 4242, banks });
  assert.ok(ex.sections[1].questions.filter((q) => q.type === "vocab").every((q) => mockQuestionBand(q) === "beginner"), "TOPIK I 어휘는 모두 초급 band");
});

check("결과 화면 — 약한 유형 TOP 3 맞춤 연습 링크: 난이도 범위 · 실존 라우트 · 10가지 유형 매핑", () => {
  // App.jsx 에 실제로 등록된 라우트만 쓴다 (:param 은 값 1개로 치환해 비교)
  const appSrc = fs.readFileSync(path.join(root, "src/App.jsx"), "utf8");
  const routes = new Set();
  [...appSrc.matchAll(/<Route\s+path="([^"]+)"/g)].forEach((m) => {
    routes.add(m[1].replace(/:([A-Za-z0-9_]+)/g, "x"));
  });
  const exists = (route) => routes.has(String(route).replace(/:[A-Za-z0-9_]+/g, "x"));
  MOCK_TYPES.forEach((type) => {
    assert.ok(MOCK_PRACTICE_GAMES[type], `${type} 매핑 없음`);
  });
  for (const lv of ["topik1", "topik2"]) {
    for (const acc of [0, 39, 59, 60, 77, 100]) {
      const diff = recommendPracticeDifficulty(lv, acc);
      const allowed = lv === "topik2" ? ["intermediate", "advanced"] : ["beginner", "intermediate"];
      assert.ok(allowed.includes(diff), `${lv} ${acc}% → ${diff}`);
      MOCK_TYPES.forEach((type) => {
        const link = mockPracticeLink(type, lv, acc);
        assert.ok(link && link.route, `${type} 링크 없음`);
        assert.ok(exists(link.route), `${type} 라우트가 App.jsx 에 없음: ${link.route}`);
        assert.ok(link.route.startsWith("/"), `라우트 형식 ${link.route}`);
      });
    }
  }
  // 실제 제보 점수 모양(듣기 100%·빈칸 77%·어휘 80%·순서 80%)으로 TOP 3 뽑기
  const res = {
    level: "topik1",
    types: [
      { type: "listening", correct: 30, total: 30, accuracy: 100 },
      { type: "vocab", correct: 8, total: 10, accuracy: 80 },
      { type: "blank", correct: 10, total: 13, accuracy: 77 },
      { type: "order", correct: 8, total: 10, accuracy: 80 },
      { type: "main", correct: 3, total: 3, accuracy: 100 },
      { type: "match", correct: 4, total: 4, accuracy: 100 },
    ],
  };
  const links = buildWeakPracticeLinks(res, 3);
  assert.deepEqual(links.map((l) => l.type), ["blank", "vocab", "order"]);
  assert.equal(links[0].route, "/games/fill-blank/intermediate");
  assert.equal(links[1].route, "/topik-game/topik1");
  assert.equal(links[2].route, "/games/sentence-order/intermediate");
  links.forEach((l) => assert.ok(exists(l.route), l.route));
  // 어휘·문법/중심 생각/내용 일치 → 같은 급수 TOPIK 실전 게임(topik1 | topik2)
  ["vocab", "main", "match"].forEach((type) => {
    assert.equal(mockPracticeLink(type, "topik1", 30).route, "/topik-game/topik1");
    assert.equal(mockPracticeLink(type, "topik2", 30).route, "/topik-game/topik2");
    assert.equal(mockPracticeLink(type, "topik2", 90).route, "/topik-game/topik2");
  });
  // 난이도 추천 — 60% 미만은 한 단계 아래
  assert.equal(recommendPracticeDifficulty("topik1", 59), "beginner");
  assert.equal(recommendPracticeDifficulty("topik1", 60), "intermediate");
  assert.equal(recommendPracticeDifficulty("topik2", 59), "intermediate");
  assert.equal(recommendPracticeDifficulty("topik2", 60), "advanced");
  // 100% 뿐이면 추천 없음
  assert.equal(buildWeakPracticeLinks({ level: "topik1", types: [{ type: "vocab", correct: 10, total: 10, accuracy: 100 }] }, 3).length, 0);
  // TOPIK II 쓰기 → 듣기 받아쓰기
  const t2 = buildWeakPracticeLinks({ level: "topik2", types: [{ type: "writing", correct: 1, total: 4, accuracy: 25 }, { type: "listening", correct: 20, total: 50, accuracy: 40 }] }, 3);
  assert.equal(t2[0].route, "/games/listening-dictation/intermediate");
  assert.equal(t2[1].route, "/games/listening/intermediate");
});

/* ── 4) i18n 10개 언어 ── */
const flatKeys = (obj, prefix = "") => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? flatKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

check("i18n — 10개 언어 키 구조 완전 일치 · 변수({x}) 일치", () => {
  const base = flatKeys(P17_TRANSLATIONS.ko.topikMock).sort();
  LANGS.forEach((l) => {
    assert.ok(P17_TRANSLATIONS[l], `${l} 없음`);
    const keys = flatKeys(P17_TRANSLATIONS[l].topikMock).sort();
    assert.deepEqual(keys, base, `${l} 키 불일치`);
    base.forEach((k) => {
      const get = (lang) => k.split(".").reduce((o, p) => o[p], P17_TRANSLATIONS[lang].topikMock);
      const vars = (s) => ([...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(","));
      assert.equal(vars(get(l)), vars(get("ko")), `${l} ${k} 변수 불일치`);
    });
  });
});

check("i18n — 한국어를 뺀 9개 언어에 한글 누출 0건", () => {
  LANGS.filter((l) => l !== "ko").forEach((l) => {
    const leaks = flatKeys(P17_TRANSLATIONS[l].topikMock).filter((k) => /[가-힣]/.test(String(k.split(".").reduce((o, p) => o[p], P17_TRANSLATIONS[l].topikMock))));
    assert.equal(leaks.length, 0, `${l}: ${leaks.slice(0, 5).join(", ")}`);
  });
});

check("i18n — 소스에서 쓰는 p17.topikMock.* 키가 모두 사전에 있다", () => {
  const srcFiles = [
    "src/pages/TopikMockPage.jsx",
    "src/components/student/TopikMockGuideCard.jsx",
    "src/components/topik/TopikMockQuestion.jsx",
    "src/components/topik/TopikMockOmr.jsx",
    "src/components/topik/TopikMockResult.jsx",
    "src/components/SiteHeader.jsx",
    "src/lib/topikMock.js",
  ];
  const used = new Set();
  srcFiles.forEach((f) => {
    const text = fs.readFileSync(path.join(root, f), "utf8");
    [...text.matchAll(/p17\.topikMock\.[A-Za-z0-9_]+/g)].forEach((m) => used.add(m[0]));
  });
  // 동적으로 만드는 키(grade1~6, type*, sec*)까지 포함
  const dict = P17_TRANSLATIONS.ko.topikMock;
  const missing = [...used].filter((k) => {
    const short = k.replace("p17.topikMock.", "");
    if (short === "grade") return false; // grade1~6 동적 키
    return !(short in dict);
  });
  assert.equal(missing.length, 0, missing.slice(0, 8).join(", "));
  Object.values(MOCK_TYPE_LABEL_KEYS).forEach((k) => assert.ok(k.split(".").pop() in dict, k));
  Object.values(MOCK_SECTION_LABEL_KEYS).forEach((k) => assert.ok(k.split(".").pop() in dict, k));
  for (let i = 1; i <= 6; i += 1) assert.ok(`grade${i}` in dict);
});

console.log(`\n결과: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
