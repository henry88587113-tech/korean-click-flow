import { describe, it, expect } from "vitest";
import {
  RECRUIT_2027_VIDEO_URL,
  RECRUIT_2027_VIDEO_URLS,
  RECRUIT_2027_VIDEO_LANGS,
  defaultRecruitVideoLang,
  getRecruitVideoUrl,
  RECRUIT_APPLICATIONS_COLLECTION,
  RECRUIT_2027_START_ISO,
  RECRUIT_2027_DEADLINE_ISO,
  RECRUIT_STATUS_IDS,
  RECRUIT_MILESTONES,
  RECRUIT_PARTICIPATION_OPTIONS,
  RECRUIT_PARTICIPATION_QUESTION_KO,
  RECRUIT_PARTICIPATION_WARNING_KO,
  RECRUIT_REJECT_REASONS,
  computeRecruitCountdown,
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
  bucketScoresByMilestone,
  scoreProgressionLine,
  filterRecruitApplications,
  summarizeRecruitApplications,
  statusLabel,
} from "@/lib/recruit2027";
import { P12_TRANSLATIONS } from "@/i18n/p12-recruit2027-translations";
import { P11_TRANSLATIONS } from "@/i18n/p11-classroom-translations";
import locales from "@/i18n/locales";
import { SUPPORTED_LANGUAGES } from "@/i18n/languages";

describe("2027 모집 카운트다운 (KST)", () => {
  it("모집 기간은 2026-12-17 ~ 2027-01-10", () => {
    expect(Date.parse(RECRUIT_2027_START_ISO)).toBe(Date.parse("2026-12-17T00:00:00+09:00"));
    expect(Date.parse(RECRUIT_2027_DEADLINE_ISO)).toBe(Date.parse("2027-01-10T23:59:59+09:00"));
  });

  it("12월 21일 13:03 KST → D-20", () => {
    const cd = computeRecruitCountdown(Date.parse("2026-12-21T13:03:00+09:00"));
    expect(cd.closed).toBe(false);
    expect(cd.daysLeft).toBe(20);
    expect(cd.dLabel).toBe("D-20");
    expect(cd.days).toBe(20);
  });

  it("마감일 당일은 D-DAY, 다음 날은 CLOSED", () => {
    expect(computeRecruitCountdown(Date.parse("2027-01-10T09:00:00+09:00")).dLabel).toBe("D-DAY");
    const closed = computeRecruitCountdown(Date.parse("2027-01-11T00:00:01+09:00"));
    expect(closed.closed).toBe(true);
    expect(closed.dLabel).toBe("CLOSED");
  });
});

describe("영상 링크 정규화 · 임베드 판별", () => {
  it("https 누락 보정 · 위험 스킴 거부", () => {
    expect(normalizeVideoUrl("youtu.be/abcDEF12345")).toBe("https://youtu.be/abcDEF12345");
    expect(normalizeVideoUrl("javascript:alert(1)")).toBe("");
    expect(isValidVideoUrl("just words")).toBe(false);
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("nope")).toBe(false);
  });

  it("YouTube · Drive · MP4 · 일반 링크", () => {
    expect(describeVideoLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ").embedUrl).toBe("https://www.youtube.com/embed/dQw4w9WgXcQ");
    expect(describeVideoLink("https://youtu.be/dQw4w9WgXcQ").kind).toBe("youtube");
    const gd = describeVideoLink("https://drive.google.com/file/d/ABC_123/view");
    expect(gd.kind).toBe("gdrive");
    expect(gd.embedUrl).toBe("https://drive.google.com/file/d/ABC_123/preview");
    expect(describeVideoLink("https://cdn.example.com/intro.mp4").kind).toBe("video");
    expect(describeVideoLink("").kind).toBe("empty");
  });

  it("공식 영상 설정 상수와 컬렉션이 있다", () => {
    expect(typeof RECRUIT_2027_VIDEO_URL).toBe("string");
    expect(RECRUIT_2027_VIDEO_URL).toBe(RECRUIT_2027_VIDEO_URLS.en);
    expect(RECRUIT_2027_VIDEO_LANGS).toEqual(["en", "my"]);
    expect(RECRUIT_APPLICATIONS_COLLECTION).toBe("recruit_applications_2027");
  });

  it("2027 안내 영상 2종(영어·미얀마어) — 사이트 언어에 따른 기본 탭", () => {
    expect(defaultRecruitVideoLang("my")).toBe("my");
    expect(defaultRecruitVideoLang("en")).toBe("en");
    expect(defaultRecruitVideoLang("ko")).toBe("en");
    expect(defaultRecruitVideoLang("")).toBe("en");
    expect(describeVideoLink(getRecruitVideoUrl("en")).kind).toBe("youtube");
    expect(describeVideoLink(getRecruitVideoUrl("my")).kind).toBe("youtube");
    expect(getRecruitVideoUrl("en")).not.toBe(getRecruitVideoUrl("my"));
    expect(describeVideoLink(getRecruitVideoUrl("en")).videoId).toBe("6AqOvrW7dl4");
  });
});

describe("지원서 · 성장 기록", () => {
  it("접수번호와 상태 목록", () => {
    expect(buildApplicationCode(() => 0)).toMatch(/^KCF-2027-[A-Z2-9]{4}$/);
    expect(RECRUIT_STATUS_IDS).toEqual(["received", "video_checked", "level_tested", "assigned", "on_hold", "rejected"]);
    expect(statusLabel("rejected")).toBe("반려");
  });

  it("2026년도 수업 참여 질문·3선택지·반려 경고", () => {
    expect(RECRUIT_PARTICIPATION_QUESTION_KO).toBe("2026년도 수업에 수업 참여를 성실하게 하셨나요?");
    expect(RECRUIT_PARTICIPATION_OPTIONS.map((o) => o.id)).toEqual(["active", "inactive", "new_student"]);
    expect(RECRUIT_PARTICIPATION_OPTIONS.map((o) => o.label)).toEqual(["숙제와 출석을 거의 했다", "안 했다", "신입생이다"]);
    expect(RECRUIT_PARTICIPATION_WARNING_KO).toBe("⚠️ 출석을 안 하거나 숙제를 안 하면 신청이 반려될 수 있습니다.");
    expect(normalizeParticipation2026("new_student")).toBe("new_student");
    expect(normalizeParticipation2026("bad")).toBe("");
    expect(participationLabel("active")).toBe("숙제와 출석을 거의 했다");
  });

  it("반려 사유 3종과 한·영 2줄 반려 안내 문구", () => {
    expect(RECRUIT_REJECT_REASONS.map((r) => r.label)).toEqual(["숙제 미제출", "2026년도 결석 누적", "직접 입력"]);
    expect(rejectReasonLabel("absences_2026")).toBe("2026년도 결석 누적");
    expect(rejectReasonLabel("custom", "기타 사유")).toBe("기타 사유");
    const lines = buildRecruitRejectNotice({ name: "테스트", app_code: "KCF-2027-AB12" }, "homework_missing").split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("숙제 미제출");
    expect(lines[1]).toContain("Homework not submitted");
    expect(lines.join("\n")).not.toContain("undefined");
  });

  it("3·6·12개월 growth 기본값과 링크 정규화", () => {
    const g = normalizeGrowth({ m3: { video_url: "youtu.be/abcdefghijk", note: "  좋아졌어요  " } });
    expect(g.m3.video_url).toBe("https://youtu.be/abcdefghijk");
    expect(g.m3.note).toBe("좋아졌어요");
    expect(g.m6.video_url).toBe("");
  });

  it("관리자 안내 문구에 이름·접수번호·앱설치·푸시·Zoom·마감이 들어간다", () => {
    const text = buildRecruitGuideText({ name: "테스트학생", app_code: "KCF-2027-AB12", class_id: "beginner", level_test_score: 72 });
    ["테스트학생님", "KCF-2027-AB12", "초급반", "앱을 설치", "푸시", "Zoom", "2027년 1월 10일"].forEach((needle) => expect(text).toContain(needle));
    expect(text).not.toContain("undefined");
  });

  it("0/3/6/12개월 점수 구간과 첫→최고 한 줄", () => {
    const enrolled = Date.parse("2027-01-10T00:00:00Z");
    const day = 86400000;
    const stamps = [
      { score: 50, completed_at: new Date(enrolled + 10 * day).toISOString() },
      { score: 70, completed_at: new Date(enrolled + 60 * day).toISOString() },
      { score: 80, completed_at: new Date(enrolled + 120 * day).toISOString() },
      { score: 90, completed_at: new Date(enrolled + 390 * day).toISOString() },
    ];
    const b = bucketScoresByMilestone(stamps, enrolled);
    expect(b.m0.count).toBe(2);
    expect(b.m0.avg).toBe(60);
    expect(b.m3.best).toBe(80);
    expect(b.m12.best).toBe(90);
    expect(scoreProgressionLine(stamps)).toEqual({ count: 4, first: 50, best: 90, last: 90 });
    expect(RECRUIT_MILESTONES.map((m) => m.id)).toEqual(["m0", "m3", "m6", "m12"]);
  });

  it("관리자 필터와 KPI", () => {
    const rows = [
      { id: "a", status: "received", class_id: "", intro_video_url: "https://youtu.be/aaaaaaaaaa", level_test_score: null },
      { id: "b", status: "level_tested", class_id: "beginner", intro_video_url: "https://youtu.be/bbbbbbbbbb", level_test_score: 68 },
      { id: "c", status: "assigned", class_id: "intermediate", intro_video_url: "", level_test_score: 85 },
    ];
    expect(filterRecruitApplications(rows, { status: "level_tested" }).map((r) => r.id)).toEqual(["b"]);
    expect(filterRecruitApplications(rows, { classFilter: "none" }).map((r) => r.id)).toEqual(["a"]);
    expect(summarizeRecruitApplications(rows)).toEqual({ total: 3, videos: 2, levelTested: 2, assigned: 2 });
  });
});

describe("i18n 10개 언어 — p12 모집 · p11 신규 키", () => {
  const langCodes = SUPPORTED_LANGUAGES.map((l) => l.code).sort();
  const koKeys = Object.keys(P12_TRANSLATIONS.ko.recruit).sort();
  const varsOf = (s) => (String(s).match(/\{(\w+)\}/g) || []).sort().join(",");

  it("p12: 모든 언어가 ko 와 같은 키 목록 · 빈 값 없음", () => {
    expect(Object.keys(P12_TRANSLATIONS).sort()).toEqual(langCodes);
    expect(koKeys.length).toBe(134);
    langCodes.forEach((code) => {
      expect(Object.keys(P12_TRANSLATIONS[code].recruit).sort(), code).toEqual(koKeys);
      koKeys.forEach((k) => {
        const v = P12_TRANSLATIONS[code].recruit[k];
        expect(typeof v, `${code}.${k}`).toBe("string");
        expect(v.trim().length, `${code}.${k}`).toBeGreaterThan(0);
        expect(v, `${code}.${k}`).not.toBe(k);
      });
    });
  });

  it("p12 신규 10개국어 키: 2026 참여 질문·경고·반려·레벨테스트 안내", () => {
    [
      "labelParticipation2026",
      "participationActive",
      "participationInactive",
      "participationNew",
      "participationWarn",
      "statusRejected",
      "rejectReasonHomework",
      "rejectReasonAbsences",
      "rejectReasonCustom",
      "rejectedTitle",
      "rejectedDesc",
      "levelSavedGuide",
      "levelGoRecruit",
      "levelGoClassroom",
    ].forEach((k) => {
      expect(P12_TRANSLATIONS.ko.recruit[k], k).toBeTruthy();
      langCodes.forEach((code) => {
        expect(P12_TRANSLATIONS[code].recruit[k], `${code}.${k}`).toBeTruthy();
      });
    });
    expect(P12_TRANSLATIONS.ko.recruit.levelSavedGuide).toBe(
      "✅ 사전 문항이 저장됐습니다! 현재 공통 진단 시험지가 준비 중이라, 바로 2027 모집 신청으로 넘어가시거나 초급/중급 교실을 체험해 보세요."
    );
    expect(P12_TRANSLATIONS.ko.recruit.levelGoRecruit).toBe("2027 모집 신청하러 가기 →");
    expect(P12_TRANSLATIONS.ko.recruit.levelGoClassroom).toBe("교실 체험하기 →");
  });

  it("p12 영어(en)에는 한국어(가-힣)가 없다", () => {
    Object.entries(P12_TRANSLATIONS.en.recruit).forEach(([k, v]) => {
      expect(/[가-힣]/.test(v), `en.${k}`).toBe(false);
    });
  });

  it("p12 선별 발급·동기 부여 공지 카드(boost 3키) — 10개 언어 · 법적 경계 포함", () => {
    langCodes.forEach((code) => {
      const r = P12_TRANSLATIONS[code].recruit;
      ["boostTitle", "boostBody", "boostLine"].forEach((k) => {
        expect(typeof r[k], `${code}.${k}`).toBe("string");
        expect(r[k].trim().length, `${code}.${k}`).toBeGreaterThan(10);
      });
      expect(r.boostBody, code).toContain("2022-005474");
      expect(r.boostBody, code).toContain("pqi.or.kr");
    });
    expect(P12_TRANSLATIONS.ko.recruit.boostTitle).toBe("🏅 아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!");
    expect(P12_TRANSLATIONS.ko.recruit.boostBody).toContain("선별 발급");
    expect(P12_TRANSLATIONS.en.recruit.boostTitle).toBe("🏅 Earned, Not Handed Out — Only for Those Who Prove Real Progress");
    expect(P12_TRANSLATIONS.en.recruit.boostLine).toContain("National Team");
  });

  it("모집 페이지 언어 빠른 선택바 — ko·en·my 바로 노출 + 나머지 7개 = 전체 10개 언어", () => {
    expect(SUPPORTED_LANGUAGES.length).toBe(10);
    ["ko", "en", "my"].forEach((code) => expect(SUPPORTED_LANGUAGES.some((l) => l.code === code), code).toBe(true));
    expect(SUPPORTED_LANGUAGES.find((l) => l.code === "ko").nativeName).toBe("한국어");
    expect(SUPPORTED_LANGUAGES.find((l) => l.code === "en").nativeName).toBe("English");
    expect(SUPPORTED_LANGUAGES.find((l) => l.code === "my").nativeName).toBe("မြန်မာ");
    expect(SUPPORTED_LANGUAGES.length - 3).toBe(7);
  });

  it("p12 · p11 병합된 locales 에 들어 있다", () => {
    langCodes.forEach((code) => {
      expect(locales[code]?.p12?.recruit?.title, code).toBeTruthy();
      expect(locales[code]?.p11?.classroom?.wrongForceLock, code).toBeTruthy();
    });
  });

  it("p11 신규 키(회색 완료·강제 오답·흐름도·테마·변화 기록)가 10개 언어모두에 있다", () => {
    const koClass = P11_TRANSLATIONS.ko.classroom;
    ["doneOffLabel", "wrongForceLock", "wrongForceSub", "wrongReviewed", "wrongLockedBtn", "flowTitle", "flowMonDay", "flowWedDay", "flowFriDay", "flowThuDay", "themesTitle", "themeOpenBook", "goThemeBook", "msTitle", "msM0", "msM3", "msM6", "msM12", "msIntroVideo", "msScores", "msProgressLine", "reviewPracticeBtn", "reviewManualBtn"].forEach((k) => {
      expect(koClass[k], k).toBeTruthy();
    });
    langCodes.forEach((code) => {
      expect(Object.keys(P11_TRANSLATIONS[code].classroom).sort(), code).toEqual(Object.keys(koClass).sort());
      Object.keys(koClass).forEach((k) => {
        expect(varsOf(P11_TRANSLATIONS[code].classroom[k]), `${code}.${k}`).toBe(varsOf(koClass[k]));
      });
    });
    expect(koClass.doneOffLabel).toBe("완료 · 소등");
    expect(koClass.wrongForceLock).toBe("오답 {n}개 해결 필수!");
  });
});
