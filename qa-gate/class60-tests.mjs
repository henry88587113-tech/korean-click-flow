// 2026-12-29 🎓 말문클릭 레벨별 주 3회 × 60분 자동 수업 + ⭐ 오늘 한 줄 후기 + 🎬 게임 영상 숙제 링크 회귀 테스트
//   node qa-gate/class60-tests.mjs
//
//  ① 60분 5단계 플랜 — 분 합계 60 · 레벨별 실제 링크 · Day 1/2/3 게임 로테이션 · 5가지 실력 태그
//  ② 레벨 자동 감지 — 배정(placement) → 레벨테스트(level_tests) → 초급 폴백
//  ③ KST 날짜·주차 · 오늘 추천 Day (suggestClass60Day)
//  ④ 후기 문서 — 별점 1~5 검증 · 글 200자 · 익명 동의 기본 false · 🎬 영상 https 검증 · homeworkGameTag Day 회전 · 문서 id
//  ⑤ 요약 — 학생 화면·관리자 피드 (평균·이번 주 완주 3회·동의·영상 링크)
//  ⑥ 12주 마일스톤 — weekOf / currentMilestoneId / milestoneStateOf
//  ⑦ 관리자 분석 — 5가지 실력 분포 · Pre→Mid 1→Mid 2→Post 궤적(측정 대기) · 🚦 신호등 · Students row 에 60분 후기 붙이기
//  ⑧ i18n p28 ko/en 키 일치 · EN 한글 누출 0 · {n} 자리표시자 · locales 병합
//  ⑨ 배선 정적 검사 — StudentDashboard · Class60Section · 서비스 · 관리자 패널 · 라우트 · SW v1.1.68 · 유료 API 0

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { P28_TRANSLATIONS } from "../src/i18n/p28-class60-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

const C = await import("../src/lib/class60Flow.js");
const A = await import("../src/lib/adminUnifiedHistory.js");
const UH = await import("../src/lib/unifiedHistory.js");

/* ① 60분 5단계 플랜 */
{
  for (const level of ["BEGINNER", "INTERMEDIATE"]) {
    for (const day of [1, 2, 3]) {
      const plan = C.buildClass60Plan({ level, day });
      ok(`① ${level}/Day${day} 단계 5개`, plan.steps.length === 5, String(plan.steps.length));
      ok(`① ${level}/Day${day} 분 합계 60`, plan.totalMinutes === 60 && plan.steps.reduce((s, x) => s + x.minutes, 0) === 60, String(plan.totalMinutes));
      ok(`① ${level}/Day${day} 분 배분 10·10·15·15·10`, plan.steps.map((s) => s.minutes).join(",") === "10,10,15,15,10", plan.steps.map((s) => s.minutes).join(","));
      ok(`① ${level}/Day${day} 단계 번호 1..5`, plan.steps.map((s) => s.no).join(",") === "1,2,3,4,5");
    }
  }
  const beg = C.buildClass60Plan({ level: "BEGINNER", day: 1 });
  const intl = C.buildClass60Plan({ level: "INTERMEDIATE", day: 1 });
  ok("① 초급 1단계 = 한글 소리 룰렛(/games/hangul-roulette)", beg.steps[0].href === "/games/hangul-roulette" && beg.steps[0].external === false);
  ok("① 중급 1단계 = 하나 쌤(/ai-tutor) + 한영 입트임 보조링크", intl.steps[0].href === "/ai-tutor" && intl.steps[0].altHref === "https://henry88587113-tech.github.io/drive-tikitaka/");
  ok("① 2단계 = 읽기클릭(?t=ko · 외부)", beg.steps[1].href === "https://henry88587113-tech.github.io/read-click/?t=ko" && beg.steps[1].external === true);
  ok("① 3단계 Day1 = /games/lingo-match", C.buildClass60Plan({ level: "BEGINNER", day: 1 }).steps[2].href === "/games/lingo-match");
  ok("① 3단계 Day2 = /games/word-rain", C.buildClass60Plan({ level: "BEGINNER", day: 2 }).steps[2].href === "/games/word-rain");
  ok("① 3단계 Day3 = /games/word-defense", C.buildClass60Plan({ level: "BEGINNER", day: 3 }).steps[2].href === "/games/word-defense");
  ok("① 4단계 = 말문 월드 3D(외부)", beg.steps[3].href === "https://henry88587113-tech.github.io/malmun-3d-town/" && beg.steps[3].external === true);
  ok("① 5단계 = 후기(링크 없음)", beg.steps[4].href === null && beg.steps[4].id === "review");
  ok("① 레벨별 1단계 제목 키가 다름", beg.steps[0].titleKey !== intl.steps[0].titleKey);
  // 5가지 핵심 실력 태그 — 모든 단계(1~4)에 최소 1개 · 한 주에 5가지 모두 등장
  for (const level of ["BEGINNER", "INTERMEDIATE"]) {
    const p = C.buildClass60Plan({ level, day: 1 });
    const ids = new Set(p.steps.slice(0, 4).flatMap((s) => s.skillIds || []));
    ok(`① ${level} 1~4단계 모두 실력 태그 있음`, p.steps.slice(0, 4).every((s) => (s.skillIds || []).length >= 1));
    ok(`① ${level} 한 주에 5가지 실력 모두 등장`, ["pronunciation", "reading", "speaking", "vocab", "sentence3d"].every((id) => ids.has(id)), [...ids].join(","));
  }
  ok("① CLASS60_SKILLS 5개 · 아이콘", C.CLASS60_SKILLS.length === 5 && C.CLASS60_SKILLS.map((s) => s.emoji).join("") === "🔊📖🗣️⌨️🧩", C.CLASS60_SKILLS.map((s) => s.emoji).join(""));
  ok("① 라이브 링크 검증 — App.jsx 라우트 존재", ["/games/hangul-roulette", "/ai-tutor", "/games/lingo-match", "/games/word-rain", "/games/word-defense"].every((p) => src("App.jsx").includes(`path="${p}"`)));
}

/* ② 레벨 자동 감지 */
{
  ok("② 배정 INTERMEDIATE → INTERMEDIATE(placement)", C.resolveClass60Level({ placement: { class_id: "INTERMEDIATE" } }).level === "INTERMEDIATE" && C.resolveClass60Level({ placement: { class_id: "INTERMEDIATE" } }).source === "placement");
  ok("② 배정 beginner 소문자 → BEGINNER", C.resolveClass60Level({ placement: { class_id: "beginner" } }).level === "BEGINNER");
  ok("② 배정 없음 + Pre 60% → INTERMEDIATE(test)", C.resolveClass60Level({ levelTests: { pre: { accuracy: 60 } } }).level === "INTERMEDIATE" && C.resolveClass60Level({ levelTests: { pre: { accuracy: 60 } } }).source === "test");
  ok("② 배정 없음 + Pre 59.9% → BEGINNER(test)", C.resolveClass60Level({ levelTests: { pre: { accuracy: 59.9 } } }).level === "BEGINNER");
  ok("② 늦은 단계 우선 — pre 50 · mid4 70 → INTERMEDIATE", C.resolveClass60Level({ levelTests: { pre: { accuracy: 50 }, mid4: { accuracy: 70 } } }).level === "INTERMEDIATE");
  ok("② 아무 기록 없음 → BEGINNER(fallback)", C.resolveClass60Level({}).level === "BEGINNER" && C.resolveClass60Level({}).source === "fallback");
  ok("② 배정이 있으면 테스트보다 우선", C.resolveClass60Level({ placement: { class_id: "BEGINNER" }, levelTests: { pre: { accuracy: 90 } } }).level === "BEGINNER");
}

/* ③ KST 날짜 · 주차 · 추천 Day */
{
  ok("③ KST 자정 경계 — 2026-12-28T15:30Z = 2026-12-29", C.kstDayKey(Date.parse("2026-12-28T15:30:00Z")) === "2026-12-29");
  ok("③ KST 주 시작 월요일 — 화요일 12/29 → 12/28", C.kstWeekKey(Date.parse("2026-12-29T12:00:00+09:00")) === "2026-12-28");
  ok("③ KST 주 시작 — 일요일 2027-01-03 → 2026-12-28", C.kstWeekKey(Date.parse("2027-01-03T23:00:00+09:00")) === "2026-12-28");
  ok("③ KST 주 시작 — 월요일 2027-01-04 → 2027-01-04", C.kstWeekKey(Date.parse("2027-01-04T00:10:00+09:00")) === "2027-01-04");
  ok("③ 추천 Day — 완료 없음 → Day1", C.suggestClass60Day({ completedDays: [] }).day === 1);
  ok("③ 추천 Day — Day1 완료 → Day2", C.suggestClass60Day({ completedDays: [1] }).day === 2 && C.suggestClass60Day({ completedDays: [1] }).completedCount === 1);
  ok("③ 추천 Day — Day1·2 완료 → Day3", C.suggestClass60Day({ completedDays: [1, 2] }).day === 3);
  ok("③ 추천 Day — 3번 모두 완료 → allDone · day 1", C.suggestClass60Day({ completedDays: [1, 2, 3] }).allDone === true);
  ok("③ 완료 Day 목록 — 이번 주 week_key 만", C.completedDaysOfWeek([{ week_key: "2026-12-28", day: 2 }, { week_key: "2026-12-21", day: 1 }], "2026-12-28").join(",") === "2");
  ok("③ 체크 분 합계 — 1·2단계 = 20분", C.checkedMinutes(C.buildClass60Plan({ level: "BEGINNER", day: 1 }).steps, [1, 2]) === 20);
  ok("③ normalizeDoneSteps — 중복·범위 밖 제거", C.normalizeDoneSteps([3, 3, 9, 0, "2", "x"]).join(",") === "2,3");
}

/* ④ 후기 문서 */
{
  const v0 = C.validateSessionReview({ difficulty: 0, satisfaction: 0 });
  ok("④ 별점 없으면 검증 실패(difficulty·satisfaction)", v0.ok === false && v0.errors.includes("difficulty") && v0.errors.includes("satisfaction"));
  ok("④ 별점 1~5 검증 — 3/5 통과 · 6 은 5 로 보정", C.validateSessionReview({ difficulty: 3, satisfaction: 5 }).ok && C.clampRating(6) === 5 && C.clampRating("0") === 0);
  ok("④ 글 200자 정리 · 공백 정리", C.sanitizeReviewText("  오늘   좋았어요  " + "가".repeat(400)).length === 200);
  const base = {
    uid: "uidQA1", email: "QA@Example.com ", displayName: "테스터", level: "beginner", day: 1,
    dayKey: "2026-12-29", weekKey: "2026-12-28", difficulty: 2, satisfaction: 5, reviewText: "  재미있어요 ",
    stepsDone: [1, 2, 3, 3], shareConsent: undefined, homeworkVideoUrl: "https://youtu.be/abc123", videoConsent: true, snsConsent: true,
    nowIso: "2026-12-29T03:00:00.000Z",
  };
  const doc = C.buildSessionReview(base);
  ok("④ 문서 기본 필드 — program·owner·class_id 대문자", doc.program_id === "KC2027-CLASS60-V1" && doc.owner_user_id === "uidQA1" && doc.class_id === "BEGINNER");
  ok("④ 이메일 소문자·정리", doc.email === "qa@example.com");
  ok("④ 익명 후기 동의 기본 false (값 없으면)", doc.share_consent === false);
  ok("④ 게임 영상 링크·동의·시각 저장", doc.homeworkVideoUrl === "https://youtu.be/abc123" && doc.videoConsent === true && doc.videoConsentAt === base.nowIso);
  ok("④ homeworkGameTag Day1 = lingo_match", doc.homeworkGameTag === "lingo_match");
  ok("④ Day2 = word_rain · Day3 = monster_or_3d", C.buildSessionReview({ ...base, day: 2 }).homeworkGameTag === "word_rain" && C.buildSessionReview({ ...base, day: 3 }).homeworkGameTag === "monster_or_3d");
  ok("④ steps_done 중복 제거·정렬", doc.steps_done.join(",") === "1,2,3");
  ok("④ 문서 id = uid_weekKey_Dday (한 주·한 Day 1개)", C.buildClass60ReviewDocId({ uid: "uidQA1", weekKey: "2026-12-28", day: 1 }) === "uidQA1_2026-12-28_D1");
  ok("④ 영상 URL 검증기 — 빈 값은 주소 오류 없음(단, 제출은 isHomeworkVideoMissing 로 막는다)", C.validateHomeworkVideoUrl("").ok === true);
  ok("④ 영상 URL — http 는 거절", C.validateHomeworkVideoUrl("http://youtu.be/x").ok === false && C.validateHomeworkVideoUrl("http://youtu.be/x").error === "not-https");
  ok("④ 영상 URL — https 정상 주소 통과", C.validateHomeworkVideoUrl("https://drive.google.com/file/d/abc/view").ok === true);
  ok("④ 영상 URL — 주소 아님 거절", C.validateHomeworkVideoUrl("https://").ok === false && C.validateHomeworkVideoUrl("https://not a url").ok === false);
  ok("④ 영상 URL — 500자 초과 거절", C.validateHomeworkVideoUrl("https://a.com/" + "x".repeat(600)).error === "too-long");
  const noConsent = C.buildSessionReview({ ...base, snsConsent: undefined, videoConsent: undefined });
  ok("④ 영상 동의 기본 false · 시각 빈 값", noConsent.videoConsent === false && noConsent.videoConsentAt === "");
  ok("④ 📢 SNS 동의 저장 — snsConsent true · snsConsentAt = now · snsConsentVersion 2026-12-30", doc.snsConsent === true && doc.snsConsentAt === base.nowIso && doc.snsConsentVersion === "2026-12-30", JSON.stringify({ s: doc.snsConsent, at: doc.snsConsentAt, v: doc.snsConsentVersion }));
  const snsOff = C.buildSessionReview({ ...base, snsConsent: false });
  ok("④ 📢 SNS 동의 미체크 — snsConsent false · snsConsentAt null · 기본 false", snsOff.snsConsent === false && snsOff.snsConsentAt === null && snsOff.videoConsent === false && C.buildSessionReview({ ...base, snsConsent: undefined, videoConsent: undefined }).snsConsent === false);
  ok("④ 📢 snsConsentOf — 새 문서 우선 · 옛 videoConsent 문서 호환 · 기본 false", C.snsConsentOf({ snsConsent: false, videoConsent: true }) === false && C.snsConsentOf({ videoConsent: true }) === true && C.snsConsentOf({}) === false);
  ok("④ 🎬 영상 숙제 필수 — 빈 링크는 isHomeworkVideoMissing true (제출 불가)", C.isHomeworkVideoMissing("") === true && C.isHomeworkVideoMissing("   ") === true && C.isHomeworkVideoMissing("https://youtu.be/x") === false);
  ok("④ 잘못된 영상 URL 은 저장 문서에 안 들어감", C.buildSessionReview({ ...base, homeworkVideoUrl: "javascript:alert(1)" }).homeworkVideoUrl === "");
  ok("④ isCompleteReview — 별점 둘 다 있어야 완료", C.isCompleteReview(doc) === true && C.isCompleteReview({ difficulty: 3, satisfaction: 0 }) === false);
}

/* ⑤ 요약 (학생 화면 · 관리자 피드 공용) */
{
  const NOW = Date.parse("2026-12-29T12:00:00+09:00"); // 화 12/29 · 이번 주 weekKey 2026-12-28
  const mk = (over) => ({ id: `r${Math.random()}`, program_id: C.CLASS60_PROGRAM_ID, ...over });
  const reviews = [
    mk({ owner_user_id: "u1", email: "a@x.com", display_name: "앨리스", class_id: "BEGINNER", day: 1, day_key: "2026-12-28", week_key: "2026-12-28", difficulty: 2, satisfaction: 5, review_text: "좋아요", share_consent: true, homeworkVideoUrl: "https://youtu.be/v1", homeworkGameTag: "lingo_match", videoConsent: true, updated_at: "2026-12-28T10:00:00Z" }),
    mk({ owner_user_id: "u1", email: "a@x.com", display_name: "앨리스", class_id: "BEGINNER", day: 2, day_key: "2026-12-29", week_key: "2026-12-28", difficulty: 4, satisfaction: 4, review_text: "조금 어려워요", share_consent: false, homeworkVideoUrl: "", homeworkGameTag: "word_rain", videoConsent: false, updated_at: "2026-12-29T10:00:00Z" }),
    mk({ owner_user_id: "u2", email: "b@x.com", display_name: "밥", class_id: "INTERMEDIATE", day: 1, day_key: "2026-12-22", week_key: "2026-12-21", difficulty: 3, satisfaction: 3, review_text: "", share_consent: false, homeworkVideoUrl: "https://drive.google.com/x", homeworkGameTag: "monster_or_3d", videoConsent: false, updated_at: "2026-12-22T10:00:00Z" }),
  ];
  const s = C.summarizeClass60Reviews(reviews, { nowMs: NOW });
  ok("⑤ 총 후기 3 · 학생 2", s.total === 3 && s.students === 2, `${s.total}/${s.students}`);
  ok("⑤ 이번 주 세션 2 · 참여 학생 1 · 3회 완주 0", s.weeklySessions === 2 && s.weeklyStudents === 1 && s.weeklyDone3 === 0, JSON.stringify(s));
  ok("⑤ 평균 만족도 4 · 평균 난이도 3", s.avgSatisfaction === 4 && s.avgDifficulty === 3, `${s.avgSatisfaction}/${s.avgDifficulty}`);
  ok("⑤ 익명 후기 동의 1 · 영상 링크 2 · 영상 동의 1", s.consentCount === 1 && s.videoLinkCount === 2 && s.videoConsentCount === 1, JSON.stringify(s));
  ok("⑤ 📢 SNS 동의 1 · 🔒 비공개 1 (옛 videoConsent 문서도 같은 뜻으로 집계)", s.snsConsentCount === 1 && s.videoPrivateCount === 1 && s.recent.find((r) => r.videoGameTag === "lingo_match").snsConsent === true && s.recent.find((r) => r.videoGameTag === "monster_or_3d").snsConsent === false, JSON.stringify({ a: s.snsConsentCount, p: s.videoPrivateCount }));
  ok("⑤ 최근 순 정렬 · 게임 태그 포함", s.recent[0].id === reviews[1].id && s.recent.find((r) => r.videoGameTag === "lingo_match") && s.recent.find((r) => r.videoGameTag === "monster_or_3d"));
  ok("⑤ 이번 주 3회 완주 — 3개 다 있는 학생 집계", C.summarizeClass60Reviews([...reviews, mk({ owner_user_id: "u1", day: 3, week_key: "2026-12-28", difficulty: 3, satisfaction: 4, updated_at: "2026-12-29T11:00:00Z" })], { nowMs: NOW }).weeklyDone3 === 1);
}

/* ⑥ 12주 마일스톤 */
{
  ok("⑥ Pre 없음 → week 0", C.curriculumWeekOf({ levelTests: {}, nowMs: Date.parse("2026-12-29T12:00:00+09:00") }) === 0);
  const pre = "2026-12-29T09:00:00+09:00";
  ok("⑥ Pre D+0 → W1", C.curriculumWeekOf({ levelTests: { pre: { taken_at: pre } }, nowMs: Date.parse("2026-12-29T12:00:00+09:00") }) === 1);
  ok("⑥ Pre D+21 → W4", C.curriculumWeekOf({ levelTests: { pre: { taken_at: pre } }, nowMs: Date.parse("2027-01-19T12:00:00+09:00") }) === 4);
  ok("⑥ Pre D+100 → W12(최대)", C.curriculumWeekOf({ levelTests: { pre: { taken_at: pre } }, nowMs: Date.parse("2027-04-08T12:00:00+09:00") }) === 12);
  ok("⑥ currentMilestoneId — 0→w0 · 4→mid4 · 8→mid8 · 12→post12", C.currentMilestoneId(0) === "w0" && C.currentMilestoneId(4) === "mid4" && C.currentMilestoneId(8) === "mid8" && C.currentMilestoneId(12) === "post12");
  ok("⑥ currentMilestoneId — 2→block1 · 6→block2 · 10→block3", C.currentMilestoneId(2) === "block1" && C.currentMilestoneId(6) === "block2" && C.currentMilestoneId(10) === "block3");
  const ms = C.CLASS60_MILESTONES;
  ok("⑥ 마일스톤 7칸 순서 — W0 · W1~4 · Mid1 · W5~8 · Mid2 · W9~12 · Post", ms.map((m) => m.id).join(",") === "w0,block1,mid4,block2,mid8,block3,post12");
  ok("⑥ 상태 — week 2 → block1 current · w0 done · block2 todo", C.milestoneStateOf(ms[0], 2) === "done" && C.milestoneStateOf(ms[1], 2) === "current" && C.milestoneStateOf(ms[3], 2) === "todo");
  ok("⑥ 상태 — week 0 → w0 current", C.milestoneStateOf(ms[0], 0) === "current");
}

/* ⑦ 관리자 분석 — 5가지 실력 · 궤적 · 신호등 · 학생 줄 */
{
  ok("⑦ skillOfSession — 한글 룰렛=발음 · 읽기클릭=읽기 · 입트임=말하기 · 링고매치=어휘 · 말문3D=문장3D",
    A.skillOfSession({ site: "malmun", game: "hangul_roulette" }) === "pronunciation" &&
    A.skillOfSession({ site: "readclick", game: "reading" }) === "reading" &&
    A.skillOfSession({ site: "drive_tikitaka", game: "speaking" }) === "speaking" &&
    A.skillOfSession({ site: "malmun", game: "lingo_match" }) === "vocab" &&
    A.skillOfSession({ site: "malmun3d", game: "scenario" }) === "sentence3d");
  ok("⑦ 5가지 실력 모두 이름·아이콘", A.SKILL_DEFS.length === 5 && A.SKILL_DEFS.map((d) => d.label).join(",") === "발음,읽기,말하기,어휘·타이핑,문장나열·3D");

  const NOW = Date.parse("2026-12-29T12:00:00+09:00");
  const KEY1 = UH.emailToKey("alice@example.com");
  const KEY2 = UH.emailToKey("bob@example.com");
  const historyDocs = [
    {
      key: KEY1,
      placement: { class_id: "BEGINNER" },
      level_tests: {
        pre: { score: 15, total: 30, accuracy: 50, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2026-12-20T09:00:00+09:00" },
        mid4: { score: 18, total: 30, accuracy: 60, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2027-01-17T09:00:00+09:00" },
        post12: { score: 24, total: 30, accuracy: 80, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2027-03-14T09:00:00+09:00" },
      },
      sessions: [
        { id: "s1", site: "malmun", game: "hangul_roulette", at: "2026-12-28T01:00:00Z", d: "2026-12-28", min: 3, score: 90, total: 10, acc: 90 },
        { id: "s2", site: "readclick", game: "reading", at: "2026-12-28T02:00:00Z", d: "2026-12-28", min: 5, score: 5, total: 5, acc: 100 },
        { id: "s3", site: "malmun", game: "lingo_match", at: "2026-12-28T03:00:00Z", d: "2026-12-28", min: 3, score: 300, total: 12, acc: 100 },
      ],
    },
    {
      key: KEY2,
      placement: { class_id: "INTERMEDIATE" },
      level_tests: {
        pre: { score: 21, total: 30, accuracy: 70, taken_at: "2026-12-20T09:00:00+09:00" },
        mid4: { score: 20, total: 30, accuracy: 66.7, taken_at: "2027-01-17T09:00:00+09:00" },
      },
      sessions: [
        { id: "s4", site: "drive_tikitaka", game: "speaking", at: "2026-12-10T01:00:00Z", d: "2026-12-10", min: 4, score: 3, total: 3, acc: 100 },
        { id: "s5", site: "malmun3d", game: "mission", at: "2026-12-10T02:00:00Z", d: "2026-12-10", min: 5, score: 2, total: 4, acc: 50 },
      ],
    },
  ];
  const sessionReviews = [
    { id: "uidA_2026-12-28_D1", owner_user_id: "uidA", email: "alice@example.com", display_name: "Alice", class_id: "BEGINNER", day: 1, day_key: "2026-12-28", week_key: "2026-12-28", difficulty: 2, satisfaction: 5, review_text: "재미있어요", share_consent: true, homeworkVideoUrl: "https://youtu.be/v1", homeworkGameTag: "lingo_match", videoConsent: true, videoConsentAt: "2026-12-28T10:00:00Z", updated_at: "2026-12-28T10:00:00Z" },
  ];
  const built = A.buildStudentRows({ historyDocs, applications: [], users: [], approvals: [], penalties: null, sessionReviews, nowMs: NOW });
  const byKey = Object.fromEntries(built.rows.map((r) => [r.key, r]));
  const alice = byKey[KEY1];
  const bob = byKey[KEY2];
  ok("⑦ Alice class60 세션 1 · 영상 링크 1 · 영상 동의 1", alice.class60.sessions === 1 && alice.class60.videoLinks === 1 && alice.class60.videoConsent === 1, JSON.stringify(alice.class60 && { s: alice.class60.sessions, v: alice.class60.videoLinks, c: alice.class60.videoConsent }));
  ok("⑦ Alice 후기 목록에 별점·영상 링크", alice.class60.reviews[0].satisfaction === 5 && alice.class60.reviews[0].videoUrl === "https://youtu.be/v1" && alice.class60.reviews[0].videoGameTag === "lingo_match");
  ok("⑦ Alice 신호등 = 🟢 향상 중 (Pre50→Post80 · 최근 활동)", alice.traffic.id === "green", JSON.stringify(alice.traffic));
  ok("⑦ Bob 신호등 = 🔴 (3일↑ 미접속)", bob.traffic.id === "red" && bob.daysSinceLast >= 3, JSON.stringify(bob.traffic));
  ok("⑦ 신호등 필터 — green 1명 · red 1명 · all 2명", A.filterRowsByTraffic(built.rows, "green").length === 1 && A.filterRowsByTraffic(built.rows, "red").length === 1 && A.filterRowsByTraffic(built.rows, "all").length === 2);
  ok("⑦ 신호등 — 활동 중이지만 향상 없음 → 🟡", A.trafficLightOf({ daysSinceLast: 0, gain: null }).id === "yellow" && A.trafficLightOf({ daysSinceLast: 1, gain: { gainPp: 0 } }).id === "yellow");
  ok("⑦ 신호등 — 미접속이면 향상도 있어도 🔴 우선", A.trafficLightOf({ daysSinceLast: 4, gain: { gainPp: 20 } }).id === "red");

  const act = A.computeSkillActivity(built.rows);
  ok("⑦ 5가지 실력 분포 — 총 5판 · 발음1·읽기1·말하기1·어휘1·문장3D1", act.total === 5 && act.counts.pronunciation === 1 && act.counts.reading === 1 && act.counts.speaking === 1 && act.counts.vocab === 1 && act.counts.sentence3d === 1, JSON.stringify(act.counts));
  ok("⑦ 실력 분포 비율 합 ≈ 100", act.items.reduce((s, i) => s + i.pct, 0) === 100);

  const traj = A.summarizeCohortTrajectory(built.rows);
  ok("⑦ 궤적 4단계 — Pre · Mid 1 · Mid 2 · Post", traj.stages.map((s) => s.label).join(",") === "Pre,Mid 1,Mid 2,Post");
  ok("⑦ Pre 평균 = 60 (50·70 평균) · n=2", traj.stages[0].avg === 60 && traj.stages[0].n === 2 && traj.stages[0].waiting === false);
  ok("⑦ Mid 1 평균 = 63.4 · n=2", traj.stages[1].avg === 63.4 && traj.stages[1].n === 2, JSON.stringify(traj.stages[1]));
  ok("⑦ Mid 2 기록 없음 → waiting=true · avg=null", traj.stages[2].waiting === true && traj.stages[2].avg === null && traj.stages[2].n === 0);
  ok("⑦ Post 평균 80 · n=1", traj.stages[3].avg === 80 && traj.stages[3].n === 1);
  ok("⑦ 초급/중급 분리 — Pre 초급 50 · 중급 70", traj.stages[0].byClass.BEGINNER.avg === 50 && traj.stages[0].byClass.INTERMEDIATE.avg === 70 && traj.hasClassSplit === true);
  ok("⑦ 빈 rows → hasAny false · 모두 측정 대기", A.summarizeCohortTrajectory([]).hasAny === false && A.summarizeCohortTrajectory([]).stages.every((s) => s.waiting));
  ok("⑦ homeworkGameLabelOf — lingo_match = 링고 매치", A.homeworkGameLabelOf("lingo_match") === "링고 매치" && A.homeworkGameLabelOf("monster_or_3d").includes("몬스터"));
  ok("⑦ 후기 문서 정규화 — http 영상 링크는 버림 · 게임 태그 검증", A.normalizeClass60ReviewDoc({ homeworkVideoUrl: "http://x.com/a", homeworkGameTag: "hack" }).videoUrl === "" && A.normalizeClass60ReviewDoc({ homeworkGameTag: "hack" }).videoGameTag === "");
  ok("⑦ 📢 SNS 동의 정규화 — 새 snsConsent 우선 · 옛 videoConsent 호환 · 시각/버전", A.normalizeClass60ReviewDoc({ snsConsent: true, snsConsentAt: "2026-12-30T01:00:00Z", snsConsentVersion: "2026-12-30" }).snsConsent === true && A.normalizeClass60ReviewDoc({ videoConsent: true }).snsConsent === true && A.normalizeClass60ReviewDoc({ snsConsent: false, videoConsent: true }).snsConsent === false && A.normalizeClass60ReviewDoc({ snsConsent: false }).snsConsentAt === "");
  ok("⑦ 학생 줄 class60 에 snsConsent · videoPrivate 집계", alice.class60.snsConsent === 1 && bob.class60.videoPrivate === 0, JSON.stringify({ s: alice.class60.snsConsent, p: bob.class60.videoPrivate }));
}

/* ⑧ i18n p28 */
{
  const langs = ["ko", "en"];
  const fk = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? fk(v, `${p}${k}.`) : [`${p}${k}`]));
  const koKeys = fk(P28_TRANSLATIONS.ko.class60).sort().join("|");
  ok("⑧ p28 ko·en 키 완전 일치", fk(P28_TRANSLATIONS.en.class60).sort().join("|") === koKeys);
  const all = fk(P28_TRANSLATIONS.ko.class60);
  const get = (lang, k) => k.split(".").reduce((o, p) => o[p], P28_TRANSLATIONS[lang].class60);
  ok("⑧ ko/en 빈 값 0", all.every((k) => String(get("ko", k)).trim().length > 0 && String(get("en", k)).trim().length > 0));
  const leaks = all.filter((k) => /[가-힣]/.test(String(get("en", k))));
  ok("⑧ EN 한글 누출 0", leaks.length === 0, leaks.slice(0, 5).join(","));
  const vars = (s) => (String(s).match(/\{(\w+)\}/g) || []).sort().join(",");
  const badVars = all.filter((k) => vars(get("ko", k)) !== vars(get("en", k)));
  ok("⑧ {n} 등 자리표시자 ko/en 일치", badVars.length === 0, badVars.slice(0, 5).join(","));
  ok("⑧ 핵심 문구 — 5가지 실력·12주·영상 숙제·동의 라벨", ["skillPronunciation", "skillReading", "skillSpeaking", "skillVocab", "skillSentence3d", "msW0", "msBlock1", "msMid4", "msBlock2", "msMid8", "msBlock3", "msPost12", "homeworkTitle", "homeworkTip", "snsConsentLabel", "consentLabel"].every((k) => !!get("ko", k) && !!get("en", k)));
  ok("⑧ 영상 동의 문구 — 기본 false 안내 · 얼굴 안 나오는 팁", get("en", "snsConsentLabel").includes("Optional") && get("ko", "homeworkTip").includes("얼굴") && get("en", "homeworkTip").toLowerCase().includes("no face"));
  // 🆕 2026-12-30 — 실제 게임 플레이 15~30초 3줄 안내 + SNS 홍보 활용 동의 (정확한 문구)
  ok("⑧ 3줄 안내 — ① 15~30초 화면 녹화·폰 촬영 ② 얼굴 안 나와도 OK ③ 영상 파일/링크", get("ko", "homeworkGuide1").includes("15~30초") && get("ko", "homeworkGuide1").includes("화면 녹화") && get("ko", "homeworkGuide1").includes("폰 촬영") && get("ko", "homeworkGuide2").includes("얼굴 안 나와도 OK") && get("ko", "homeworkGuide3").includes("영상 파일") && get("ko", "homeworkGuide3").includes("Google Drive/YouTube") && get("en", "homeworkGuide1").includes("15–30") && get("en", "homeworkGuide2").toLowerCase().includes("no face") && get("en", "homeworkGuide3").includes("Google Drive/YouTube"));
  ok("⑧ 숙제 제목 — (필수)/(required) · 빈 영상 안내 문구", get("ko", "homeworkTitle").includes("필수") && get("en", "homeworkTitle").includes("required") && get("ko", "needVideo").includes("15~30초") && get("en", "needVideo").includes("15–30s"));
  ok("⑧ SNS 동의 문구 KO/EN 정확히 일치 (선택·불이익 0 / Optional·No penalty if unchecked)", get("ko", "snsConsentLabel") === "(선택) 이 영상을 코리언클릭 유튜브·SNS·와디즈·홍보 자료에 올려도 돼요. (원치 않으면 체크 안 해도 수업·수료에는 불이익 0!)" && get("en", "snsConsentLabel") === "(Optional) You may share this video on KoreanClick YouTube/SNS/promotional materials. (No penalty if unchecked!)", get("ko", "snsConsentLabel"));
  // 10개 언어 i18n 키 동기화 — 새 키는 10개 언어 모두 빈 값 없이 채운다(비한국어 한글 누출 0)
  const NEW_KEYS = ["homeworkTitle", "homeworkGuideTitle", "homeworkGuide1", "homeworkGuide2", "homeworkGuide3", "homeworkFileNote", "homeworkLabel", "needVideo", "snsConsentLabel", "snsConsentNote", "snsBadgeYes", "snsBadgeNo"];
  const L10 = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
  const missing10 = [];
  const leak10 = [];
  for (const lang of L10) {
    const c60 = (P28_TRANSLATIONS[lang] && P28_TRANSLATIONS[lang].class60) || {};
    for (const k of NEW_KEYS) {
      if (!c60[k] || !String(c60[k]).trim()) missing10.push(`${lang}.${k}`);
      else if (lang !== "ko" && lang !== "ja" && /[가-힣]/.test(String(c60[k]))) leak10.push(`${lang}.${k}`);
    }
  }
  ok("⑧ 10개 언어 새 키 동기화 — 빈 값 0", missing10.length === 0, missing10.slice(0, 8).join(","));
  ok("⑧ 비한국어 8개 언어 한글 누출 0", leak10.length === 0, leak10.slice(0, 8).join(","));
  const idx = src("i18n/locales/index.js");
  ok("⑧ locales/index.js 가 P28_TRANSLATIONS 를 p28 로 병합", idx.includes("P28_TRANSLATIONS") && idx.includes("const p28 = P28_TRANSLATIONS[lang]") && idx.includes("p27, p28, p29, battle"));
}

/* ⑨ 배선 · 정적 검사 */
{
  const dash = src("pages/StudentDashboard.jsx");
  ok("⑨ StudentDashboard 가 Class60Section 을 LearningNavigationSection 위에 렌더", dash.includes('import Class60Section from "@/components/student/Class60Section"') && dash.indexOf("<Class60Section />") > 0 && dash.indexOf("<Class60Section />") < dash.indexOf("<LearningNavigationSection />"));
  const comp = src("components/student/Class60Section.jsx");
  ok("⑨ Class60Section — 레벨 감지(loadMergedResearch) · 후기 불러오기·저장 · 저장 서비스", comp.includes("loadMergedResearch(") && comp.includes("loadMyClass60Reviews(") && comp.includes("saveClass60Review(") && comp.includes("resolveClass60Level("));
  ok("⑨ Class60Section — data-testid 핵심", ["class60-section", "class60-level-badge", "class60-day-${n}", "class60-progress-bar", "class60-step-${step.no}-link", "class60-step-${step.no}-done", "class60-difficulty-${n}", "class60-satisfaction-${n}", "class60-review-text", "class60-consent", "class60-video-url", "class60-sns-consent", "class60-save", "class60-homework-mission", "class60-homework-guide", "class60-need-video", "class60-milestones", "class60-skills", "class60-my-reviews"].every((id) => comp.includes(id)));
  ok("⑨ Class60Section — 🎬 영상 필수(빈 링크 저장 불가) · 3줄 안내 · 📢 SNS 동의 기본 false", comp.includes("videoMissing") && comp.includes("needVideo") && comp.includes("homeworkGuide1") && comp.includes("snsConsentOf(") && comp.includes("useState(false)") && comp.includes("setSnsConsent(r ? snsConsentOf(r) : false)") && comp.includes("snsConsent,") && comp.includes("disabled={saving || !ratingsOk || videoInvalid || videoMissing}"));
  ok("⑨ Class60Section — 5가지 실력 칩 · 12주 마일스톤 · 영상 숙제 렌더", comp.includes("CLASS60_SKILLS.map") && comp.includes("CLASS60_MILESTONES.map") && comp.includes("step.skillIds") && comp.includes("validateHomeworkVideoUrl"));
  ok("⑨ Class60Section — 동의 체크박스 기본 false (초기값 false · review.share_consent === true)", comp.includes("useState(false)") && comp.includes("r.share_consent === true") && comp.includes("snsConsentOf"));
  ok("⑨ Class60Section — 영상 숙제 미션 Day 회전 키", comp.includes("homeworkMissionD${activeDay}"));
  const svc = src("lib/class60Service.js");
  ok("⑨ 서비스 — 컬렉션 kc2027_session_reviews · owner_user_id 조회 · setDoc merge", svc.includes('from "./class60Flow"') && svc.includes("CLASS60_COLLECTION") && svc.includes('where("owner_user_id", "==", id)') && svc.includes("setDoc(") && svc.includes("{ merge: true }"));
  ok("⑨ 서비스 — 🎬 영상 링크 빈 값은 저장 거절(missing-video)", svc.includes("isHomeworkVideoMissing(payload.homeworkVideoUrl)") && svc.includes('"missing-video"'));
  ok("⑨ class60Flow 컬렉션 이름 = kc2027_session_reviews", C.CLASS60_COLLECTION === "kc2027_session_reviews");
  const adminSvc = src("lib/adminUnifiedHistoryService.js");
  ok("⑨ 관리자 서비스 — kc2027_session_reviews 읽기 포함", adminSvc.includes('listKcfCollection("kc2027_session_reviews")') && adminSvc.includes("sessionReviews"));
  const adminComp = src("components/admin/UnifiedHistorySection.jsx");
  ok("⑨ 관리자 화면 — 궤적·실력·피드·신호등 필터·Drawer", ["CohortTrajectoryChart", "SkillActivityBars", "Class60ReviewFeed", "TRAFFIC_DEFS", "uh-traffic-pills", "uh-detail-modal", "uh-detail-overlay", "uh-traffic-badge", "uh-class60-line"].every((s) => adminComp.includes(s)));
  const panels = src("components/admin/Class60AdminPanels.jsx");
  ok("⑨ 관리자 패널 — 인라인 SVG · 후기 피드 필터 · 학생 60분 블록", panels.includes("<svg") && panels.includes("동의 완료만") && panels.includes("class60-feed-tag") && panels.includes("StudentClass60Block") && panels.includes("uh-trajectory-svg") && panels.includes("측정 대기") && panels.includes("uh-skill-bars"));
  ok("⑨ 관리자 배지 — 📢 SNS 동의 / 🔒 비공개 (피드 · 학생 상세 · 분석 줄)", panels.includes("class60-admin-sns-badge") && panels.includes("📢 SNS 동의") && panels.includes("🔒 비공개") && adminComp.includes("uh-class60-sns-badge") && adminComp.includes("uh-class60-private-badge") && adminComp.includes("📢 SNS 동의") && adminComp.includes("🔒 비공개"));
  const pure = src("lib/adminUnifiedHistory.js");
  ok("⑨ 관리자 순수 모듈 — 신호등·실력·궤적·후기 붙이기", pure.includes("trafficLightOf") && pure.includes("filterRowsByTraffic") && pure.includes("computeSkillActivity") && pure.includes("summarizeCohortTrajectory") && pure.includes("attachClass60ToRows"));
  // 유료 API 0 · Storage 업로드 0
  const newFiles = { "class60Flow.js": src("lib/class60Flow.js"), "class60Service.js": svc, "Class60Section.jsx": comp, "Class60AdminPanels.jsx": panels, "p28.js": src("i18n/p28-class60-translations.js") };
  const paidRe = /generativelanguage|openai|gemini|stripe|firebase\/storage|uploadBytes|getDownloadURL/i;
  let bad = "";
  for (const [name, text] of Object.entries(newFiles)) if (paidRe.test(text)) bad += `${name} `;
  ok("⑨ 유료 API · Storage 업로드 0 (₩0)", bad === "", bad);
  const sw = read("public/sw.js");
  const m = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑨ SW malmunclick-v1.1.76+", !!m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 76)))), m && m[0]);
  ok("⑨ SW 변경 주석 — 60분 수업 · 후기 · 영상 숙제 · 관리자 분석", sw.includes("주 3회 × 60분 자동 수업") && sw.includes("kc2027_session_reviews") && sw.includes("영상 숙제") && sw.includes("신호등 필터"));
  ok("⑨ SW v1.1.76 변경 주석 — 실제 게임 플레이 15~30초 · SNS 홍보 활용 동의 · snsConsentVersion", sw.includes("snsConsentVersion") && sw.includes("SNS 홍보 활용 동의") && sw.includes("15~30초"));
  // 기존 라우트·화면 무변경 확인 (라우트 문자열 그대로)
  ok("⑨ 기존 라우트 유지 — /my-learning · /kc2027-level-test · /games/hangul-roulette", src("App.jsx").includes('path="/my-learning"') && src("App.jsx").includes('path="/kc2027-level-test"') && src("App.jsx").includes('path="/games/hangul-roulette"') && src("App.jsx").includes('path="/ai-tutor"'));
}

if (fails.length) {
  console.log(`\n🎓 주 3회 × 60분 자동 수업 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🎓 주 3회 × 60분 자동 수업 회귀 테스트: ${pass}/${pass} PASS`);
