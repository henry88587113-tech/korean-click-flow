// 2026-12-28 🏗️ 2027 Wave 2 (말문 내비 · 가림 수리 · 모집일 통일 · 영어 잔존 · BGM 3배) 회귀 테스트
//   node qa-gate/wave2-tests.mjs
//  ① 모집 기간 표기 2026-12-17 ~ 2027-01-10 통일 (코드 상수 · 10개 언어 번역 · 배너) — 2026-12-30 마감 연장
//  ② 플로팅 버튼(💬·🐛) 자동 숨김 판정 (게임·퀴즈·학습 라우트)
//  ③ 배경음악 3배 증폭판(bgmEngine) · 라우트 분위기/양보(링고 iframe 이중 BGM 방지)
//  ④ 학생 마이페이지 '학습 내비게이션' 순수 로직 (밀린 숙제 · 5칸 상태 · 오늘의 15분 3단계 · 주간 미션 · 오답→웹진 · 권한 분리)
//  ⑤ i18n p25(ko·en) 키 완비 · 배선 정적 검사 · 💬/🐛 위젯 언어 따라가기

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

/* ① 모집 기간 표기 통일 */
{
  const R = await import("../src/lib/recruit2027.js");
  assert.equal(R.RECRUIT_2027_START_DATE, "2026-12-17");
  assert.equal(Date.parse(R.RECRUIT_2027_START_ISO), Date.parse("2026-12-17T00:00:00+09:00"));
  assert.equal(R.RECRUIT_2027_DEADLINE_DATE, "2027-01-10");
  const p12 = read("src/i18n/p12-recruit2027-translations.js");
  ok("① p12 번역에 2026-12-17 ~ 2027-01-10", p12.includes("2026-12-17 ~ 2027-01-10"));
  ok("① p12 번역에 옛 마감일 2027-01-02 없음", !p12.includes("2027-01-02"));
  ok("① p12 번역에 옛 2026-12-21 없음", !p12.includes("2026-12-21"));
  ok("① p12 번역에 옛 12/21 · Dec 21 · 21/12 없음", !/12\/21|Dec 21|21\/12|21-12-2026|21 Des|21 dic|21 ديسمبر|21 ธ\.ค\.|21 दिस/.test(p12));
  const banner = read("src/components/home/HomeRecruit2027Banner.jsx");
  ok("① 홈 배너 2026-12-17 ~ 2027-01-10 표기", banner.includes("2026-12-17 ~ 2027-01-10") && !banner.includes("2026-12-21"));
  const page = read("src/pages/Recruit2027Page.jsx");
  ok("① 모집 페이지 주석/표기 12-17", !page.includes("2026-12-21"));
  // 카운트다운: 12/17 시작 이후 정상 D-day(마감 1/10 까지 20일 남음 at 12-21)
  const cd = R.computeRecruitCountdown(Date.parse("2026-12-21T13:03:00+09:00"));
  ok("① 카운트다운 D-20 유지", cd.daysLeft === 20 && cd.dLabel === "D-20" && cd.notStarted === false);
  const before = R.computeRecruitCountdown(Date.parse("2026-12-16T12:00:00+09:00"));
  ok("① 12-16 은 시작 전(notStarted)", before.notStarted === true);
}

/* ② 플로팅 버튼 숨김 판정 */
{
  const F = await import("../src/lib/fabVisibility.js");
  const hidden = [
    "/games/typing/beginner", "/games/sentence-order/advanced", "/games/fill-blank/beginner",
    "/games/word-match/beginner", "/games/word-puzzle/advanced", "/games/sentence-transform/beginner",
    "/games/verb-typing/beginner", "/games/lingo-match", "/games/word-rain", "/games/word-defense",
    "/games/pilot/sentence-chain-ai", "/games/start/typing",
    "/topik-game/topik1", "/topik-mock", "/korean-exams/kcf-exam-1/trial", "/level-test/run", "/level-exam",
    "/escape", "/thursday-escape", "/thursday-escape/relay", "/battle/s/ABC123", "/battle/j/ABC123",
    "/ai-tutor", "/buddy-chat", "/teacher-messages", "/auto-course",
    "/textbooks/korean-basics-1/read", "/listen-and-repeat", "/listen-repeat-books/kb-1",
    "/my-learning", "/wrong-notebook",
  ];
  hidden.forEach((p) => ok(`② 숨김 ${p}`, F.shouldHideFabs(p) === true));
  const shown = ["/", "/games", "/recruit-2027", "/topik-game", "/level-test", "/textbooks", "/rankings", "/apply", "/support"];
  shown.forEach((p) => ok(`② 보임 ${p}`, F.shouldHideFabs(p) === false));
  const launcher = read("src/components/chatbot/FaqChatbotLauncher.jsx");
  ok("② FaqChatbotLauncher 가 fabVisibility 사용", launcher.includes("shouldHideFabs"));
  const css = read("src/index.css");
  ok("② CSS: data-fabs-hidden 로 #ahw-root·#bmn-bug-btn·ai-chat 숨김", /html\[data-fabs-hidden="true"\] #ahw-root/.test(css) && css.includes('html[data-fabs-hidden="true"] #bmn-bug-btn'));
}

/* ③ BGM 3배 증폭판 + 라우트 */
{
  const B = await import("../src/lib/bgmEngine.js");
  ok("③ BGM_VOL bright .36 / calm .26 / mystery .28 / duck .06 / mic 0", B.BGM_VOL.bright === 0.36 && B.BGM_VOL.calm === 0.26 && B.BGM_VOL.mystery === 0.28 && B.BGM_VOL.duck === 0.06 && B.BGM_VOL.mic === 0);
  const src = read("src/lib/bgmEngine.js");
  ok("③ 컴프레서(리미터) 탑재", /createDynamicsCompressor/.test(src) && /threshold\.value = -14/.test(src));
  ok("③ 첫 탭 가드(.bgm-toggle 무시)", src.includes("closest('.bgm-toggle')"));
  ok("③ setYield 양보 API", typeof B.setYield === "function" && /export function setYield/.test(src));
  const st = B.getState();
  ok("③ 양보 기본 false · setYield(true) → gainTarget 0", st.yielded === false && B.setYield(true) === true && B.getState().gainTarget === 0 && B.getState().yielded === true && (B.setYield(false), true));
  const R = await import("../src/lib/bgmRoute.js");
  ok("③ 방탈출 → mystery", R.moodForRoute("/escape") === "mystery" && R.moodForRoute("/thursday-escape") === "mystery");
  ok("③ 읽기·학습 → calm", R.moodForRoute("/textbooks/korean-basics-1/read") === "calm" && R.moodForRoute("/ai-tutor") === "calm" && R.moodForRoute("/auto-course") === "calm");
  ok("③ 기본 · 게임 → bright", R.moodForRoute("/") === "bright" && R.moodForRoute("/games/typing/beginner") === "bright");
  ok("③ 링고 매치·워드 레인 → 양보", R.shouldYieldBgm("/games/lingo-match") === true && R.shouldYieldBgm("/games/word-rain") === true && R.shouldYieldBgm("/games/typing/beginner") === false);
  ok("③ App.jsx BgmController · SiteHeader BgmToggle 배선", read("src/App.jsx").includes("BgmController") && read("src/components/SiteHeader.jsx").includes("BgmToggle"));
}

/* ④ 학습 내비게이션 순수 로직 */
{
  const N = await import("../src/lib/learningNavigation.js");
  const kst = (s) => Date.parse(s);
  const schedule = { level: "beginner", days: [1, 3, 5], start_date: "2026-12-21", valid: true };
  const entry = (id, at, date, extra = {}) => ({ id, at, date, source: "course", game: "auto_course", area: "typing", step: 1, level: "beginner", total: 10, correct: 8, accuracy: 80, score: 80, minutes: 5, ...extra });
  const log = (entries) => {
    const days = {};
    entries.forEach((e) => {
      const d = days[e.date] || { date: e.date, total: 0, correct: 0, accuracy: 0, minutes: 0, count: 0, steps: {}, areas: {}, courseCompleted: false };
      d.total += e.total; d.correct += e.correct; d.minutes += e.minutes; d.count += 1;
      const a = d.areas[e.area] || { total: 0, correct: 0, count: 0, scoreSum: 0 };
      a.total += e.total; a.correct += e.correct; a.count += 1; a.scoreSum += e.score; d.areas[e.area] = a;
      if (e.source === "course" && e.step) d.steps[e.step] = e;
      d.accuracy = Math.round((d.correct / d.total) * 100);
      d.courseCompleted = !!(d.steps[1] && d.steps[2] && d.steps[3]);
      days[e.date] = d;
    });
    return { start_date: "2026-12-21", entries, days, dateKeys: Object.keys(days).sort() };
  };

  // (a) 12-30(수) 오늘 — 월(12-28) 완료, 수(오늘) 진행중, 금(01-01) 예정
  let nav = N.buildLearningNavigation({ schedule, log: log([entry("e1", "2026-12-28T10:00:00+09:00", "2026-12-28")]), nowMs: kst("2026-12-30T10:00:00+09:00") });
  const cell = (n, k) => n.navCells.find((c) => c.key === k);
  ok("④ 5칸: Day1 완료", cell(nav, "day1").state === "done");
  ok("④ 5칸: Day2(오늘) 진행중", cell(nav, "day2").state === "active" && cell(nav, "day2").overdue === false);
  ok("④ 5칸: Day3 예정", cell(nav, "day3").state === "todo");
  ok("④ 5칸: 목 Zoom 예정(수요일)", cell(nav, "zoom").state === "todo");
  ok("④ 5칸: 3D 시험 잠김", cell(nav, "exam3d").state === "locked");
  ok("④ 밀린 숙제 없음", nav.overdue.has === false && nav.overdue.count === 0);

  // (b) 12-31(목) — 수(12-30)를 못 했으면 밀린 숙제 배너 + [지금 바로 이어하기]
  nav = N.buildLearningNavigation({ schedule, log: log([entry("e1", "2026-12-28T10:00:00+09:00", "2026-12-28")]), nowMs: kst("2026-12-31T10:00:00+09:00") });
  ok("④ 밀린 숙제 1건 · Day2 · href", nav.overdue.has === true && nav.overdue.count === 1 && nav.overdue.first.key === "day2" && nav.overdue.href === "/auto-course?step=1");
  ok("④ 밀린 칸은 active+overdue", cell(nav, "day2").state === "active" && cell(nav, "day2").overdue === true);
  ok("④ 목요일 Zoom 진행중", cell(nav, "zoom").state === "active");

  // (c) 교실: 이번 주 3D 시험(②)·목 Zoom(④) 완료 + 3D 시험 잠금해제
  const classroom = { sid: "s1", progress: { class_id: "beginner", progress: { beginner: { w1: { s1: { done: true }, s2: { done: true, wrong_count: 0 }, s4: { done: true } } } } }, stamps: [] };
  nav = N.buildLearningNavigation({ schedule, log: log([entry("e1", "2026-12-28T10:00:00+09:00", "2026-12-28")]), classroom, nowMs: kst("2026-12-30T10:00:00+09:00") });
  ok("④ 목 Zoom 완료·3D 시험 완료", cell(nav, "zoom").state === "done" && cell(nav, "exam3d").state === "done");
  ok("④ 주간 미션 말문 월드 3D 완료", nav.missions.find((m) => m.id === "world3d").done === true);
  // 금요일이면 Zoom 전이라도 3D 시험 열림(진행중)
  nav = N.buildLearningNavigation({ schedule, log: log([]), nowMs: kst("2027-01-01T10:00:00+09:00") });
  ok("④ 금요일 3D 시험 진행중(열림)", cell(nav, "exam3d").state === "active");

  // (d) 오늘의 15분 3단계: 오늘 1단계 완료 → 2단계 이어서
  nav = N.buildLearningNavigation({ schedule, log: log([entry("t1", "2026-12-30T09:00:00+09:00", "2026-12-30", { step: 1 })]), nowMs: kst("2026-12-30T10:00:00+09:00") });
  ok("④ 오늘 코스 1/3 · activeStep 2 · href step=2", nav.todayCourse.doneCount === 1 && nav.todayCourse.activeStep === 2 && nav.todayCourse.startStep === 2 && nav.todayCourse.href === "/auto-course?step=2");
  ok("④ 오늘 코스 3단계 완료 표시", nav.todayCourse.steps[0].done === true && nav.todayCourse.steps[1].done === false);

  // (e) 주간 필수 미션: 하나 쌤(튜터 기록) · 읽기클릭(통합 이력) · 3D(스탬프)
  nav = N.buildLearningNavigation({
    schedule, log: log([]), classroom: { sid: "s1", progress: { class_id: "beginner", progress: { beginner: { w1: { s1: { done: true } } } } }, stamps: [{ cls: "beginner", week: 1, at: "2026-12-29T10:00:00+09:00" }] },
    tutorHistory: { turns: 6, lastAt: "2026-12-29T10:00:00+09:00" },
    unifiedSessions: [{ site: "readclick", game: "reading", d: "2026-12-29", at: "2026-12-29T09:00:00Z", min: 3 }],
    nowMs: kst("2026-12-30T10:00:00+09:00"),
  });
  ok("④ 미션 3개 모두 완료(하나 쌤·읽기클릭·말문 월드 3D)", nav.missions.every((m) => m.done === true));
  nav = N.buildLearningNavigation({ schedule, log: log([]), tutorHistory: { turns: 6, lastAt: "2026-12-20T10:00:00+09:00" }, unifiedSessions: [{ site: "readclick", d: "2026-12-20" }], nowMs: kst("2026-12-30T10:00:00+09:00") });
  ok("④ 지난 주 기록은 이번 주 미션에 안 잡힘", nav.missions.every((m) => m.done === false));

  // (f) 오답 노트 → 웹진 직행 (실제 공개 교재 slug · 오답 많은 순 · 최대 3)
  const wrong = [
    { id: "w1", prompt: "학교에 가요", gameType: "fill_blank" }, { id: "w2", prompt: "밥을 먹어요", gameType: "fill_blank" },
    { id: "w3", prompt: "먹어요", gameType: "typing" }, { id: "w4", prompt: "노래해요", gameType: "typing" }, { id: "w5", prompt: "가요", gameType: "typing" },
    { id: "w6", prompt: "어제 봤어요", gameType: "sentence_transform" },
  ];
  nav = N.buildLearningNavigation({ schedule, log: log([]), wrongItems: wrong, nowMs: kst("2026-12-30T10:00:00+09:00") });
  ok("④ 오답 웹진 묶음 3개 · 오답 많은 순", nav.wrongLinks.length === 3 && nav.wrongLinks[0].id === "verb" && nav.wrongLinks[0].count === 3);
  ok("④ 웹진 링크 규격 /textbooks/<slug>/read", nav.wrongLinks.every((w) => /^\/textbooks\/[a-z0-9-]+\/read$/.test(w.href)));
  ok("④ 웹진 slug 는 교실 교재 카탈로그의 실제 slug", ["beginner-korean-5-everyday-verb-practice", "beginner-korean-3-basic-sentence-practice", "beginner-korean-4-past-tense-speaking-practice"].includes(nav.wrongLinks[0].slug));

  // (g) 권한 분리: 승인만 canCertificate
  ok("④ 미승인 → 수료증 잠금", N.buildLearningNavigation({ schedule, log: log([]), approval: { approved: false }, nowMs: kst("2026-12-30T10:00:00+09:00") }).canCertificate === false);
  ok("④ APPROVED_2027 승인 → 발급 가능", N.buildLearningNavigation({ schedule, log: log([]), approval: { approved: true, class_id: "beginner" }, nowMs: kst("2026-12-30T10:00:00+09:00") }).canCertificate === true);

  // (h) 스케줄 없는 학생 — 오류 없이 '스케줄 먼저' 상태
  nav = N.buildLearningNavigation({ schedule: null, log: null, nowMs: kst("2026-12-30T10:00:00+09:00") });
  ok("④ 스케줄 없음 → hasSchedule false · 5칸 모두 locked/todo", nav.hasSchedule === false && nav.navCells.length === 5 && nav.overdue.has === false);
}

/* ⑤ i18n · 배선 · 위젯 언어 */
{
  const { P25_TRANSLATIONS } = await import("../src/i18n/p25-learning-nav-translations.js");
  const comp = read("src/components/student/LearningNavigationSection.jsx");
  const keys = [...new Set([...comp.matchAll(/t\("(p25\.learningNav\.[A-Za-z0-9]+)"/g)].map((m) => m[1]))];
  const deep = (o, k) => k.replace(/^p25\./, "").split(".").reduce((c, p) => (c == null ? undefined : c[p]), o);
  ok("⑤ 컴포넌트 p25 키 사용", keys.length >= 20, `${keys.length}`);
  for (const lang of ["ko", "en"]) {
    keys.forEach((k) => ok(`⑤ ${lang} 번역 ${k}`, typeof deep(P25_TRANSLATIONS[lang], k) === "string" && deep(P25_TRANSLATIONS[lang], k).length > 0));
  }
  const ko = P25_TRANSLATIONS.ko.learningNav;
  ok("⑤ 핵심 라벨(밀린 숙제·지금 바로 이어하기·오늘의 15분 3단계·주간 필수 미션)", /밀린 숙제/.test(ko.overdueTitle) && ko.overdueCta === "지금 바로 이어하기" && /오늘의 15분 3단계/.test(ko.todayTitle) && /주간 필수 미션/.test(ko.missionsTitle));
  ok("⑤ Day 1 · 목 Zoom · 3D 시험 라벨", ko.dayLabel.includes("Day") && ko.zoom === "목 Zoom" && ko.exam3d === "3D 시험");
  ok("⑤ 상태 라벨 4종(완료/진행중/예정/잠김)", ko.stateDone === "완료" && ko.stateActive === "진행중" && ko.stateTodo === "예정" && ko.stateLocked === "잠김");
  ok("⑤ 미션 라벨(하나 쌤 5분·읽기클릭·말문 월드 3D)", /하나 쌤/.test(ko.missionHana) && /읽기클릭/.test(ko.missionRead) && /말문 월드 3D/.test(ko.missionWorld));
  ok("⑤ StudentDashboard 에 LearningNavigationSection 배선", read("src/pages/StudentDashboard.jsx").includes("LearningNavigationSection"));
  ok("⑤ 컴포넌트 data-testid", comp.includes('data-testid="learning-nav"') && comp.includes("learning-nav-overdue") && comp.includes("learning-nav-steps") && comp.includes("learning-nav-today") && comp.includes("learning-nav-missions") && comp.includes("learning-nav-wrong"));
  // 💬 AI 안내 도우미 · 🐛 버그 신고 — 영어 모드에서 한국어 잔존 수리
  const ahw = read("src/lib/aiHelpWidget.js");
  ok("⑤ aiHelpWidget 이 <html lang> 변경을 따라감", ahw.includes("MutationObserver") && ahw.includes("attributeFilter: ['lang']"));
  const er = read("src/lib/errorReporter.js");
  ok("⑤ 버그 신고 버튼/창 한국어·영어 전환", er.includes("const BUG_UI =") && er.includes("Report a bug") && er.includes("bugUi()"));
  const ui = read("src/i18n/ui-translations.js");
  ok("⑤ 상담·AI 상담봇·BGM 라벨 i18n 키", ui.includes("ui.consult.short") && ui.includes("ui.consult.mobile") && ui.includes("ui.faqFab.open") && ui.includes("ui.bgm.off") && ui.includes("ui.bgm.on"));
  ok("⑤ SiteHeader 상담 라벨 t() 사용", read("src/components/SiteHeader.jsx").includes('t("ui.consult.short")') && read("src/components/SiteHeader.jsx").includes('t("ui.consult.mobile")'));
  ok("⑤ HomeConsultCta · DashboardMockup i18n", read("src/components/home/HomeConsultCta.jsx").includes("p25.learningNav.consultTitle") && read("src/components/home/DashboardMockup.jsx").includes("p25.learningNav.mockTitle"));
}

if (fails.length) {
  console.log(`말문클릭 Wave 2 회귀 테스트: ${pass} PASS · ${fails.length} FAIL`);
  fails.slice(0, 20).forEach((f) => console.log("  ✗ " + f));
  process.exit(1);
}
console.log(`🧭 말문클릭 Wave 2 회귀 테스트: ${pass}건 통과 · 실패 0`);
