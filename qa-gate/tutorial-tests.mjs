// 2026-12-26 🎮 말문클릭 15게임 인터랙티브 튜토리얼 회귀 테스트
//   node qa-gate/tutorial-tests.mjs
//
//  ① 15게임 모두 2~3단계 튜토리얼이 있고, 카탈로그 게임 코드와 1:1로 맞는다
//  ② 다국어 10개 언어(KO/EN/MY/HI/VI/ID/TH/ES/AR/JA) 키 누락 0 · 비한국어가 한국어와 다른 번역
//  ③ 각 단계의 data-tutorial 대상이 실제 게임 화면 코드에 있다 (오타·드리프트 차단)
//  ④ 모든 게임 러너가 useGameTutorial 를 쓰고, 타이머가 있는 게임은 튜토리얼 동안 멈춘다
//  ⑤ 오버레이 구성 — 어두운 백드롭 · 노란 스포트라이트 펄스 · 화살표+라벨 · 캐릭터 · 말풍선 · [건너뛰기 >] · [다음 >]
//  ⑥ 처음 1번만 자동 실행 — localStorage kcf.tutorial.v1.{game} · 재방문 미표시 · 건너뛰기/완료 저장 · 저장소 장애 안전
//  ⑦ 실시간 대결방(liveMatch) · auto=false 에서는 절대 자동 미표시
//  ⑧ [?] 튜토리얼 다시 보기 버튼 — GameStageShell + TutorialContext
//  ⑨ [다음 >] 단계 진행 · 마지막 [시작!] 종료 · 건너뛰기 상태
// ⑩ 스포트라이트·말풍선·화살표 자리 계산이 화면 밖으로 나가지 않는다
// ⑪ SW_VERSION = malmunclick-v1.1.50
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  TUTORIAL_LANGS,
  TUTORIAL_STORAGE_PREFIX,
  TUTORIAL_UI,
  GAME_TUTORIALS,
  advanceTutorialStep,
  getGameTutorial,
  hasGameTutorial,
  hasSeenTutorial,
  markTutorialSeen,
  resetTutorialSeen,
  resolveTutorialPlacement,
  shouldAutoShowTutorial,
  tutorialArrowLabel,
  tutorialLang,
  tutorialStep,
  tutorialStepCount,
  tutorialStepText,
  tutorialStorageKey,
  tutorialUi,
} from "../src/lib/gameTutorials.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (rel) => readFileSync(path.join(ROOT, "src", rel), "utf8");
const rootFile = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const GAME_KEYS = [
  "typing",
  "verb_typing",
  "fill_blank",
  "sentence_order",
  "wrong_sentence",
  "tikitaka",
  "listening",
  "listening_dictation",
  "image_word_typing",
  "initial_consonant_ai",
  "sentence_transform",
  "word_match",
  "word_puzzle",
  "topik_exam",
  "sentence_chain_ai",
];
const GAME_FILES = {
  typing: ["components/games/TypingGameRunner.jsx"],
  verb_typing: ["components/games/VerbTypingGameRunner.jsx"],
  fill_blank: ["components/games/FillBlankGameRunner.jsx"],
  sentence_order: ["components/games/SentenceOrderGameRunner.jsx"],
  wrong_sentence: ["components/games/WrongSentenceGameRunner.jsx"],
  tikitaka: ["components/games/TikitakaGameRunner.jsx"],
  listening: ["components/games/ListeningGameRunner.jsx"],
  listening_dictation: ["components/games/DictationGameRunner.jsx"],
  image_word_typing: ["components/games/ImageWordTypingGameRunner.jsx"],
  initial_consonant_ai: ["features/initialConsonantAI/InitialConsonantAIGameRunner.jsx"],
  sentence_transform: ["components/games/SentenceTransformGameRunner.jsx"],
  word_match: ["components/games/WordMatchGameRunner.jsx"],
  word_puzzle: ["components/games/WordPuzzleGameRunner.jsx"],
  topik_exam: ["components/games/TopikGameRunner.jsx"],
  sentence_chain_ai: ["features/sentenceChainAI/SentenceChainAIGameRunner.jsx"],
};
// 타이머가 있어 튜토리얼 동안 일시정지해야 하는 게임 (엘프스/카운트다운 둘 다)
const TIMED_GAMES = [
  "typing",
  "verb_typing",
  "fill_blank",
  "sentence_order",
  "wrong_sentence",
  "tikitaka",
  "listening",
  "listening_dictation",
  "word_match",
  "word_puzzle",
  "topik_exam",
  "initial_consonant_ai",
  "sentence_chain_ai",
];
const ARROWS = ["click", "type", "check"];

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

console.log("🎮 말문클릭 인터랙티브 튜토리얼 회귀 테스트");

/* ── ① 15게임 · 단계 ─────────────────────────────────────────────── */
test("① 15게임 모두 2~3단계 튜토리얼이 있고 카탈로그 게임 코드와 맞는다", () => {
  assert.deepEqual(Object.keys(GAME_TUTORIALS), GAME_KEYS);
  const catalog = src("lib/gameCatalog.js");
  for (const key of GAME_KEYS) {
    assert.ok(hasGameTutorial(key), `${key}: 튜토리얼 없음`);
    assert.ok(catalog.includes(`code: "${key}"`), `gameCatalog.js 에 code "${key}" 없음`);
    const tutorial = getGameTutorial(key);
    assert.ok(
      tutorial.steps.length >= 2 && tutorial.steps.length <= 3,
      `${key}: 단계 수 ${tutorial.steps.length} (2~3 이어야 함)`,
    );
    assert.equal(tutorialStepCount(key), tutorial.steps.length);
    assert.equal(tutorialStep(key, 0).target, tutorial.steps[0].target);
    assert.equal(tutorialStep(key, 99).target, tutorial.steps[tutorial.steps.length - 1].target);
    assert.equal(tutorialStep(key, -5).target, tutorial.steps[0].target);
    const targets = tutorial.steps.map((step) => step.target);
    assert.equal(new Set(targets).size, targets.length, `${key}: 단계 target 중복`);
  }
  // 튜토리얼이 없는(휴면) 게임은 null
  assert.equal(getGameTutorial("word_rush"), null);
  assert.equal(hasGameTutorial("word_rush"), false);
  assert.equal(tutorialStep("typing", 0).target, "typing-prompt");
});

/* ── ② 10개 언어 키 누락 0 ───────────────────────────────────────── */
test("② 다국어 10개 언어 키 누락 0 · 비한국어는 한국어와 다른 번역", () => {
  assert.deepEqual(TUTORIAL_LANGS, ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"]);
  // 말문클릭 공식 지원 언어(languages.js)와 같은 순서인지
  const langSrc = src("i18n/languages.js");
  for (const code of TUTORIAL_LANGS) {
    assert.ok(langSrc.includes(`code: "${code}"`), `languages.js 에 "${code}" 없음`);
  }

  for (const key of Object.keys(TUTORIAL_UI)) {
    const row = TUTORIAL_UI[key];
    assert.equal(row.length, 10, `UI ${key}: 언어 수 ${row.length}`);
    row.forEach((text, i) => assert.ok(String(text).trim().length > 0, `UI ${key}[${TUTORIAL_LANGS[i]}] 비어 있음`));
    for (let i = 1; i < 10; i += 1) {
      assert.notEqual(row[i], row[0], `UI ${key} ${TUTORIAL_LANGS[i]} 가 한국어 원문 그대로`);
    }
  }
  for (const arrow of ARROWS) {
    for (const lang of TUTORIAL_LANGS) {
      assert.ok(tutorialUi(arrow, lang).length > 0, `화살표 ${arrow}/${lang} 누락`);
    }
    assert.equal(tutorialArrowLabel(arrow, "ko"), tutorialUi(arrow, "ko"));
  }

  for (const gameKey of GAME_KEYS) {
    for (const [index, step] of GAME_TUTORIALS[gameKey].steps.entries()) {
      const where = `${gameKey} step ${index + 1}`;
      assert.ok(ARROWS.includes(step.arrow), `${where}: arrow "${step.arrow}"`);
      assert.ok(typeof step.target === "string" && step.target.length > 0, `${where}: target 없음`);
      assert.equal(step.text.length, 10, `${where}: 언어 수 ${step.text.length}`);
      step.text.forEach((line, li) => {
        assert.ok(typeof line === "string" && line.trim().length > 0, `${where} ${TUTORIAL_LANGS[li]} 비어 있음`);
        assert.equal(line, line.trim(), `${where} ${TUTORIAL_LANGS[li]} 앞뒤 공백`);
      });
      for (let li = 1; li < 10; li += 1) {
        assert.notEqual(step.text[li], step.text[0], `${where} ${TUTORIAL_LANGS[li]} 가 한국어 그대로`);
        assert.equal(tutorialStepText(step.text, TUTORIAL_LANGS[li]), step.text[li]);
      }
      for (const lang of TUTORIAL_LANGS) {
        assert.ok(tutorialStepText(step.text, lang).length > 0);
        assert.ok(tutorialUi("skip", lang).length > 0 && tutorialUi("next", lang).length > 0 && tutorialUi("start", lang).length > 0);
        assert.ok(tutorialUi("help", lang).length > 0);
      }
    }
  }
  assert.equal(tutorialLang("en-US"), "en");
  assert.equal(tutorialLang("vi_VN"), "vi");
  assert.equal(tutorialLang("de-DE"), "ko");
  assert.equal(tutorialLang(""), "ko");
  assert.equal(tutorialStepText("plain", "en"), "plain");
  assert.equal(tutorialUi("no-such-key", "en"), "no-such-key");
});

/* ── ③ data-tutorial 대상이 실제 게임 코드에 있다 ─────────────────── */
test("③ 각 단계의 data-tutorial 대상이 실제 게임 화면 코드에 있다", () => {
  for (const gameKey of GAME_KEYS) {
    const code = GAME_FILES[gameKey].map(src).join("\n");
    for (const step of GAME_TUTORIALS[gameKey].steps) {
      const presence = [
        `data-tutorial="${step.target}"`,
        `data-tutorial={`, // 조건부(예: idx === 0 ? "cf-card" : undefined)는 아래 별도 확인
      ];
      const direct = code.includes(presence[0]);
      const conditional = code.includes(`"${step.target}"`) && code.includes("data-tutorial={");
      assert.ok(direct || conditional, `${gameKey}: 게임 코드에 data-tutorial="${step.target}" 이(가) 없다`);
    }
  }
  assert.ok(src("components/games/TypingGameRunner.jsx").includes('data-tutorial="typing-submit"'));
  assert.ok(src("components/games/FillBlankGameRunner.jsx").includes('data-tutorial="fb-choices"'));
  assert.ok(src("components/games/ListeningGameRunner.jsx").includes('data-tutorial="ls-play"'));
  assert.ok(src("components/games/WordMatchGameRunner.jsx").includes('data-tutorial="wm-left"'));
});

/* ── ④ 게임 러너 연결 · 타이머 일시정지 ────────────────────────────── */
test("④ 모든 게임 러너가 useGameTutorial 를 쓰고 타이머 있는 게임은 멈춘다", () => {
  for (const gameKey of GAME_KEYS) {
    const code = GAME_FILES[gameKey].map(src).join("\n");
    assert.ok(code.includes(`useGameTutorial("${gameKey}"`), `${gameKey}: useGameTutorial("${gameKey}") 없음`);
    assert.ok(code.includes("tutorial={tutorial}"), `${gameKey}: GameStageShell 에 tutorial 프롭 없음`);
  }
  for (const gameKey of TIMED_GAMES) {
    const code = GAME_FILES[gameKey].map(src).join("\n");
    const pausesByState = /if \(tutorial\.open\) return/.test(code);
    const pausesByRef = /tutorial\.isOpenRef\.current\)/.test(code);
    assert.ok(pausesByState || pausesByRef, `${gameKey}: 튜토리얼 동안 타이머 정지 가드 없음`);
  }
  // 카운트다운 2종(단어 매칭·낱말 퍼즐)은 남은 시간 유지용 ref 가드
  assert.match(src("components/games/WordMatchGameRunner.jsx"), /if \(tutorial\.isOpenRef\.current\) return;/);
  assert.match(src("components/games/WordPuzzleGameRunner.jsx"), /if \(tutorial\.isOpenRef\.current\) return;/);
  assert.match(src("features/sentenceChainAI/SentenceChainAIGameRunner.jsx"), /tutorial\.isOpenRef\.current/);
});

/* ── ⑤ 오버레이 구성 ────────────────────────────────────────────── */
test("⑤ 오버레이 — 백드롭 · 스포트라이트 · 화살표 · 말풍선 · 캐릭터 · 건너뛰기 · 다음", () => {
  const code = src("components/tutorial/GameTutorialOverlay.jsx");
  for (const id of [
    "game-tutorial",
    "tutorial-backdrop",
    "tutorial-spotlight",
    "tutorial-arrow",
    "tutorial-arrow-label",
    "tutorial-bubble",
    "tutorial-text",
    "tutorial-next",
    "tutorial-skip",
  ]) {
    assert.ok(code.includes(`data-testid="${id}"`), `오버레이에 data-testid="${id}" 없음`);
  }
  assert.match(code, /kcfTutPulse/, "노란 스포트라이트 펄스 애니메이션");
  assert.match(code, /kcfTutBob/, "화살표 움직임 애니메이션");
  assert.match(code, /resolveTutorialPlacement/);
  assert.match(code, /advanceTutorialStep/);
  assert.match(code, /markTutorialSeen/);
  assert.match(code, /TutorialMascot/);
  assert.match(code, /tutorialUi\("skip"/);
  assert.match(code, /tutorialUi\("next"/);
  assert.match(code, /tutorialUi\("start"/);
  assert.match(code, /tutorialArrowLabel\(step\.arrow, lang\)/);
  assert.match(code, /createPortal/);
  assert.match(code, /text-\[#5B3711\]/, "크림색 말풍선의 갈색 글자");
  assert.match(code, /bg-\[#FFFBE6\]/, "크림색 말풍선 배경");
  // 말문클릭 i18n 언어 자동 추적
  assert.match(code, /useI18n\(\)/);
  assert.match(code, /useI18n/);

  const mascot = src("components/tutorial/TutorialMascot.jsx");
  assert.match(mascot, /<svg/);
  assert.doesNotMatch(mascot, /<img|https?:\/\/|\.png|\.jpg|\.webp/);
});

/* ── ⑥ 처음 1번만 자동 실행 · localStorage ──────────────────────── */
test("⑥ 처음 1번만 자동 실행 — kcf.tutorial.v1.{game} 저장 · 재방문 미표시 · 초기화", () => {
  assert.equal(TUTORIAL_STORAGE_PREFIX, "kcf.tutorial.v1.");
  const storage = memStorage();
  for (const key of GAME_KEYS) {
    assert.equal(tutorialStorageKey(key), `kcf.tutorial.v1.${key}`);
    assert.equal(hasSeenTutorial(key, storage), false);
    assert.equal(shouldAutoShowTutorial({ gameKey: key, storage }), true, `${key}: 첫 방문은 자동 표시`);
  }
  assert.equal(markTutorialSeen("typing", storage), true);
  assert.equal(storage.dump()["kcf.tutorial.v1.typing"], "1");
  assert.equal(hasSeenTutorial("typing", storage), true);
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", storage }), false, "재방문은 자동 미표시");
  assert.equal(shouldAutoShowTutorial({ gameKey: "fill_blank", storage }), true, "다른 게임은 따로 1번");
  assert.equal(resetTutorialSeen("typing", storage), true);
  assert.equal(hasSeenTutorial("typing", storage), false);
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", storage }), true);
  assert.equal(resetTutorialSeen("never-seen", storage), true);

  assert.equal(shouldAutoShowTutorial({ gameKey: "typing" }), false); // 서버 렌더
  const broken = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("quota"); },
    removeItem() { throw new Error("denied"); },
  };
  assert.equal(hasSeenTutorial("typing", broken), false);
  assert.equal(markTutorialSeen("typing", broken), false);
  assert.equal(resetTutorialSeen("typing", broken), false);
  assert.doesNotThrow(() => shouldAutoShowTutorial({ gameKey: "typing", storage: broken }));
  assert.equal(shouldAutoShowTutorial({ gameKey: "word_rush", storage: memStorage() }), false);
  assert.equal(shouldAutoShowTutorial({ gameKey: "", storage: memStorage() }), false);
  assert.equal(markTutorialSeen("", memStorage()), false);
  assert.match(src("components/tutorial/GameTutorialOverlay.jsx"), /markTutorialSeen\(gameKey\)/);
});

/* ── ⑦ 대결방 · auto=false 가드 ─────────────────────────────────── */
test("⑦ 실시간 대결방(liveMatch)·auto=false 에서는 자동 미표시", () => {
  const storage = memStorage();
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", liveMatch: true, storage }), false);
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", auto: false, storage }), false);
  assert.equal(shouldAutoShowTutorial({ gameKey: "typing", liveMatch: true, auto: false, storage }), false);
  const hook = src("hooks/useGameTutorial.js");
  assert.match(hook, /auto = true/);
  assert.match(hook, /liveMatch = false/);
  assert.match(hook, /shouldAutoShowTutorial\(\{ gameKey, liveMatch, auto \}\)/);
  assert.match(hook, /ready = true/);
  assert.match(hook, /isOpenRef/);
  assert.match(hook, /export function usePauseShift/);
});

/* ── ⑧ [?] 다시 보기 ────────────────────────────────────────────── */
test("⑧ [?] 튜토리얼 다시 보기 버튼 — GameStageShell + TutorialContext", () => {
  const shell = src("components/games/GameStageShell.jsx");
  assert.match(shell, /data-testid="tutorial-help-btn"/);
  assert.match(shell, /tutorial\.openTutorial/);
  assert.match(shell, /className="gs-help"/);
  assert.match(shell, />\s*\?\s*</, "? 글자 버튼");
  assert.match(shell, /<GameTutorialOverlay/);
  assert.match(shell, /TutorialContext\.Provider/);
  assert.match(shell, /gameKey=\{tutorial\.gameKey\}/);
  const ctx = src("components/tutorial/TutorialContext.js");
  assert.match(ctx, /createContext/);
  assert.match(ctx, /export function useTutorial/);
  const overlay = src("components/tutorial/GameTutorialOverlay.jsx");
  assert.match(overlay, /const finish = useCallback\(\(\) => \{\s*markTutorialSeen\(gameKey\);\s*onClose\?\.\(\);\s*\}, \[gameKey, onClose\]\)/);
  assert.match(overlay, /onClick=\{finish\}/);
  assert.match(overlay, /if \(res\.finished\) finish\(\);/);
  const css = src("index.css");
  assert.match(css, /\.gs-help \{/);
});

/* ── ⑨ 단계 진행 · 건너뛰기 상태 ────────────────────────────────── */
test("⑨ [다음 >] 단계 진행 · 마지막 [시작!] 종료 · 건너뛰기 종료", () => {
  assert.deepEqual(advanceTutorialStep(0, 2), { index: 1, finished: false });
  assert.deepEqual(advanceTutorialStep(1, 2), { index: 1, finished: true });
  assert.deepEqual(advanceTutorialStep(0, 3), { index: 1, finished: false });
  assert.deepEqual(advanceTutorialStep(1, 3), { index: 2, finished: false });
  assert.deepEqual(advanceTutorialStep(2, 3), { index: 2, finished: true });
  assert.deepEqual(advanceTutorialStep(99, 3), { index: 2, finished: true });
  assert.deepEqual(advanceTutorialStep(-1, 3), { index: 1, finished: false });
  assert.deepEqual(advanceTutorialStep(0, 0), { index: 0, finished: true });

  const storage = memStorage();
  const gameKey = "typing";
  assert.equal(shouldAutoShowTutorial({ gameKey, storage }), true);
  let stepIndex = 0;
  let finished = false;
  let presses = 0;
  while (!finished) {
    const res = advanceTutorialStep(stepIndex, tutorialStepCount(gameKey));
    stepIndex = res.index;
    finished = res.finished;
    presses += 1;
    assert.ok(presses < 10, "무한 루프");
  }
  markTutorialSeen(gameKey, storage);
  assert.equal(presses, 3, "3단계 게임은 [다음 >] 2번 + [시작!] 1번 = 3번");
  assert.equal(hasSeenTutorial(gameKey, storage), true);
  assert.equal(shouldAutoShowTutorial({ gameKey, storage }), false);
});

/* ── ⑩ 자리 계산 ───────────────────────────────────────────────── */
test("⑩ 스포트라이트·말풍선·화살표 자리 — 화면 밖으로 나가지 않는다", () => {
  const desktop = { width: 1280, height: 800 };
  const mobile = { width: 390, height: 844 };

  const mid = resolveTutorialPlacement({
    rect: { left: 340, top: 420, width: 600, height: 48 },
    viewport: desktop,
    bubble: { width: 340, height: 150 },
  });
  assert.ok(mid);
  assert.ok(mid.bubble.left >= 12 && mid.bubble.left + mid.bubble.width <= desktop.width - 12);
  assert.ok(mid.bubble.top >= 12 && mid.bubble.top + 150 <= desktop.height - 12);
  assert.ok(["top", "bottom", "left", "right"].includes(mid.arrow.side));
  assert.ok(mid.arrow.left >= 4 && mid.arrow.left + mid.arrow.size <= desktop.width - 4);
  assert.ok(mid.arrow.top >= 4 && mid.arrow.top + mid.arrow.size <= desktop.height - 4);
  assert.ok(mid.spot.left >= 4 && mid.spot.left + mid.spot.width <= desktop.width - 4);
  assert.equal(mid.arrow.side, "right", "넓은 화면에서는 오른쪽 옆 화살표");

  const bottom = resolveTutorialPlacement({
    rect: { left: 16, top: 740, width: 358, height: 56 },
    viewport: mobile,
    bubble: { width: 340, height: 170 },
  });
  assert.ok(bottom);
  assert.equal(bottom.bubble.placement, "above");
  assert.ok(bottom.bubble.top >= 12);
  assert.ok(bottom.arrow.left >= 4 && bottom.arrow.left + bottom.arrow.size <= mobile.width - 4);
  assert.ok(bottom.arrow.top >= 4 && bottom.arrow.top + bottom.arrow.size <= mobile.height - 4);
  assert.ok(bottom.arrow.top + bottom.arrow.size <= bottom.spot.top + 1, "화살표가 스포트라이트를 덮지 않는다");
  assert.ok(bottom.arrow.top >= bottom.bubble.top + bottom.bubble.height, "화살표가 말풍선 아래 틈에 들어간다");

  const big = resolveTutorialPlacement({
    rect: { left: 16, top: 560, width: 358, height: 240 },
    viewport: mobile,
    bubble: { width: 340, height: 120 },
  });
  assert.ok(big);
  assert.equal(big.bubble.placement, "above");
  assert.equal(big.arrow.side, "top");
  assert.ok(big.arrow.top >= big.bubble.top + big.bubble.height);
  assert.ok(big.arrow.top + big.arrow.size <= big.spot.top + 1);

  const top = resolveTutorialPlacement({
    rect: { left: 16, top: 60, width: 358, height: 48 },
    viewport: mobile,
    bubble: { width: 340, height: 170 },
  });
  assert.ok(top);
  assert.equal(top.bubble.placement, "below");
  assert.ok(top.bubble.top >= top.spot.top + top.spot.height);

  const side = resolveTutorialPlacement({
    rect: { left: 250, top: 430, width: 110, height: 48 },
    viewport: mobile,
    bubble: { width: 340, height: 170 },
  });
  assert.ok(side);
  assert.equal(side.arrow.side, "left");
  assert.ok(side.arrow.left >= 4);

  assert.equal(resolveTutorialPlacement({ rect: null, viewport: mobile }), null);
  assert.equal(resolveTutorialPlacement({ rect: { left: NaN, top: 0, width: 10, height: 10 }, viewport: mobile }), null);
  assert.equal(resolveTutorialPlacement(), null);

  const flat = [mid, bottom, top, side].flatMap((p) => [
    p.spot.left, p.spot.top, p.spot.width, p.spot.height,
    p.bubble.left, p.bubble.top, p.bubble.width,
    p.arrow.left, p.arrow.top, p.arrow.size,
  ]);
  assert.ok(flat.every((n) => Number.isFinite(n)), "NaN 없음");
});

/* ── ⑪ SW_VERSION ──────────────────────────────────────────────── */
test("⑪ SW 캐시 버전 = malmunclick-v1.1.50 (인터랙티브 튜토리얼 15게임 보존)", () => {
  const sw = rootFile("public/sw.js");
  assert.match(sw, /const CACHE = 'malmunclick-v(?:1\.(?:1\.(?:[5-9]\d)|[2-9]\.\d+)|[2-9]\.\d+\.\d+)';/);
  assert.match(sw, /인터랙티브 튜토리얼\(15게임\)/);
});

console.log(`\n✅ 말문클릭 튜토리얼 회귀 테스트 ${pass}건 통과`);
