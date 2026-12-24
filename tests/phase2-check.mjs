/**
 * 📝🪪🚪 2027 자동 학습 2단계 — 순수 로직 + i18n 10개 언어 검사 (브라우저 없이 node 로 실행)
 *   node tests/phase2-check.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  EXAM_AREAS,
  EXAM_AREA_SIZE,
  EXAM_TOTAL,
  EXAM_PASS_SCORE,
  GRADE_BANDS,
  buildLevelExam,
  examProgress,
  examSeed,
  flattenExam,
  gradeLevelExam,
  gradeQuestion,
  gradeForScore,
  isExamPassed,
  makeAttemptId,
  score100Of,
} from "../src/lib/levelExam.js";
import {
  ID_CONDITIONS,
  analyzeEligibility,
  candidateCardNumber,
  countRecentCourses,
  expiresAtOf,
  holderNameOf,
  isValidCardNumber,
  normalizeCard,
  summarizeExams,
} from "../src/lib/studentIdCard.js";
import {
  ESCAPE_SET_MAX,
  extractThursdayQuestions,
  gradeThursdayQuestion,
  kstWeekRange,
  kstWeekStart,
  makeThursdayRoomCode,
  nextThursdayKey,
  normalizeThursdayCode,
  normalizeThursdayRoom,
  rankThursdayPlayers,
  recordDocId,
  roomDocId,
  scoreForCorrect,
  weekRangeLabel,
} from "../src/lib/thursdayEscape.js";
import { buildTodayCourse, normalizeLogEntry, kstDay } from "../src/lib/autoStudy.js";
import { P16_TRANSLATIONS } from "../src/i18n/p16-phase2-translations.js";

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
const vb = readBank("verb_typing");
const ws = readBank("wrong_sentence");
const iw = readBank("image_word_typing");
const st = readBank("sentence_transform");
const so = readBank("sentence_order");
const fb = readBank("fill_blank");
const ls = readBank("listening");

const banks = {
  vbBeginner: vb.beginner,
  vbIntermediate: vb.intermediate,
  wsBeginner: ws.beginner,
  wsIntermediate: ws.intermediate,
  iwBeginner: iw.beginner,
  stBeginner: st.beginner,
  stIntermediate: st.intermediate_advanced,
  soBeginner: so.beginner,
  soIntermediate: so.intermediate,
  fbBeginner: fb.beginner,
  fbIntermediate: fb.intermediate,
  lsBeginner: ls.beginner,
  lsIntermediate: ls.intermediate,
};
const escapeBanks = {
  iwBeginner: iw.beginner,
  stBeginner: st.beginner,
  stIntermediate: st.intermediate_advanced,
  soBeginner: so.beginner,
  soIntermediate: so.intermediate,
  fb,
  so,
  vb,
  ws,
};

/* ── 1) 레벨 종합 시험 ── */
check("시험 구성 — 6영역 × 20문항 = 120문항 (초급·중급)", () => {
  for (const level of ["beginner", "intermediate"]) {
    const ex = buildLevelExam({ level, seed: 12345, banks });
    assert.equal(ex.areas.length, 6);
    assert.deepEqual(ex.areas.map((a) => a.id), ["vocab", "typing", "order", "blank", "listening", "speak"]);
    ex.areas.forEach((a) => assert.equal(a.questions.length, 20, `${level} ${a.id}`));
    assert.equal(flattenExam(ex).length, EXAM_TOTAL);
    assert.equal(EXAM_AREAS.length, 6);
    assert.equal(EXAM_AREA_SIZE, 20);
  }
});

check("모든 문항 id 고유 · 정답 1개(객관식·듣기) · 토큰 셔플", () => {
  for (const level of ["beginner", "intermediate"]) {
    const ex = buildLevelExam({ level, seed: 777, banks });
    const flat = flattenExam(ex);
    const ids = new Set(flat.map((q) => q.id));
    assert.equal(ids.size, flat.length, "id 중복");
    flat.forEach((q) => {
      if (q.type === "choice" || q.type === "listening") {
        const same = q.options.filter((o) => String(o).trim() === String(q.answer).trim());
        assert.equal(same.length, 1, `정답 ${same.length}개: ${q.id}`);
        assert.equal(new Set(q.options).size, q.options.length, `보기 중복: ${q.id}`);
      }
      if (q.type === "order") {
        assert.ok(q.tokens.length >= 3, `조각 3개 미만: ${q.id}`);
        assert.notEqual(q.tokens.join(" "), q.correctOrder.join(" "));
        assert.equal(q.correctOrder.join(" "), q.answer);
      }
      if (q.type === "speak") assert.ok(q.sentence.length >= 6 && q.sentence.length <= 42);
      if (q.type === "typing") assert.ok(q.answer && q.accepted.includes(q.answer));
    });
  }
});

check("시험 결정성 — 같은 seed 같은 시험 · 다른 attemptId 다른 시험(고정 더미 금지)", () => {
  const a = buildLevelExam({ level: "beginner", seed: examSeed("u1", "att-1"), banks });
  const b = buildLevelExam({ level: "beginner", seed: examSeed("u1", "att-1"), banks });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = buildLevelExam({ level: "beginner", seed: examSeed("u1", "att-2"), banks });
  const idsA = flattenExam(a).map((q) => q.id).join("|");
  const idsC = flattenExam(c).map((q) => q.id).join("|");
  assert.notEqual(idsA, idsC);
  assert.ok(makeAttemptId(1700000000000, () => 0.123).startsWith("ex"));
});

check("등급 판정 — K1~K6 경계 · 통과 60점", () => {
  assert.equal(gradeForScore(0).id, "K1");
  assert.equal(gradeForScore(39).id, "K1");
  assert.equal(gradeForScore(40).id, "K2");
  assert.equal(gradeForScore(59).id, "K2");
  assert.equal(gradeForScore(60).id, "K3");
  assert.equal(gradeForScore(69).id, "K3");
  assert.equal(gradeForScore(70).id, "K4");
  assert.equal(gradeForScore(80).id, "K5");
  assert.equal(gradeForScore(90).id, "K6");
  assert.equal(gradeForScore(100).id, "K6");
  assert.equal(GRADE_BANDS.length, 6);
  assert.equal(isExamPassed(59), false);
  assert.equal(isExamPassed(60), true);
  assert.equal(EXAM_PASS_SCORE, 60);
  assert.equal(score100Of(120, 120), 100);
  assert.equal(score100Of(72, 120), 60);
});

check("채점 — 유형별 정답/오답 · 만점 시 100점 K6 · 부분 점수 K 등급", () => {
  const ex = buildLevelExam({ level: "beginner", seed: 5, banks });
  const flat = flattenExam(ex);
  // 전부 정답으로 채운다
  const answers = {};
  flat.forEach((q) => {
    if (q.type === "choice" || q.type === "listening") answers[q.id] = q.answer;
    else if (q.type === "typing") answers[q.id] = q.answer;
    else if (q.type === "order") answers[q.id] = q.correctOrder;
    else if (q.type === "speak") answers[q.id] = { mode: "mic", heard: q.sentence };
  });
  const full = gradeLevelExam(ex, answers);
  assert.equal(full.correct, 120);
  assert.equal(full.score100, 100);
  assert.equal(full.grade.id, "K6");
  assert.equal(full.passed, true);
  assert.equal(full.wrongIds.length, 0);

  // 절반(60문항)만 정답 → 50점 K2 불통과
  const half = {};
  flat.slice(0, 60).forEach((q) => { half[q.id] = answers[q.id]; });
  const r50 = gradeLevelExam(ex, half);
  assert.equal(r50.correct, 60);
  assert.equal(r50.score100, 50);
  assert.equal(r50.grade.id, "K2");
  assert.equal(r50.passed, false);

  // 72문항 정답 → 60점 K3 통과
  const pass72 = {};
  flat.slice(0, 72).forEach((q) => { pass72[q.id] = answers[q.id]; });
  const r60 = gradeLevelExam(ex, pass72);
  assert.equal(r60.score100, 60);
  assert.equal(r60.grade.id, "K3");
  assert.equal(r60.passed, true);

  // 말하기 자기확인 = 정답, 오답 보기는 오답
  const speakQ = flat.find((q) => q.type === "speak");
  assert.equal(gradeQuestion(speakQ, { mode: "self" }), true);
  assert.equal(gradeQuestion(speakQ, { mode: "mic", heard: "전혀 다른 말" }), false);
  const choiceQ = flat.find((q) => q.type === "choice");
  assert.equal(gradeQuestion(choiceQ, choiceQ.answer), true);
  assert.equal(gradeQuestion(choiceQ, "__wrong__"), false);
});

check("이어 풀기 진행률 — 답한 만큼 cursor 이동", () => {
  const ex = buildLevelExam({ level: "beginner", seed: 9, banks });
  const flat = flattenExam(ex);
  const p0 = examProgress(ex, {});
  assert.equal(p0.answered, 0);
  assert.equal(p0.cursor, 0);
  const answers = { [flat[0].id]: "x", [flat[1].id]: "y" };
  const p2 = examProgress(ex, answers);
  assert.equal(p2.answered, 2);
  assert.equal(p2.cursor, 2);
  assert.equal(p2.done, false);
});

/* ── 2) 학생증 자격 ── */
const nowMs = Date.parse("2026-12-24T10:00:00+09:00"); // 목요일
const todayKey = kstDay(nowMs);
function courseEntriesOn(dates) {
  return dates.flatMap((d, i) => [1, 2, 3].map((step) => ({
    id: `course:${d}:beginner:${step}`, at: `${d}T01:0${step}:00.000Z`, date: d, source: "course", step, area: step === 1 ? "typing" : step === 2 ? "sentence" : "speaking", total: 5, correct: 5, accuracy: 100, score: 100, minutes: 2,
  }))).flat();
}
const passResult = { id: "r1", owner_user_id: "u1", score100: 72, grade: "K4", grade_label: "중급", passed: true, finished_at: "2026-12-24T01:00:00.000Z" };
const failResult = { id: "r2", owner_user_id: "u1", score100: 45, grade: "K2", grade_label: "초급", passed: false, finished_at: "2026-12-24T02:00:00.000Z" };

check("자격 — 시험 통과 + 최근 7일 코스 3일 둘 다 필요", () => {
  const last3 = ["2026-12-22", "2026-12-23", "2026-12-24"];
  const eligible = analyzeEligibility({ examResults: [passResult], log: { entries: courseEntriesOn(last3) }, nowMs });
  assert.equal(eligible.eligible, true);
  assert.equal(eligible.conditions[0].met, true);
  assert.equal(eligible.conditions[1].met, true);
  assert.equal(eligible.study.recentCourses, 3);

  const noExam = analyzeEligibility({ examResults: [], log: { entries: courseEntriesOn(last3) }, nowMs });
  assert.equal(noExam.eligible, false);
  assert.equal(noExam.conditions[0].met, false);
  assert.equal(noExam.conditions[0].remaining, 60);
  assert.equal(noExam.conditions[0].progressPct, 0);

  const failExam = analyzeEligibility({ examResults: [failResult], log: { entries: courseEntriesOn(last3) }, nowMs });
  assert.equal(failExam.eligible, false);
  assert.equal(failExam.conditions[0].current, 45);
  assert.equal(failExam.conditions[0].remaining, 15);
  assert.equal(failExam.conditions[0].progressPct, 75);

  const twoDays = analyzeEligibility({ examResults: [passResult], log: { entries: courseEntriesOn(["2026-12-23", "2026-12-24"]) }, nowMs });
  assert.equal(twoDays.eligible, false);
  assert.equal(twoDays.study.recentCourses, 2);
  assert.equal(twoDays.conditions[1].remaining, 1);
  assert.equal(twoDays.conditions[1].progressPct, 67);

  // 8일 전 코스는 최근 7일 창 밖
  const old = analyzeEligibility({ examResults: [passResult], log: { entries: courseEntriesOn(["2026-12-15", "2026-12-16", "2026-12-17"]) }, nowMs });
  assert.equal(old.study.recentCourses, 0);
  assert.equal(old.eligible, false);

  // 코스 3단계를 다 안 하면 '완주'가 아니다
  const partial = analyzeEligibility({ examResults: [passResult], log: { entries: courseEntriesOn(["2026-12-22", "2026-12-23"]).concat(courseEntriesOn(["2026-12-24"]).filter((e) => e.step !== 3)) }, nowMs });
  assert.equal(partial.study.recentCourses, 2);
  assert.equal(partial.eligible, false);
});

check("summarizeExams — 최고점·최근점·통과", () => {
  const s = summarizeExams([failResult, passResult]);
  assert.equal(s.hasAttempt, true);
  assert.equal(s.count, 2);
  assert.equal(s.bestScore, 72);
  assert.equal(s.latestScore, 45); // 가장 최근에 본 것은 failResult(02:00)
  assert.equal(s.passed, true); // 최고점 기준 통과
  const s2 = summarizeExams([passResult, failResult]);
  assert.equal(s2.bestScore, 72);
  assert.equal(s2.latestScore, 45);
  assert.equal(s2.passed, true);
  const s3 = summarizeExams([{ ...passResult, finished_at: "2026-12-24T05:00:00.000Z" }, failResult]);
  assert.equal(s3.latestScore, 72);
  const none = summarizeExams([]);
  assert.equal(none.hasAttempt, false);
  assert.equal(none.passed, false);
  assert.equal(ID_CONDITIONS.passScore, 60);
  assert.equal(ID_CONDITIONS.recentCoursesRequired, 3);
  assert.equal(countRecentCourses(courseEntriesOn(["2026-12-24"]), { nowMs }).count, 1);
});

check("학생증 번호 — KC-ID-2027-XXXX · 같은 uid 같은 후보 · attempt 마다 다음 번호", () => {
  const n0 = candidateCardNumber("uid-abc", 0);
  const n1 = candidateCardNumber("uid-abc", 1);
  assert.equal(isValidCardNumber(n0), true);
  assert.equal(isValidCardNumber(n1), true);
  assert.notEqual(n0, n1);
  assert.equal(n0, candidateCardNumber("uid-abc", 0));
  assert.equal(isValidCardNumber("KC-ID-2027-12"), false);
  assert.equal(expiresAtOf("2026-12-24T01:00:00.000Z"), "2027-12-24");
  const card = normalizeCard({ owner_user_id: "u1", card_no: n0, holder_name: "미나", grade: "K3", grade_label: "초중급", issued_at: "2026-12-24T01:00:00.000Z", expires_at: "2027-12-24", status: "active", auto: true }, n0);
  assert.equal(card.card_no, n0);
  assert.equal(card.status, "active");
  assert.equal(holderNameOf({ profile: { nickname: "미나" }, user: { full_name: "Kim", email: "k@x.com" } }), "미나");
  assert.equal(holderNameOf({ profile: null, user: { full_name: "henry@x.com", email: "henry@x.com" } }), "henry");
});

/* ── 3) 목요일 방탈출 ── */
check("주(월~일)·방 코드 — 같은 주·슬롯이면 같은 6자리 코드", () => {
  const ws0 = kstWeekStart(nowMs);
  assert.equal(ws0, "2026-12-21");
  assert.equal(kstWeekRange(ws0).length, 7);
  assert.equal(kstWeekRange(ws0)[6], "2026-12-27");
  assert.equal(weekRangeLabel(ws0), "12/21 ~ 12/27");
  const c1 = makeThursdayRoomCode(ws0, "beginner");
  const c2 = makeThursdayRoomCode(ws0, "intermediate");
  assert.equal(c1.length, 6);
  assert.equal(c1, makeThursdayRoomCode(ws0, "beginner"));
  assert.notEqual(c1, c2);
  assert.match(c1, /^TH[A-Z0-9]{4}$/);
  assert.equal(roomDocId(c1), `thu_${c1}`);
  assert.equal(normalizeThursdayCode(c1.toLowerCase()), c1);
  assert.ok(recordDocId(ws0, "beginner", "p123").startsWith("thu_rec_2026-12-21_beginner_"));
  // 다음 목요일: 2026-12-24(목) 10:00 → 오늘
  assert.equal(nextThursdayKey(nowMs), "2026-12-24");
  // 목요일 23:00 → 다음 주 목요일
  assert.equal(nextThursdayKey(Date.parse("2026-12-24T23:00:00+09:00")), "2026-12-31");
  // 월요일 → 이번 주 목요일
  assert.equal(nextThursdayKey(Date.parse("2026-12-21T09:00:00+09:00")), "2026-12-24");
});

check("오답 우선 추출 — 오답노트 기록이 있으면 먼저, 최대 5문항", () => {
  const weekDates = kstWeekRange("2026-12-21");
  const dateKey = "2026-12-22";
  const wrong = [
    { id: "w1", type: "verb_tense", prompt: "아침 회의 전까지 한 시간 ___", answer: "일해요", accepted: ["일해요"], hint: "일하다", meaning: "I work" },
    { id: "w2", type: "sentence_order", prompt: "주말에는 시간이 많아요.", answer: "주말에는 시간이 많아요.", correctOrder: ["주말에는", "시간이", "많아요."], meaning: "I have plenty of time" },
  ];
  const entry = normalizeLogEntry({ id: `course:${dateKey}:beginner:1`, at: "2026-12-22T01:00:00.000Z", date: dateKey, source: "course", step: 1, level: "beginner", game: "auto_course_step1", area: "typing", total: 5, correct: 3, minutes: 4, wrong });
  assert.equal(entry.wrong.length, 2);
  const students = [{ uid: "u1", name: "미나", schedule: { level: "beginner", days: [1, 3, 5], start_date: "2026-12-21", valid: true }, log: { entries: [entry] } }];
  const res = extractThursdayQuestions({ level: "beginner", weekDates, students, banks: escapeBanks, seed: "2026-12-21|beginner" });
  assert.equal(res.questions.length, ESCAPE_SET_MAX);
  assert.equal(res.sources.wrong, 2);
  assert.equal(res.questions[0].source, "wrong");
  assert.equal(res.questions[0].type, "typing");
  assert.equal(res.questions[1].source, "wrong");
  assert.equal(res.questions[1].type, "order"); // 3조각 나열 → order
  assert.equal(res.matchedStudents, 1);
  // 각 문항 정답 1개
  res.questions.forEach((q) => {
    if (q.type === "choice") assert.equal(q.options.filter((o) => o === q.answer).length, 1);
    assert.ok(q.answer);
  });
  // 같은 조건이면 같은 세트(결정적)
  const res2 = extractThursdayQuestions({ level: "beginner", weekDates, students, banks: escapeBanks, seed: "2026-12-21|beginner" });
  assert.equal(JSON.stringify(res.questions), JSON.stringify(res2.questions));
});

check("코스 문항 재현 — 오답이 없으면 이번 주 오늘의 15분 코스 문항에서 추출", () => {
  const weekDates = kstWeekRange("2026-12-21");
  const dateKey = "2026-12-22";
  const students = [{
    uid: "u2", name: "켄",
    schedule: { level: "beginner", days: [1, 3, 5], start_date: "2026-12-21", valid: true },
    log: { entries: [{ id: `course:${dateKey}:beginner:1`, at: `${dateKey}T01:00:00.000Z`, date: dateKey, source: "course", step: 1, level: "beginner", game: "auto_course_step1", area: "typing", total: 5, correct: 5, accuracy: 100, score: 100, minutes: 3 }] },
  }];
  const res = extractThursdayQuestions({ level: "beginner", weekDates, students, banks: escapeBanks, seed: "s1" });
  assert.equal(res.questions.length, 5);
  assert.equal(res.sources.wrong, 0);
  assert.equal(res.sources.course, 5);
  // 실제로 그 학생의 코스 문항이 맞는지 — buildTodayCourse 재현 문항 id/정답 포함
  const course = buildTodayCourse({ level: "beginner", dateKey, uid: "u2", banks: { imageWords: iw.beginner, transforms: st.beginner, transformsIntermediate: st.intermediate_advanced, orderRows: so.beginner, orderRowsIntermediate: so.intermediate } });
  const courseAnswers = new Set(course.steps.flatMap((s) => s.questions.map((q) => q.answer)));
  res.questions.forEach((q) => assert.ok(courseAnswers.has(q.answer), `코스 문항 아님: ${q.answer}`));
});

check("문제은행 보충 — 학습 기록이 없어도 같은 레벨 5문항으로 방을 연다", () => {
  const res = extractThursdayQuestions({ level: "intermediate", weekDates: kstWeekRange("2026-12-21"), students: [], banks: escapeBanks, seed: "x" });
  assert.equal(res.questions.length, 5);
  assert.equal(res.sources.bank, 5);
  assert.equal(res.sources.wrong, 0);
  res.questions.forEach((q) => {
    assert.ok(["choice", "typing", "order"].includes(q.type));
    if (q.type === "choice") assert.equal(q.options.filter((o) => o === q.answer).length, 1);
  });
});

check("방탈출 채점·점수·랭킹·정규화", () => {
  assert.equal(gradeThursdayQuestion({ type: "choice", options: ["가", "나"], answer: "가" }, "가"), true);
  assert.equal(gradeThursdayQuestion({ type: "choice", options: ["가", "나"], answer: "가" }, "나"), false);
  assert.equal(scoreForCorrect(3), 300);
  const players = {
    a: { pid: "a", name: "미나", score: 300, correct: 3, answered: 5, total: 5, finishedAt: 2000 },
    b: { pid: "b", name: "켄", score: 500, correct: 5, answered: 5, total: 5, finishedAt: 1500 },
    c: { pid: "c", name: "아나", score: 300, correct: 3, answered: 4, total: 5, finishedAt: 0 },
  };
  const ranked = rankThursdayPlayers(players);
  assert.deepEqual(ranked.map((p) => p.pid), ["b", "a", "c"]);
  const room = normalizeThursdayRoom({ __entity: "ThursdayEscapeRoom", code: "THAB12", weekStart: "2026-12-21", slot: "intermediate", status: "live", questions: [{ id: "q1", type: "typing", prompt: "p", answer: "a" }], players, sources: { wrong: 1, course: 2, bank: 2 } }, "thu_THAB12");
  assert.equal(room.slot, "intermediate");
  assert.equal(room.course, "중급");
  assert.equal(room.status, "live");
  assert.equal(room.players.a.name, "미나");
});

/* ── 4) i18n 10개 언어 ── */
const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
const flatKeys = (obj, prefix = "") => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === "object" ? flatKeys(v, prefix ? `${prefix}.${k}` : k) : [prefix ? `${prefix}.${k}` : k]));
const varsOf = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(",");

check("i18n — 10개 언어 키 구조 완전 일치 · 변수 일치", () => {
  const koFlat = Object.fromEntries(flatKeys(P16_TRANSLATIONS.ko).map((k) => [k, k.split(".").reduce((o, p) => o[p], P16_TRANSLATIONS.ko)]));
  const koKeys = Object.keys(koFlat).sort();
  assert.ok(koKeys.length > 180, `키 수 ${koKeys.length}`);
  for (const l of LANGS) {
    assert.ok(P16_TRANSLATIONS[l], `${l} 없음`);
    const flat = Object.fromEntries(flatKeys(P16_TRANSLATIONS[l]).map((k) => [k, k.split(".").reduce((o, p) => o[p], P16_TRANSLATIONS[l])]));
    assert.deepEqual(Object.keys(flat).sort(), koKeys, `${l} 키 불일치`);
    Object.keys(flat).forEach((k) => {
      assert.equal(varsOf(flat[k]), varsOf(koFlat[k]), `${l} ${k} 변수 불일치`);
      assert.ok(String(flat[k]).trim().length > 0, `${l} ${k} 빈 값`);
    });
  }
});

check("i18n — 영어 등 9개 언어에 한글 누출 0건 (ko 제외)", () => {
  for (const l of LANGS.filter((x) => x !== "ko")) {
    const leaks = flatKeys(P16_TRANSLATIONS[l]).filter((k) => /[가-힣]/.test(String(k.split(".").reduce((o, p) => o[p], P16_TRANSLATIONS[l]))));
    assert.equal(leaks.length, 0, `${l}: ${leaks.slice(0, 5).join(", ")}`);
  }
});

check("i18n — 소스에서 쓰는 p16.* 키가 모두 사전에 있다", () => {
  const files = [
    "src/pages/LevelExamPage.jsx",
    "src/components/student/LevelExamQuestion.jsx",
    "src/pages/MyStudentIdPage.jsx",
    "src/components/student/StudentIdCardArt.jsx",
    "src/pages/VerifyStudentIdPage.jsx",
    "src/components/student/Phase2EntryCards.jsx",
    "src/pages/ThursdayEscapePage.jsx",
    "src/pages/ThursdayEscapeRelayPage.jsx",
  ];
  const koFlat = Object.fromEntries(flatKeys(P16_TRANSLATIONS.ko).map((k) => [k, true]));
  const missing = [];
  files.forEach((f) => {
    const src = fs.readFileSync(path.join(root, f), "utf8");
    const re = /["'`](p16\.[a-zA-Z0-9_.]+)["'`]/g;
    let m;
    while ((m = re.exec(src))) {
      const key = m[1];
      if (key.endsWith(".")) continue;
      const rel = key.replace(/^p16\./, "");
      // 동적 키(area*.titleKey 등)는 EXAM_AREAS/keys 에서 확인
      if (!koFlat[rel]) missing.push(`${f}: ${key}`);
    }
    // 모든 t("p16...") 직접 사용도 같은 정규식에 걸림
  });
  // EXAM_AREAS·GRADE_BANDS 의 키도 확인
  EXAM_AREAS.forEach((a) => { assert.ok(koFlat[a.titleKey.replace(/^p16\./, "")], a.titleKey); assert.ok(koFlat[a.descKey.replace(/^p16\./, "")], a.descKey); });
  GRADE_BANDS.forEach((b) => assert.ok(koFlat[b.nameKey.replace(/^p16\./, "")], b.nameKey));
  assert.deepEqual(missing, []);
});

console.log(`\n결과: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exit(1);
