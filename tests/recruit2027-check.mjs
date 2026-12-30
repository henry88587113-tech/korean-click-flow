/**
 * 2027 모집·회색불빛·강제오답·3·6·12개월 기록·4테마 웹진 — 순수 로직 + i18n 10개 언어 검사
 *   node tests/recruit2027-check.mjs
 */
import assert from "node:assert/strict";
import {
  RECRUIT_2027_VIDEO_URL,
  RECRUIT_APPLICATIONS_COLLECTION,
  RECRUIT_2027_START_ISO,
  RECRUIT_2027_DEADLINE_ISO,
  RECRUIT_STATUSES,
  RECRUIT_STATUS_IDS,
  RECRUIT_CLASS_OPTIONS,
  RECRUIT_MILESTONES,
  RECRUIT_PARTICIPATION_OPTIONS,
  RECRUIT_PARTICIPATION_QUESTION_KO,
  RECRUIT_PARTICIPATION_WARNING_KO,
  RECRUIT_REJECT_REASONS,
  computeRecruitCountdown,
  kstDayIndex,
  normalizeVideoUrl,
  isValidVideoUrl,
  isValidEmail,
  describeVideoLink,
  buildApplicationCode,
  normalizeGrowth,
  normalizeParticipation2026,
  participationLabel,
  rejectReasonLabel,
  buildRecruitGuideText,
  buildRecruitRejectNotice,
  monthsBetween,
  bucketScoresByMilestone,
  scoreProgressionLine,
  filterRecruitApplications,
  summarizeRecruitApplications,
  statusLabel,
  classLabel,
} from "../src/lib/recruit2027.js";
import {
  CLASSROOM_CLASSES,
  CLASSROOM_THEME_LINKS,
  CLASSROOM_WEEKLY_FLOW,
  CLASSROOM_REVIEW_KEY,
  computeWrongAnswerGate,
  countReviewedWrongItems,
  countUnreviewedWrongItems,
  getThemeLink,
  getThemeWeeks,
  readClassroomReviewEvidence,
  saveClassroomReviewEvidence,
  textbookReadUrl,
} from "../src/lib/classroom.js";
import { P11_TRANSLATIONS } from "../src/i18n/p11-classroom-translations.js";
import { P12_TRANSLATIONS } from "../src/i18n/p12-recruit2027-translations.js";

let pass = 0;
let fail = 0;
function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`PASS  ${name}`);
  } catch (e) {
    fail += 1;
    console.log(`FAIL  ${name} — ${String(e && e.message ? e.message : e).slice(0, 300)}`);
  }
}

/* ── 1) 모집 기간 · D-day ── */
check("모집 기간 상수: 2026-12-17 ~ 2027-01-10 (KST)", () => {
  assert.equal(Date.parse(RECRUIT_2027_START_ISO), Date.parse("2026-12-17T00:00:00+09:00"));
  assert.equal(Date.parse(RECRUIT_2027_DEADLINE_ISO), Date.parse("2027-01-10T23:59:59+09:00"));
});

check("2026-12-21 13:03 KST → D-20 · 카운트다운 숫자", () => {
  const now = Date.parse("2026-12-21T13:03:00+09:00");
  const cd = computeRecruitCountdown(now);
  assert.equal(cd.closed, false);
  assert.equal(cd.notStarted, false);
  assert.equal(cd.daysLeft, 20);
  assert.equal(cd.dLabel, "D-20");
  assert.equal(cd.days, 20);
  assert.equal(cd.hours, 10);
  assert.equal(cd.minutes, 56);
});

check("2027-01-10 당일 → D-DAY · 2027-01-11 → 마감(CLOSED)", () => {
  assert.equal(computeRecruitCountdown(Date.parse("2027-01-10T09:00:00+09:00")).dLabel, "D-DAY");
  const closed = computeRecruitCountdown(Date.parse("2027-01-11T00:00:01+09:00"));
  assert.equal(closed.closed, true);
  assert.equal(closed.dLabel, "CLOSED");
  assert.equal(closed.days, 0);
  assert.equal(closed.hours, 0);
});

check("KST 날짜 경계 (UTC 15:00 = KST 다음날 00:00)", () => {
  assert.equal(kstDayIndex(Date.parse("2026-12-21T14:59:59Z")), kstDayIndex(Date.parse("2026-12-21T00:00:00+09:00")));
  assert.equal(kstDayIndex(Date.parse("2026-12-21T15:00:00Z")), kstDayIndex(Date.parse("2026-12-22T00:00:00+09:00")));
});

/* ── 2) 영상 링크 ── */
check("영상 링크 정규화: https 누락 보정 · 위험 스킴 거부", () => {
  assert.equal(normalizeVideoUrl("youtu.be/abcDEF12345"), "https://youtu.be/abcDEF12345");
  assert.equal(normalizeVideoUrl("https://drive.google.com/file/d/FILE123/view"), "https://drive.google.com/file/d/FILE123/view");
  assert.equal(normalizeVideoUrl("javascript:alert(1)"), "");
  assert.equal(normalizeVideoUrl("ftp://x/y.mp4"), "");
  assert.equal(normalizeVideoUrl("  "), "");
  assert.equal(isValidVideoUrl("just some words"), false);
  assert.equal(isValidVideoUrl("https://youtu.be/abcDEF12345"), true);
  assert.equal(isValidEmail("a@b.co"), true);
  assert.equal(isValidEmail("nope"), false);
});

check("describeVideoLink: YouTube(시청·공유·쇼츠) · Drive 미리보기 · MP4 · 일반 링크", () => {
  assert.deepEqual(describeVideoLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), {
    kind: "youtube",
    watchUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    embedUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
    videoId: "dQw4w9WgXcQ",
  });
  assert.equal(describeVideoLink("https://youtu.be/dQw4w9WgXcQ").embedUrl, "https://www.youtube.com/embed/dQw4w9WgXcQ");
  assert.equal(describeVideoLink("https://youtube.com/shorts/dQw4w9WgXcQ").embedUrl, "https://www.youtube.com/embed/dQw4w9WgXcQ");
  const gd = describeVideoLink("https://drive.google.com/file/d/ABC_123/view?usp=sharing");
  assert.equal(gd.kind, "gdrive");
  assert.equal(gd.embedUrl, "https://drive.google.com/file/d/ABC_123/preview");
  assert.equal(describeVideoLink("https://cdn.example.com/intro.mp4").kind, "video");
  assert.equal(describeVideoLink("https://example.com/my-video").kind, "link");
  assert.equal(describeVideoLink("").kind, "empty");
});

check("공식 영상 설정 상수는 한 줄(RECRUIT_2027_VIDEO_URL)로 교체 가능", () => {
  assert.equal(typeof RECRUIT_2027_VIDEO_URL, "string");
  assert.equal(RECRUIT_APPLICATIONS_COLLECTION, "recruit_applications_2027");
});

/* ── 3) 지원서 ── */
check("접수번호 KCF-2027-XXXX 형식 · 저장 상태·반 선택지", () => {
  const code = buildApplicationCode(() => 0);
  assert.match(code, /^KCF-2027-[A-Z2-9]{4}$/);
  assert.deepEqual(RECRUIT_STATUS_IDS, ["received", "video_checked", "level_tested", "assigned", "on_hold", "rejected"]);
  assert.deepEqual(RECRUIT_STATUSES.map((s) => s.label), ["접수", "영상 확인", "레벨테스트", "반 배정 완료", "보류", "반려"]);
  assert.deepEqual(RECRUIT_CLASS_OPTIONS.map((c) => c.label), ["미배정", "초급반", "중급반"]);
  assert.equal(statusLabel("assigned"), "반 배정 완료");
  assert.equal(statusLabel("rejected"), "반려");
  assert.equal(classLabel("beginner"), "초급반");
});

check("2026년도 수업 참여 필수 질문 · 선택지 3개 · 반려 경고 문구", () => {
  assert.equal(RECRUIT_PARTICIPATION_QUESTION_KO, "2026년도 수업에 수업 참여를 성실하게 하셨나요?");
  assert.deepEqual(RECRUIT_PARTICIPATION_OPTIONS.map((o) => [o.id, o.label]), [
    ["active", "숙제와 출석을 거의 했다"],
    ["inactive", "안 했다"],
    ["new_student", "신입생이다"],
  ]);
  assert.equal(RECRUIT_PARTICIPATION_WARNING_KO, "⚠️ 출석을 안 하거나 숙제를 안 하면 신청이 반려될 수 있습니다.");
  assert.equal(normalizeParticipation2026("active"), "active");
  assert.equal(normalizeParticipation2026("inactive"), "inactive");
  assert.equal(normalizeParticipation2026("new_student"), "new_student");
  assert.equal(normalizeParticipation2026("whatever"), "");
  assert.equal(participationLabel("inactive"), "안 했다");
});

check("반려 사유 3종 · 반려 사유 라벨 · 한·영 2줄 안내 문구", () => {
  assert.deepEqual(RECRUIT_REJECT_REASONS.map((r) => r.label), ["숙제 미제출", "2026년도 결석 누적", "직접 입력"]);
  assert.equal(rejectReasonLabel("homework_missing"), "숙제 미제출");
  assert.equal(rejectReasonLabel("absences_2026"), "2026년도 결석 누적");
  assert.equal(rejectReasonLabel("custom", "  개인 사정  "), "개인 사정");
  const notice = buildRecruitRejectNotice(
    { name: "테스트학생", app_code: "KCF-2027-AB12" },
    "homework_missing",
    ""
  );
  const lines = notice.split("\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[0].includes("테스트학생님") && lines[0].includes("KCF-2027-AB12") && lines[0].includes("숙제 미제출"));
  assert.ok(/Hello/.test(lines[1]) && lines[1].includes("Homework not submitted"));
  assert.ok(!notice.includes("undefined"));
  const custom = buildRecruitRejectNotice({ name: "T", app_code: "X" }, "custom", "Test reason");
  assert.ok(custom.includes("Test reason"));
});

check("normalizeGrowth: 3·6·12개월 기본 모양 · 링크 정규화 · 메모 trim", () => {
  const g = normalizeGrowth({ m3: { video_url: "youtu.be/abcdefghijk", note: "  좋아졌어요  " } });
  assert.equal(g.m3.video_url, "https://youtu.be/abcdefghijk");
  assert.equal(g.m3.note, "좋아졌어요");
  assert.deepEqual(g.m6, { video_url: "", note: "", updated_at: "" });
  assert.deepEqual(g.m12, { video_url: "", note: "", updated_at: "" });
});

check("관리자 안내/앱설치 푸시 문구에 이름·접수번호·앱설치·푸시·Zoom·마감이 들어간다", () => {
  const text = buildRecruitGuideText({ name: "테스트학생", app_code: "KCF-2027-AB12", class_id: "beginner", level_test_score: 72 });
  ["테스트학생님", "KCF-2027-AB12", "초급반", "레벨테스트 72점", "앱을 설치", "푸시", "Zoom", "2027년 1월 10일", "#/register", "#/kc2027-level-test"].forEach((needle) => {
    assert.ok(text.includes(needle), `missing: ${needle}`);
  });
  assert.ok(!text.includes("undefined"));
});

/* ── 4) 3·6·12개월 점수 추이 ── */
check("버킷 점수 추이: 0~3개월 m0 · 3~6 m3 · 6~12 m6 · 12+ m12 + 첫→최고 한 줄", () => {
  const enrolled = Date.parse("2027-01-10T00:00:00Z");
  const day = 86400000;
  const stamps = [
    { score: 50, completed_at: new Date(enrolled + 10 * day).toISOString() },
    { score: 70, completed_at: new Date(enrolled + 60 * day).toISOString() },
    { score: 80, completed_at: new Date(enrolled + 120 * day).toISOString() },
    { score: 90, completed_at: new Date(enrolled + 390 * day).toISOString() },
  ];
  const b = bucketScoresByMilestone(stamps, enrolled);
  assert.equal(b.m0.count, 2);
  assert.equal(b.m0.avg, 60);
  assert.equal(b.m0.best, 70);
  assert.equal(b.m3.count, 1);
  assert.equal(b.m3.avg, 80);
  assert.equal(b.m6.count, 0);
  assert.equal(b.m12.count, 1);
  assert.equal(b.m12.best, 90);
  const prog = scoreProgressionLine(stamps);
  assert.deepEqual(prog, { count: 4, first: 50, best: 90, last: 90 });
  assert.ok(monthsBetween(enrolled, enrolled + 30 * day) > 0.9 && monthsBetween(enrolled, enrolled + 30 * day) < 1.1);
});

check("스탬프 없으면 모든 버킷 0 · 진행 한 줄 null", () => {
  const b = bucketScoresByMilestone([], 0);
  assert.equal(b.m0.count, 0);
  assert.equal(b.m12.count, 0);
  assert.equal(scoreProgressionLine([]), null);
});

/* ── 5) 관리자 필터·KPI ── */
check("관리자 필터(상태/반)와 KPI(총원·영상·레벨테스트·반배정)", () => {
  const rows = [
    { id: "a", status: "received", class_id: "", intro_video_url: "https://youtu.be/aaaaaaaaaa", level_test_score: null },
    { id: "b", status: "level_tested", class_id: "beginner", intro_video_url: "https://youtu.be/bbbbbbbbbb", level_test_score: 68 },
    { id: "c", status: "assigned", class_id: "intermediate", intro_video_url: "", level_test_score: 85 },
    { id: "d", status: "on_hold", class_id: "", intro_video_url: "https://youtu.be/dddddddddd", level_test_score: 0 },
  ];
  assert.equal(filterRecruitApplications(rows, { status: "all", classFilter: "all" }).length, 4);
  assert.deepEqual(filterRecruitApplications(rows, { status: "level_tested" }).map((r) => r.id), ["b"]);
  assert.deepEqual(filterRecruitApplications(rows, { classFilter: "beginner" }).map((r) => r.id), ["b"]);
  assert.deepEqual(filterRecruitApplications(rows, { classFilter: "none" }).map((r) => r.id), ["a", "d"]);
  assert.deepEqual(summarizeRecruitApplications(rows), { total: 4, videos: 3, levelTested: 3, assigned: 2 });
});

/* ── 6) 교실 4테마 웹진 링크 · 주간 흐름도 ── */
check("4가지 테마(카페·편의점·병원·지하철)가 모두 실제 교재 slug 로 연결된다", () => {
  assert.deepEqual(CLASSROOM_THEME_LINKS.map((t) => t.id), ["cafe", "conv", "hospital", "subway"]);
  const allSlugs = new Set();
  CLASSROOM_CLASSES.forEach((c) => c.weeks.forEach((w) => allSlugs.add(w.bookSlug)));
  CLASSROOM_THEME_LINKS.forEach((th) => {
    assert.ok(allSlugs.has(th.bookSlug), `${th.id} 대표 교재가 교실 주차 교재에 없음`);
    assert.ok(th.nameKey.startsWith("p11.classroom.theme"), th.nameKey);
    assert.ok(th.bookKey.startsWith("p11.classroom.book"), th.bookKey);
  });
  assert.deepEqual(getThemeWeeks("cafe").map((w) => w.week), [1, 3, 5]);
  assert.deepEqual(getThemeWeeks("conv").map((w) => w.week), [2, 4]);
  assert.deepEqual(getThemeWeeks("hospital").map((w) => w.week), [1, 3, 5]);
  assert.deepEqual(getThemeWeeks("subway").map((w) => w.week), [2, 4]);
  assert.equal(getThemeLink("cafe").bookSlug, "korean-basics-1");
  assert.equal(getThemeLink("hospital").bookSlug, "korean-conversation-2");
  assert.equal(getThemeLink("nope"), null);
});

check("모든 교실 주차 교재 slug → /textbooks/{slug}/read 깨끗한 경로 (10개 전부)", () => {
  const urls = new Set();
  CLASSROOM_CLASSES.forEach((c) => c.weeks.forEach((w) => urls.add(textbookReadUrl(w.bookSlug))));
  CLASSROOM_THEME_LINKS.forEach((th) => urls.add(textbookReadUrl(th.bookSlug)));
  assert.equal(urls.size, 10);
  [...urls].forEach((u) => assert.match(u, /^\/textbooks\/[a-z0-9-]+\/read$/));
  assert.ok(urls.has("/textbooks/korean-basics-1/read"));
});

check("주간 흐름도 순서: 월(웹진) → 수(말문 월드 3D) → 금(오답·30초 복습) → 목(Zoom 게임 시험)", () => {
  assert.deepEqual(CLASSROOM_WEEKLY_FLOW.map((f) => f.id), ["mon", "wed", "fri", "thu"]);
  assert.deepEqual(CLASSROOM_WEEKLY_FLOW.map((f) => P11_TRANSLATIONS.ko.classroom[f.dayKey.split(".").pop()]), ["월", "수", "금", "목"]);
  assert.equal(CLASSROOM_WEEKLY_FLOW.filter((f) => f.exam).length, 1);
  assert.equal(CLASSROOM_WEEKLY_FLOW[3].exam, true);
});

/* ── 7) ③ 강제 오답 잠금 · 복습 증거 ── */
check("computeWrongAnswerGate: 오답 0이면 열림 · 2개면 막힘 · 2개 복습하면 열림", () => {
  assert.equal(computeWrongAnswerGate({ stampWrong: 0, localWrong: 0, reviewed: 0 }).resolved, true);
  const blocked = computeWrongAnswerGate({ stampWrong: 2, localWrong: 0, reviewed: 0 });
  assert.equal(blocked.need, 2);
  assert.equal(blocked.resolved, false);
  assert.equal(blocked.remaining, 2);
  const partial = computeWrongAnswerGate({ stampWrong: 2, reviewed: 1 });
  assert.equal(partial.resolved, false);
  const ok = computeWrongAnswerGate({ stampWrong: 2, reviewed: 2 });
  assert.equal(ok.resolved, true);
  assert.equal(computeWrongAnswerGate({ stampWrong: 1, localWrong: 3, reviewed: 0 }).need, 3);
});

check("복습 증거(localStorage 모의): 안 푼 오답 vs 복습(reps>0) 오답 구분", () => {
  const items = [
    { id: "a", savedAt: "2026-12-21T01:00:00Z" },
    { id: "b", savedAt: "2026-12-21T01:01:00Z" },
    { id: "old", savedAt: "2026-12-01T01:00:00Z" },
  ];
  const cards = { a: { reps: 1 }, b: { reps: 0 } };
  const getCard = (id) => cards[id] || null;
  assert.equal(countUnreviewedWrongItems(items, getCard, { sinceIso: "2026-12-21T00:00:00Z" }), 1);
  assert.equal(countReviewedWrongItems(items, getCard, { sinceIso: "2026-12-21T00:00:00Z" }), 1);
  assert.equal(countUnreviewedWrongItems(items, getCard), 2);
  assert.equal(countReviewedWrongItems(items, getCard), 1);
});

check("교실 복습 증거 저장/읽기 (cls_week 키)", () => {
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  assert.equal(readClassroomReviewEvidence("beginner", 1, storage), null);
  const saved = saveClassroomReviewEvidence("beginner", 1, { reviewed: 2, need: 2 }, storage);
  assert.equal(saved.reviewed, 2);
  assert.ok(mem.has(CLASSROOM_REVIEW_KEY));
  const back = readClassroomReviewEvidence("beginner", 1, storage);
  assert.equal(back.reviewed, 2);
  assert.equal(readClassroomReviewEvidence("beginner", 2, storage), null);
});

/* ── 8) 3·6·12개월 칸 정의 ── */
check("변화 기록 4칸: 0개월(입학 영상) → 3 → 6 → 12개월", () => {
  assert.deepEqual(RECRUIT_MILESTONES.map((m) => m.id), ["m0", "m3", "m6", "m12"]);
  assert.deepEqual(RECRUIT_MILESTONES.map((m) => m.months), [0, 3, 6, 12]);
  RECRUIT_MILESTONES.forEach((m) => {
    assert.ok(P11_TRANSLATIONS.ko.classroom[m.titleKey.split(".").pop()]);
  });
});

/* ── 9) i18n 10개 언어 ── */
const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
const varsOf = (s) => (String(s).match(/\{(\w+)\}/g) || []).sort().join(",");

check("p12 10개 언어: ko 와 같은 134개 키 · 빈 값 없음 · 키 노출 없음", () => {
  const koKeys = Object.keys(P12_TRANSLATIONS.ko.recruit).sort();
  assert.equal(koKeys.length, 134);
  assert.deepEqual(Object.keys(P12_TRANSLATIONS).sort(), [...LANGS].sort());
  LANGS.forEach((code) => {
    const keys = Object.keys(P12_TRANSLATIONS[code].recruit).sort();
    assert.deepEqual(keys, koKeys, code);
    keys.forEach((k) => {
      const v = P12_TRANSLATIONS[code].recruit[k];
      assert.equal(typeof v, "string", `${code}.${k}`);
      assert.ok(v.trim().length > 0, `${code}.${k} empty`);
      assert.notEqual(v, k);
      assert.notEqual(v, `p12.recruit.${k}`);
    });
  });
});

check("p12 영어(en)에는 한국어(가-힣)가 한 글자도 없다", () => {
  Object.entries(P12_TRANSLATIONS.en.recruit).forEach(([k, v]) => {
    assert.equal(/[\uac00-\ud7a3]/.test(v), false, `en.${k}: ${v}`);
  });
});

check("p12 치환 자리표시자 없음 · en 2027 제목/기간/도움말 포함", () => {
  LANGS.forEach((code) => {
    Object.entries(P12_TRANSLATIONS[code].recruit).forEach(([k, v]) => {
      assert.equal(varsOf(v), "", `${code}.${k} has vars: ${v}`);
    });
  });
  assert.ok(P12_TRANSLATIONS.ko.recruit.title.includes("2027년 코리언클릭 국제교육원 수업 진행 방식 변경 안내 & 학생 모집"));
  assert.ok(P12_TRANSLATIONS.ko.recruit.periodValue.includes("2026-12-17 ~ 2027-01-10"));
  assert.ok(P12_TRANSLATIONS.ko.recruit.videoHelper.includes("스마트폰으로 30~60초 자기소개 찍어서 링크만 붙여넣어 주세요!"));
});

check("신규 10개국어 키: 2026 참여 질문·선택지·경고 · 반려 상태/사유 · 레벨테스트 안내 카드", () => {
  const newKeys = [
    "labelParticipation2026",
    "participationActive",
    "participationInactive",
    "participationNew",
    "participationWarn",
    "appStatusLabel",
    "statusReceived",
    "statusVideoChecked",
    "statusLevelTested",
    "statusAssigned",
    "statusOnHold",
    "statusRejected",
    "rejectReasonLabel",
    "rejectReasonHomework",
    "rejectReasonAbsences",
    "rejectReasonCustom",
    "rejectedTitle",
    "rejectedDesc",
    "levelSavedGuide",
    "levelGoRecruit",
    "levelGoClassroom",
  ];
  LANGS.forEach((code) => {
    newKeys.forEach((k) => {
      assert.equal(typeof P12_TRANSLATIONS[code].recruit[k], "string", `${code}.${k}`);
      assert.ok(P12_TRANSLATIONS[code].recruit[k].trim().length > 0, `${code}.${k} empty`);
    });
  });
  assert.equal(P12_TRANSLATIONS.ko.recruit.labelParticipation2026, "2026년도 수업에 수업 참여를 성실하게 하셨나요?");
  assert.equal(P12_TRANSLATIONS.ko.recruit.participationActive, "숙제와 출석을 거의 했다");
  assert.equal(P12_TRANSLATIONS.ko.recruit.participationInactive, "안 했다");
  assert.equal(P12_TRANSLATIONS.ko.recruit.participationNew, "신입생이다");
  assert.equal(P12_TRANSLATIONS.ko.recruit.participationWarn, "⚠️ 출석을 안 하거나 숙제를 안 하면 신청이 반려될 수 있습니다.");
  assert.equal(P12_TRANSLATIONS.ko.recruit.statusRejected, "반려");
  assert.equal(P12_TRANSLATIONS.ko.recruit.rejectReasonHomework, "숙제 미제출");
  assert.equal(P12_TRANSLATIONS.ko.recruit.rejectReasonAbsences, "2026년도 결석 누적");
  assert.equal(P12_TRANSLATIONS.ko.recruit.rejectReasonCustom, "직접 입력");
  assert.equal(
    P12_TRANSLATIONS.ko.recruit.levelSavedGuide,
    "✅ 사전 문항이 저장됐습니다! 현재 공통 진단 시험지가 준비 중이라, 바로 2027 모집 신청으로 넘어가시거나 초급/중급 교실을 체험해 보세요."
  );
  assert.equal(P12_TRANSLATIONS.ko.recruit.levelGoRecruit, "2027 모집 신청하러 가기 →");
  assert.equal(P12_TRANSLATIONS.ko.recruit.levelGoClassroom, "교실 체험하기 →");
});

check("p11 신규 키도 10개 언어 키 목록·치환 자리표시자·영어 한국어 0 유지", () => {
  const koKeys = Object.keys(P11_TRANSLATIONS.ko.classroom).sort();
  ["doneOffLabel", "wrongForceLock", "wrongForceSub", "wrongReviewed", "wrongLockedBtn", "goReviewNeed", "flowTitle", "flowMonDay", "flowWedDay", "flowFriDay", "flowThuDay", "flowThu", "themesTitle", "themeOpenBook", "goThemeBook", "msTitle", "msM0", "msM3", "msM6", "msM12", "msIntroVideo", "msScores", "msProgressLine", "reviewPracticeBtn", "reviewManualBtn"].forEach((k) => {
    assert.ok(koKeys.includes(k), `missing ko key ${k}`);
  });
  LANGS.forEach((code) => {
    assert.deepEqual(Object.keys(P11_TRANSLATIONS[code].classroom).sort(), koKeys, code);
    koKeys.forEach((k) => {
      assert.equal(varsOf(P11_TRANSLATIONS[code].classroom[k]), varsOf(P11_TRANSLATIONS.ko.classroom[k]), `${code}.${k}`);
    });
  });
  Object.entries(P11_TRANSLATIONS.en.classroom).forEach(([k, v]) => {
    assert.equal(/[\uac00-\ud7a3]/.test(v), false, `en.${k}: ${v}`);
  });
  assert.equal(P11_TRANSLATIONS.ko.classroom.doneOffLabel, "완료 · 소등");
  assert.equal(P11_TRANSLATIONS.ko.classroom.wrongForceLock, "오답 {n}개 해결 필수!");
  assert.equal(P11_TRANSLATIONS.ko.classroom.flowThu, "Zoom 카훗식 게임 시험!");
  assert.equal(P11_TRANSLATIONS.ko.classroom.flowMon, "웹진 교재 공부");
  assert.equal(P11_TRANSLATIONS.ko.classroom.flowWed, "말문 월드 3D 미션");
  assert.equal(P11_TRANSLATIONS.ko.classroom.flowFri, "오답 · 30초 복습");
});

console.log(`\n===== RECRUIT2027 PURE CHECK ${pass}/${pass + fail} PASS =====`);
if (fail) process.exit(1);
