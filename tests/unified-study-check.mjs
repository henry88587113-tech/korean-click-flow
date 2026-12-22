/**
 * 📚 통합 공부 현황(말문클릭 공부 + 말문 월드 시험) 순수 로직 + i18n 10개 언어 검사
 *   node tests/unified-study-check.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SHADOW_PRACTICE_KEY,
  normalizeStamp,
  normalizeVerbStats,
  readShadowPractice,
  readVerbStats,
} from "../src/lib/classroom.js";
import {
  PLACE_THEMES,
  SHADOW_GOAL_ATTEMPTS,
  combineShadowPractice,
  combineVerbStats,
  computeUnifiedStudy,
  normalizePlaceTheme,
} from "../src/lib/unifiedStudy.js";
import { P13_TRANSLATIONS } from "../src/i18n/p13-unified-study-translations.js";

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

const at = "2026-12-21T01:00:00.000Z";
const done = () => ({ done: true, at });
const stamp = (theme, extra = {}) =>
  normalizeStamp({
    id: `st_${theme}`,
    sid: "c1",
    cls: "beginner",
    week: 1,
    theme,
    score: 80,
    correct: 8,
    total: 10,
    completed_at: at,
    ...extra,
  });

check("normalizeStamp: shadowAttempts · shadowPassed · lastShadowAt 를 보존한다", () => {
  const s = normalizeStamp({
    id: "x", sid: "c1", cls: "beginner", week: 1, correct: 7, total: 10, completed_at: at,
    shadowAttempts: 3, shadowPassed: 2, lastShadowAt: at,
  });
  assert.equal(s.shadowAttempts, 3);
  assert.equal(s.shadowPassed, 2);
  assert.equal(s.lastShadowAt, at);
  const s2 = normalizeStamp({ sid: "c1", cls: "beginner", week: 1 });
  assert.equal(s2.shadowAttempts, 0);
  assert.equal(s2.shadowPassed, 0);
  assert.equal(s2.lastShadowAt, "");
});

check("readShadowPractice: kcf.shadow_practice.v1 을 읽는다(없으면 0)", () => {
  const store = new Map();
  const fake = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  assert.equal(SHADOW_PRACTICE_KEY, "kcf.shadow_practice.v1");
  assert.deepEqual(readShadowPractice(fake), { shadowAttempts: 0, shadowPassed: 0, lastShadowAt: "" });
  fake.setItem(SHADOW_PRACTICE_KEY, JSON.stringify({ shadowAttempts: 3, shadowPassed: 2, lastShadowAt: at }));
  assert.deepEqual(readShadowPractice(fake), { shadowAttempts: 3, shadowPassed: 2, lastShadowAt: at });
});

check("combineShadowPractice: 스탬프 값과 기기 값 중 큰 값을 쓴다", () => {
  const stamps = [stamp("cafe", { shadowAttempts: 3, shadowPassed: 2 }), stamp("conv", { shadowAttempts: 1, shadowPassed: 0 })];
  const local = { shadowAttempts: 5, shadowPassed: 4, lastShadowAt: at };
  const r = combineShadowPractice(stamps, local);
  assert.equal(r.shadowAttempts, 5);
  assert.equal(r.shadowPassed, 4);
  const r2 = combineShadowPractice(stamps, null);
  assert.equal(r2.shadowAttempts, 3);
  assert.equal(r2.shadowPassed, 2);
});

check("normalizePlaceTheme: convenience → conv · 4개 장소만 인정", () => {
  assert.deepEqual(PLACE_THEMES, ["cafe", "conv", "hospital", "subway"]);
  assert.equal(normalizePlaceTheme("convenience"), "conv");
  assert.equal(normalizePlaceTheme("cafe"), "cafe");
  assert.equal(normalizePlaceTheme("unknown"), "");
  assert.equal(SHADOW_GOAL_ATTEMPTS, 3);
});

check("코칭 1순위: 반은 있는데 이번 주 ① 웹진이 안 되어 있으면 webzine", () => {
  const r = computeUnifiedStudy({
    progress: { class_id: "beginner", progress: {} },
    stamps: [],
    completedBooks: 0,
  });
  assert.equal(r.coachKind, "webzine");
  assert.equal(r.caughtUp, false);
});

check("코칭 2순위: 웹진 완료 + 복습할 오답이 있으면 wrong(N개)", () => {
  const r = computeUnifiedStudy({
    progress: { class_id: "beginner", progress: { beginner: { w1: { s1: done() } } } },
    stamps: [],
    completedBooks: 0,
    wrongRemaining: 4,
  });
  assert.equal(r.coachKind, "wrong");
  assert.equal(r.coachValue, 4);
});

check("코칭 3순위: 웹진·오답 OK + 말문 월드 장소가 남으면 world(남은 장소 수)", () => {
  const r = computeUnifiedStudy({
    progress: { class_id: "beginner", progress: { beginner: { w1: { s1: done(), s2: done() } } } },
    stamps: [stamp("cafe")],
    completedBooks: 0,
    wrongRemaining: 0,
  });
  assert.equal(r.coachKind, "world");
  assert.equal(r.coachValue, 3);
  assert.equal(r.world.placesDoneCount, 1);
  assert.equal(r.world.avgAccuracy, 80);
  assert.equal(r.world.bestScore, 80);
});

check("4개 장소 모두 스탬프 + ② 완료 → world 는 끝난다", () => {
  const r = computeUnifiedStudy({
    progress: { class_id: "beginner", progress: { beginner: { w1: { s1: done(), s2: done() } } } },
    stamps: [stamp("cafe"), stamp("conv"), stamp("hospital"), stamp("subway")],
    wrongRemaining: 0,
    shadowLocal: { shadowAttempts: 3, shadowPassed: 2 },
  });
  assert.equal(r.remainingMissions, 0);
  assert.equal(r.world.placesDoneCount, 4);
  assert.equal(r.caughtUp, true);
  assert.equal(r.coachKind, "complete");
  assert.equal(r.world.shadowAttempts, 3);
  assert.equal(r.world.shadowPassed, 2);
  assert.equal(r.world.shadowLow, false);
});

check("코칭 4순위: 모두 끝났는데 따라 말하기가 3회 미만이면 shadow", () => {
  const r = computeUnifiedStudy({
    progress: { class_id: "beginner", progress: { beginner: { w1: { s1: done(), s2: done() } } } },
    stamps: [stamp("cafe"), stamp("conv"), stamp("hospital"), stamp("subway")],
    wrongRemaining: 0,
    shadowLocal: { shadowAttempts: 1, shadowPassed: 0 },
  });
  assert.equal(r.coachKind, "shadow");
  assert.equal(r.caughtUp, false);
});

check("반이 없을 때: 완료 교재 0 + 스탬프 0 → webzine 코칭", () => {
  const r = computeUnifiedStudy({ progress: null, stamps: [], completedBooks: 0 });
  assert.equal(r.coachKind, "webzine");
  assert.equal(r.hasClass, false);
});

check("스탬프 평균 정답률 · 최고 점수 계산", () => {
  const a = stamp("cafe", { score: 90, correct: 9, total: 10 });       // 90%
  const b = stamp("conv", { score: 30, correct: 3, total: 5 });        // 60%
  const r = computeUnifiedStudy({ stamps: [a, b], completedBooks: 1 });
  assert.equal(r.world.avgAccuracy, 75);
  assert.equal(r.world.bestScore, 90);
  assert.equal(r.world.totalStamps, 2);
});

/* ───────────── 🏃 말문 월드 일상 동사 60 · 3시제 학습이력(verbStats) ───────────── */

const sampleVerbStats = (extra = {}) => ({
  totalCompleted: 12,
  totalVerbs: 60,
  packsCompleted: 2,
  byTense: { present: { done: 12, total: 60 }, past: { done: 8, total: 60 }, future: { done: 5, total: 60 } },
  updatedAt: "2026-12-22T01:00:00.000Z",
  ...extra,
});

check("normalizeVerbStats: 구조 정리 · 숫자 보정 · 없으면 null", () => {
  assert.equal(normalizeVerbStats(null), null);
  assert.equal(normalizeVerbStats({}), null);
  const v = normalizeVerbStats(sampleVerbStats());
  assert.equal(v.totalCompleted, 12);
  assert.equal(v.totalVerbs, 60);
  assert.equal(v.packsCompleted, 2);
  assert.deepEqual(v.byTense.present, { done: 12, total: 60 });
  assert.deepEqual(v.byTense.past, { done: 8, total: 60 });
  assert.deepEqual(v.byTense.future, { done: 5, total: 60 });
  assert.equal(v.updatedAt, "2026-12-22T01:00:00.000Z");
  const loose = normalizeVerbStats({ totalCompleted: 999, packsCompleted: -2, byTense: { past: { done: 3 } } });
  assert.equal(loose.totalVerbs, 60);
  assert.equal(loose.totalCompleted, 60);
  assert.equal(loose.packsCompleted, 0);
  assert.deepEqual(loose.byTense.present, { done: 0, total: 0 });
  assert.deepEqual(loose.byTense.past, { done: 3, total: 0 });
});

check("normalizeStamp: 스탬프에 실려 온 verbStats 보존(없으면 null)", () => {
  const s = normalizeStamp({ id: "x", sid: "c1", cls: "beginner", week: 1, shadowAttempts: 2, verbStats: sampleVerbStats() });
  assert.equal(s.verbStats.totalCompleted, 12);
  assert.equal(s.verbStats.packsCompleted, 2);
  assert.equal(s.verbStats.byTense.past.done, 8);
  const s2 = normalizeStamp({ sid: "c1", cls: "beginner", week: 1 });
  assert.equal(s2.verbStats, null);
});

check("readVerbStats: kcf.shadow_practice.v1 의 verbStats 를 읽는다(없으면 null) · 기존 따라 말하기와 공존", () => {
  const store = new Map();
  const fake = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  assert.equal(readVerbStats(fake), null);
  fake.setItem(SHADOW_PRACTICE_KEY, JSON.stringify({ shadowAttempts: 4, shadowPassed: 3, lastShadowAt: at }));
  assert.equal(readVerbStats(fake), null);
  assert.equal(readShadowPractice(fake).shadowAttempts, 4);
  fake.setItem(SHADOW_PRACTICE_KEY, JSON.stringify({ shadowAttempts: 4, shadowPassed: 3, lastShadowAt: at, verbStats: sampleVerbStats() }));
  const v = readVerbStats(fake);
  assert.equal(v.totalCompleted, 12);
  assert.equal(v.totalVerbs, 60);
  assert.equal(readShadowPractice(fake).shadowPassed, 3);
});

check("combineVerbStats: 스탬프와 기기 값 중 더 최근(updatedAt) 것을 쓴다", () => {
  const older = sampleVerbStats({ totalCompleted: 4, updatedAt: "2026-12-20T01:00:00.000Z" });
  const newer = sampleVerbStats({ totalCompleted: 20, packsCompleted: 3, updatedAt: "2026-12-22T05:00:00.000Z" });
  const s = stamp("cafe", { verbStats: older });
  assert.equal(combineVerbStats([s], newer).totalCompleted, 20);
  assert.equal(combineVerbStats([s], older).totalCompleted, 4);
  assert.equal(combineVerbStats([stamp("conv", { verbStats: newer })], older).totalCompleted, 20);
  assert.equal(combineVerbStats([], null), null);
});

check("computeUnifiedStudy: verbStats 없으면 world.verb.has=false (첫 도전 안내용)", () => {
  const r = computeUnifiedStudy({ progress: null, stamps: [], completedBooks: 1 });
  assert.equal(r.world.verb.has, false);
  assert.equal(r.world.verb.totalCompleted, 0);
  assert.equal(r.world.verb.totalVerbs, 60);
  assert.equal(r.world.verb.packsCompleted, 0);
  // 기존 코칭·따라 말하기는 그대로
  assert.equal(r.world.shadowAttempts, 0);
  assert.equal(r.coachKind, "world");
});

check("computeUnifiedStudy: verbStats 있으면 world.verb 에 진행률·팩·시제별이 실린다", () => {
  const r = computeUnifiedStudy({ progress: null, stamps: [], completedBooks: 1, verbLocal: sampleVerbStats() });
  assert.equal(r.world.verb.has, true);
  assert.equal(r.world.verb.totalCompleted, 12);
  assert.equal(r.world.verb.totalVerbs, 60);
  assert.equal(r.world.verb.packsCompleted, 2);
  assert.deepEqual(r.world.verb.byTense.present, { done: 12, total: 60 });
  assert.deepEqual(r.world.verb.byTense.past, { done: 8, total: 60 });
  assert.deepEqual(r.world.verb.byTense.future, { done: 5, total: 60 });
  // 스탬프에 실려 온 경우(shadowLocal 안 verbStats 포함)도 읽는다
  const r2 = computeUnifiedStudy({ stamps: [stamp("cafe", { verbStats: sampleVerbStats({ totalCompleted: 30 }) })], completedBooks: 1 });
  assert.equal(r2.world.verb.has, true);
  assert.equal(r2.world.verb.totalCompleted, 30);
  const r3 = computeUnifiedStudy({ stamps: [], completedBooks: 1, shadowLocal: { shadowAttempts: 2, shadowPassed: 1, verbStats: sampleVerbStats({ totalCompleted: 7 }) } });
  assert.equal(r3.world.verb.totalCompleted, 7);
  // 기존 따라 말하기 값과 함께 공존
  assert.equal(r3.world.shadowAttempts, 2);
});

/* ───────────── i18n: 10개 언어 ───────────── */

const LANGS = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
const koKeys = Object.keys(P13_TRANSLATIONS.ko.unifiedStudy).sort();

check("i18n: 10개 언어 모두 같은 키 목록", () => {
  assert.deepEqual(Object.keys(P13_TRANSLATIONS).sort(), [...LANGS].sort());
  for (const code of LANGS) {
    assert.ok(P13_TRANSLATIONS[code] && P13_TRANSLATIONS[code].unifiedStudy, code);
    assert.deepEqual(Object.keys(P13_TRANSLATIONS[code].unifiedStudy).sort(), koKeys, code);
  }
});

check("i18n: 빈 값 없음 · 키 그대로 노출 없음", () => {
  for (const code of LANGS) {
    for (const [k, v] of Object.entries(P13_TRANSLATIONS[code].unifiedStudy)) {
      assert.equal(typeof v, "string", `${code}.${k}`);
      assert.ok(v.trim().length > 0, `${code}.${k}`);
      assert.notEqual(v, k, `${code}.${k}`);
      assert.notEqual(v, `p13.unifiedStudy.${k}`, `${code}.${k}`);
    }
  }
});

check("i18n: 한국어가 아닌 9개 언어에 한글(가-힣) 0", () => {
  for (const code of LANGS) {
    if (code === "ko") continue;
    for (const [k, v] of Object.entries(P13_TRANSLATIONS[code].unifiedStudy)) {
      assert.ok(!/[가-힣]/.test(v), `${code}.${k}: ${v}`);
    }
  }
});

check("i18n: 치환 자리표시자 ko 와 동일", () => {
  const varsOf = (s) => (String(s).match(/\{(\w+)\}/g) || []).sort().join(",");
  for (const code of LANGS) {
    for (const k of koKeys) {
      assert.equal(
        varsOf(P13_TRANSLATIONS[code].unifiedStudy[k]),
        varsOf(P13_TRANSLATIONS.ko.unifiedStudy[k]),
        `${code}.${k}`
      );
    }
  }
});

check("i18n: locales/index.js 가 P13_TRANSLATIONS 를 병합한다", () => {
  const src = fs.readFileSync(path.join(root, "src/i18n/locales/index.js"), "utf8");
  assert.ok(src.includes('import { P13_TRANSLATIONS } from "../p13-unified-study-translations";'));
  assert.ok(src.includes("P13_TRANSLATIONS[lang]"));
  assert.ok(src.includes("p13)"));
  for (const code of LANGS) {
    const jsonPath = path.join(root, `src/i18n/locales/${code}.json`);
    if (fs.existsSync(jsonPath)) {
      const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
      assert.equal(data.p13, undefined, `${code}.json 에 p13 이 이미 있음`);
    }
  }
});

console.log(`\n===== UNIFIED STUDY PURE CHECK ${pass}/${pass + fail} PASS =====`);
if (fail) process.exit(1);
