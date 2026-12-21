/**
 * 교실·불빛길 순수 로직 + i18n 10개 언어 검사 (브라우저 없이 node 로 실행)
 *   node tests/classroom-check.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CLASSROOM_CLASSES,
  CLASSROOM_STEP_KEYS,
  CLASSROOM_WEEK_COUNT,
  buildMalmunWorldUrl,
  buildReminderText,
  classroomSid,
  computeTrafficLight,
  countDoneSteps,
  countDoneWeeks,
  getActiveStep,
  getActiveWeek,
  getWeekDef,
  isStepDone,
  isWeekComplete,
  isWeekUnlocked,
  normalizeStamp,
  sortStampsDesc,
  themeKeyOf,
} from "../src/lib/classroom.js";
import { P11_TRANSLATIONS } from "../src/i18n/p11-classroom-translations.js";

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

const done = (extra = {}) => ({ done: true, at: "2026-12-21T01:00:00.000Z", ...extra });
function progressWith(cls, week, steps) {
  const wk = {};
  steps.forEach((s) => { wk[`s${s}`] = done(); });
  return { class_id: cls, progress: { [cls]: { [`w${week}`]: wk } }, last_active_at: "2026-12-21T02:00:00.000Z" };
}

check("두 교실(초급반 Lv.1~5, 중급반 Lv.6~10) · 각 5주차", () => {
  assert.deepEqual(CLASSROOM_CLASSES.map((c) => c.id), ["beginner", "intermediate"]);
  assert.deepEqual(CLASSROOM_CLASSES.map((c) => c.levelRange), ["Lv.1~5", "Lv.6~10"]);
  for (const c of CLASSROOM_CLASSES) {
    assert.equal(c.weeks.length, CLASSROOM_WEEK_COUNT);
    assert.deepEqual(c.weeks.map((w) => w.week), [1, 2, 3, 4, 5]);
    for (const w of c.weeks) {
      assert.ok(w.bookSlug);
      assert.ok(w.bookKey.startsWith("p11.classroom."));
      assert.ok(w.theme);
    }
  }
});

check("초급반 카페·편의점 / 중급반 병원·지하철", () => {
  assert.deepEqual([...new Set(CLASSROOM_CLASSES[0].weeks.map((w) => w.theme))].sort(), ["cafe", "conv"]);
  assert.deepEqual([...new Set(CLASSROOM_CLASSES[1].weeks.map((w) => w.theme))].sort(), ["hospital", "subway"]);
});

check("4단계 불빛 키 4개", () => {
  assert.deepEqual(CLASSROOM_STEP_KEYS.map((s) => s.step), [1, 2, 3, 4]);
  assert.deepEqual(CLASSROOM_STEP_KEYS.map((s) => s.titleKey), [
    "p11.classroom.step1", "p11.classroom.step2", "p11.classroom.step3", "p11.classroom.step4",
  ]);
});

check("주차별 교재·테마 조회 + themeKeyOf", () => {
  assert.equal(getWeekDef("beginner", 1).theme, "cafe");
  assert.equal(getWeekDef("intermediate", 1).theme, "hospital");
  assert.equal(getWeekDef("beginner", 99), null);
  assert.equal(themeKeyOf("subway"), "p11.classroom.themeSubway");
});

check("sid 는 결정적 · uid/이메일 미포함 · uid 별로 다름", () => {
  const uid = "qKRGbi8MC7WbMiK8I6trOmuWL7D3";
  const sid = classroomSid(uid);
  assert.equal(sid, classroomSid(uid));
  assert.ok(!sid.includes(uid));
  assert.ok(!/@/.test(sid));
  assert.notEqual(classroomSid("another-uid"), sid);
  assert.equal(classroomSid(""), "");
});

check("말문 월드 URL 파라미터 · 이메일 없음", () => {
  const url = buildMalmunWorldUrl({ sid: "cabc123", cls: "beginner", week: 1, theme: "cafe" });
  assert.ok(url.startsWith("https://henry88587113-tech.github.io/malmun-3d-town/?"));
  const q = new URL(url).searchParams;
  assert.equal(q.get("from"), "malmun");
  assert.equal(q.get("sid"), "cabc123");
  assert.equal(q.get("cls"), "beginner");
  assert.equal(q.get("week"), "1");
  assert.equal(q.get("theme"), "cafe");
  assert.equal(q.get("return"), "https://henry88587113-tech.github.io/korean-click-flow/#/my-learning");
  assert.ok(!/@/.test(url));
});

check("처음엔 1주차 1번만 활성, 2주차는 잠김", () => {
  const p = { class_id: "beginner", progress: {} };
  assert.equal(getActiveWeek(p, "beginner"), 1);
  assert.equal(getActiveStep(p, "beginner", 1), 1);
  assert.equal(isWeekUnlocked(p, "beginner", 1), true);
  assert.equal(isWeekUnlocked(p, "beginner", 2), false);
});

check("① 켜면 ②가 다음 불빛", () => {
  const p = progressWith("beginner", 1, [1]);
  assert.equal(isStepDone(p, "beginner", 1, 1), true);
  assert.equal(getActiveStep(p, "beginner", 1), 2);
  assert.equal(countDoneSteps(p, "beginner", 1), 1);
});

check("①~④ 완료 → 2주차 열림 + 첫 불빛 활성", () => {
  const p = progressWith("beginner", 1, [1, 2, 3, 4]);
  assert.equal(isWeekComplete(p, "beginner", 1), true);
  assert.equal(countDoneWeeks(p, "beginner"), 1);
  assert.equal(getActiveWeek(p, "beginner"), 2);
  assert.equal(getActiveStep(p, "beginner", 2), 1);
  assert.equal(isWeekUnlocked(p, "beginner", 2), true);
  assert.equal(isWeekUnlocked(p, "beginner", 3), false);
});

check("5주차까지 완료 → activeWeek 5 유지 · activeStep 5", () => {
  const prog = {};
  for (let w = 1; w <= 5; w += 1) prog[`w${w}`] = { s1: done(), s2: done(), s3: done(), s4: done() };
  const p = { class_id: "intermediate", progress: { intermediate: prog } };
  assert.equal(getActiveWeek(p, "intermediate"), 5);
  assert.equal(getActiveStep(p, "intermediate", 5), 5);
  assert.equal(countDoneWeeks(p, "intermediate"), 5);
});

check("신호등: 이번 주 4칸 완료 = 🟢", () => {
  const p = progressWith("beginner", 1, [1, 2, 3, 4]);
  const tl = computeTrafficLight({ progress: p, stamps: [], nowMs: Date.parse("2026-12-21T03:00:00Z") });
  assert.equal(tl.status, "green");
  assert.equal(tl.weekCompleted, true);
});

check("신호등: 이번 주 1칸 이상 = 🟡", () => {
  const p = progressWith("beginner", 1, [1]);
  const tl = computeTrafficLight({ progress: p, stamps: [], nowMs: Date.parse("2026-12-21T03:00:00Z") });
  assert.equal(tl.status, "yellow");
  assert.equal(tl.doneThisWeek, 1);
  assert.equal(tl.activeStep, 2);
});

check("신호등: 3일 넘게 미접속 = 🔴", () => {
  const p = { class_id: "beginner", progress: { beginner: { w1: { s1: done() } } }, last_active_at: "2026-12-15T00:00:00.000Z" };
  const tl = computeTrafficLight({ progress: p, stamps: [], nowMs: Date.parse("2026-12-21T03:00:00Z") });
  assert.equal(tl.status, "red");
});

check("스탬프 집계 · 최근 시험", () => {
  const p = progressWith("beginner", 1, [1, 2]);
  const stamps = sortStampsDesc([
    normalizeStamp({ id: "s1", sid: "c1", cls: "beginner", week: 1, theme: "cafe", score: 80, correct: 8, total: 10, wrong_count: 2, completed_at: "2026-12-20T01:00:00Z" }),
    normalizeStamp({ id: "s2", sid: "c1", cls: "beginner", week: 1, theme: "cafe", score: 100, correct: 10, total: 10, wrong_count: 0, completed_at: "2026-12-21T01:00:00Z" }),
  ]);
  const tl = computeTrafficLight({ progress: p, stamps, nowMs: Date.parse("2026-12-21T03:00:00Z") });
  assert.equal(tl.stampsCount, 2);
  assert.equal(tl.lastStamp.score, 100);
  assert.equal(tl.lastStamp.wrong_count, 0);
});

check("리마인드 문구", () => {
  const text = buildReminderText({ name: "김말문", cls: "beginner", week: 2, activeStep: 2 });
  assert.ok(text.includes("김말문님"));
  assert.ok(text.includes("초급반"));
  assert.ok(text.includes("2주차"));
  assert.ok(text.includes("말문 월드 3D 게임 시험"));
  assert.ok(!text.includes("undefined"));
});

check("normalizeStamp", () => {
  const s = normalizeStamp({ id: "x", sid: "c1", cls: "beginner", week: 1, correct: 7, total: 10, completed_at: "2026-12-21T01:00:00Z" });
  assert.equal(s.wrong_count, 3);
  assert.equal(s.accuracy, 70);
  assert.equal(normalizeStamp({ sid: "c1" }), null);
});

const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
const koKeys = Object.keys(P11_TRANSLATIONS.ko.classroom).sort();

check("i18n: 10개 언어 모두 같은 키 목록", () => {
  assert.deepEqual(Object.keys(P11_TRANSLATIONS).sort(), [...LANGS].sort());
  for (const code of LANGS) {
    assert.ok(P11_TRANSLATIONS[code], code);
    assert.deepEqual(Object.keys(P11_TRANSLATIONS[code].classroom).sort(), koKeys, code);
  }
});

check("i18n: 빈 값 없음 · 키 그대로 노출 없음", () => {
  for (const code of LANGS) {
    for (const [k, v] of Object.entries(P11_TRANSLATIONS[code].classroom)) {
      assert.equal(typeof v, "string", `${code}.${k}`);
      assert.ok(v.trim().length > 0, `${code}.${k}`);
      assert.notEqual(v, k, `${code}.${k}`);
      assert.notEqual(v, `p11.classroom.${k}`, `${code}.${k}`);
    }
  }
});

check("i18n: 영어(en)에 한국어(가-힣) 0", () => {
  for (const [k, v] of Object.entries(P11_TRANSLATIONS.en.classroom)) {
    assert.ok(!/[가-힣]/.test(v), `en.${k}: ${v}`);
  }
});

check("i18n: 치환 자리표시자 ko 와 동일", () => {
  const varsOf = (s) => (String(s).match(/\{(\w+)\}/g) || []).sort().join(",");
  for (const code of LANGS) {
    for (const k of koKeys) {
      assert.equal(varsOf(P11_TRANSLATIONS[code].classroom[k]), varsOf(P11_TRANSLATIONS.ko.classroom[k]), `${code}.${k}`);
    }
  }
});

check("i18n: locales/index.js 가 P11_TRANSLATIONS 를 병합한다", () => {
  const src = fs.readFileSync(path.join(root, "src/i18n/locales/index.js"), "utf8");
  assert.ok(src.includes('import { P11_TRANSLATIONS } from "../p11-classroom-translations";'));
  assert.ok(src.includes("P11_TRANSLATIONS[lang]"));
  assert.ok(src.includes("p11)"));
  // 10개 locale JSON 에 모두 p11 과 겹치지 않는지
  for (const code of LANGS) {
    const jsonPath = path.join(root, `src/i18n/locales/${code}.json`);
    if (fs.existsSync(jsonPath)) {
      const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
      assert.equal(data.p11, undefined, `${code}.json 에 p11 이 이미 있음`);
    }
  }
});

console.log(`\n===== CLASSROOM PURE CHECK ${pass}/${pass + fail} PASS =====`);
if (fail) process.exit(1);
