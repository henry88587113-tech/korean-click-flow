// 2026-12-28 🎡 말문클릭 한글 소리 룰렛 (가나다 휠) 정식 탑재 회귀 테스트
//   node qa-gate/hangul-roulette-tests.mjs
//
//  ① public/games/hangul-roulette.html — 기본 언어 ko · 금지 상표어 0 · 외부 URL 0 · 유료 API 0
//  ② 원어민 MP3 140개(base64 내장 · data:audio/mpeg) · 14자음 × 10모음 = 140음절 · 전부 다름
//  ③ 3모드(자유 돌리기 · 소리 퀴즈 · 따라하기) · 첫 시작 3단계 안내 카드 · ko/en i18n (EN 한글 누출 0)
//  ④ ⭐ 140칸 마스터 도장 — 도장판 14×10 · localStorage hangul_roulette_stamps_v1 · 부모 postMessage
//  ⑤ 🎤 따라하기 — SpeechRecognition ko-KR · BGM 마이크 음소거 · 마이크 미지원 '직접 체크' 대체 버튼
//  ⑥ 🎵 Web Audio BGM(₩0 · 0.36 / 덕킹 0.06 / 마이크 0) · 🎵 토글 · 첫 탭 가드
//  ⑦ 배선: /games/hangul-roulette 라우트 · 게임 목록 입문자 NEW 카드 · 전역 BGM 양보 · 플로팅 버튼 숨김
//  ⑧ 학습 보상 · 통합 이력(student_history · site:'malmun' · game:'hangul_roulette') · 2027 자동 학습 합산 배선
//  ⑨ 도장 라이브러리(hangulStamps.js) — 140음절 일치 · 최초 시각 유지 병합 · 화이트리스트 hangul_stamps · writer 병합
//  ⑩ i18n 10개 언어(p27.roulette.*) — 빈 값 0 · EN 한글 누출 0 · {n} 일치
//  ⑪ SW malmunclick-v1.1.66+

import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { P27_TRANSLATIONS, P27_LANG_ORDER, P27_ROULETTE_UI_ROWS } from "../src/i18n/p27-hangul-roulette-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (rel) => readFileSync(path.join(ROOT, "src", rel), "utf8");
const rootFile = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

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
const okAsync = async (name, fn) => {
  try {
    await fn();
    passed.push(name);
    console.log(`  ✓ ${name}`);
  } catch (e) {
    console.error(`  ✗ ${name}`);
    console.error(`     ${e && e.message ? e.message : e}`);
    process.exitCode = 1;
  }
};

const HTML_PATH = path.join(ROOT, "public/games/hangul-roulette.html");
const HTML = existsSync(HTML_PATH) ? readFileSync(HTML_PATH, "utf8") : "";
const PAGE = src("pages/HangulRoulettePage.jsx");
const LIB = src("lib/hangulStamps.js");
const FORBIDDEN = ["사천성", "산성비", "한컴", "VocaDrop", "Shisen", "ttori", "HangulWithTtori"];

function rawOf(html) {
  const m = html.match(/const RAW = (\[.*?\]);\nconst CONSONANTS/s);
  assert.ok(m, "RAW 데이터 없음");
  return JSON.parse(m[1]);
}

console.log("🎡 말문클릭 한글 소리 룰렛 (가나다 휠) 회귀 테스트");

console.log("== ① 게임 HTML (기본 언어 · 금지어 · 외부 요청 · 유료 API)");
ok("① public/games/hangul-roulette.html 존재 · 400KB 이상 · 제목 · 기본 언어 ko", () => {
  assert.ok(HTML.length > 400000, `HTML 너무 작음: ${HTML.length}`);
  assert.ok(statSync(HTML_PATH).size > 400000, "파일 크기 400KB 미만");
  assert.ok(/<title>[^<]*한글 소리 룰렛/.test(HTML), "제목 누락");
  assert.ok(HTML.includes('<html lang="ko">'), "기본 html lang=ko 아님");
  assert.ok(HTML.includes("const STAMP_KEY = \"hangul_roulette_stamps_v1\";"), "도장 키 상수 없음");
});
ok("① 금지 상표어 0건", () => {
  for (const bad of FORBIDDEN) assert.ok(!HTML.toLowerCase().includes(bad.toLowerCase()), `금지어 ${bad}`);
});
ok("① 외부 URL · fetch · XHR · 유료 API 호출 0건", () => {
  assert.ok(!/https?:\/\//i.test(HTML), "외부 URL 있음");
  assert.ok(!/\bfetch\s*\(/.test(HTML), "fetch 호출 있음");
  assert.ok(!/XMLHttpRequest|WebSocket|EventSource|sendBeacon/.test(HTML), "네트워크 객체 있음");
  assert.ok(!/generativelanguage|openai|gemini|stripe/i.test(HTML), "유료 API 문자열 있음");
});

console.log("== ② 원어민 MP3 140개 · 14자음 × 10모음");
ok("② RAW 140개 · 140음절 전부 다름 · data:audio/mpeg base64 내장", () => {
  const raw = rawOf(HTML);
  assert.equal(raw.length, 140, `RAW ${raw.length}`);
  const syls = raw.map((r) => r[0]);
  assert.equal(new Set(syls).size, 140, "음절 중복");
  let b64 = 0;
  for (const r of raw) {
    assert.equal(r.length, 5, `${r[0]} 행 길이`);
    assert.ok(r[4].startsWith("SUQz"), `${r[0]} MP3 헤더(ID3) 아님`);
    assert.ok(r[4].length > 1000, `${r[0]} base64 너무 짧음`);
    b64 += r[4].length;
  }
  assert.ok(b64 > 300000, `base64 총량 ${b64}`);
  assert.ok(HTML.includes('"data:audio/mpeg;base64," + b'), "data URI 조립 없음");
});
ok("② 자음 14개 · 모음 10개 · 14×10 = 140 조합 누락 0", () => {
  const raw = rawOf(HTML);
  const mc = HTML.match(/const CONSONANTS = (\[.*?\]);/);
  const mv = HTML.match(/const VOWELS = (\[.*?\]);/);
  assert.ok(mc && mv, "CONSONANTS/VOWELS 없음");
  const C = JSON.parse(mc[1]); const V = JSON.parse(mv[1]);
  assert.equal(C.length, 14); assert.equal(V.length, 10);
  const combos = new Set(raw.map((r) => r[1] + r[2]));
  for (const c of C) for (const v of V) assert.ok(combos.has(c + v), `조합 누락 ${c}${v}`);
  for (const r of raw) assert.ok(C.includes(r[1]) && V.includes(r[2]) && r[3] && /^[a-z]+$/.test(r[3]), `행 이상 ${r[0]}`);
});

console.log("== ③ 3모드 · 3단계 안내 카드 · ko/en");
ok("③ 모드 탭 3개 — 자유 돌리기 · 소리 퀴즈 · 따라하기", () => {
  for (const s of ['data-testid="mode-free"', 'data-testid="mode-quiz"', 'data-testid="mode-repeat"', 'data-mode="repeat"']) {
    assert.ok(HTML.includes(s), `모드 요소 누락: ${s}`);
  }
  assert.ok(HTML.includes('modeRepeat: "따라하기"') && HTML.includes('modeRepeat: "Repeat"'), "따라하기 라벨 누락");
});
ok("③ 첫 시작 3단계 안내 카드 + 시작! 버튼", () => {
  for (const s of ["모음 고르기", "자음 휠 돌리기", "듣고 따라 하기", 'id="startBtn"', 'id="guide"']) {
    assert.ok(HTML.includes(s), `안내 카드 요소 누락: ${s}`);
  }
});
ok("③ EN i18n — en 문구 블록에 한글 누출 0 (lang 버튼 라벨 제외)", () => {
  const m = HTML.match(/  en: \{([\s\S]*?)\n  \}\n\};/);
  assert.ok(m, "en 블록 없음");
  const body = m[1].split("\n").filter((l) => !/^\s*lang:\s*"/.test(l)).join("\n");
  const leaks = (body.match(/[가-힣]+/g) || []);
  // '한국어' 는 lang 버튼 라벨(.lang)에만 있음 — 그 외는 실패
  assert.deepEqual(leaks, [], `EN 한글 누출: ${leaks.join(", ")}`);
});

console.log("== ③-b 📚 왕초보 「오늘의 10일 한글 코스」 (2026-12-29)");
ok("③-b 상단 큰 「오늘의 코스」 버튼 · 10일 코스 데이터(모음 10개 = 10일 · ㄱ→ㅎ 14글자)", () => {
  assert.ok(HTML.includes('data-testid="course-btn"') && HTML.includes('id="courseBtnLabel"'), "코스 버튼 없음");
  assert.ok(HTML.includes("const COURSE_DAYS = VOWELS.map("), "COURSE_DAYS 없음");
  assert.ok(HTML.includes('courseName: function(d, range)') && HTML.includes("오늘의 코스 (Day "), "코스 버튼 라벨 없음");
  assert.ok(HTML.includes("recommendedDayIdx") && HTML.includes("function startCourse("), "코스 시작/오늘의 Day 자동 추천 없음");
});
ok("③-b 코스 화면 — ㄱ→ㅎ 스트립 · 🔊 듣기 → 🎤 따라하기(✅ 알겠어요) → 다음 › · 1탭 진행", () => {
  for (const s of ['data-testid="course-panel"', 'id="cStrip"', 'data-testid="course-main"', 'data-testid="course-replay"', 'data-testid="course-self"']) {
    assert.ok(HTML.includes(s), `코스 요소 누락: ${s}`);
  }
  for (const s of ['courseListen: "🔊 듣기"', 'courseSay: "🎤 따라하기"', 'courseOk: "✅ 알겠어요"', 'courseNext: "다음 ›"']) {
    assert.ok(HTML.includes(s), `코스 단계 라벨 누락: ${s}`);
  }
  assert.ok(HTML.includes("function courseMain()") && HTML.includes("function startCourseListen()") && HTML.includes("function courseBySelf()"), "코스 흐름 함수 누락");
  assert.ok(HTML.includes("function finishDay()") && HTML.includes('mode: "course"'), "코스 완료 처리 누락");
  assert.ok(HTML.includes('dayDoneTitle: function(d){ return "Day " + d + " 완료! 🎉"; }'), "Day N 완료 배너 문구 없음");
  assert.ok(HTML.includes('mode: "course"') && HTML.includes("HANGUL_ROULETTE_COMPLETE"), "코스 완료 postMessage 없음");
});
ok("③-b 수리 — 140칸 도장판 헤더 클래스 충돌 제거(.bghead) · 국기 이모지 제거(KO/EN 알약)", () => {
  assert.ok(!HTML.includes('bcell bhead'), "도장판 헤더가 .bhead 를 써서 카드 헤더와 충돌");
  assert.ok(HTML.includes('bcell bghead bv') && HTML.includes('bcell bghead bc'), "도장판 헤더 .bghead 로 변경 안 됨");
  assert.ok(!/🇺🇸|🇰🇷/.test(HTML), "국기 이모지 남음");
  assert.ok(HTML.includes('lang: "EN"') && HTML.includes('lang: "KO"'), "KO/EN 알약 라벨 없음");
});

console.log("== ④ ⭐ 140칸 마스터 도장");
ok("④ 도장 — 140칸 도장판(14자음 × 10모음) · 카운터 n/140 · localStorage", () => {
  assert.ok(HTML.includes('data-testid="stamp-board"') && HTML.includes('id="boardGrid"'), "도장판 없음");
  assert.ok(HTML.includes("CONSONANTS.forEach") && HTML.includes("VOWELS.forEach(function(v)") && HTML.includes('b.className = "bcell bsyl"'), "14×10 도장판 생성 없음");
  assert.ok(HTML.includes("boardCountEl.textContent = n + \"/140\""), "도장 카운터 표기 없음");
  assert.ok(HTML.includes("localStorage.getItem(STAMP_KEY)") && HTML.includes("localStorage.setItem(STAMP_KEY"), "localStorage 저장/읽기 없음");
  assert.ok(HTML.includes("function addStamp") && HTML.includes("function mergeStamps"), "도장 적립/병합 없음");
});
ok("④ 부모 postMessage — READY · STAMP · STAMPS · COMPLETE · MIC", () => {
  for (const t of ["HANGUL_ROULETTE_READY", "HANGUL_ROULETTE_STAMP", "HANGUL_ROULETTE_STAMPS", "HANGUL_ROULETTE_COMPLETE", "HANGUL_ROULETTE_MIC"]) {
    assert.ok(HTML.includes(t), `메시지 타입 누락: ${t}`);
  }
  assert.ok(HTML.includes('d.type === "HANGUL_ROULETTE_STAMPS" && d.stamps'), "부모→자식 도장 병합 메시지 없음");
});

console.log("== ⑤ 🎤 따라하기 (SpeechRecognition ko-KR · 대체 버튼)");
ok("⑤ SpeechRecognition/webkitSpeechRecognition · ko-KR · maxAlternatives · 결과 매칭", () => {
  assert.ok(HTML.includes("window.SpeechRecognition || window.webkitSpeechRecognition"), "SpeechRecognition 감지 없음");
  assert.ok(HTML.includes('rec.lang = "ko-KR"'), "ko-KR 지정 없음");
  assert.ok(HTML.includes("rec.maxAlternatives = 5"), "maxAlternatives 없음");
  assert.ok(HTML.includes("function matchesSyllable") && HTML.includes("function jamoOf"), "음절 매칭 없음");
});
ok("⑤ 마이크 미지원/거부 — 친절 안내 + '따라 말했어요 (직접 체크)' 대체 버튼", () => {
  assert.ok(HTML.includes('data-testid="mic-btn"') && HTML.includes('data-testid="self-check-btn"'), "마이크/대체 버튼 없음");
  assert.ok(HTML.includes("micUnsupported:") && HTML.includes("micDenied:") && HTML.includes("selfCheck:"), "안내/대체 문구 키 없음");
  assert.ok(HTML.includes("not-allowed") && HTML.includes("service-not-allowed") && HTML.includes("audio-capture"), "권한 거부 오류 처리 없음");
  assert.ok(HTML.includes("function selfAnswer()"), "직접 체크 처리 없음");
});
ok("⑤ 마이크 활성 중 BGM 음소거(mic) + 부모 MIC 메시지", () => {
  assert.ok(HTML.includes('function setMicActive(on)') && HTML.includes('bgmDuck("mic", !!on)'), "마이크 음소거 없음");
  assert.ok(HTML.includes('postParent("HANGUL_ROULETTE_MIC", { on: !!on })'), "MIC 메시지 없음");
});

console.log("== ⑥ 🎵 Web Audio BGM (0.36 / 0.06 / 0 · 토글 · 첫 탭 가드)");
ok("⑥ BGM 볼륨 3배 · MP3 덕킹 0.06 · 마이크 0 · 덕킹 후크", () => {
  assert.ok(HTML.includes("var BGM_VOL = { normal: 0.36, duck: 0.06, mic: 0 };"), "BGM_VOL 값 다름");
  assert.ok(HTML.includes("bgmSpeech(true)") && HTML.includes("bgmSpeech(false)"), "MP3/TTS 덕킹 없음");
  assert.ok(HTML.includes('addEventListener("playing"') && HTML.includes('"ended", "pause", "error"'), "audio 이벤트 덕킹 없음");
});
ok("⑥ 🎵 토글 버튼 · localStorage 기억 · 첫 제스처 가드 · Web Audio 합성(외부 음원 0)", () => {
  assert.ok(HTML.includes('id="bgmBtn"') && HTML.includes('data-testid="bgm-btn"'), "BGM 토글 버튼 없음");
  assert.ok(HTML.includes("const BGM_KEY = \"hangulRoulette_bgm\";"), "BGM 저장 키 없음");
  assert.ok(HTML.includes("function bgmGesture") && HTML.includes('["pointerdown", "touchstart", "touchend", "click", "keydown"]'), "첫 탭 가드 없음");
  assert.ok(HTML.includes("createOscillator") && !/\.mp3"/.test(HTML), "BGM 합성/외부 음원 확인");
});

console.log("== ⑦ 배선 (라우트 · 게임 목록 카드 · BGM 양보 · 플로팅 숨김)");
ok("⑦ App.jsx — lazy HangulRoulettePage · /games/hangul-roulette 라우트", () => {
  const app = src("App.jsx");
  assert.ok(app.includes("const HangulRoulettePage = lazy(() => import('@/pages/HangulRoulettePage'));"), "lazy import 없음");
  assert.ok(app.includes('<Route path="/games/hangul-roulette" element={<HangulRoulettePage />} />'), "라우트 없음");
});
ok("⑦ 게임 목록(GameLearning.jsx) 입문자 추천 NEW 카드 · p27 키", () => {
  const gl = src("pages/GameLearning.jsx");
  assert.ok(gl.includes('data-testid="games-hangul-roulette-entry"'), "입구 카드 없음");
  assert.ok(gl.includes('to="/games/hangul-roulette"'), "카드 링크 없음");
  assert.ok(gl.includes('t("p27.roulette.entryTitle")') && gl.includes('t("p27.roulette.entryBadge")') && gl.includes('t("p27.roulette.entryDesc")'), "카드 문구 키 없음");
});
await okAsync("⑦ bgmRoute — /games/hangul-roulette 전역 BGM 양보 · fabVisibility — 플로팅 버튼 숨김", async () => {
  const bgm = await import("../src/lib/bgmRoute.js");
  assert.equal(bgm.shouldYieldBgm("/games/hangul-roulette"), true, "BGM 양보 안 함");
  assert.equal(bgm.shouldYieldBgm("/games"), false, "허브는 양보하면 안 됨");
  const fab = await import("../src/lib/fabVisibility.js");
  assert.equal(fab.shouldHideFabs("/games/hangul-roulette"), true, "플로팅 버튼 숨김 안 함");
});

console.log("== ⑧ 학습 보상 · 통합 이력 · 2027 자동 학습 합산");
ok("⑧ 래퍼 페이지 — saveResult(gameType hangul_roulette) · recordUnifiedSession(site malmun) · 비로그인 무료", () => {
  assert.ok(PAGE.includes("buildHangulRouletteGameData("), "게임 결과 변환(score 모듈) 배선 없음");
  assert.ok(src("lib/hangulRouletteScore.js").includes('HANGUL_ROULETTE_GAME_TYPE = "hangul_roulette"'), "gameType 없음");
  assert.ok(PAGE.includes("useGameResultSave") && PAGE.includes("saveResult(gd)"), "saveResult 배선 없음");
  assert.ok(PAGE.includes("recordUnifiedSession(") && PAGE.includes('site: "malmun"') && PAGE.includes('game: "hangul_roulette"'), "통합 이력 배선 없음");
  assert.ok(PAGE.includes("HANGUL_ROULETTE_COMPLETE") && PAGE.includes("HANGUL_ROULETTE_STAMP"), "메시지 처리 없음");
  assert.ok(PAGE.includes("loadCloudStamps") && PAGE.includes("saveCloudStamps") && PAGE.includes("mergeStamps"), "도장 클라우드 동기화 배선 없음");
  assert.ok(PAGE.includes('<iframe') && PAGE.includes("games/hangul-roulette.html") && PAGE.includes("allow=\"autoplay; microphone; fullscreen\""), "iframe 배선 없음");
});
ok("⑧ unifiedHistory GAME_LABELS — hangul_roulette '한글 소리 룰렛'", () => {
  const uh = src("lib/unifiedHistory.js");
  assert.ok(/hangul_roulette:\s*'한글 소리 룰렛'/.test(uh), "게임 라벨 없음");
});

console.log("== ⑧-b 게임 결과 변환 (accuracy·answerRecords 정합성 — 9/10=90% 버그 회귀 방지)");
const SC = await import("../src/lib/hangulRouletteScore.js");
ok("⑧-b 퀴즈 9/10(오답 1) → answerRecords 10 · isCorrect 9/1 · accuracy 90", () => {
  const gd = SC.buildHangulRouletteGameData({ mode: "quiz", total: 10, correct: 9, accuracy: 90, score: 90, durationSec: 42, wrongItems: [{ item: "거 (geo)", answer: "ㄱ", given: "ㄴ" }] }, { now: 1798469067394, rand: () => 0.1 });
  assert.equal(gd.gameType, "hangul_roulette");
  assert.equal(gd.difficulty, "quiz");
  assert.equal(gd.totalQuestions, 10);
  assert.equal(gd.correctCount, 9);
  assert.equal(gd.wrongCount, 1);
  assert.equal(gd.accuracy, 90);
  assert.equal(gd.score, 90);
  assert.equal(gd.durationSec, 42);
  assert.equal(gd.answerRecords.length, 10);
  const okN = gd.answerRecords.filter((r) => r.isCorrect).length;
  assert.equal(okN, 9, `answerRecords 정답 수 ${okN}`);
  assert.equal(gd.answerRecords.filter((r) => !r.isCorrect).length, 1);
  // useGameResultSave 가 다시 계산하는 정확도와 일치해야 한다
  assert.equal(Math.round((okN / gd.totalQuestions) * 100), 90);
});
ok("⑧-b 따라하기 10/10 → 100% · difficulty repeat · answerRecords 10", () => {
  const gd = SC.buildHangulRouletteGameData({ mode: "repeat", total: 10, correct: 10, accuracy: 100, score: 100, durationSec: 65, wrongItems: [] }, { now: 1000, rand: () => 0.2 });
  assert.equal(gd.difficulty, "repeat");
  assert.equal(gd.accuracy, 100);
  assert.equal(gd.answerRecords.length, 10);
  assert.ok(gd.answerRecords.every((r) => r.isCorrect === true));
  assert.ok(gd.answerRecords.every((r) => r.questionType === "hangul_say"));
});
ok("⑧-b 📚 오늘의 코스 Day 1 완주(14/14) → difficulty course · 100% · answerRecords 14 hangul_course", () => {
  const gd = SC.buildHangulRouletteGameData({ mode: "course", day: 1, total: 14, correct: 14, accuracy: 100, score: 140, durationSec: 100, wrongItems: [] }, { now: 7000, rand: () => 0.3 });
  assert.equal(gd.gameType, "hangul_roulette");
  assert.equal(gd.difficulty, "course");
  assert.equal(gd.totalQuestions, 14);
  assert.equal(gd.correctCount, 14);
  assert.equal(gd.wrongCount, 0);
  assert.equal(gd.accuracy, 100);
  assert.equal(gd.score, 140);
  assert.equal(gd.answerRecords.length, 14);
  assert.ok(gd.answerRecords.every((r) => r.isCorrect === true && r.questionType === "hangul_course" && /Day 1/.test(r.prompt)));
});
ok("⑧-b 7/10(오답 3) → 70% · 오답 3행", () => {
  const ws = [{ item: "가 (ga)", answer: "ㄱ", given: "ㄴ" }, { item: "너 (neo)", answer: "ㄴ", given: "ㄷ" }, { item: "무 (mu)", answer: "ㅁ", given: "ㅂ" }];
  const gd = SC.buildHangulRouletteGameData({ mode: "quiz", total: 10, correct: 7, durationSec: 30, wrongItems: ws }, { now: 5000 });
  assert.equal(gd.accuracy, 70);
  assert.equal(gd.answerRecords.length, 10);
  assert.equal(gd.answerRecords.filter((r) => !r.isCorrect).length, 3);
  assert.equal(gd.answerRecords.filter((r) => r.isCorrect).length, 7);
  assert.equal(gd.score, 70);
});
ok("⑧-b 오답 수와 wrongItems 수가 달라도 정확도 일치 (부족분 자리표시로 채움)", () => {
  const gd = SC.buildHangulRouletteGameData({ mode: "quiz", total: 10, correct: 8, durationSec: 20, wrongItems: [] }, { now: 9000 });
  const okN = gd.answerRecords.filter((r) => r.isCorrect).length;
  assert.equal(gd.answerRecords.length, 10);
  assert.equal(okN, 8);
  assert.equal(gd.accuracy, 80);
});
ok("⑧-b 잘못된/빈 payload 도 크래시 없이 기본값", () => {
  const gd = SC.buildHangulRouletteGameData(null);
  assert.equal(gd.totalQuestions, 10);
  assert.equal(gd.answerRecords.length, 10);
  assert.equal(gd.gameType, "hangul_roulette");
});

console.log("== ⑨ 도장 라이브러리 (hangulStamps.js) · 화이트리스트 · writer");
const HS = await import("../src/lib/hangulStamps.js");
ok("⑨ 140음절이 게임 RAW 순서와 완전히 같다", () => {
  const raw = rawOf(HTML).map((r) => r[0]);
  assert.deepEqual(HS.HANGUL_SYLLABLES, raw, "140음절 순서/내용 불일치");
  assert.equal(HS.HANGUL_SYLLABLES.length, 140);
  assert.equal(HS.HANGUL_STAMPS_KEY, "hangul_roulette_stamps_v1");
});
ok("⑨ mergeStamps — 합집합 + 같은 음절은 '더 이른 시각' 유지 · sanitizeStamps — 140음절 외 제거", () => {
  const m = HS.mergeStamps({ "가": "2026-12-28T10:00:00Z" }, { "가": "2026-12-28T09:00:00Z", "히": "2026-12-28T11:00:00Z", "zz": "x" });
  assert.deepEqual(Object.keys(m).sort(), ["가", "히"].sort());
  assert.equal(m["가"], "2026-12-28T09:00:00Z");
  assert.equal(m["히"], "2026-12-28T11:00:00Z");
  assert.deepEqual(HS.sanitizeStamps(null), {});
  assert.equal(HS.stampCount(m), 2);
});
ok("⑨ kc2027Research 화이트리스트에 hangul_stamps · saveCloudStamps 는 patchStudentDoc 사용", async () => {
  const RS = await import("../src/lib/kc2027Research.js");
  assert.ok(RS.KC2027_PATCH_FIELDS.includes("hangul_stamps"), "화이트리스트 누락");
  assert.ok(LIB.includes('HANGUL_STAMPS_FIELD = "hangul_stamps"') && LIB.includes("patchStudentDoc(") && LIB.includes("readStudentHistoryDoc("), "REST 배선 없음");
  const r = await HS.saveCloudStamps("e_" + "0".repeat(32), { "가": "2026-12-28T00:00:00Z" });
  assert.ok(r && r.ok === false, "Node(브라우저 밖)에서 throw 없이 실패 반환해야 함");
});
ok("⑨ writer(malmun-3d-town/kc2027-writer.html) — hangul_stamps 허용·병합 (로컬 저장소가 있을 때만)", () => {
  const wp = path.join(ROOT, "../malmun-3d-town/kc2027-writer.html");
  if (!existsSync(wp)) return;
  const w = readFileSync(wp, "utf8");
  assert.ok(w.includes("'hangul_stamps'"), "writer ALLOWED 에 hangul_stamps 없음");
  assert.ok(w.includes("cur.hangul_stamps"), "writer hangul_stamps 병합 없음");
});

console.log("== ⑩ i18n 10개 언어 (p27.roulette.*)");
ok("⑩ 10개 언어 모두 빈 값 0 · 키 수 동일 · EN 한글 누출 0", () => {
  const keys = Object.keys(P27_ROULETTE_UI_ROWS);
  assert.ok(keys.length >= 11, `키 수 ${keys.length}`);
  for (const k of keys) assert.equal(P27_ROULETTE_UI_ROWS[k].length, 10, `${k} 언어 수`);
  for (const lang of P27_LANG_ORDER) {
    for (const k of keys) {
      const v = P27_TRANSLATIONS[lang].roulette[k];
      assert.ok(typeof v === "string" && v.trim().length > 0, `${lang}.${k} 빈 값`);
    }
  }
  const hangul = /[가-힣]/;
  const enLeaks = keys.filter((k) => hangul.test(P27_TRANSLATIONS.en.roulette[k]));
  assert.deepEqual(enLeaks, [], `EN 한글 누출: ${enLeaks.join(",")}`);
});
ok("⑩ {n} 자리표시자 — ko/en 필수 키에 있음 · 번역 파일이 locales/index.js 에 병합", () => {
  for (const k of ["rewardToast", "stampChip"]) {
    assert.ok(P27_ROULETTE_UI_ROWS[k][0].includes("{n}") && P27_ROULETTE_UI_ROWS[k][1].includes("{n}"), `${k} {n} 없음`);
    for (let i = 0; i < 10; i += 1) assert.ok(P27_ROULETTE_UI_ROWS[k][i].includes("{n}"), `${k}[${i}] {n} 없음`);
  }
  const idx = src("i18n/locales/index.js");
  assert.ok(idx.includes("P27_TRANSLATIONS") && idx.includes("p27"), "locales 병합 없음");
});

console.log("== ⑪ 서비스워커");
ok("⑪ SW malmunclick-v1.1.66+ · v1.1.66 주석", () => {
  const sw = rootFile("public/sw.js");
  const m = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  assert.ok(m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 66)))), `SW 버전 ${m && m[0]}`);
  assert.ok(sw.includes("한글 소리 룰렛"), "SW 변경 주석 없음");
});

console.log(`🎡 회귀 테스트: ${passed.length} PASS${process.exitCode ? " · FAIL 있음" : ""}`);
