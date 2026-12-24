/**
 * 🎓 2027 자동 학습 1단계 — 순수 로직 + i18n 10개 언어 검사 (브라우저 없이 node 로 실행)
 *   node tests/auto-study-check.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  COURSE_STEPS,
  MILESTONES,
  WEEKLY_GOAL,
  addMonths,
  aggregateLog,
  areaOfGame,
  buildTodayCourse,
  computeGrowthReport,
  computeWeekStatus,
  daysBetween,
  extractTenseVerb,
  gameDataToLogEntry,
  isOrderCorrect,
  isTypingCorrect,
  kstDay,
  kstWeekDates,
  mergeEntries,
  normalizeLogEntry,
  normalizeSchedule,
  speechSimilarity,
  toggleStudyDay,
  todayCourseStatus,
} from "../src/lib/autoStudy.js";
import { P15_TRANSLATIONS } from "../src/i18n/p15-auto-study-translations.js";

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
const iw = readBank("image_word_typing");
const st = readBank("sentence_transform");
const so = readBank("sentence_order");

/* ── 스케줄 ── */
check("스케줄 정규화 — 레벨/요일 3개/중복 제거/정렬", () => {
  const s = normalizeSchedule({ level: "intermediate", days: [5, 1, 5, 3], start_date: "2026-12-24" });
  assert.equal(s.valid, true);
  assert.equal(s.level, "intermediate");
  assert.deepEqual(s.days, [1, 3, 5]);
  assert.equal(s.start_date, "2026-12-24");
});
check("요일 토글 — 3개 초과는 blocked", () => {
  let r = toggleStudyDay([1, 3], 5);
  assert.deepEqual(r.days, [1, 3, 5]);
  assert.equal(r.blocked, false);
  r = toggleStudyDay(r.days, 2);
  assert.equal(r.blocked, true);
  assert.deepEqual(r.days, [1, 3, 5]);
  r = toggleStudyDay(r.days, 3);
  assert.deepEqual(r.days, [1, 5]);
  assert.equal(r.blocked, false);
});
check("스케줄이 3개 미만이면 valid=false (오늘의 코스 없음)", () => {
  assert.equal(normalizeSchedule({ level: "beginner", days: [1, 3] }).valid, false);
  assert.equal(WEEKLY_GOAL, 3);
});

/* ── 날짜 ── */
check("달 더하기 — 말일 보정 (1/31 + 1개월 = 2/28)", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-12-24", 3), "2027-03-24");
  assert.equal(addMonths("2026-12-24", 12), "2027-12-24");
  assert.equal(daysBetween("2026-12-24", "2027-03-24"), 90);
});
check("KST 이번 주(월~일) 7일", () => {
  const week = kstWeekDates(Date.parse("2026-12-24T10:00:00+09:00")); // 목요일
  assert.equal(week.length, 7);
  assert.equal(week[0], "2026-12-21");
  assert.equal(week[6], "2026-12-27");
});

/* ── 문제 생성 ── */
const banks = {
  imageWords: iw.beginner,
  transforms: st.beginner,
  transformsIntermediate: st.intermediate_advanced,
  orderRows: so.beginner,
  orderRowsIntermediate: so.intermediate,
};
check("오늘의 코스 — 3단계 · 같은 날·레벨·학생이면 항상 같은 코스", () => {
  const a = buildTodayCourse({ level: "beginner", dateKey: "2026-12-24", uid: "u1", banks });
  const b = buildTodayCourse({ level: "beginner", dateKey: "2026-12-24", uid: "u1", banks });
  assert.equal(a.steps.length, 3);
  assert.deepEqual(a.steps.map((s) => s.step), [1, 2, 3]);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(JSON.stringify(a.steps[0].questions), JSON.stringify(b.steps[0].questions));
});
check("Step1 — 그림 2 + 동사 시제 3(현재·과거·미래) = 5문항", () => {
  const c = buildTodayCourse({ level: "beginner", dateKey: "2026-12-24", uid: "u1", banks });
  const qs = c.steps[0].questions;
  assert.equal(qs.length, 5);
  assert.equal(qs.filter((q) => q.type === "image_word").length, 2);
  const tenses = qs.filter((q) => q.type === "verb_tense").map((q) => q.tense).sort();
  assert.deepEqual(tenses, ["current", "future", "past"]);
  qs.filter((q) => q.type === "verb_tense").forEach((q) => {
    assert.ok(q.prompt.includes("___"), "빈칸 표시");
    assert.ok(q.answer.length > 0);
    assert.ok(q.full.endsWith(q.answer), `동사 형태가 문장 끝과 일치: ${q.answer}`);
    assert.ok(isTypingCorrect(q.answer, q.accepted));
    assert.ok(isTypingCorrect(q.answer.replace(/\s+/g, ""), q.accepted));
    assert.equal(isTypingCorrect("전혀다른답", q.accepted), false);
  });
});
check("Step1 — 그림 단어는 보기 낱말 중 하나이고 정답이 포함된다", () => {
  const c = buildTodayCourse({ level: "intermediate", dateKey: "2026-12-25", uid: "u2", banks });
  c.steps[0].questions.filter((q) => q.type === "image_word").forEach((q) => {
    assert.ok(q.imageUrl.startsWith("https://"));
    assert.ok(q.hintWords.includes(q.answer));
    assert.ok(isTypingCorrect(q.answer, q.accepted));
  });
});
check("Step2 — 문장 나열 4문항 · 조각을 정답 순서로 놓으면 정답, 뒤집으면 오답", () => {
  const c = buildTodayCourse({ level: "beginner", dateKey: "2026-12-24", uid: "u1", banks });
  const qs = c.steps[1].questions;
  assert.equal(qs.length, 4);
  qs.forEach((q) => {
    assert.ok(q.tokens.length >= 3);
    assert.ok(isOrderCorrect(q.correctOrder, q));
    const wrong = [...q.tokens].reverse();
    if (q.answer.replace(/\s+/g, "") !== wrong.join("").replace(/\s+/g, "")) assert.equal(isOrderCorrect(wrong, q), false);
  });
});
check("Step3 — 듣고 따라 말하기 3문장 · 유사도 0.6 이상 통과", () => {
  const c = buildTodayCourse({ level: "intermediate", dateKey: "2026-12-24", uid: "u1", banks });
  const qs = c.steps[2].questions;
  assert.equal(qs.length, 3);
  qs.forEach((q) => {
    assert.ok(q.sentence.length >= 6);
    assert.ok(speechSimilarity(q.sentence, q.sentence) >= 0.99);
    assert.ok(speechSimilarity(q.sentence.slice(0, Math.ceil(q.sentence.length * 0.8)), q.sentence) >= 0.6);
    assert.equal(speechSimilarity("안녕", q.sentence) < 0.6 || q.sentence.includes("안녕"), true);
  });
});
check("extractTenseVerb — 현재/과거/미래 동사 형태 추출", () => {
  assert.equal(extractTenseVerb("집에서 라면을 먹어요."), "먹어요");
  assert.equal(extractTenseVerb("집에서 라면을 먹었어요"), "먹었어요");
  assert.equal(extractTenseVerb("집에서 라면을 먹을 거예요"), "먹을 거예요");
});
check("COURSE_STEPS 3단계 · 영역 typing/sentence/speaking", () => {
  assert.deepEqual(COURSE_STEPS.map((s) => s.area), ["typing", "sentence", "speaking"]);
  assert.equal(areaOfGame("verb_typing"), "typing");
  assert.equal(areaOfGame("sentence_order"), "sentence");
  assert.equal(areaOfGame("listening"), "speaking");
});

/* ── 기록·집계 ── */
const day = (d, extra = {}) => ({ at: `${d}T01:00:00.000Z`, date: d, ...extra });
check("기록 중복 id 는 한 번만 합산 (mergeEntries / aggregateLog)", () => {
  const e1 = normalizeLogEntry({ id: "course:2026-12-24:beginner:1", source: "course", step: 1, level: "beginner", game: "auto_course_step1", area: "typing", at: "2026-12-24T01:00:00.000Z", total: 5, correct: 4, minutes: 4 });
  const e2 = normalizeLogEntry({ id: "course:2026-12-24:beginner:1", source: "course", step: 1, level: "beginner", game: "auto_course_step1", area: "typing", at: "2026-12-24T01:05:00.000Z", total: 5, correct: 3, minutes: 4 });
  assert.equal(mergeEntries([e1], [e2]).length, 1);
  assert.equal(mergeEntries([e1], [e2])[0].correct, 3); // 최신 기록이 남는다
  const agg = aggregateLog([e1, e1, e1], "2026-12-24");
  assert.equal(agg.totals.questions, 5);
  assert.equal(agg.totals.studyDays, 1);
  assert.equal(agg.days["2026-12-24"].steps[1].correct, 4);
  assert.equal(agg.days["2026-12-24"].areas.typing.correct, 4);
  assert.equal(agg.days["2026-12-24"].courseCompleted, false);
});
check("개별 게임 결과 → learning_logs 1건 (id 결정적 · 중복 없음)", () => {
  const gameData = {
    gameType: "sentence_order",
    clientLearningSessionId: "ls-abc",
    startedAt: "2026-12-24T01:00:00.000Z",
    endedAt: "2026-12-24T01:03:30.000Z",
    totalQuestions: 10,
    correctCount: 8,
    score: 80,
  };
  const a = gameDataToLogEntry(gameData);
  const b = gameDataToLogEntry(gameData);
  assert.equal(a.id, "game:ls-abc");
  assert.equal(a.id, b.id);
  assert.equal(a.source, "game");
  assert.equal(a.area, "sentence");
  assert.equal(a.total, 10);
  assert.equal(a.accuracy, 80);
  assert.equal(a.minutes, 4);
});

/* ── 주 3회 신호등 ── */
function scheduleOf(days, start = "2026-12-21") {
  return normalizeSchedule({ level: "beginner", days, start_date: start });
}
check("신호등 — 월·수·금 학생, 목요일 아직 수요일을 안 했으면 🔴 미이행", () => {
  const now = Date.parse("2026-12-24T10:00:00+09:00"); // 목요일
  const log = aggregateLog([day("2026-12-21", { id: "c1", source: "game", total: 5, correct: 3, minutes: 2 })], "2026-12-21");
  const w = computeWeekStatus({ schedule: scheduleOf([1, 3, 5]), log, nowMs: now });
  assert.equal(w.status, "red");
  assert.deepEqual(w.missed, ["2026-12-23"]);
  assert.equal(w.doneCount, 1);
});
check("신호등 — 월·수 모두 했고 금요일 전이면 🟢 정상", () => {
  const now = Date.parse("2026-12-24T10:00:00+09:00"); // 목요일
  const log = aggregateLog([
    day("2026-12-21", { id: "c1", source: "game", total: 5, correct: 3, minutes: 2 }),
    day("2026-12-23", { id: "c2", source: "game", total: 5, correct: 4, minutes: 2 }),
  ]);
  const w = computeWeekStatus({ schedule: scheduleOf([1, 3, 5]), log, nowMs: now });
  assert.equal(w.status, "green");
  assert.equal(w.doneCount, 2);
  assert.equal(w.goal, 3);
});
check("신호등 — 오늘(목)이 학습 요일인데 아직 안 했으면 🟡 주의", () => {
  const now = Date.parse("2026-12-24T10:00:00+09:00"); // 목요일
  const log = aggregateLog([
    day("2026-12-21", { id: "c1", source: "game", total: 5, correct: 3, minutes: 2 }),
    day("2026-12-22", { id: "c2", source: "game", total: 5, correct: 4, minutes: 2 }),
  ]);
  const w = computeWeekStatus({ schedule: scheduleOf([1, 2, 4]), log, nowMs: now });
  assert.equal(w.status, "yellow");
  assert.equal(w.todayScheduled, true);
  assert.equal(w.todayDone, false);
});
check("신호등 — 스케줄 없으면 none", () => {
  assert.equal(computeWeekStatus({ schedule: null, log: null, nowMs: Date.now() }).status, "none");
});

/* ── 3·6·9·12개월 리포트 ── */
function makeLogFrom(startKey, daysCount, accStart, accEnd) {
  const entries = [];
  for (let i = 0; i < daysCount; i += 1) {
    const d = new Date(Date.parse(`${startKey}T00:00:00Z`) + i * 86400000).toISOString().slice(0, 10);
    const acc = Math.round(accStart + ((accEnd - accStart) * i) / Math.max(1, daysCount - 1));
    entries.push({ id: `course:${d}:beginner:1`, at: `${d}T01:00:00.000Z`, date: d, source: "course", step: 1, level: "beginner", game: "auto_course_step1", area: "typing", total: 10, correct: Math.round(acc / 10), minutes: 4 });
    entries.push({ id: `course:${d}:beginner:2`, at: `${d}T01:10:00.000Z`, date: d, source: "course", step: 2, level: "beginner", game: "auto_course_step2", area: "sentence", total: 10, correct: Math.round(acc / 10), minutes: 4 });
    entries.push({ id: `course:${d}:beginner:3`, at: `${d}T01:20:00.000Z`, date: d, source: "course", step: 3, level: "beginner", game: "auto_course_step3", area: "speaking", total: 10, correct: Math.round(acc / 10), minutes: 4 });
  }
  return { start_date: startKey, entries };
}
check("리포트 — 시작 당일(0개월): 3개월 '진행 중', 6·9·12개월 '예정' · 실제 기록만", () => {
  const start = "2026-12-24";
  const sched = normalizeSchedule({ level: "beginner", days: [1, 3, 5], start_date: start });
  const log = { start_date: start, entries: [
    { id: `course:${start}:beginner:1`, at: `${start}T01:00:00.000Z`, date: start, source: "course", step: 1, level: "beginner", game: "auto_course_step1", area: "typing", total: 5, correct: 4, minutes: 4 },
  ] };
  const rep = computeGrowthReport({ schedule: sched, log, nowMs: Date.parse(`${start}T12:00:00+09:00`) });
  assert.deepEqual(rep.milestones.map((m) => m.id), ["m3", "m6", "m9", "m12"]);
  assert.deepEqual(rep.milestones.map((m) => m.status), ["in_progress", "upcoming", "upcoming", "upcoming"]);
  assert.equal(rep.milestones[0].metrics.questions, 5);
  assert.equal(rep.milestones[0].metrics.accuracy, 80);
  assert.equal(rep.milestones[0].change.accuracyDelta, null); // 기록 1일치 — 변화량을 지어내지 않는다
  assert.equal(rep.milestones[1].date, addMonths(start, 6));
  assert.equal(rep.dayIndex, 0);
});
check("리포트 — 100일 뒤: 3개월 '달성' · 6개월 '진행 중' · 9·12개월 '예정' + 정답률 변화/오답 감소율 실계산", () => {
  const start = "2026-01-01";
  const sched = normalizeSchedule({ level: "beginner", days: [1, 3, 5], start_date: start });
  const log = makeLogFrom(start, 100, 50, 80);
  const nowMs = Date.parse("2026-04-11T12:00:00+09:00"); // D+100
  const rep = computeGrowthReport({ schedule: sched, log, nowMs });
  const sts = rep.milestones.map((m) => m.status);
  assert.equal(sts[0], "reached");
  assert.equal(sts[1], "in_progress");
  assert.equal(sts[2], "upcoming");
  assert.equal(sts[3], "upcoming");
  const m3 = rep.milestones[0];
  assert.ok(m3.metrics.studyDays >= 80);
  assert.ok(m3.metrics.questions === m3.metrics.studyDays * 30);
  assert.ok(m3.metrics.accuracy > 60 && m3.metrics.accuracy < 70);
  assert.ok(m3.change.accuracyDelta > 0, `delta=${m3.change.accuracyDelta}`);
  assert.ok(m3.change.wrongReductionPct > 0, `wrongRed=${m3.change.wrongReductionPct}`);
  assert.ok(m3.metrics.areaAvg.typing != null && m3.metrics.areaAvg.sentence != null && m3.metrics.areaAvg.speaking != null);
  // 진행 중인 6개월 칸은 오늘까지의 실제 기록
  assert.equal(rep.milestones[1].metrics.questions, rep.current.questions);
  assert.equal(rep.milestones[3].metrics.questions > 0, true); // 내부 계산만 — 화면은 예정 칸에 숫자를 숨긴다
});
check("리포트 — 400일 뒤: 12개월까지 모두 '달성'", () => {
  const start = "2025-11-01";
  const sched = normalizeSchedule({ level: "beginner", days: [1, 3, 5], start_date: start });
  const log = makeLogFrom(start, 400, 40, 90);
  const rep = computeGrowthReport({ schedule: sched, log, nowMs: Date.parse("2026-12-24T12:00:00+09:00") });
  assert.deepEqual(rep.milestones.map((m) => m.status), ["reached", "reached", "reached", "reached"]);
  assert.equal(MILESTONES.length, 4);
});
check("오늘의 코스 진행 상태 — 1단계만 하면 activeStep=2, 3단계 다 하면 completed", () => {
  const d = "2026-12-24";
  const nowMs = Date.parse(`${d}T12:00:00+09:00`);
  const log1 = aggregateLog([{ id: `course:${d}:beginner:1`, at: `${d}T01:00:00.000Z`, date: d, source: "course", step: 1, level: "beginner", total: 5, correct: 3, minutes: 4 }]);
  const t1 = todayCourseStatus(log1, null, nowMs);
  assert.deepEqual(t1.doneSteps, [1]);
  assert.equal(t1.activeStep, 2);
  assert.equal(t1.courseCompleted, false);
  const log3 = aggregateLog([1, 2, 3].map((s) => ({ id: `course:${d}:beginner:${s}`, at: `${d}T01:0${s}:00.000Z`, date: d, source: "course", step: s, level: "beginner", total: 5, correct: 4, minutes: 4 })));
  const t3 = todayCourseStatus(log3, null, nowMs);
  assert.equal(t3.courseCompleted, true);
  assert.equal(t3.doneCount, 3);
});

/* ── i18n 10개 언어 ── */
const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
const flatKeys = (obj, prefix = "") => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? flatKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
check("i18n — 10개 언어 모두 ko 와 같은 키를 가진다", () => {
  const koKeys = flatKeys(P15_TRANSLATIONS.ko).sort();
  LANGS.forEach((l) => {
    assert.ok(P15_TRANSLATIONS[l], `${l} 없음`);
    const keys = flatKeys(P15_TRANSLATIONS[l]).sort();
    assert.deepEqual(keys, koKeys, `${l} 키 불일치`);
  });
});
check("i18n — 모든 언어 값이 비어 있지 않고 {변수} 가 ko 와 같다", () => {
  const vars = (s) => (String(s).match(/\{(\w+)\}/g) || []).sort();
  const koFlat = {};
  Object.entries(P15_TRANSLATIONS.ko).forEach(([sec, o]) => Object.entries(o).forEach(([k, v]) => { koFlat[`${sec}.${k}`] = v; }));
  LANGS.forEach((l) => {
    assert.ok(P15_TRANSLATIONS[l], `${l} 없음`);
    Object.entries(P15_TRANSLATIONS[l]).forEach(([sec, o]) => Object.entries(o).forEach(([k, v]) => {
      assert.ok(String(v).trim().length > 0, `${l} ${sec}.${k} 비어 있음`);
      assert.deepEqual(vars(v), vars(koFlat[`${sec}.${k}`]), `${l} ${sec}.${k} 변수 불일치`);
    }));
  });
});
check("i18n — 영어(en) 화면에 한글 0건", () => {
  const en = P15_TRANSLATIONS.en;
  const hangul = [];
  Object.entries(en).forEach(([sec, o]) => Object.entries(o).forEach(([k, v]) => { if (/[가-힣]/.test(String(v))) hangul.push(`${sec}.${k}: ${v}`); }));
  assert.equal(hangul.length, 0, hangul.slice(0, 5).join(" | "));
});
check("i18n — 새 화면에서 쓰는 키가 ko/en 에 모두 있다", () => {
  const files = [
    "src/lib/autoStudy.js",
    "src/components/student/AutoStudyScheduleCard.jsx",
    "src/components/student/TodayAutoCourseCard.jsx",
    "src/components/student/AutoStudyGrowthReportCard.jsx",
    "src/components/student/AutoStudySection.jsx",
    "src/components/student/AutoCourseStepPlayers.jsx",
    "src/pages/AutoCoursePage.jsx",
    "src/components/games/GameStageShell.jsx",
  ];
  const keys = new Set();
  files.forEach((f) => {
    const src = fs.readFileSync(path.join(root, f), "utf8");
    (src.match(/p15\.[A-Za-z0-9_]+\.[A-Za-z0-9_]+/g) || []).forEach((k) => {
      if (k === "p15.autoStudy.dayShort" || k === "p15.autoCourse.tense_") return; // 템플릿 리터럴 접두사
      keys.add(k);
    });
  });
  ["tense_current", "tense_past", "tense_future"].forEach((k) => keys.add(`p15.autoCourse.${k}`));
  for (let d = 0; d <= 6; d += 1) keys.add(`p15.autoStudy.dayShort${d}`);
  const has = (lang, key) => {
    const [, ns, k] = key.split(".");
    return !!(P15_TRANSLATIONS[lang] && P15_TRANSLATIONS[lang][ns] && P15_TRANSLATIONS[lang][ns][k] !== undefined);
  };
  const missing = [...keys].filter((k) => !has("ko", k) || !has("en", k));
  assert.equal(missing.length, 0, missing.join(", "));
});

console.log(`\n${fail === 0 ? "✅ PASS" : "❌ FAIL"} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
