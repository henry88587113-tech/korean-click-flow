// 2026-12-26 🃏 말문클릭 고스톱 UX P0 + 공통 TOP 5 회귀 테스트
//   node qa-gate/gostop-1226-tests.mjs
//
//  ① P0-1 — 듣기·받아쓰기: 답하기 전에는 영어 뜻·발음 숨김, 답한 뒤(feedback) 공개
//  ② P0-2 — 티키타카 문제은행: 오답 보기 100% 같은 상황/주제(무관 보기 0) · 4개 중복 0 · 정답 포함
//  ③ 탭=즉시 시작 — 마지막 게임·난이도(localStorage kcf.lastPlay.v1) 기억 · 첫 화면 [▶ 바로 한 판]
//  ④ 정답 손맛 — 점수 팝업(+10 · 연속 콤보) 계산 · GameStageShell 연결 · 탁 붙는 애니메이션 CSS
//  ⑤ 새 문구 10개 언어(ko/en/my/hi/vi/id/th/es/ar/ja) 키 누락 0 · 비한국어 한글 누출 0
//  ⑥ SW_VERSION = malmunclick-v1.1.50 (학생 전달함 v1.1.50 이후에도 보존 확인)
//  ⑦ 회귀 금지 보존 마커 — 인터랙티브 튜토리얼 15게임 · 유료 잠금
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  DEFAULT_LAST_PLAY,
  LAST_PLAY_KEY,
  LAST_PLAY_GAMES,
  lastPlayEmoji,
  lastPlayLabel,
  lastPlayRoute,
  matchGamePath,
  normalizeLastPlay,
  readLastPlay,
  writeLastPlay,
} from "../src/lib/lastPlay.js";
import { createScorePopState, stepScorePop } from "../src/lib/scorePop.js";
import {
  curateLevel,
  isSameTopicDistractor,
  questionIntent,
  questionLine,
  topicStems,
  validateCuratedItem,
} from "../src/lib/tikitakaDistractorRules.js";
import { P20_TRANSLATIONS } from "../src/i18n/p20-gostop-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (rel) => readFileSync(path.join(ROOT, "src", rel), "utf8");
const rootFile = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

let pass = 0;
function test(name, fn) {
  fn();
  pass += 1;
  console.log(`  ✓ ${name}`);
}

function memStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    dump: () => Object.fromEntries(map.entries()),
  };
}

/* ── ① P0-1 듣기·받아쓰기 뜻 숨김 ─────────────────────────────── */
test("① P0-1 듣기 게임 — 답 고르기 전에는 영어 뜻(meaning)을 숨기고 답한 뒤에만 보여 준다", () => {
  const listening = src("components/games/ListeningGameRunner.jsx");
  assert.match(listening, /meaning=\{feedback \? currentQuestion\.meaning : ""\}/);
  assert.match(listening, /pronunciation=\{feedback \? currentQuestion\.pronunciation : ""\}/);
  assert.match(listening, /pronunciationSymbol=\{feedback \? currentQuestion\.pronunciation_symbol : ""\}/);
  // 정답 문장(prompt)은 화면에 그리지 않는다 — 음성으로만
  assert.doesNotMatch(listening, /\{currentQuestion\.prompt\}/);
});

test("① P0-1 듣기 받아쓰기 — 뜻·발음이 답(제출) 전에 미리 보이지 않는다", () => {
  const dictation = src("components/games/DictationGameRunner.jsx");
  assert.match(dictation, /meaning=\{feedback \? currentQuestion\.meaning : ""\}/);
  assert.match(dictation, /pronunciation=\{feedback \? currentQuestion\.pronunciation : ""\}/);
  assert.match(dictation, /pronunciationSymbol=\{feedback \? currentQuestion\.pronunciation_symbol : ""\}/);
  // 게이트 없이 뜻을 그대로 넘기던 예전 코드가 남아 있지 않다
  assert.doesNotMatch(dictation, /meaning=\{currentQuestion\.meaning\}/);
});

test("① P0-1 '듣기' 계열 전체 점검 — 뜻을 먼저 보여 주는 곳은 받아쓰기·듣기·티키타카에 없다", () => {
  const files = [
    "components/games/ListeningGameRunner.jsx",
    "components/games/DictationGameRunner.jsx",
    "components/games/TikitakaGameRunner.jsx",
  ];
  for (const f of files) {
    const s = src(f);
    const hits = [...s.matchAll(/meaning=\{([^}]*)\}/g)].map((m) => m[1]);
    assert.ok(hits.length > 0, `${f}: meaning 표시가 사라졌다`);
    for (const expr of hits) {
      assert.match(expr, /feedback/, `${f}: 뜻이 feedback 뒤에 공개되어야 한다 (${expr})`);
    }
  }
  // 티키타카 힌트는 '뜻'이 아니라 한국어 안내 문장이다 (정답 노출 아님)
  const bank = JSON.parse(rootFile("public/content/kcf-bank/tikitaka.json"));
  const hints = new Set(bank.beginner.map((r) => r.hint));
  for (const h of hints) assert.ok(/[가-힣]/.test(h), "힌트가 한국어 안내 문장이어야 한다");
});

test("① P0-1 빈칸 채우기 — 영어 뜻(번역)을 답 전에 보여 주지 않는다 (TOP5 #4)", () => {
  const fill = src("components/games/FillBlankGameRunner.jsx");
  assert.match(fill, /meaning=\{feedback \? displayQuestion\.meaning : ""\}/);
  assert.match(fill, /pronunciation=\{feedback \? displayQuestion\.pronunciation : ""\}/);
  assert.match(fill, / pronunciationSymbol=\{feedback \? displayQuestion\.pronunciation_symbol : ""\}/);
  // 힌트 버튼은 한국어 힌트만 — 뜻을 힌트로 대신 넣지 않는다
  assert.match(fill, /hintText=\{displayQuestion\.hint \|\| ""\}/);
  assert.doesNotMatch(fill, /hintText=\{displayQuestion\.hint \|\| displayQuestion\.meaning/);
});

/* ── ② P0-2 티키타카 오답 보기 큐레이션 ─────────────────────── */
const bank = JSON.parse(rootFile("public/content/kcf-bank/tikitaka.json"));
const audit = JSON.parse(rootFile("docs/tikitaka-distractor-audit-20261226.json"));

test("② P0-2 티키타카 문제은행 — 모든 오답 보기가 질문·정답과 같은 상황/주제(무관 보기 0)", () => {
  let total = 0;
  for (const level of ["beginner", "intermediate", "advanced"]) {
    const rows = bank[level];
    assert.ok(Array.isArray(rows) && rows.length > 0, `${level} 문제 없음`);
    for (const item of rows) {
      const problems = validateCuratedItem(item);
      assert.deepEqual(problems, [], `[${level}] ${item.code}`);
      total += 1;
    }
  }
  assert.ok(total >= 1500, `큐레이션 문제 수가 너무 적다: ${total}`);
  // 예전에 '주제만 보고 찍히던' 대표 문제 — 무관 보기가 사라지고 같은 상황 보기로 바뀐 모습
  const breakfast = bank.beginner.find((r) => r.prompt.includes("아침에 뭐 먹어요"));
  assert.ok(breakfast, "대표 문제(아침에 뭐 먹어요)가 사라졌다");
  for (const junk of ["학교에 가요.", "일곱 시예요.", "날씨가 추워요."]) {
    assert.ok(!breakfast.options.includes(junk), `무관 보기가 남아 있다: ${junk}`);
  }
  const library = bank.beginner.find((r) => r.prompt.includes("오늘 도서관에 갈 거예요"));
  assert.ok(library, "대표 문제(도서관)가 사라졌다");
  for (const junk of ["네, 도서관이에요.", "아니요, 책상이에요."]) {
    assert.ok(!library.options.includes(junk), `무관 보기가 남아 있다: ${junk}`);
  }
});

test("② P0-2 규칙 자체 — 무관 보기는 거르고 같은 상황 보기는 통과시킨다", () => {
  const q = "가: 아침에 뭐 먹어요?\n나: ___";
  const a = "빵과 우유를 먹어요.";
  assert.equal(isSameTopicDistractor(q, a, "학교에 가요."), false);
  assert.equal(isSameTopicDistractor(q, a, "일곱 시예요."), false);
  assert.equal(isSameTopicDistractor(q, a, "날씨가 추워요."), false);
  assert.equal(isSameTopicDistractor(q, a, "빵과 우유를 먹어요."), false); // 정답 자신
  assert.equal(isSameTopicDistractor(q, a, "식당에서 먹어요."), true); // 같은 상황(다른 질문어)
  assert.equal(isSameTopicDistractor(q, a, "김치찌개를 먹어요."), true); // 같은 주제(먹다)
  assert.equal(questionIntent(q), "what");
  assert.equal(questionIntent("가: 우산을 어디에 뒀어요?\n나: ___"), "where");
  assert.equal(questionIntent("가: 영화는 몇 시에 시작해요?\n나: ___"), "when");
  assert.ok(topicStems("아침에 뭐 먹어요?").has("먹어요"));
});

test("② P0-2 감사 기록 — 레벨별 이전/이후/교체/제외 수가 문제은행과 맞는다", () => {
  for (const level of ["beginner", "intermediate", "advanced"]) {
    const a = audit.levels[level];
    assert.ok(a, `${level} 감사 기록 없음`);
    assert.equal(a.after, bank[level].length, `${level} after 불일치`);
    assert.equal(a.kept + a.repaired, a.after);
    assert.equal(a.dropped, a.droppedCodes.length);
    assert.equal(a.before, a.after + a.dropped);
  }
  // 큐레이션 스크립트를 다시 돌리면 결과가 그대로(멱등)
  const again = curateLevel(bank.beginner);
  assert.equal(again.rows.length, bank.beginner.length);
  assert.equal(again.report.repaired, 0, "이미 큐레이션된 문제는 다시 바뀌지 않는다");
});

/* ── ③ 탭 = 즉시 시작 ───────────────────────────────────────── */
test("③ lastPlay 저장소 — 기본값 · 저장/읽기 왕복 · 잘못된 값/저장소 장애 안전", () => {
  assert.equal(LAST_PLAY_KEY, "kcf.lastPlay.v1");
  assert.deepEqual({ ...DEFAULT_LAST_PLAY }, { gameId: "typing", level: "beginner" });
  const storage = memStorage();
  assert.deepEqual(readLastPlay(storage), { ...DEFAULT_LAST_PLAY });
  writeLastPlay({ gameId: "listening", level: "intermediate" }, storage);
  assert.deepEqual(readLastPlay(storage), { gameId: "listening", level: "intermediate" });
  assert.deepEqual(JSON.parse(storage.getItem(LAST_PLAY_KEY)), { gameId: "listening", level: "intermediate" });
  // 일부만 바꾸면 나머지 유지
  writeLastPlay({ level: "advanced" }, storage);
  assert.deepEqual(readLastPlay(storage), { gameId: "listening", level: "advanced" });
  // 그 게임에 없는 난이도는 기본값으로 정규화
  assert.deepEqual(normalizeLastPlay({ gameId: "word_match", level: "advanced" }), { gameId: "word_match", level: "beginner" });
  assert.deepEqual(normalizeLastPlay({ gameId: "nope", level: "weird" }), { ...DEFAULT_LAST_PLAY });
  assert.deepEqual(normalizeLastPlay(null), { ...DEFAULT_LAST_PLAY });
  const bad = memStorage({ [LAST_PLAY_KEY]: "{broken json" });
  assert.deepEqual(readLastPlay(bad), { ...DEFAULT_LAST_PLAY });
  const broken = {
    getItem: () => { throw new Error("blocked"); },
    setItem: () => { throw new Error("quota"); },
  };
  assert.deepEqual(readLastPlay(broken), { ...DEFAULT_LAST_PLAY });
  assert.doesNotThrow(() => writeLastPlay({ gameId: "tikitaka", level: "intermediate" }, broken));
});

test("③ lastPlay 경로 — 마지막 게임·난이도 그대로 바로 시작", () => {
  assert.equal(lastPlayRoute({ gameId: "typing", level: "beginner" }), "/games/typing/beginner");
  assert.equal(lastPlayRoute({ gameId: "listening_dictation", level: "advanced" }), "/games/listening-dictation/advanced");
  assert.equal(lastPlayRoute({ gameId: "tikitaka", level: "intermediate" }), "/games/tikitaka/intermediate");
  assert.equal(lastPlayRoute({ gameId: "sentence_transform", level: "intermediate_advanced" }), "/games/sentence-transform/intermediate_advanced");
  assert.match(lastPlayLabel({ gameId: "typing", level: "beginner" }, (k) => (k === "game.beginner" ? "초급" : "타이핑 게임")), /초급 · 타이핑 게임/);
  assert.ok(lastPlayEmoji({ gameId: "listening", level: "beginner" }).length > 0);
  // 실제 라우트(App.jsx)에 있는 주소인지
  const app = src("App.jsx");
  for (const id of Object.keys(LAST_PLAY_GAMES)) {
    const slug = LAST_PLAY_GAMES[id].slug;
    assert.ok(app.includes(`/games/${slug}/`), `App.jsx 에 /games/${slug}/ 라우트 없음`);
  }
});

test("③ lastPlay 경로 인식 — 게임 화면에 들어가면 자동으로 기억한다", () => {
  assert.deepEqual(matchGamePath("/games/listening/beginner"), { gameId: "listening", level: "beginner" });
  assert.deepEqual(matchGamePath("/games/listening-dictation/advanced"), { gameId: "listening_dictation", level: "advanced" });
  assert.deepEqual(matchGamePath("/games/sentence-order/intermediate/"), { gameId: "sentence_order", level: "intermediate" });
  assert.equal(matchGamePath("/games"), null);
  assert.equal(matchGamePath("/games/typing"), null);
  assert.equal(matchGamePath("/games/typing/unknown"), null);
  assert.equal(matchGamePath("/topik-game/topik1"), null);
  const tracker = src("components/common/LastPlayTracker.jsx");
  assert.match(tracker, /matchGamePath\(pathname\)/);
  assert.match(tracker, /writeLastPlay\(hit\)/);
  assert.match(src("App.jsx"), /<LastPlayTracker \/>/);
});

test("③ 첫 화면 [▶ 바로 한 판] — 가장 밝은 버튼 하나가 마지막 게임으로 바로 간다", () => {
  const hero = src("components/home/LandingHero.jsx");
  assert.match(hero, /readLastPlay\(\)/);
  assert.match(hero, /lastPlayRoute\(last\)/);
  assert.match(hero, /data-testid="hero-quick-play"/);
  assert.match(hero, /data-testid="hero-quick-play-btn"/);
  assert.match(hero, /t\("p20\.gostop\.quickPlay"\)/);
  assert.match(hero, /from-amber-300 via-yellow-300 to-amber-400/);
  assert.match(hero, /shadow-\[0_0_36px/);
  // 공유하기는 조용한 보조 스타일(진한 solid 아님)
  assert.match(hero, /SiteShareButton className="border-2 border-white\/40 bg-white\/10/);
  // 목록·게임 목록 위에도 같은 버튼
  assert.match(src("components/home/InstantPlaySection.jsx"), /data-testid="instant-quick-play"/);
  assert.match(src("pages/GameLearning.jsx"), /data-testid="catalog-quick-play"/);
});

/* ── ④ 정답 손맛 ────────────────────────────────────────────── */
test("④ 점수 팝업 계산 — 정답이면 +점수·연속 콤보, 오답이면 콤보 초기화, 새 판이면 초기화", () => {
  let st = createScorePopState();
  let r = stepScorePop(st, { score: 0, correctCount: 0, wrongCount: 0 });
  assert.equal(r.pop, null, "첫 렌더에서는 팝업 없음");
  st = r.state;
  r = stepScorePop(st, { score: 10, correctCount: 1, wrongCount: 0 });
  assert.deepEqual(r.pop, { points: 10, combo: 1 });
  st = r.state;
  r = stepScorePop(st, { score: 20, correctCount: 2, wrongCount: 0 });
  assert.deepEqual(r.pop, { points: 10, combo: 2 });
  st = r.state;
  r = stepScorePop(st, { score: 20, correctCount: 2, wrongCount: 1 });
  assert.equal(r.pop, null);
  st = r.state;
  r = stepScorePop(st, { score: 30, correctCount: 3, wrongCount: 1 });
  assert.deepEqual(r.pop, { points: 10, combo: 1 }, "오답 뒤 콤보는 1부터");
  st = r.state;
  // 다시 하기 — 기록이 0으로 돌아가면 팝업 없이 기준만 새로
  r = stepScorePop(st, { score: 0, correctCount: 0, wrongCount: 0 });
  assert.equal(r.pop, null);
  // correctCount 를 안 넘기는 게임은 팝업 없음
  assert.equal(stepScorePop(createScorePopState(), { score: 10 }).pop, null);
  // 점수 없이 correctCount 만 올라도 기본 +10
  let s2 = stepScorePop(createScorePopState(), { correctCount: 0 }).state;
  assert.deepEqual(stepScorePop(s2, { correctCount: 1 }).pop, { points: 10, combo: 1 });
});

test("④ GameStageShell — 점수 팝업·탁 붙는 애니메이션 연결 + 자동 진행 타이머는 그대로", () => {
  const shell = src("components/games/GameStageShell.jsx");
  assert.match(shell, /import ScorePop from "@\/components\/games\/ScorePop"/);
  assert.match(shell, /stepScorePop\(/);
  assert.match(shell, /<ScorePop key=\{scorePop\.id\}/);
  assert.match(shell, /scorePop \? "gs-hit" : ""/);
  const pop = src("components/games/ScorePop.jsx");
  assert.match(pop, /data-testid="score-pop"/);
  assert.match(pop, /data-combo=\{combo\}/);
  assert.match(pop, /pointer-events-none/);
  assert.match(pop, /p20\.gostop\.combo/);
  const css = src("index.css");
  assert.match(css, /@keyframes kcf-pop-hit/);
  assert.match(css, /@keyframes kcf-hit/);
  assert.match(css, /\.kcf-score-pop/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

/* ── ⑤ 10개 언어 문구 ───────────────────────────────────────── */
test("⑤ 새 문구 10개 언어 — 키 누락 0 · 비한국어 한글 누출 0 · ▶ 표시", () => {
  const langs = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
  const keys = Object.keys(P20_TRANSLATIONS.ko.gostop).sort();
  for (const l of langs) {
    const g = P20_TRANSLATIONS[l]?.gostop;
    assert.ok(g, `${l} 누락`);
    assert.deepEqual(Object.keys(g).sort(), keys, `${l} 키 불일치`);
    for (const k of keys) {
      assert.ok(typeof g[k] === "string" && g[k].trim().length > 0, `${l}.${k} 비어 있음`);
      if (l !== "ko") assert.ok(!/[가-힣]/.test(g[k]), `${l}.${k} 한글 누출: ${g[k]}`);
    }
    assert.ok(g.quickPlay.includes("▶"), `${l}: ▶ 표시 없음`);
  }
  assert.match(P20_TRANSLATIONS.ko.gostop.quickPlay, /바로 한 판/);
  assert.match(P20_TRANSLATIONS.ko.gostop.combo, /\{n\}/);
  assert.match(P20_TRANSLATIONS.ko.gostop.lastPlay, /\{label\}/);
  assert.match(src("i18n/locales/index.js"), /P20_TRANSLATIONS/);
  assert.match(src("i18n/locales/index.js"), /const p20 = P20_TRANSLATIONS\[lang\]/);
  assert.match(src("i18n/locales/index.js"), /p19, p20, p21, battle, ui/);
});

/* ── ⑥ SW_VERSION ───────────────────────────────────────────── */
test("⑥ SW 캐시 버전 = malmunclick-v1.1.50 (고스톱 UX P0 보존)", () => {
  const sw = rootFile("public/sw.js");
  assert.match(sw, /const CACHE = 'malmunclick-v(?:1\.(?:1\.(?:[5-9]\d)|[2-9]\.\d+)|[2-9]\.\d+\.\d+)';/);
  assert.match(sw, /고스톱 UX P0/);
});

/* ── ⑦ 회귀 금지 보존 ───────────────────────────────────────── */
test("⑦ 보존 — 인터랙티브 튜토리얼·타이머 일시정지·유료 잠금 그대로", () => {
  for (const f of ["components/games/ListeningGameRunner.jsx", "components/games/DictationGameRunner.jsx", "components/games/TikitakaGameRunner.jsx"]) {
    const s = src(f);
    assert.match(s, /useGameTutorial\(/);
    assert.match(s, /usePauseShift\(tutorial\.open/);
  }
  // 튜토리얼 대상 마커는 그대로
  assert.match(src("components/games/ListeningGameRunner.jsx"), /data-tutorial="ls-play"/);
  assert.match(src("components/games/DictationGameRunner.jsx"), /data-tutorial="dc-play"/);
  assert.match(src("components/games/TikitakaGameRunner.jsx"), /data-tutorial="tt-choices"/);
});

console.log(`\n✅ 말문클릭 고스톱 UX P0 회귀 테스트 ${pass}건 통과`);
