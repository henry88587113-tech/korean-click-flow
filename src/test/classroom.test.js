import { describe, it, expect } from "vitest";
import {
  CLASSROOM_CLASSES,
  CLASSROOM_STEP_KEYS,
  CLASSROOM_THEME_LINKS,
  CLASSROOM_WEEK_COUNT,
  CLASSROOM_WEEKLY_FLOW,
  buildMalmunWorldUrl,
  buildReminderText,
  classroomSid,
  computeTrafficLight,
  computeWrongAnswerGate,
  countDoneSteps,
  countDoneWeeks,
  countReviewedWrongItems,
  countUnreviewedWrongItems,
  getActiveStep,
  getActiveWeek,
  getThemeWeeks,
  getWeekDef,
  isStepDone,
  isWeekComplete,
  isWeekUnlocked,
  normalizeStamp,
  sortStampsDesc,
  textbookReadUrl,
  themeKeyOf,
} from "@/lib/classroom";
import { P11_TRANSLATIONS } from "@/i18n/p11-classroom-translations";
import locales from "@/i18n/locales";
import { SUPPORTED_LANGUAGES } from "@/i18n/languages";

const done = (extra = {}) => ({ done: true, at: "2026-12-21T01:00:00.000Z", ...extra });

function progressWith(cls, week, steps) {
  const wk = {};
  steps.forEach((s) => { wk[`s${s}`] = done(); });
  return { class_id: cls, progress: { [cls]: { [`w${week}`]: wk } }, last_active_at: "2026-12-21T02:00:00.000Z" };
}

describe("교실 정의 — 초급반·중급반 5주 불빛 길", () => {
  it("두 교실(초급반 Lv.1~5, 중급반 Lv.6~10)이 각각 5주차를 가진다", () => {
    expect(CLASSROOM_CLASSES.map((c) => c.id)).toEqual(["beginner", "intermediate"]);
    expect(CLASSROOM_CLASSES.map((c) => c.levelRange)).toEqual(["Lv.1~5", "Lv.6~10"]);
    CLASSROOM_CLASSES.forEach((c) => {
      expect(c.weeks).toHaveLength(CLASSROOM_WEEK_COUNT);
      expect(c.weeks.map((w) => w.week)).toEqual([1, 2, 3, 4, 5]);
      c.weeks.forEach((w) => {
        expect(w.bookSlug).toBeTruthy();
        expect(w.bookKey.startsWith("p11.classroom.")).toBe(true);
        expect(w.theme).toBeTruthy();
      });
    });
  });

  it("초급반은 카페·편의점, 중급반은 병원·지하철 테마만 쓴다", () => {
    const b = new Set(CLASSROOM_CLASSES[0].weeks.map((w) => w.theme));
    const i = new Set(CLASSROOM_CLASSES[1].weeks.map((w) => w.theme));
    expect([...b].sort()).toEqual(["cafe", "conv"]);
    expect([...i].sort()).toEqual(["hospital", "subway"]);
  });

  it("4단계 불빛 키가 4개(웹진·교재 → 말문 월드 → 오답 복습 → 목요일 줌)", () => {
    expect(CLASSROOM_STEP_KEYS.map((s) => s.step)).toEqual([1, 2, 3, 4]);
    expect(CLASSROOM_STEP_KEYS.map((s) => s.titleKey)).toEqual([
      "p11.classroom.step1", "p11.classroom.step2", "p11.classroom.step3", "p11.classroom.step4",
    ]);
  });

  it("주차별 교재 · 테마 조회", () => {
    expect(getWeekDef("beginner", 1).theme).toBe("cafe");
    expect(getWeekDef("intermediate", 1).theme).toBe("hospital");
    expect(getWeekDef("beginner", 99)).toBeNull();
    expect(themeKeyOf("subway")).toBe("p11.classroom.themeSubway");
  });
});

describe("안전한 익명 학생 ID · 말문 월드 링크", () => {
  it("sid 는 결정적이고 원래 uid·이메일을 담지 않는다", () => {
    const uid = "qKRGbi8MC7WbMiK8I6trOmuWL7D3";
    const sid = classroomSid(uid);
    expect(sid).toBe(classroomSid(uid));
    expect(sid).not.toContain(uid);
    expect(sid).not.toMatch(/@/);
    expect(classroomSid("another-uid")).not.toBe(sid);
    expect(classroomSid("")).toBe("");
  });

  it("말문 월드 URL 에 from·sid·cls·week·theme·return 이 들어가고 이메일은 없다", () => {
    const url = buildMalmunWorldUrl({ sid: "cabc123", cls: "beginner", week: 1, theme: "cafe" });
    expect(url.startsWith("https://henry88587113-tech.github.io/malmun-3d-town/?")).toBe(true);
    const q = new URL(url).searchParams;
    expect(q.get("from")).toBe("malmun");
    expect(q.get("sid")).toBe("cabc123");
    expect(q.get("cls")).toBe("beginner");
    expect(q.get("week")).toBe("1");
    expect(q.get("theme")).toBe("cafe");
    expect(q.get("return")).toBe("https://henry88587113-tech.github.io/korean-click-flow/#/my-learning");
    expect(url).not.toMatch(/@/);
  });
});

describe("4칸 불빛 순서 잠금 · 다음 불빛 켜짐", () => {
  it("처음엔 1주차 1번 불빛만 활성, 2~5주차는 잠김", () => {
    const p = { class_id: "beginner", progress: {} };
    expect(getActiveWeek(p, "beginner")).toBe(1);
    expect(getActiveStep(p, "beginner", 1)).toBe(1);
    expect(isWeekUnlocked(p, "beginner", 1)).toBe(true);
    expect(isWeekUnlocked(p, "beginner", 2)).toBe(false);
  });

  it("①을 켜면 ②가 다음 불빛이 된다", () => {
    const p = progressWith("beginner", 1, [1]);
    expect(isStepDone(p, "beginner", 1, 1)).toBe(true);
    expect(getActiveStep(p, "beginner", 1)).toBe(2);
    expect(countDoneSteps(p, "beginner", 1)).toBe(1);
  });

  it("①②③④ 를 모두 켜면 1주차 완료 → 2주차가 열리고 첫 불빛이 켜진다", () => {
    const p = progressWith("beginner", 1, [1, 2, 3, 4]);
    expect(isWeekComplete(p, "beginner", 1)).toBe(true);
    expect(countDoneWeeks(p, "beginner")).toBe(1);
    expect(getActiveWeek(p, "beginner")).toBe(2);
    expect(getActiveStep(p, "beginner", 2)).toBe(1);
    expect(isWeekUnlocked(p, "beginner", 2)).toBe(true);
    expect(isWeekUnlocked(p, "beginner", 3)).toBe(false);
  });

  it("5주차까지 다 켜면 activeWeek 는 5에서 유지되고 activeStep 은 5(다 켰음)", () => {
    const prog = {};
    for (let w = 1; w <= 5; w += 1) {
      prog[`w${w}`] = { s1: done(), s2: done(), s3: done(), s4: done() };
    }
    const p = { class_id: "intermediate", progress: { intermediate: prog } };
    expect(getActiveWeek(p, "intermediate")).toBe(5);
    expect(getActiveStep(p, "intermediate", 5)).toBe(5);
    expect(countDoneWeeks(p, "intermediate")).toBe(5);
  });
});

describe("관리자 신호등 (🟢 완료 / 🟡 진행 중 / 🔴 미접속)", () => {
  const now = Date.parse("2026-12-21T03:00:00.000Z");

  it("이번 주 4칸 다 켜면 🟢", () => {
    const p = progressWith("beginner", 1, [1, 2, 3, 4]);
    const tl = computeTrafficLight({ progress: p, stamps: [], nowMs: now });
    expect(tl.status).toBe("green");
    expect(tl.weekCompleted).toBe(true);
  });

  it("이번 주 1칸 이상 켰으면 🟡", () => {
    const p = progressWith("beginner", 1, [1]);
    const tl = computeTrafficLight({ progress: p, stamps: [], nowMs: now });
    expect(tl.status).toBe("yellow");
    expect(tl.doneThisWeek).toBe(1);
    expect(tl.activeStep).toBe(2);
  });

  it("3일 넘게 들어오지 않았으면 🔴", () => {
    const p = { class_id: "beginner", progress: { beginner: { w1: { s1: done() } } }, last_active_at: "2026-12-15T00:00:00.000Z" };
    const tl = computeTrafficLight({ progress: p, stamps: [], nowMs: now });
    expect(tl.status).toBe("red");
  });

  it("스탬프 개수 · 최근 시험을 집계한다", () => {
    const p = progressWith("beginner", 1, [1, 2]);
    const stamps = sortStampsDesc([
      normalizeStamp({ id: "s1", sid: "c1", cls: "beginner", week: 1, theme: "cafe", score: 80, correct: 8, total: 10, wrong_count: 2, completed_at: "2026-12-20T01:00:00Z" }),
      normalizeStamp({ id: "s2", sid: "c1", cls: "beginner", week: 1, theme: "cafe", score: 100, correct: 10, total: 10, wrong_count: 0, completed_at: "2026-12-21T01:00:00Z" }),
    ]);
    const tl = computeTrafficLight({ progress: p, stamps, nowMs: now });
    expect(tl.stampsCount).toBe(2);
    expect(tl.lastStamp.score).toBe(100);
    expect(tl.lastStamp.wrong_count).toBe(0);
  });
});

describe("리마인드 문구 · 스탬프 정규화", () => {
  it("학생 이름·반·주차·다음 불빛이 들어간다", () => {
    const text = buildReminderText({ name: "김말문", cls: "beginner", week: 2, activeStep: 2 });
    expect(text).toContain("김말문님");
    expect(text).toContain("초급반");
    expect(text).toContain("2주차");
    expect(text).toContain("말문 월드 3D 게임 시험");
    expect(text).not.toContain("undefined");
  });

  it("normalizeStamp 는 오답 수를 계산하고 잘못된 항목을 버린다", () => {
    const s = normalizeStamp({ id: "x", sid: "c1", cls: "beginner", week: 1, correct: 7, total: 10, completed_at: "2026-12-21T01:00:00Z" });
    expect(s.wrong_count).toBe(3);
    expect(s.accuracy).toBe(70);
    expect(normalizeStamp({ sid: "c1" })).toBeNull();
  });
});

describe("i18n 10개 언어 — 누락·빈 값·영어 한국어 잔존 0", () => {
  const koKeys = Object.keys(P11_TRANSLATIONS.ko.classroom).sort();
  const langCodes = SUPPORTED_LANGUAGES.map((l) => l.code).sort();

  it("지원 언어 10개가 모두 p11.classroom 키를 갖고 ko 와 같은 키 목록이다", () => {
    expect(Object.keys(P11_TRANSLATIONS).sort()).toEqual(langCodes);
    langCodes.forEach((code) => {
      expect(P11_TRANSLATIONS[code], code).toBeTruthy();
      expect(Object.keys(P11_TRANSLATIONS[code].classroom).sort(), code).toEqual(koKeys);
    });
  });

  it("빈 값이 없고 모든 값이 번역되어 있다(키 이름 그대로 노출 0)", () => {
    langCodes.forEach((code) => {
      Object.entries(P11_TRANSLATIONS[code].classroom).forEach(([k, v]) => {
        expect(typeof v, `${code}.${k}`).toBe("string");
        expect(v.trim().length, `${code}.${k}`).toBeGreaterThan(0);
        expect(v, `${code}.${k}`).not.toBe(k);
        expect(v, `${code}.${k}`).not.toBe(`p11.classroom.${k}`);
      });
    });
  });

  it("영어(en)에는 한국어(가-힣)가 한 글자도 없다", () => {
    Object.entries(P11_TRANSLATIONS.en.classroom).forEach(([k, v]) => {
      expect(/[가-힣]/.test(v), `en.${k}: ${v}`).toBe(false);
    });
  });

  it("치환 자리표시자 {n}·{score}·{wrong}·{week} 가 ko 와 언어별로 같다", () => {
    const varsOf = (s) => (String(s).match(/\{(\w+)\}/g) || []).sort().join(",");
    langCodes.forEach((code) => {
      koKeys.forEach((k) => {
        expect(varsOf(P11_TRANSLATIONS[code].classroom[k]), `${code}.${k}`).toBe(varsOf(P11_TRANSLATIONS.ko.classroom[k]));
      });
    });
  });

  it("병합된 locales 에 p11.classroom 키가 모든 언어에 들어 있다", () => {
    langCodes.forEach((code) => {
      expect(locales[code]?.p11?.classroom?.cardTitle, code).toBeTruthy();
      expect(locales[code]?.p11?.classroom?.pageTitle, code).toBeTruthy();
    });
  });
});

describe("4테마 웹진 링크 · 주간 흐름도 · ③ 강제 오답 잠금", () => {
  it("카페·편의점·병원·지하철 4테마는 실제 교재 slug 로 연결된다", () => {
    expect(CLASSROOM_THEME_LINKS.map((t) => t.id)).toEqual(["cafe", "conv", "hospital", "subway"]);
    const allSlugs = new Set();
    CLASSROOM_CLASSES.forEach((c) => c.weeks.forEach((w) => allSlugs.add(w.bookSlug)));
    CLASSROOM_THEME_LINKS.forEach((th) => {
      expect(allSlugs.has(th.bookSlug), th.id).toBe(true);
      expect(textbookReadUrl(th.bookSlug)).toBe(`/textbooks/${th.bookSlug}/read`);
    });
    expect(getThemeWeeks("cafe").length).toBe(3);
    expect(getThemeWeeks("subway").length).toBe(2);
  });

  it("주간 흐름도: 월 → 수 → 금 → 목(Zoom 게임 시험)", () => {
    expect(CLASSROOM_WEEKLY_FLOW.map((f) => f.id)).toEqual(["mon", "wed", "fri", "thu"]);
    expect(CLASSROOM_WEEKLY_FLOW.filter((f) => f.exam).map((f) => f.id)).toEqual(["thu"]);
  });

  it("강제 오답 잠금: 오답 N개를 다 복습해야 열린다", () => {
    expect(computeWrongAnswerGate({ stampWrong: 0 }).resolved).toBe(true);
    expect(computeWrongAnswerGate({ stampWrong: 2 }).resolved).toBe(false);
    expect(computeWrongAnswerGate({ stampWrong: 2, reviewed: 1 }).resolved).toBe(false);
    expect(computeWrongAnswerGate({ stampWrong: 2, reviewed: 2 }).resolved).toBe(true);
  });

  it("복습(FSRS reps>0)된 오답만 해결로 센다", () => {
    const items = [
      { id: "a", savedAt: "2026-12-21T01:00:00Z" },
      { id: "b", savedAt: "2026-12-21T01:01:00Z" },
    ];
    const cards = { a: { reps: 1 }, b: { reps: 0 } };
    const getCard = (id) => cards[id] || null;
    expect(countReviewedWrongItems(items, getCard, { sinceIso: "2026-12-21T00:00:00Z" })).toBe(1);
    expect(countUnreviewedWrongItems(items, getCard, { sinceIso: "2026-12-21T00:00:00Z" })).toBe(1);
  });
});
