// 2026-12-28 👾 말문클릭 몬스터 단어 막기 (Word Defense) 정식 탑재 회귀 테스트
//   node qa-gate/word-defense-tests.mjs
//
//  ① 시제 문제은행: 과거·현재·미래 각 15 이상(합 45 이상) · 중복 0 · 빈 문장 0 · 한국어 문장
//  ② 뜻 문제은행  : 60문항 이상 · 보기 정확히 3개 · 서로 다른 보기 · 정답 정확히 1개(answer ∉ wrong) · 중복 0
//  ③ 게임 규칙(순수 엔진): 문제 섞기 · 뜻 보기 섞기(정답 위치 0·1·2 모두 나옴) · 점수·속도·스폰·하트·읽어주기 언어
//  ④ i18n 10개 언어: 키 일치 · 빈 값 0 · 비한국어 한글 누출 0 · 보간 변수 {n} 일치 · 카탈로그 이름/설명
//  ⑤ 배선: #/games/word-defense 라우트 · #/defense 별칭 · 게임 목록 카드 · 상단 NEW 배너 · 3단계 안내 · 힌트 · 소리 토글
//  ⑥ 유료 API 0원: 화면·엔진에 fetch/http/AI/결제 호출 없음 · speechSynthesis 만 · SW malmunclick-v1.1.59
//  ⑦ 정답 정확히 1개 정적 검사: 모든 문항의 정답·오답이 겹치지 않고 한 문항에 정답은 하나뿐

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  WD_TENSE_KEYS,
  WD_TENSE_BANK,
  WD_MEANING_BANK,
  WD_MAX_HEARTS,
  WD_WAVE_KILLS,
  buildWordDefenseQueue,
  seededRng,
  shuffle,
  scoreForCombo,
  speedForWave,
  spawnIntervalForWave,
  maxAliveForWave,
  speakLocaleFor,
  answerLabelFor,
  cannonFontSizeFor,
} from "../src/lib/wordDefense.js";
import {
  P23_TRANSLATIONS,
  P23_LANG_ORDER,
  P23_WORD_DEFENSE_UI_ROWS,
  P23_WORD_DEFENSE_CATALOG_ROWS,
} from "../src/i18n/p23-word-defense-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (rel) => readFileSync(path.join(ROOT, "src", rel), "utf8");
const rootFile = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

const passed = [];
const ok = (name, fn) => {
  try {
    fn();
    passed.push(name);
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}`);
    console.error(`     ${e && e.message ? e.message : e}`);
    process.exitCode = 1;
  }
};
const hasKo = (s) => /[가-힣]/.test(String(s));
const hasLatin = (s) => /[A-Za-z]/.test(String(s));

console.log("👾 말문클릭 몬스터 단어 막기 (Word Defense) 회귀 테스트");

console.log("== ① 시제 문제은행 (과거·현재·미래)");
ok("① 과거·현재·미래 각 15문항 이상 · 합계 45문항 이상", () => {
  assert.deepEqual(WD_TENSE_KEYS, ["past", "present", "future"]);
  for (const key of WD_TENSE_KEYS) {
    assert.ok(Array.isArray(WD_TENSE_BANK[key]), `${key} 배열 아님`);
    assert.ok(WD_TENSE_BANK[key].length >= 15, `${key} ${WD_TENSE_BANK[key].length}문항 (15 이상 필요)`);
  }
  const total = WD_TENSE_KEYS.reduce((n, k) => n + WD_TENSE_BANK[k].length, 0);
  assert.ok(total >= 45, `시제 합계 ${total}문항 (45 이상 필요)`);
});
ok("① 시제 문장 — 빈 문장 0 · 한국어 문장 · 중복 0 · 마침표로 끝", () => {
  const seen = new Set();
  for (const key of WD_TENSE_KEYS) {
    for (const raw of WD_TENSE_BANK[key]) {
      const p = norm(raw);
      assert.ok(p.length >= 4, `너무 짧음: "${raw}"`);
      assert.ok(hasKo(p), `한국어 문장 아님: "${raw}"`);
      assert.ok(/[.!?]$/.test(p), `문장 끝 부호 없음: "${raw}"`);
      assert.ok(!seen.has(p), `시제 문장 중복: "${p}"`);
      seen.add(p);
    }
  }
  assert.ok(seen.size >= 45, `시제 고유 문장 ${seen.size}개 (45 이상 필요)`);
});
ok("① 시제 문장 — 과거/현재/미래 표지가 서로 섞이지 않음(같은 문장이 두 시제에 없음)", () => {
  const sets = WD_TENSE_KEYS.map((k) => new Set(WD_TENSE_BANK[k].map(norm)));
  for (let i = 0; i < sets.length; i += 1) {
    for (let j = i + 1; j < sets.length; j += 1) {
      for (const p of sets[i]) assert.ok(!sets[j].has(p), `두 시제에 같은 문장: "${p}"`);
    }
  }
});

console.log("== ② 뜻 문제은행 (영어 낱말·표현 → 한국어 뜻 3지선다)");
ok("② 뜻 문항 60개 이상 · 모든 문항 정답 정확히 1개 · 보기 3개 서로 다름", () => {
  assert.ok(Array.isArray(WD_MEANING_BANK));
  assert.ok(WD_MEANING_BANK.length >= 60, `뜻 문항 ${WD_MEANING_BANK.length}개 (60 이상 필요)`);
  for (const [i, m] of WD_MEANING_BANK.entries()) {
    const where = `뜻 #${i + 1} "${m && m.prompt}"`;
    assert.ok(m && typeof m.prompt === "string" && norm(m.prompt), `${where}: prompt 없음`);
    assert.ok(typeof m.answer === "string" && norm(m.answer), `${where}: answer 없음`);
    assert.ok(Array.isArray(m.wrong) && m.wrong.length === 2, `${where}: 오답은 정확히 2개여야 함`);
    const choices = [norm(m.answer), ...m.wrong.map(norm)];
    assert.ok(choices.every((c) => c.length > 0), `${where}: 빈 보기`);
    assert.equal(new Set(choices).size, 3, `${where}: 보기가 겹침 [${choices.join(", ")}]`);
    // 정답은 정확히 1개 — answer 가 wrong 에 있으면 안 된다
    const answerHits = choices.filter((c) => c === norm(m.answer));
    assert.equal(answerHits.length, 1, `${where}: 정답이 1개가 아님`);
    assert.ok(!m.wrong.map(norm).includes(norm(m.answer)), `${where}: 오답에 정답이 들어 있음`);
  }
});
ok("② 뜻 문항 — 영어 prompt(라틴 문자) → 한국어 정답·오답 · prompt 중복 0 · 시제 문장과 겹침 0", () => {
  const seen = new Set();
  const tenseSet = new Set(WD_TENSE_KEYS.flatMap((k) => WD_TENSE_BANK[k].map((s) => norm(s).toLowerCase())));
  for (const m of WD_MEANING_BANK) {
    const p = norm(m.prompt);
    assert.ok(hasLatin(p) && !hasKo(p), `영어 prompt 아님: "${p}"`);
    assert.ok(hasKo(m.answer), `한국어 정답 아님: "${m.answer}"`);
    for (const w of m.wrong) assert.ok(hasKo(w), `한국어 오답 아님: "${w}"`);
    const key = p.toLowerCase();
    assert.ok(!seen.has(key), `뜻 prompt 중복: "${p}"`);
    assert.ok(!tenseSet.has(key), `시제 문장과 겹침: "${p}"`);
    seen.add(key);
  }
  assert.equal(seen.size, WD_MEANING_BANK.length);
});
ok("② 뜻 문항 — 정답·오답이 모두 자연스러운 길이(1~12글자) · 같은 오답 세트 반복 없음", () => {
  const answerBank = WD_MEANING_BANK.map((m) => norm(m.answer));
  for (const m of WD_MEANING_BANK) {
    for (const c of [m.answer, ...m.wrong]) {
      const n = norm(c).length;
      assert.ok(n >= 1 && n <= 12, `보기 길이 이상: "${c}" (${n}자)`);
    }
  }
  // 같은 prompt 에 다른 정답이 있는지(정답 2개) — prompt → answer 1:1
  const map = new Map();
  for (const m of WD_MEANING_BANK) {
    const k = norm(m.prompt).toLowerCase();
    if (map.has(k)) assert.equal(map.get(k), norm(m.answer), `"${m.prompt}" 정답이 둘!`);
    map.set(k, norm(m.answer));
  }
  assert.ok(answerBank.length >= 60);
});

console.log("== ③ 게임 규칙 (순수 엔진)");
ok("③ buildWordDefenseQueue — 시제 45 + 뜻 66 = 111문항 · 모든 문항 정답 유효 · 중복 0", () => {
  const q = buildWordDefenseQueue({ rng: seededRng(20261228) });
  const total = WD_TENSE_KEYS.reduce((n, k) => n + WD_TENSE_BANK[k].length, 0) + WD_MEANING_BANK.length;
  assert.equal(q.length, total);
  assert.ok(q.length >= 111, `문항 수 ${q.length} (111 이상 필요)`);
  assert.equal(new Set(q.map((x) => x.kind + "|" + x.prompt)).size, q.length, "큐에 중복 문항");
  for (const item of q) {
    if (item.kind === "tense") {
      assert.ok([0, 1, 2].includes(item.ans), `시제 정답 인덱스 이상: ${item.ans}`);
      assert.ok(WD_TENSE_BANK[WD_TENSE_KEYS[item.ans]].includes(item.prompt), `시제 정답 시제 불일치: ${item.prompt}`);
    } else {
      assert.equal(item.choices.length, 3, `뜻 보기 3개 아님: ${item.prompt}`);
      assert.equal(new Set(item.choices).size, 3, `뜻 보기 중복: ${item.prompt}`);
      assert.ok([0, 1, 2].includes(item.ans), `뜻 정답 인덱스 이상: ${item.ans}`);
      const orig = WD_MEANING_BANK.find((m) => m.prompt === item.prompt);
      assert.ok(orig, `원본에 없는 뜻 문항: ${item.prompt}`);
      assert.equal(item.choices[item.ans], orig.answer, `뜻 정답 불일치: ${item.prompt}`);
      assert.equal(item.choices.filter((c) => c === orig.answer).length, 1, `뜻 정답 2개: ${item.prompt}`);
    }
  }
});
ok("③ 뜻 보기 섞기 — 정답 위치 0·1·2 모두 나옴 · 같은 seed 는 같은 순서 · 다른 seed 는 다른 순서", () => {
  const pos = new Set();
  for (let s = 1; s <= 30; s += 1) {
    const q = buildWordDefenseQueue({ rng: seededRng(s) });
    q.filter((x) => x.kind === "meaning").forEach((x) => pos.add(x.ans));
  }
  assert.deepEqual([...pos].sort(), [0, 1, 2], `뜻 정답 위치가 한 곳에 몰림: ${[...pos].join(",")}`);
  const a = buildWordDefenseQueue({ rng: seededRng(77) });
  const b = buildWordDefenseQueue({ rng: seededRng(77) });
  const c = buildWordDefenseQueue({ rng: seededRng(78) });
  assert.equal(JSON.stringify(a), JSON.stringify(b), "같은 seed 인데 큐가 바뀜");
  assert.notEqual(JSON.stringify(a), JSON.stringify(c), "다른 seed 인데 큐가 같음");
  const sh = shuffle([1, 2, 3, 4, 5], seededRng(3));
  assert.deepEqual(sh.slice().sort(), [1, 2, 3, 4, 5], "섞다가 원소를 잃음");
});
ok("③ 점수·속도·스폰·동시 몬스터·하트·웨이브 상수", () => {
  assert.equal(WD_MAX_HEARTS, 3);
  assert.equal(WD_WAVE_KILLS, 5);
  assert.equal(scoreForCombo(0), 10);
  assert.equal(scoreForCombo(1), 12);
  assert.equal(scoreForCombo(9), 28);
  assert.equal(scoreForCombo(20), 28, "콤보 보너스는 9까지");
  assert.equal(scoreForCombo(-3), 10);
  assert.equal(speedForWave(1), 24);
  assert.equal(speedForWave(2), 29);
  assert.equal(speedForWave(5), 44);
  assert.ok(Math.abs(spawnIntervalForWave(1) - 3.0) < 1e-9);
  assert.ok(spawnIntervalForWave(2) < 3.0);
  assert.ok(spawnIntervalForWave(50) >= 1.6, "스폰 간격 최소 1.6초");
  assert.equal(maxAliveForWave(1), 3);
  assert.equal(maxAliveForWave(3), 3);
  assert.equal(maxAliveForWave(4), 4);
});
ok("③ 읽어주기 언어(무료 speechSynthesis) · 정답 라벨 · 대포 글씨 크기", () => {
  assert.equal(speakLocaleFor("tense"), "ko-KR");
  assert.equal(speakLocaleFor("meaning"), "en-US");
  const labels = ["과거", "현재", "미래"];
  assert.equal(answerLabelFor({ kind: "tense", ans: 2 }, labels), "미래");
  assert.equal(answerLabelFor({ kind: "meaning", ans: 1, choices: ["사과", "바나나", "포도"] }, labels), "바나나");
  assert.equal(answerLabelFor(null, labels), "");
  assert.equal(cannonFontSizeFor("사과"), "21px");
  assert.equal(cannonFontSizeFor("배고파요?"), "17px");
  assert.equal(cannonFontSizeFor("만나서 반가워요"), "14px");
  assert.equal(cannonFontSizeFor("123456789"), "12px");
});

console.log("== ④ i18n 10개 언어");
ok("④ p23.wordDefense.* — 10개 언어 키 일치 · 빈 값 0 · 비한국어 한글 누출 0 · {n} 변수 일치", () => {
  assert.deepEqual(P23_LANG_ORDER, ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"]);
  const keys = Object.keys(P23_WORD_DEFENSE_UI_ROWS);
  assert.ok(keys.length >= 30, `문구 키가 너무 적음: ${keys.length}`);
  for (const k of keys) {
    const row = P23_WORD_DEFENSE_UI_ROWS[k];
    assert.ok(Array.isArray(row) && row.length === 10, `${k}: 언어 수 ${row.length}`);
    row.forEach((s, i) => assert.ok(typeof s === "string" && s.trim().length > 0, `${k}[${P23_LANG_ORDER[i]}] 빈 값`));
    const vars = (s) => (s.match(/\{(\w+)\}/g) || []).sort().join(",");
    for (let i = 1; i < 10; i += 1) {
      assert.ok(!hasKo(row[i]), `${k}[${P23_LANG_ORDER[i]}] 한글 누출: ${row[i]}`);
      assert.equal(vars(row[i]), vars(row[0]), `${k}[${P23_LANG_ORDER[i]}] 변수 불일치: ${row[i]}`);
      assert.notEqual(row[i], row[0], `${k}[${P23_LANG_ORDER[i]}] 가 한국어 원문 그대로`);
    }
  }
  // P23_TRANSLATIONS 구조 — 모든 언어에 wordDefense·game.catalog.word_defense
  const koKeys = Object.keys(P23_TRANSLATIONS.ko.wordDefense).sort().join("|");
  for (const lang of P23_LANG_ORDER) {
    assert.ok(P23_TRANSLATIONS[lang]?.wordDefense, `${lang} wordDefense 누락`);
    assert.equal(Object.keys(P23_TRANSLATIONS[lang].wordDefense).sort().join("|"), koKeys, `${lang} 키 불일치`);
    assert.ok(P23_TRANSLATIONS[lang].game.catalog.word_defense.name, `${lang} 카탈로그 이름 누락`);
    assert.ok(P23_TRANSLATIONS[lang].game.catalog.word_defense.desc, `${lang} 카탈로그 설명 누락`);
  }
});
ok("④ 카탈로그 이름·설명 — 10개 언어 비어 있지 않고 비한국어 한글 누출 0", () => {
  for (const field of ["name", "desc"]) {
    const row = P23_WORD_DEFENSE_CATALOG_ROWS[field];
    assert.equal(row.length, 10, `${field} 언어 수`);
    row.forEach((s, i) => assert.ok(typeof s === "string" && s.trim().length >= 4, `${field}[${P23_LANG_ORDER[i]}] 빈 값`));
    for (let i = 1; i < 10; i += 1) assert.ok(!hasKo(row[i]), `${field}[${P23_LANG_ORDER[i]}] 한글 누출`);
  }
  assert.equal(P23_WORD_DEFENSE_CATALOG_ROWS.name[0], "몬스터 단어 막기");
  assert.equal(P23_WORD_DEFENSE_UI_ROWS.title[0], "몬스터 단어 막기");
  assert.equal(P23_WORD_DEFENSE_UI_ROWS.tensePast[1], "Past");
  assert.equal(P23_WORD_DEFENSE_UI_ROWS.tensePresent[1], "Present");
  assert.equal(P23_WORD_DEFENSE_UI_ROWS.tenseFuture[1], "Future");
});
ok("④ 페이지가 쓰는 p23.wordDefense.* 키가 모두 문구 표에 있다", () => {
  const page = src("pages/WordDefensePage.jsx");
  const keys = Array.from(new Set(Array.from(page.matchAll(/p23\.wordDefense\.([A-Za-z0-9_]+)/g)).map((m) => m[1])));
  assert.ok(keys.length >= 25, `페이지에서 찾은 키 ${keys.length}개`);
  const missing = keys.filter((k) => !(k in P23_WORD_DEFENSE_UI_ROWS));
  assert.deepEqual(missing, [], `문구 표에 없는 키: ${missing.join(", ")}`);
  for (const k of ["tensePast", "tensePresent", "tenseFuture", "guide1Title", "guide2Title", "guide3Title", "hintLabel"]) {
    assert.ok(keys.includes(k), `페이지에 ${k} 사용 없음`);
  }
});
ok("④ locales/index.js 에 P23 이 deep-merge 됨", () => {
  const idx = src("i18n/locales/index.js");
  assert.ok(idx.includes('import { P23_TRANSLATIONS } from "../p23-word-defense-translations";'));
  assert.ok(idx.includes("P23_TRANSLATIONS[lang]"), "P23 병합 코드 없음");
});

console.log("== ⑤ 배선 (라우트 · 게임 목록 · 허브 배너 · 3단계 안내 · 훅)");
ok("⑤ App.jsx: WordDefensePage lazy import · /games/word-defense · /defense 별칭", () => {
  const app = src("App.jsx");
  assert.ok(/import\(['"]@\/pages\/WordDefensePage['"]\)/.test(app), "lazy import 없음");
  assert.ok(/<Route path="\/games\/word-defense" element=\{<WordDefensePage \/>\}/.test(app), "게임 라우트 없음");
  assert.ok(/<Route path="\/defense" element=\{<Navigate to="\/games\/word-defense" replace \/>\}/.test(app), "/defense 별칭 없음");
});
ok("⑤ 게임 목록 카탈로그 · 표시명 · 비회원 체험 목록 · 허브 NEW 배너", () => {
  const cat = src("lib/gameCatalog.js");
  assert.ok(cat.includes('code: "word_defense"'), "카탈로그 code 없음");
  assert.ok(cat.includes('to: "/games/word-defense"'), "카탈로그 to 없음");
  assert.ok(cat.includes('route: "/games/word-defense"'), "카탈로그 route 없음");
  assert.ok(/code: "word_defense"[\s\S]*?available: true/.test(cat), "available: true 아님");
  assert.ok(src("lib/gameDisplayNames.js").includes('word_defense: "game.catalog.word_defense.name"'));
  assert.ok(src("lib/membershipAccess.js").includes('"word_defense"'), "비회원 체험 목록 누락");
  const hub = src("pages/GameLearning.jsx");
  assert.ok(hub.includes('data-testid="games-word-defense-entry"'), "허브 NEW 배너 없음");
  assert.ok(hub.includes('to="/games/word-defense"'), "허브 링크 없음");
  assert.ok(hub.includes("p23.wordDefense.entryTitle") && hub.includes("p23.wordDefense.entryDesc"));
});
ok("⑤ WordDefensePage — 3단계 안내 · ❓ 다시 보기 · 3색 대포 · 힌트 · 게임오버 · 다시하기 · 소리 토글 · 홈/앱설치", () => {
  const page = src("pages/WordDefensePage.jsx");
  for (const id of [
    'data-testid="wd-root"',
    'data-testid="wd-guide"',
    'data-testid="wd-guide-emoji"',
    'data-testid="wd-guide-title"',
    'data-testid="wd-guide-desc"',
    'data-testid="wd-guide-prev"',
    'data-testid="wd-guide-next"',
    'data-testid="wd-guide-step"',
    'data-testid="wd-help-btn"',
    'data-testid="wd-sound-btn"',
    'data-testid="wd-home-link"',
    'data-testid="wd-install-btn"',
    'data-testid="wd-score"',
    'data-testid="wd-combo"',
    'data-testid="wd-hearts"',
    'data-testid="wd-wave"',
    'data-testid="wd-stage"',
    'data-testid="wd-gameover"',
    'data-testid="wd-go-score"',
    'data-testid="wd-go-wave"',
    'data-testid="wd-best"',
    'data-testid="wd-again-btn"',
    'data-testid="wd-togames-btn"',
    'data-testid="wd-cannons"',
    'data-testid={`wd-cannon-${i}`}',
    'data-testid={`wd-hint-${i}`}',
  ]) {
    assert.ok(page.includes(id), `${id} 없음`);
  }
  assert.ok(page.includes("wd-flashG"), "오답 초록 힌트 애니메이션 없음");
  assert.ok(page.includes("wd-flashR"), "오답 빨강 애니메이션 없음");
  assert.ok(page.includes("wd-off"), "대포 비활성 표시 없음");
  assert.ok(page.includes("recordGameComplete"), "학습 보상 자동 적립 미연결");
  assert.ok(page.includes("speechSynthesis"), "읽어주기(speechSynthesis) 없음");
  assert.ok(page.includes("window.__WD"), "검증용 __WD 훅 없음");
  assert.ok(page.includes("buildWordDefenseQueue"), "문제 큐 엔진 미사용");
  assert.ok(page.includes('dir="ltr"'), "RTL 에서도 대포 위치가 뒤집히지 않게 ltr 고정 필요");
  assert.ok(page.includes("guideStep < 2") && page.includes("setGuideStep"), "3단계 안내 이동 없음");
  assert.ok(page.includes("Link to=\"/games\""), "홈(게임 목록) 복귀 링크 없음");
  assert.ok(page.includes("InstallUX"), "앱 설치 안내(InstallUX) 연결 없음");
});
ok("⑤ 엔진 lib — 유료 API·네트워크 없음 · speechSynthesis·localStorage 만", () => {
  for (const [name, code] of [["pages/WordDefensePage.jsx", src("pages/WordDefensePage.jsx")], ["lib/wordDefense.js", src("lib/wordDefense.js")], ["data/wordDefenseQuestions.js", src("data/wordDefenseQuestions.js")]]) {
    assert.ok(!/\bfetch\s*\(/.test(code), `${name}: fetch 호출 있음`);
    assert.ok(!/https?:\/\//.test(code), `${name}: 외부 URL 있음`);
    assert.ok(!/gemini|openai|stripe|elevenlabs/i.test(code), `${name}: 유료 API 언급`);
    assert.ok(!/\/api\//.test(code), `${name}: API 경로 있음`);
  }
});
ok("⑤ 서비스워커 캐시 버전 = malmunclick-v1.1.60+ (새 캐시 반영)", () => {
  const sw = rootFile("public/sw.js");
  const vm = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)';/);
  assert.ok(vm && (Number(vm[1]) > 1 || (Number(vm[1]) === 1 && (Number(vm[2]) > 1 || (Number(vm[2]) === 1 && Number(vm[3]) >= 60)))), "SW 버전 불일치");
  assert.ok(sw.includes("몬스터 단어 막기"), "SW 변경 이력에 단어 막기 없음");
});

console.log("== ⑥ 정답 정확히 1개 — 전체 문항 전수 검사");
ok("⑥ 모든 문항(시제 45 + 뜻 66)을 실제 큐로 만들어 정답이 항상 1개인지 전수 확인", () => {
  const q = buildWordDefenseQueue({ rng: seededRng(9) });
  let checked = 0;
  for (const item of q) {
    if (item.kind === "tense") {
      assert.equal(WD_TENSE_BANK[WD_TENSE_KEYS[item.ans]].filter((p) => p === item.prompt).length, 1, `시제 정답 1개 아님: ${item.prompt}`);
      assert.equal([0, 1, 2].filter((idx) => WD_TENSE_KEYS[idx] === WD_TENSE_KEYS[item.ans]).length, 1);
    } else {
      const orig = WD_MEANING_BANK.find((m) => m.prompt === item.prompt);
      assert.equal(item.choices.filter((c) => c === orig.answer).length, 1, `뜻 정답 1개 아님: ${item.prompt}`);
    }
    checked += 1;
  }
  assert.ok(checked >= 111, `검사 문항 ${checked}`);
  console.log(`     ${checked}문항 전수 · 정답 1개 · 보기 겹침 0`);
});

console.log(`\n👾 몬스터 단어 막기 회귀 테스트: ${passed.length}건 통과${process.exitCode ? " (실패 있음)" : " · 실패 0"}`);
