// 2026-12-28 📈🎓 2027 Wave 3-B (말문클릭 레벨테스트·반배정·연구동의·향상그래프) 회귀 테스트
//   node qa-gate/wave3b-tests.mjs
//  ① KC2027-STD-V1 표준 시험지 30문항 (결정적 · 정답 정확히 1개 · 어휘10/빈칸10/듣기6/나열4 · 동일 난이도)
//  ② 채점 · 추천 반배정(60%) · 단계(Pre→Mid4→Mid8→Post12) · 연구 레코드 모양(README_SCHEMA §4.3)
//  ③ 나의 향상 그래프 집계 (주차별 정확도·풀이량 · 5대 앱 타일 · level_tests 병합 · 동일 난이도 비교 · gain)
//  ④ 연구 저장 모듈 (student_history REST + 커스텀 도메인 writer 폴백) · kc2027-writer.html 정적 검사
//  ⑤ i18n p26 ko/en 키 완비 · 영어에 한글 0 · 새 화면 영역(영수증) 키 누락 0
//  ⑥ 배선 정적 검사 (라우트 · 마이페이지 카드 · fabVisibility · 5대 앱 라벨 · 모집 흐름 링크 · SW 버전)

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

const LT = await import("../src/lib/kc2027LevelTest.js");
const GR = await import("../src/lib/kc2027Growth.js");
const RS = await import("../src/lib/kc2027Research.js");

const bank = (key) => JSON.parse(read(`public/content/kcf-bank/${key}.json`));
const BANKS = {
  wrong_sentence: bank("wrong_sentence"),
  fill_blank: bank("fill_blank"),
  listening: bank("listening"),
  sentence_order: bank("sentence_order"),
};
const norm = (s) => LT.normalizeAnswerText(s);
const PRE_ISO = "2027-01-05T09:00:00+09:00";
const DAY_MS = 86400000;
const at = (d) => Date.parse(PRE_ISO) + d * DAY_MS;

/* ① 표준 시험지 KC2027-STD-V1 */
{
  const t = LT.buildKc2027LevelTest(BANKS);
  ok("① form_id KC2027-STD-V1", t.form_id === "KC2027-STD-V1", t.form_id);
  ok("① difficulty standard", t.difficulty === "standard", t.difficulty);
  ok("① 총 30문항", t.total === 30 && t.questions.length === 30, String(t.total));
  const byArea = {};
  for (const q of t.questions) byArea[q.area] = (byArea[q.area] || 0) + 1;
  ok("① 영역 어휘10·빈칸10·듣기6·나열4", byArea.vocab === 10 && byArea.blank === 10 && byArea.listen === 6 && byArea.order === 4, JSON.stringify(byArea));
  ok("① 번호 1..30 연속", t.questions.every((q, i) => q.no === i + 1));
  ok("① 문항 id 중복 0", new Set(t.questions.map((q) => q.id)).size === 30);
  const t2 = LT.buildKc2027LevelTest(BANKS);
  ok("① 같은 form_id → 같은 30문항(동일 난이도)", JSON.stringify(t.questions.map((q) => [q.id, q.answer, q.options])) === JSON.stringify(t2.questions.map((q) => [q.id, q.answer, q.options])));
  let choiceBad = 0; let orderBad = 0;
  for (const q of t.questions) {
    if (q.kind === "order") {
      const a = q.correctOrder || [];
      const b = q.tokens || [];
      if (a.length !== b.length || [...a].sort().join("|") !== [...b].sort().join("|")) orderBad += 1;
      if (b.join("|") === a.join("|")) orderBad += 1;
      if (norm(q.answer) !== norm(a.join(" "))) orderBad += 1;
    } else {
      const opts = q.options || [];
      const uniq = new Set(opts.map(norm));
      const hit = opts.filter((o) => norm(o) === norm(q.answer)).length;
      if (opts.length !== 4 || uniq.size !== 4 || hit !== 1) choiceBad += 1;
    }
  }
  ok("① 4지선다 정답 정확히 1개·보기 중복 0", choiceBad === 0, `bad=${choiceBad}`);
  ok("① 나열 정답 순서·조각 일치", orderBad === 0, `bad=${orderBad}`);
  // 채점
  const perfect = {};
  for (const q of t.questions) perfect[q.id] = q.kind === "order" ? q.correctOrder.slice() : q.answer;
  const gP = LT.gradeKc2027LevelTest(t, perfect);
  ok("② 만점 30/30 · 100%", gP.score === 30 && gP.accuracy === 100 && gP.wrong === 0, JSON.stringify(gP));
  const g0 = LT.gradeKc2027LevelTest(t, {});
  ok("② 무응답 0/30 · 0%", g0.score === 0 && g0.accuracy === 0, JSON.stringify(g0));
  const partial = {};
  let n17 = 0;
  for (const q of t.questions) {
    if (n17 >= 17) break;
    partial[q.id] = q.kind === "order" ? q.correctOrder.slice().reverse() : `${q.answer}##wrong`;
    if (n17 === 0) { partial[q.id] = q.kind === "order" ? q.correctOrder.slice() : q.answer; }
    n17 += 1;
  }
  const g1 = LT.gradeKc2027LevelTest(t, partial);
  ok("② 1문항 정답 → 1/30", g1.score === 1, JSON.stringify(g1));
  ok("② accuracyOf 17/30 = 56.7", LT.accuracyOf(17, 30) === 56.7, String(LT.accuracyOf(17, 30)));
  ok("② 추천 반: 56.7 → BEGINNER · 60 → INTERMEDIATE · 63.3 → INTERMEDIATE", LT.recommendPlacement(56.7) === "BEGINNER" && LT.recommendPlacement(60) === "INTERMEDIATE" && LT.recommendPlacement(63.3) === "INTERMEDIATE");
  ok("② normalizeClassId beginner/중급 → 표준 대문자", LT.normalizeClassId("beginner") === "BEGINNER" && LT.normalizeClassId("중급반") === "INTERMEDIATE" && LT.normalizeClassId("x") === "");
  ok("② recruitClassIdOf INTERMEDIATE → intermediate", LT.recruitClassIdOf("INTERMEDIATE") === "intermediate" && LT.recruitClassIdOf("BEGINNER") === "beginner");
  const adm = LT.adminPlacementPatch("intermediate", "admin", "2027-01-06T00:00:00.000Z");
  ok("② 관리자 반 변경 패치: placement.assign_admin · admin_manual · INTERMEDIATE", adm.class_id === "intermediate" && adm.placement.class_id === "INTERMEDIATE" && adm.placement.assigned_by === "admin" && adm.placement.basis === "admin_manual" && adm.placement.assigned_at === "2027-01-06T00:00:00.000Z", JSON.stringify(adm));
  ok("② 관리자 반 비우기 → class_id만 '' (placement 없음)", JSON.stringify(LT.adminPlacementPatch("")) === JSON.stringify({ class_id: "" }));
  // 단계 판정
  const pre = PRE_ISO;
  ok("② Pre 없음 → pre", LT.stageForNow(null, at(0)).stage === "pre");
  ok("② Pre +10일 → pre(덮어쓰기 창)", LT.stageForNow(pre, at(10)).stage === "pre");
  ok("② Pre +14일 → mid4", LT.stageForNow(pre, at(14)).stage === "mid4" && LT.stageForNow(pre, at(14)).nextStage === "mid8");
  ok("② Pre +42일 → mid8", LT.stageForNow(pre, at(42)).stage === "mid8");
  ok("② Pre +70일 → post12 (next 없음)", LT.stageForNow(pre, at(70)).stage === "post12" && LT.stageForNow(pre, at(70)).nextStage === "");
  ok("② +10일 → 다음 단계까지 4일", LT.stageForNow(pre, at(10)).daysToNextStage === 4);
  // 레코드 모양 (README_SCHEMA §4.3)
  const rec = LT.buildLevelTestRecord({ stage: "pre", score: 17, total: 30, takenAt: pre, elapsedSec: 512 });
  const keys = Object.keys(rec).sort().join(",");
  ok("② 레코드 필드 = score,total,accuracy,form_id,difficulty,taken_at,stage,exam_id,elapsed_sec", keys === "accuracy,difficulty,elapsed_sec,exam_id,form_id,score,stage,taken_at,total" && rec.accuracy === 56.7 && rec.form_id === "KC2027-STD-V1" && rec.difficulty === "standard" && rec.stage === "pre" && rec.elapsed_sec === 512 && rec.exam_id === "kc2027-std-v1", keys);
  ok("② buildLevelTestRecord accuracy 자동 계산(없으면)", LT.buildLevelTestRecord({ stage: "mid4", score: 21, total: 30, takenAt: pre }).accuracy === 70);
  const nowIso = LT.kstIsoNow(Date.parse("2027-01-05T00:12:00Z"));
  ok("② kstIsoNow KST +09:00", nowIso === "2027-01-05T09:12:00+09:00", nowIso);
  ok("② 답안 원문·개인정보는 레코드에 없음", !/answer|given|name|email/i.test(JSON.stringify(rec)));
}

/* ③ 나의 향상 그래프 집계 */
{
  ok("③ 앱 분류: malmun fill_blank → malmun", GR.appTileOfSession({ site: "malmun", game: "fill_blank" }) === "malmun");
  ok("③ 앱 분류: malmun lingo_match/word_rain → malmun3d", GR.appTileOfSession({ site: "malmun", game: "lingo_match" }) === "malmun3d" && GR.appTileOfSession({ site: "malmun", game: "word_rain" }) === "malmun3d");
  ok("③ 앱 분류: battlelingo/readclick/drive_tikitaka", GR.appTileOfSession({ site: "battlelingo", game: "typing" }) === "battlelingo" && GR.appTileOfSession({ site: "readclick", game: "reading" }) === "readclick" && GR.appTileOfSession({ site: "drive_tikitaka", game: "speaking" }) === "drive_tikitaka");
  ok("③ 앱 분류: younggo/playon3d → other", GR.appTileOfSession({ site: "younggo", game: "spelling" }) === "other" && GR.appTileOfSession({ site: "playon3d", game: "run100" }) === "other");

  const sessions = [
    { id: "a1", site: "malmun", game: "fill_blank", at: "2027-01-05T02:00:00Z", d: "2027-01-05", min: 5, total: 10, acc: 60 },
    { id: "a2", site: "battlelingo", game: "typing", at: "2027-01-06T02:00:00Z", d: "2027-01-06", min: 3, total: 10, acc: 80 },
    { id: "a3", site: "malmun", game: "word_rain", at: "2027-01-13T02:00:00Z", d: "2027-01-13", min: 4, total: 20, acc: 90 },
    { id: "a4", site: "drive_tikitaka", game: "speaking", at: "2027-01-14T02:00:00Z", d: "2027-01-14", min: 6, total: 10, acc: 70 },
    { id: "a5", site: "readclick", game: "reading", at: "2027-01-14T03:00:00Z", d: "2027-01-14", min: 2, total: 5, acc: 100 },
  ];
  const series = GR.buildWeeklySeries(sessions);
  ok("③ 주차별 시리즈 2주(오래된 주 → 최신 주)", series.length === 2 && series[0].week < series[1].week, JSON.stringify(series.map((s) => s.week)));
  ok("③ 1주차 가중 정확도 (60×10+80×10)/20 = 70 · 풀이량 20", series[0].accuracy === 70 && series[0].items === 20 && series[0].count === 2, JSON.stringify(series[0]));
  // 2주차: 90×20 + 70×10 + 100×5 = 3000 / 35 = 85.7 → 86
  ok("③ 2주차 가중 정확도 86 · 풀이량 35", series[1].accuracy === 86 && series[1].items === 35 && series[1].count === 3, JSON.stringify(series[1]));
  ok("③ weekStart 월요일 · weekLabel MM/DD", series[0].weekStart === "2027-01-04" && series[0].weekLabel === "01/04", JSON.stringify(series[0]));
  const sum = GR.summarizeGrowth(sessions);
  ok("③ 요약: 총 5판 · 55문항 · 20분 · 정확도 가중 (600+800+1800+700+500)/55 = 80", sum.count === 5 && sum.items === 55 && sum.minutes === 20 && sum.avgAccuracy === 80, JSON.stringify(sum));
  ok("③ 첫 주 대비 +16%p (86−70) · 활성일 4 · 활성주 2", sum.deltaPp === 16 && sum.activeDays === 4 && sum.activeWeeks === 2, JSON.stringify(sum));
  const empty = GR.summarizeGrowth([]);
  ok("③ 기록 0이면 가짜 숫자 없음 (count0 · delta null · series [])", empty.count === 0 && empty.deltaPp === null && empty.series.length === 0 && empty.avgAccuracy === 0);
  const oneWeek = GR.summarizeGrowth([sessions[0]]);
  ok("③ 1주일 기록이면 deltaPp null", oneWeek.deltaPp === null && oneWeek.lastAcc === 60);

  const apps = GR.summarizeAppTiles(sessions);
  const byId = Object.fromEntries(apps.tiles.map((x) => [x.id, x]));
  ok("③ 5대 앱 타일: 말문클릭1 · 말문3D1 · 배틀링고1 · 읽기클릭1 · 한영입트임1", byId.malmun.count === 1 && byId.malmun3d.count === 1 && byId.battlelingo.count === 1 && byId.readclick.count === 1 && byId.drive_tikitaka.count === 1, JSON.stringify(byId));
  ok("③ 5대 앱 합산 5판 · 55문항 · 정확도 80", apps.five.count === 5 && apps.five.items === 55 && apps.five.accuracy === 80, JSON.stringify(apps.five));
  ok("③ 타일 5개 순서(말문클릭·말문3D·배틀링고·읽기클릭·한영입트임)", apps.tiles.map((x) => x.id).join(",") === "malmun,malmun3d,battlelingo,readclick,drive_tikitaka");
  const withOther = GR.summarizeAppTiles([...sessions, { site: "younggo", game: "spelling", d: "2027-01-14", total: 5, acc: 50, min: 1 }]);
  ok("③ 그 밖의 앱(영고)은 other 로 분리", withOther.other.count === 1 && withOther.five.count === 5);

  // level_tests 병합 · 동일 난이도 비교
  const appTests = { pre: { score: 16, total: 30, accuracy: 53.3, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2027-01-05T01:00:00Z" } };
  const histTests = {
    pre: { score: 17, total: 30, accuracy: 56.7, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2027-01-05T02:00:00Z" },
    mid4: { score: 21, total: 30, accuracy: 70, form_id: "KC2027-STD-V1", difficulty: "standard", taken_at: "2027-01-19T02:00:00Z" },
    post12: { score: 5, total: 10, accuracy: 50, form_id: "OTHER-FORM", difficulty: "hard", taken_at: "2027-03-30T02:00:00Z" },
  };
  const merged = GR.mergeLevelTests(appTests, histTests);
  ok("③ 병합은 접수판(app) 우선", merged.pre.score === 16 && merged.mid4.score === 21 && merged.mid8 === null && merged.post12.score === 5);
  ok("③ form_id 다르면 비교 안 함", GR.isComparableTest(merged.pre, merged.post12) === false);
  ok("③ form_id 같으면 비교 가능", GR.isComparableTest(merged.pre, merged.mid4) === true);
  ok("③ form_id 없고 difficulty 같으면 비교 가능 · 둘 다 없으면 불가",
    GR.isComparableTest({ difficulty: "standard" }, { difficulty: "standard" }) === true &&
    GR.isComparableTest({}, {}) === false &&
    GR.isComparableTest({ difficulty: "standard" }, { difficulty: "hard" }) === false);
  const gain = GR.computePrePostGain(merged);
  ok("③ gain: post12 는 다른 시험지라 건너뛰고 mid4 사용 → +16.7%p (app 우선 pre 53.3)", gain && gain.stage === "mid4" && gain.gainPp === 16.7, JSON.stringify(gain));
  const gain2 = GR.computePrePostGain({
    pre: { accuracy: 50, form_id: "F1" }, mid4: { accuracy: 60, form_id: "F1" }, mid8: { accuracy: 70, form_id: "F1" }, post12: { accuracy: 80, form_id: "F1" },
  });
  ok("③ gain: post12 우선", gain2 && gain2.stage === "post12" && gain2.gainPp === 30, JSON.stringify(gain2));
  ok("③ pre 없으면 gain null", GR.computePrePostGain({ mid4: { accuracy: 60, form_id: "F1" } }) === null);

  // 단계 상태판
  const planNo = GR.buildStagePlan({}, at(0));
  ok("③ Pre 없음 → current pre · 나머지 upcoming", planNo.current === "pre" && planNo.stages[0].state === "current" && planNo.stages.slice(1).every((s) => s.state === "upcoming"));
  const planMid = GR.buildStagePlan({ pre: { score: 17, total: 30, accuracy: 56.7, form_id: "KC2027-STD-V1", taken_at: PRE_ISO } }, at(20));
  ok("③ Pre 기록 → done · 20일째 current mid4", planMid.current === "mid4" && planMid.stages[0].state === "done" && planMid.stages[1].state === "current" && planMid.stages[2].state === "upcoming");
  const planMissed = GR.buildStagePlan({ pre: { taken_at: PRE_ISO, total: 30, score: 17 } }, at(50));
  ok("③ 50일째 mid4 미응시 → missed · current mid8", planMissed.current === "mid8" && planMissed.stages[1].state === "missed" && planMissed.stages[2].state === "current");

  ok("③ ISO 주차 ↔ 월요일 왕복", GR.weekStartOfIsoWeek(GR.isoWeekKeyOfDate("2027-01-05")) === "2027-01-04");
  ok("③ 동의 상태 정규화(기본 false)", GR.normalizeConsent({}).on === false && GR.normalizeConsent({ research_consent: true, research_consent_at: "x" }).on === true && GR.normalizeConsent({}).version === "2027-v1");
  ok("③ 날짜 표시 KST 2027.01.05", GR.formatTestDate("2027-01-05T00:00:00Z") === "2027.01.05", GR.formatTestDate("2027-01-05T00:00:00Z"));
}

/* ④ 연구 저장 모듈 · writer */
{
  ok("④ 동의 문구 버전 2027-v1", RS.KC2027_CONSENT_VERSION === "2027-v1");
  ok("④ patch 필드 화이트리스트", RS.KC2027_PATCH_FIELDS.join(",") === "research_consent,research_consent_at,research_consent_version,placement,level_tests,hangul_stamps,updated_at", RS.KC2027_PATCH_FIELDS.join(","));
  ok("④ 저장 API 3종 + patchStudentDoc export", typeof RS.patchStudentDoc === "function" && typeof RS.saveLevelTest === "function" && typeof RS.savePlacement === "function" && typeof RS.setResearchConsent === "function" && typeof RS.loadStudentResearch === "function");
  const r1 = await RS.patchStudentDoc("e_" + "0".repeat(32), () => ({ research_consent: true }), ["research_consent"]);
  ok("④ Node(브라우저 밖)에서도 throw 없이 {ok:false} 반환", r1 && r1.ok === false, JSON.stringify(r1));
  const bad = await RS.patchStudentDoc("not-a-key", () => ({ research_consent: true }), ["research_consent"]);
  ok("④ 잘못된 키 형식 거부", bad && bad.ok === false && bad.error === "invalid-key", JSON.stringify(bad));
  const loaded = await RS.loadStudentResearch("e_" + "0".repeat(32));
  ok("④ loadStudentResearch 기본 모양(level_tests {} · consent false)", loaded && loaded.level_tests && Object.keys(loaded.level_tests).length === 0 && loaded.research_consent === false && Array.isArray(loaded.sessions));
  const src = read("src/lib/kc2027Research.js");
  ok("④ 커스텀 도메인 → github.io writer 폴백 URL (malmun-3d-town · CNAME 301 회피)", RS.__kc2027ResearchInternals.WRITER_URL === "https://henry88587113-tech.github.io/malmun-3d-town/kc2027-writer.html" && src.includes("KC2027_RESEARCH_PATCH"));
  ok("④ 말문클릭 도메인은 직접 쓰기 건너뛰기(403 소음 0)", /malmoonclick/.test(src) && src.includes("isCustomDomain"));
  ok("④ setResearchConsent 는 research_consent_at · version 함께 기록", /research_consent_at/.test(src) && /research_consent_version/.test(src) && src.includes("!!agree"));
  ok("④ writer 는 korean-click-flow public 에 중복 보관하지 않음(별도 github.io 저장소)", !fs.existsSync(path.join(ROOT, "public/kc2027-writer.html")));
  // 별도 저장소(malmun-3d-town)의 writer 파일 내용 계약 — 로컬 저장소가 함께 있을 때만 읽어 검사
  const writerPath = path.join(ROOT, "../malmun-3d-town/kc2027-writer.html");
  if (fs.existsSync(writerPath)) {
    const writer = fs.readFileSync(writerPath, "utf8");
    ok("④ writer(malmun-3d-town) 허용 도메인 · KC2027_RESEARCH_PATCH", writer.includes("https://malmoonclick.com") && writer.includes("https://younggo.kr") && writer.includes("KC2027_RESEARCH_PATCH"));
    ok("④ writer 필드 화이트리스트 · level_tests 단계 병합", writer.includes("research_consent") && writer.includes("placement") && writer.includes("level_tests") && writer.includes("cur.level_tests"));
    ok("④ writer 는 외부 스크립트 없음(자체 완결 · ₩0)", !/<script[^>]+src=/i.test(writer));
    ok("④ writer 키 형식 검증", writer.includes("KEY_RE") && writer.includes("e_[0-9a-f]{32}"));
  }
}

/* ⑤ i18n p26 ko/en */
{
  const { P26_TRANSLATIONS } = await import("../src/i18n/p26-research-growth-translations.js");
  const flat = (obj, prefix = "") => Object.entries(obj || {}).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? flat(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
  const koKeys = flat(P26_TRANSLATIONS.ko).sort();
  const enKeys = flat(P26_TRANSLATIONS.en).sort();
  ok("⑤ p26 ko/en 키 수·이름 완전 동일", koKeys.length > 80 && koKeys.join("|") === enKeys.join("|"), `ko=${koKeys.length} en=${enKeys.length}`);
  const koAll = flat(P26_TRANSLATIONS.ko);
  const enAll = flat(P26_TRANSLATIONS.en);
  const get = (dict, key) => key.split(".").reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), dict);
  const hangul = /[가-힣]/;
  const enHangul = enAll.filter((k) => hangul.test(String(get(P26_TRANSLATIONS.en, k) || "")));
  ok("⑤ en 사전에 한글 0건", enHangul.length === 0, enHangul.slice(0, 5).join(","));
  ok("⑤ ko 사전 빈 값 0", koAll.every((k) => String(get(P26_TRANSLATIONS.ko, k) || "").trim().length > 0));
  // 소스에서 쓰는 p26.* 키 전부가 ko/en 양쪽에 존재
  const files = [
    "src/components/student/MyGrowthSection.jsx",
    "src/pages/Kc2027LevelTestPage.jsx",
    "src/pages/Recruit2027Page.jsx",
    "src/pages/KoreanLevelTestPage.jsx",
    "src/pages/StudentDashboard.jsx",
  ];
  const used = new Set();
  for (const f of files) {
    const s = read(f);
    for (const m of s.matchAll(/["'](p26\.[A-Za-z0-9_.]+)["']/g)) used.add(m[1]);
  }
  ok("⑤ 화면 소스가 쓰는 p26 키 ≥ 60개", used.size >= 60, String(used.size));
  const missing = [...used].filter((k) => get(P26_TRANSLATIONS.ko, k.replace(/^p26\./, "")) === undefined || get(P26_TRANSLATIONS.en, k.replace(/^p26\./, "")) === undefined);
  ok("⑤ 쓰는 키 전부 ko/en 존재(누락 0)", missing.length === 0, missing.slice(0, 8).join(","));
  const idx = read("src/i18n/locales/index.js");
  ok("⑤ locales/index.js 에 P26 병합", idx.includes("P26_TRANSLATIONS") && /p25, p26(, p27)?(, p28)?(, p29)?, battle/.test(idx));
  // 새 화면에 하드코딩 한글 라벨 0 (MyGrowthSection · Kc2027LevelTestPage 는 t() 만 사용)
  for (const f of ["src/components/student/MyGrowthSection.jsx", "src/pages/Kc2027LevelTestPage.jsx"]) {
    const s = read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const hang = s.match(/[가-힣]{2,}/g) || [];
    ok(`⑤ ${path.basename(f)} UI 하드코딩 한글 0 (주석 제외)`, hang.length === 0, hang.slice(0, 6).join(","));
  }
}

/* ⑥ 배선 정적 검사 */
{
  const app = read("src/App.jsx");
  ok("⑥ 라우트 /kc2027-level-test + lazy import", app.includes('path="/kc2027-level-test"') && app.includes("Kc2027LevelTestPage"));
  const dash = read("src/pages/StudentDashboard.jsx");
  ok("⑥ 마이페이지에 <MyGrowthSection /> 배치", dash.includes("MyGrowthSection") && dash.includes("<MyGrowthSection />"));
  const F = await import("../src/lib/fabVisibility.js");
  ok("⑥ /kc2027-level-test · /my-learning 플로팅 버튼 숨김", F.shouldHideFabs("/kc2027-level-test") === true && F.shouldHideFabs("/my-learning") === true && F.shouldHideFabs("/") === false);
  const uh = read("src/lib/unifiedHistory.js");
  ok("⑥ SITE_META 한영 입트임 라벨", /drive_tikitaka:\s*\{ name: '한영 입트임', en: 'KO·EN Speak', emoji: '🎙️', color: '#e11d48' \}/.test(uh));
  ok("⑥ GAME_LABELS speaking: 말하기 세션", /speaking:\s*'말하기 세션'/.test(uh));
  const rec = read("src/pages/Recruit2027Page.jsx");
  ok("⑥ 모집 페이지 → /kc2027-level-test 링크(히어로·확인·기존·전용 섹션 ≥4) + 전용 섹션", (rec.match(/\/kc2027-level-test/g) || []).length >= 4 && rec.includes('data-testid="recruit-leveltest-2027"'));
  ok("⑥ 모집 페이지에 옛 /korean-level-test 링크 잔존 0", !rec.includes('"/korean-level-test"'));
  const legacy = read("src/pages/KoreanLevelTestPage.jsx");
  ok("⑥ 기존 레벨테스트 화면에 새 화면 배너 링크", legacy.includes('to="/kc2027-level-test"') && legacy.includes("legacy-to-kc2027-leveltest"));
  const admin = read("src/components/admin/Recruit2027Section.jsx");
  ok("⑥ 관리자 접수판: 레벨테스트 단계 칩 · 연구 동의 배지 · 반 변경 시 placement 기록", admin.includes("recruit-leveltests-") && admin.includes("recruit-consent-badge-") && admin.includes("buildAdminPlacementPatch") && admin.includes("changeClass(row"));
  const svc = read("src/lib/kc2027ResearchService.js");
  ok("⑥ 서비스: student_history 저장 + 접수판 미러(소유자만) · 동의 미러는 이메일 키만", svc.includes("saveLevelTest") && svc.includes("mirrorToApp") && svc.includes("isEmailKey") && svc.includes("updateDoc("));
  ok("⑥ 미러 자가 보정 syncResearchMirror + 모집 페이지에서 제출/기존 확인 때 호출", svc.includes("export async function syncResearchMirror") && rec.includes("syncResearchMirror") && (rec.match(/syncResearchMirror\(/g) || []).length >= 2);
  const sw = read("public/sw.js");
  ok("⑥ SW 캐시 malmunclick-v1.1.65+ · writer 안내", /const CACHE = 'malmunclick-(?:v1\.(?:1\.(?:6[5-9]|[7-9]\d)|[2-9]\.\d+)|v[2-9]\.\d+\.\d+)'/.test(sw) && sw.includes("kc2027-writer.html"));
  const guide = read("src/lib/recruit2027.js");
  ok("⑥ 안내 문구 레벨테스트 링크 → #/kc2027-level-test", guide.includes("#/kc2027-level-test"));
}

const total = pass + fails.length;
console.log(`\n📈🎓 2027 Wave 3-B 회귀 테스트: ${pass}/${total} PASS`);
if (fails.length) {
  for (const f of fails) console.log("  ✗ " + f);
  process.exit(1);
}
console.log("  ✓ 전부 통과");
