/**
 * 🎓💬💼 2027 자동 학습 3단계 — 순수 로직 + i18n 10개 언어 검사 (브라우저 없이 node 로 실행)
 *   node tests/phase3-check.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveApproval, pickRecruitApplication, normalizeApproval, buildApprovalPayload } from "../src/lib/approval2027.js";
import { analyzeEligibility, summarizeExams } from "../src/lib/studentIdCard.js";
import {
  CERT_CONDITIONS,
  analyzeCertificateEligibility,
  candidateCertificateNumber,
  computeAttendance,
  computeTwelveMonths,
  isValidCertificateNumber,
  normalizeCertificate,
  normalizeCertificateNumber,
} from "../src/lib/certificate2027.js";
import {
  AI_BUDDY,
  BUDDY_SECONDS,
  buddySessionId,
  buddyTimerLabel,
  buildBuddyLogEntry,
  buildBuddySentences,
  countBuddySessionsThisWeek,
  pickBuddy,
} from "../src/lib/buddyChat.js";
import { buildMailtoHref, buildMissedAlertLine, buildMissedAlertLines, needsMissedAlert } from "../src/lib/studyAlert.js";
import {
  CAREER_CONDITIONS,
  buildPublicTalentCard,
  evaluateTalent,
  filterJobs,
  findContactLeaks,
  hasNoContactLeak,
  isJobClosed,
  jobStatusOf,
  kstTodayString,
  normalizeJob,
  sanitizeCareerProfile,
  sortJobsForBoard,
  storedProfileToCard,
  stripContactText,
  topikEstimateOf,
  validateInquiry,
} from "../src/lib/careerCenter.js";
import { addDays, addMonths, kstDay } from "../src/lib/autoStudy.js";
import { P18_TRANSLATIONS } from "../src/i18n/p18-phase3-translations.js";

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
const so = readBank("sentence_order");
const banks = { orderRows: so.beginner, orderRowsIntermediate: so.intermediate || so.beginner };

const NOW = Date.parse("2026-12-24T12:00:00+09:00");
const TODAY = kstDay(NOW);

function courseEntriesOn(dates) {
  const out = [];
  dates.forEach((d) => {
    [1, 2, 3].forEach((step) => {
      out.push({ id: `course:${d}:beginner:${step}`, at: `${d}T01:0${step}:00.000Z`, date: d, source: "course", step, level: "beginner", total: 5, correct: 5, minutes: 2, area: step === 1 ? "typing" : step === 2 ? "sentence" : "speaking" });
    });
  });
  return out;
}

/* ── 1) 2027 정식 승인 ── */
check("resolveApproval — 관리자 승인/해제가 최우선", () => {
  assert.equal(resolveApproval({ approval: { approved: true }, application: null }).approved, true);
  assert.equal(resolveApproval({ approval: { approved: true } }).source, "admin");
  assert.equal(resolveApproval({ approval: { approved: false }, application: { status: "assigned", class_id: "beginner" } }).approved, false);
  assert.equal(resolveApproval({ approval: { approved: false } }).source, "admin_denied");
  assert.equal(resolveApproval({ approval: null, application: null }).approved, false);
  assert.equal(resolveApproval({}).source, "none");
});

check("resolveApproval — 2027 모집 반 배정 완료(assigned) 는 자동 승인, 반려는 미승인", () => {
  const r = resolveApproval({ approval: null, application: { status: "assigned", class_id: "intermediate" } });
  assert.equal(r.approved, true);
  assert.equal(r.source, "recruit");
  assert.equal(r.class_id, "intermediate");
  assert.equal(resolveApproval({ approval: null, application: { status: "rejected" } }).approved, false);
  assert.equal(resolveApproval({ approval: null, application: { status: "received" } }).approved, false);
});

check("pickRecruitApplication — uid/이메일 일치, 반려보다 비반려 우선", () => {
  const apps = [
    { id: "a1", owner_user_id: "u1", email: "a@b.com", status: "rejected", created_date: "2026-12-22T00:00:00Z" },
    { id: "a2", owner_user_id: "u1", email: "a@b.com", status: "received", created_date: "2026-12-20T00:00:00Z" },
  ];
  assert.equal(pickRecruitApplication(apps, { uid: "u1" }).id, "a2");
  assert.equal(pickRecruitApplication(apps, { email: "A@B.com" }).id, "a2");
  assert.equal(pickRecruitApplication(apps, { uid: "zzz", email: "no@x.com" }), null);
});

check("승인 문서에는 개인정보(이메일·이름)를 저장하지 않는다", () => {
  const payload = buildApprovalPayload("u1", true, { by: "admin@malmunclick.com", classId: "beginner" });
  assert.equal(payload.approved, true);
  assert.equal(payload.owner_user_id, "u1");
  assert.equal("email" in payload, false);
  assert.equal("name" in payload, false);
  assert.equal(normalizeApproval(payload, "u1").class_id, "beginner");
});

/* ── 2) 학생증 — 2027 승인 학생 안에서만 ── */
check("학생증 조건 — 승인 안 됨(approved=false)이면 시험·코스 조건을 다 채워도 잠금", () => {
  const exam = [{ score100: 100, grade: "K6", passed: true, finished_at: "2026-12-24T01:00:00Z", created_at: "2026-12-24T01:00:00Z" }];
  const log = { entries: courseEntriesOn([addDays(TODAY, -1), addDays(TODAY, -2), addDays(TODAY, -3)]) };
  const blocked = analyzeEligibility({ examResults: exam, log, schedule: null, nowMs: NOW, approved: false });
  assert.equal(blocked.eligible, false);
  assert.equal(blocked.conditions.find((c) => c.id === "approval").met, false);
  const ok = analyzeEligibility({ examResults: exam, log, schedule: null, nowMs: NOW, approved: true });
  assert.equal(ok.eligible, true);
  assert.equal(ok.conditions.find((c) => c.id === "approval").met, true);
  // 레거시(승인 인자 없음)는 기존 조건만으로 판정 — 2단계 호환
  assert.equal(analyzeEligibility({ examResults: exam, log, schedule: null, nowMs: NOW }).eligible, true);
  assert.equal(summarizeExams(exam).passed, true);
});

/* ── 3) 1년 수료증 ── */
check("수료증 번호 — KC-CERT-2027-XXXX · 고유·검증", () => {
  const a = candidateCertificateNumber("uid-a", 0);
  assert.ok(/^KC-CERT-2027-\d{4}$/.test(a), a);
  assert.equal(isValidCertificateNumber(a), true);
  assert.equal(normalizeCertificateNumber(a.toLowerCase()), a);
  assert.equal(isValidCertificateNumber("KC-ID-2027-1234"), false);
  assert.notEqual(a, candidateCertificateNumber("uid-b", 0));
  const norm = normalizeCertificate({ cert_no: a, owner_user_id: "uid-a", holder_name: "Mina", grade: "K4", grade_label: "중급", issued_at: "2026-12-24T00:00:00Z" }, a);
  assert.equal(norm.status, "active");
  assert.equal(norm.holder_name, "Mina");
});

check("수료증 조건 ① — D+365(12개월) 도달 또는 관리자 예외", () => {
  const start = addDays(TODAY, -400);
  const m = computeTwelveMonths({ schedule: { start_date: start, days: [1, 3, 5], valid: true }, nowMs: NOW });
  assert.equal(m.met, true);
  assert.equal(m.reached, true);
  const recent = computeTwelveMonths({ schedule: { start_date: addDays(TODAY, -100), days: [1, 3, 5], valid: true }, nowMs: NOW });
  assert.equal(recent.met, false);
  assert.ok(recent.remainingDays > 200);
  const exc = computeTwelveMonths({ schedule: { start_date: addDays(TODAY, -100), days: [1, 3, 5], valid: true }, nowMs: NOW, exception: true });
  assert.equal(exc.met, true);
  assert.equal(exc.exception, true);
  assert.equal(computeTwelveMonths({ schedule: null, log: null, nowMs: NOW }).met, false);
});

check("수료증 조건 ③ — 주 3회 자동 코스 성실 이행 70% 게이지", () => {
  const start = addDays(TODAY, -60);
  const schedule = { start_date: start, days: [1, 3, 5], valid: true };
  // 시작일~오늘까지 약속 요일 목록
  const schedDates = [];
  let cur = start;
  let guard = 0;
  while (cur <= TODAY && guard < 1000) {
    const dow = new Date(`${cur}T00:00:00Z`).getUTCDay();
    if ([1, 3, 5].includes(dow)) schedDates.push(cur);
    cur = addDays(cur, 1);
    guard += 1;
  }
  const allDone = computeAttendance({ schedule, log: { entries: courseEntriesOn(schedDates) }, nowMs: NOW });
  assert.equal(allDone.met, true);
  assert.equal(allDone.ratePct, 100);
  // 절반만 완주 → 70% 미만
  const half = schedDates.slice(0, Math.floor(schedDates.length / 2));
  const partial = computeAttendance({ schedule, log: { entries: courseEntriesOn(half) }, nowMs: NOW });
  assert.equal(partial.met, false);
  assert.ok(partial.ratePct < CERT_CONDITIONS.attendanceRatePct);
  assert.ok(partial.ratePct > 0);
  // 코스 3단계를 다 안 하면 완주가 아니다
  const onlyTwo = courseEntriesOn(schedDates).filter((e) => e.step !== 3);
  assert.equal(computeAttendance({ schedule, log: { entries: onlyTwo }, nowMs: NOW }).done, 0);
  assert.equal(computeAttendance({ schedule: null, log: null, nowMs: NOW }).hasSchedule, false);
});

check("analyzeCertificateEligibility — 승인 + 3조건 모두 충족해야 eligible", () => {
  const start = addDays(TODAY, -400);
  const schedule = { start_date: start, days: [1, 3, 5], level: "beginner", valid: true };
  const schedDates = [];
  let cur = start;
  let guard = 0;
  while (cur <= TODAY && guard < 800) {
    const dow = new Date(`${cur}T00:00:00Z`).getUTCDay();
    if ([1, 3, 5].includes(dow)) schedDates.push(cur);
    cur = addDays(cur, 1);
    guard += 1;
  }
  const entries = courseEntriesOn(schedDates);
  // 경계: 최근 7일 3일도 채워지도록 마지막 약속일들이 완주에 포함됨
  const exam = [{ id: "ex1", owner_user_id: "u1", score100: 72, grade: "K4", grade_label: "중급", passed: true, level: "beginner", finished_at: "2026-12-24T01:00:00Z" }];
  const ok = analyzeCertificateEligibility({ approved: true, examResults: exam, log: { entries }, schedule, nowMs: NOW });
  assert.equal(ok.eligible, true);
  assert.equal(ok.conditions.find((c) => c.id === "months").met, true);
  assert.equal(ok.conditions.find((c) => c.id === "exam").met, true);
  assert.equal(ok.conditions.find((c) => c.id === "attendance").met, true);
  assert.equal(ok.conditions.find((c) => c.id === "approval").met, true);
  // 미승인 → 불가
  const noApproval = analyzeCertificateEligibility({ approved: false, examResults: exam, log: { entries }, schedule, nowMs: NOW });
  assert.equal(noApproval.eligible, false);
  assert.equal(noApproval.grade.id, "K4");
  // 시험 미통과 → 불가
  const failExam = analyzeCertificateEligibility({ approved: true, examResults: [{ score100: 45, grade: "K2", passed: false, finished_at: "2026-12-24T01:00:00Z" }], log: { entries }, schedule, nowMs: NOW });
  assert.equal(failExam.eligible, false);
  assert.equal(failExam.conditions.find((c) => c.id === "exam").met, false);
  // 12개월 미달인데 관리자 예외 → 시험·성실 충족으로 eligible
  const scheduleRecent = { start_date: addDays(TODAY, -40), days: [1, 3, 5], level: "beginner", valid: true };
  const recentDates = [];
  let c2 = scheduleRecent.start_date;
  let g2 = 0;
  while (c2 <= TODAY && g2 < 100) {
    if ([1, 3, 5].includes(new Date(`${c2}T00:00:00Z`).getUTCDay())) recentDates.push(c2);
    c2 = addDays(c2, 1);
    g2 += 1;
  }
  const exc = analyzeCertificateEligibility({ approved: true, examResults: exam, log: { entries: courseEntriesOn(recentDates) }, schedule: scheduleRecent, nowMs: NOW, exception: true });
  assert.equal(exc.eligible, true);
  assert.equal(exc.months.exception, true);
});

/* ── 4) 짝꿍 2분 대화 ── */
check("짝꿍 — 오늘의 3문장(기존 문장은행 재사용 · 결정적 · 3개)", () => {
  for (const level of ["beginner", "intermediate"]) {
    const a = buildBuddySentences({ level, dateKey: TODAY, uid: "u1", banks });
    const b = buildBuddySentences({ level, dateKey: TODAY, uid: "u1", banks });
    assert.equal(a.length, 3);
    assert.deepEqual(a, b);
    a.forEach((s) => { assert.ok(s.sentence && s.sentence.length >= 6); assert.equal(typeof s.meaning, "string"); });
  }
  assert.deepEqual(buildBuddySentences({ level: "beginner", dateKey: TODAY, uid: "u1", banks: {} }), []);
});

check("짝꿍 — 같은 레벨 + 비슷한 스케줄 우선 자동 매칭, 없으면 AI 폴백(null)", () => {
  const me = { uid: "me", level: "beginner", days: [1, 3, 5] };
  const pool = [
    { uid: "x1", name: "Other", level: "intermediate", days: [1, 3, 5], approved: true },
    { uid: "x2", name: "Partial", level: "beginner", days: [1, 2, 4], approved: true },
    { uid: "x3", name: "Same", level: "beginner", days: [1, 3, 5], approved: true },
    { uid: "x4", name: "Unapproved", level: "beginner", days: [1, 3, 5], approved: false },
  ];
  const p = pickBuddy({ me, pool, weekKey: "2026-12-21" });
  assert.equal(p.uid, "x3");
  assert.equal(p.sameDays, true);
  assert.equal(pickBuddy({ me, pool: [pool[0], pool[3]], weekKey: "2026-12-21" }), null);
  assert.equal(pickBuddy({ me: { ...me, level: "intermediate" }, pool, weekKey: "2026-12-21" }).uid, "x1");
  assert.equal(pickBuddy({ me: { uid: "me", level: "beginner", days: [4, 6, 0] }, pool: [pool[1]], weekKey: "w" }).overlap, 1);
});

check("짝꿍 — 2분 타이머 · 완료 기록(learning_logs) · 주 1~2회 게이지", () => {
  assert.equal(BUDDY_SECONDS, 120);
  assert.equal(buddyTimerLabel(120), "02:00");
  assert.equal(buddyTimerLabel(59), "00:59");
  assert.equal(AI_BUDDY.uid, "ai-minjun");
  const entry = buildBuddyLogEntry({ uid: "u1", dateKey: TODAY, level: "beginner", partnerType: "ai", at: "2026-12-24T03:00:00Z" });
  assert.equal(entry.source, "game");
  assert.equal(entry.game, "buddy_chat");
  assert.equal(entry.area, "speaking");
  assert.equal(entry.total, 3);
  assert.equal(entry.id, `buddy:${TODAY}:u1`);
  assert.equal(buddySessionId("u1", TODAY), `u1_${TODAY}`);
  const w = countBuddySessionsThisWeek([{ completed: true, date: TODAY }, { completed: false, date: TODAY }, { completed: true, date: addDays(TODAY, -30) }], NOW);
  assert.equal(w.count, 1);
  assert.equal(w.goal, 2);
});

/* ── 5) 미접속 1줄 알림 ── */
check("미접속 알림 — KO/EN 1줄 템플릿 · 놓친 학생만", () => {
  const lines = buildMissedAlertLines({ name: "Mina", days: [1, 3, 5], missedDays: 2, url: "https://x/#/auto-course" });
  assert.ok(lines.ko.includes("Mina") && lines.ko.includes("월·수·금") && lines.ko.includes("2일"));
  assert.ok(lines.en.includes("Mina") && lines.en.includes("Mon/Wed/Fri") && lines.en.includes("2 "));
  assert.ok(!/[가-힣]/.test(lines.en));
  assert.equal(buildMissedAlertLine({ name: "", days: [1], missedDays: 1, lang: "en" }).includes("there"), true);
  assert.equal(needsMissedAlert({ status: "red", missed: ["2026-12-21"] }), true);
  assert.equal(needsMissedAlert({ status: "red", missed: [] }), false);
  assert.equal(needsMissedAlert({ status: "green", missed: [] }), false);
  assert.ok(buildMailtoHref({ email: "a@b.com", subject: "hi", body: "line1\nline2" }).startsWith("mailto:a@b.com?subject=hi&body="));
});

/* ── 6) 말문클릭 취업센터 ── */
check("취업센터 — sanitize 가 연락처·주소 필드를 전부 제거한다", () => {
  const clean = sanitizeCareerProfile({
    display_name: "Mina mina@example.com 010-1234-5678",
    nationality: "Vietnam",
    fields: ["guide", "online", "hack"],
    intro_video_url: "youtu.be/abc12345678",
    public_consent: true,
    email: "mina@example.com",
    phone: "010-1234-5678",
    address: "Seoul Somewhere 123",
    contact: { phone: "+82 10 1234 5678" },
  });
  assert.deepEqual(Object.keys(clean).sort(), ["display_name", "fields", "intro_video_url", "nationality", "public_consent"].sort());
  assert.deepEqual(clean.fields, ["guide", "online"]);
  assert.equal(clean.display_name, "Mina");
  assert.ok(!clean.display_name.includes("@"));
  assert.equal(clean.intro_video_url, "https://youtu.be/abc12345678");
  assert.equal(findContactLeaks(clean).length, 0);
  assert.equal(stripContactText("call +82 10-1234-5678 now", 50), "call now");
  assert.ok(findContactLeaks({ email: "a@b.com" }).includes("email"));
  assert.ok(findContactLeaks({ note: "mail me a@b.com" }).length > 0);
  // ISO 날짜(updated_at 등)는 전화번호로 오인하지 않는다
  assert.deepEqual(findContactLeaks({ updated_at: "2026-12-24T03:05:00.000Z", date: "2026-12-24" }), []);
  // 영상 ID 속 숫자 나열도 전화번호가 아니다
  assert.deepEqual(findContactLeaks({ intro_video_url: "https://youtu.be/QA000000001" }), []);
  assert.ok(findContactLeaks({ note: "call 010-1234-5678" }).length > 0);
  assert.ok(findContactLeaks({ note: "010-1234-5678" }).length > 0);
});

check("취업센터 — 인재 자격(승인 + 시험 60+ + 성실 70% + 코스 완주 6회) & 공개 동의", () => {
  const start = addDays(TODAY, -40);
  const schedule = { start_date: start, days: [1, 3, 5], level: "beginner", valid: true };
  const dates = [];
  let c = start;
  let g = 0;
  while (c <= TODAY && g < 100) {
    if ([1, 3, 5].includes(new Date(`${c}T00:00:00Z`).getUTCDay())) dates.push(c);
    c = addDays(c, 1);
    g += 1;
  }
  const entries = courseEntriesOn(dates);
  const exam = [{ score100: 80, grade: "K5", grade_label: "중상급", passed: true, finished_at: "2026-12-24T01:00:00Z" }];
  const t = evaluateTalent({ approved: true, examResults: exam, log: { entries }, schedule, nowMs: NOW });
  assert.equal(t.eligible, true);
  assert.equal(t.completedCourses >= CAREER_CONDITIONS.minCompletedCourses, true);
  assert.equal(evaluateTalent({ approved: false, examResults: exam, log: { entries }, schedule, nowMs: NOW }).eligible, false);
  assert.equal(evaluateTalent({ approved: true, examResults: [{ score100: 50, passed: false, finished_at: "2026-12-24T01:00:00Z" }], log: { entries }, schedule, nowMs: NOW }).eligible, false);

  const profile = { display_name: "Mina", nationality: "Vietnam", fields: ["guide"], intro_video_url: "https://youtu.be/abc12345678", public_consent: true };
  const card = buildPublicTalentCard({ uid: "u1", profile, eligibility: t, examResults: exam, mockResults: [], displayNameFallback: "Mina" });
  assert.ok(card);
  assert.equal(card.grade, "K5");
  assert.equal(card.topik_estimate.grade, 4);
  assert.equal(hasNoContactLeak(card), true);
  assert.equal("email" in card, false);
  assert.equal("phone" in card, false);
  // 동의 OFF → 카드 없음
  assert.equal(buildPublicTalentCard({ uid: "u1", profile: { ...profile, public_consent: false }, eligibility: t }), null);
  // 자격 미달 → 카드 없음
  assert.equal(buildPublicTalentCard({ uid: "u1", profile, eligibility: { ...t, eligible: false } }), null);
  // 저장 프로필 → 공개 카드: 동의+검증만
  const stored = {
    owner_user_id: "u1", display_name: "Mina", nationality: "Vietnam", fields: ["guide"], intro_video_url: "", public_consent: true,
    k_grade: "K5", grade_label: "중상급", topik_estimate: { grade: 4, estimated: true, source: "level" }, exam_score: 80,
    attendance_rate_pct: 90, completed_courses: 12, study_days: 20, verified: true, email: "leak@x.com",
  };
  const card2 = storedProfileToCard(stored, "u1");
  assert.ok(card2);
  assert.equal(hasNoContactLeak(card2), true);
  assert.equal(storedProfileToCard({ ...stored, public_consent: false }, "u1"), null);
  assert.equal(storedProfileToCard({ ...stored, verified: false }, "u1"), null);
});

check("취업센터 — TOPIK 예상 급수 · 공고 필터 · 문의 검증", () => {
  assert.deepEqual(topikEstimateOf({ examScore: 95, mockResults: [] }), { grade: 5, estimated: true, source: "level" });
  assert.deepEqual(topikEstimateOf({ examScore: 95, mockResults: [{ grade: "3급", finishedAt: "2026-12-23T00:00:00Z" }] }), { grade: 3, estimated: false, source: "mock" });
  assert.equal(topikEstimateOf({ examScore: null, mockResults: [] }).grade, null);

  const jobs = [
    normalizeJob({ title: "Cafe Crew", country: "Korea", category: "service", apply_url: "https://example.com/job/1", active: true }, "j1"),
    normalizeJob({ title: "Online Tutor", country: "Korea", category: "teaching", apply_url: "javascript:alert(1)", active: true }, "j2"),
    normalizeJob({ title: "Hidden", country: "Japan", category: "guide", active: false }, "j3"),
  ];
  assert.equal(jobs[1].apply_url, "");
  assert.equal(filterJobs(jobs, {}).length, 2);
  assert.equal(filterJobs(jobs, { category: "teaching" }).length, 1);
  assert.equal(filterJobs(jobs, { country: "Japan" }).length, 0);
  assert.equal(filterJobs([jobs[2]], {}).length, 0);
  assert.equal(normalizeJob({ title: "" }), null);

  assert.equal(validateInquiry({ company_name: "Seoul School", contact_name: "Kim", contact_email: "hr@school.com" }).ok, true);
  assert.equal(validateInquiry({ company_name: "Seoul School", contact_name: "Kim", contact_phone: "+82 10-0000-0000" }).ok, true);
  assert.equal(validateInquiry({ company_name: "", contact_name: "", contact_email: "" }).ok, false);
  assert.equal(validateInquiry({ company_name: "A", contact_name: "B", contact_email: "bad-email" }).ok, false);
});

check("취업센터 — 공고 모집 중/모집 완료 자동 판정(KST) · 조기 마감 · 정렬 · 포함 토글", () => {
  const today = "2026-12-24";
  assert.equal(kstTodayString(Date.parse("2026-12-24T00:00:00Z")), "2026-12-24"); // 09:00 KST
  assert.equal(kstTodayString(Date.parse("2026-12-23T15:30:00Z")), "2026-12-24"); // 00:30 KST
  const openJob = normalizeJob({ title: "Open future", deadline: "2026-12-25", posted_at: "2026-12-20T00:00:00Z", active: true }, "open1");
  const todayJob = normalizeJob({ title: "Open today", deadline: "2026-12-24", posted_at: "2026-12-19T00:00:00Z", active: true }, "open2");
  const noDeadline = normalizeJob({ title: "Always open", deadline: "", posted_at: "2026-12-18T00:00:00Z", active: true }, "open3");
  const expired = normalizeJob({ title: "Expired", deadline: "2026-12-23", posted_at: "2026-12-21T00:00:00Z", active: true }, "closed1");
  const manual = normalizeJob({ title: "Manual closed", deadline: "2027-01-31", manualClosed: true, posted_at: "2026-12-22T00:00:00Z", active: true }, "closed2");
  const badDeadline = normalizeJob({ title: "Bad deadline", deadline: "2026/12/01", posted_at: "2026-12-17T00:00:00Z", active: true }, "open4");
  assert.equal(openJob.manualClosed, false);
  assert.equal(manual.manualClosed, true);
  assert.equal(isJobClosed(openJob, today), false);
  assert.equal(isJobClosed(todayJob, today), false); // 마감일 당일은 모집 중
  assert.equal(isJobClosed(noDeadline, today), false);
  assert.equal(isJobClosed(badDeadline, today), false);
  assert.equal(isJobClosed(expired, today), true); // 마감일 경과 → 자동 모집 완료
  assert.equal(isJobClosed(manual, today), true); // 조기 마감 토글
  assert.equal(jobStatusOf(openJob, today), "open");
  assert.equal(jobStatusOf(expired, today), "closed");
  const all = [expired, openJob, manual, todayJob, noDeadline, badDeadline];
  const sorted = sortJobsForBoard(all, today);
  // 모집 중(4개)이 위, 모집 완료(2개)가 아래
  assert.deepEqual(sorted.slice(0, 4).map((j) => j.id).sort(), ["open1", "open2", "open3", "open4"].sort());
  assert.deepEqual(sorted.slice(4).map((j) => j.id).sort(), ["closed1", "closed2"].sort());
  assert.equal(filterJobs(all, { todayKst: today, includeClosed: true }).length, 6);
  assert.equal(filterJobs(all, { todayKst: today, includeClosed: false }).length, 4);
  assert.ok(filterJobs(all, { todayKst: today, includeClosed: false }).every((j) => !isJobClosed(j, today)));
});

/* ── 7) i18n 10개 언어 ── */
check("i18n p18 — 10개 언어 키 일치 · 한글 누출 0건", () => {
  const langs = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
  const fk = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? fk(v, `${p}${k}.`) : [`${p}${k}`]));
  const koKeys = fk(P18_TRANSLATIONS.ko).sort().join("|");
  assert.ok(fk(P18_TRANSLATIONS.ko).length > 150);
  langs.forEach((l) => {
    assert.ok(P18_TRANSLATIONS[l], `${l} 누락`);
    assert.equal(fk(P18_TRANSLATIONS[l]).sort().join("|"), koKeys, `${l} 키 불일치`);
    if (l !== "ko") {
      const leaks = fk(P18_TRANSLATIONS[l]).filter((k) => /[가-힣]/.test(P18_TRANSLATIONS[l][k.split(".").reduce((o, p) => o[p], P18_TRANSLATIONS[l])]));
      assert.deepEqual(leaks, [], `${l} 한글 누출 ${leaks.slice(0, 3).join(",")}`);
    }
  });
});

console.log(`\n== phase3-check: ${pass} PASS / ${fail} FAIL`);
if (fail > 0) process.exit(1);
