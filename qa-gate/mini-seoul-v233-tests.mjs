// 2027-01-03 📱 미니 서울 v2.3.3 회귀 테스트 — 아이폰(iOS Safari·WKWebView·WhatsApp 인앱) 듣기(TTS) 묵음 수리
//   node qa-gate/mini-seoul-v233-tests.mjs
//
//  제보(2027-01-02 23:58 KST · iPhone iOS 18.7 Safari): "The 듣기 is tapped in the 미니 서울 게임 it doesn’t play the sound."
//  원인: v2.2.0 듣기(TTS) 수리가 안드로이드 크롬 묵음(cancel 직후 같은 틱 speak)을 막으려고 speak() 를 70ms 뒤로 미뤘고,
//        음성 목록이 비면 voiceschanged 를 최대 400ms 더 기다렸다. iOS WebKit 은 사용자 탭(제스처) 안 같은 틱에 speak() 를
//        불러야 소리를 내므로 제스처가 끊긴 호출을 에러 없이 조용히 버린다 → iPhone 은 늘 묵음(회귀).
//
//  ① isIosSpeechBrowser — iPhone·iPad·iPod · iPadOS 데스크톱 UA(터치) = true · Android·PC·Mac(터치 0) = false
//  ② iOS 듣기 — 지연 0 · 같은 틱 speak() · voices 가 비어도 voiceschanged 대기 0 · ko-KR 음성 선택 · 0.7배속 · 재생 중일 때만 cancel
//  ③ iOS 방어 — 첫 발화가 버려지면 450ms 뒤 1회 재시도 · canceled/interrupted 오류는 안내 안 띄움 · 음성 0개+실패는 안내
//  ④ Android·PC 회귀 없음 — cancel 즉시 · 70ms 뒤 speak · voiceschanged 1회 대기(최대 400ms) 그대로
//  ⑤ 배선 — TownRoleplay·TownExploreOverlay·TownShopPanel·TownPage 듣기 버튼 4곳이 클릭 핸들러에서 speakKorean 직접 호출(await/지연 없음)
//  ⑥ SW malmunclick-v2.3.3 · 이전 버전 주석 보존 · ₩0(서버 호출·유료 API 0)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as T from "../src/lib/town.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1";
const UA_IPAD = "Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1";
const UA_ANDROID = "Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_WIN = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const UA_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15";

/* ① isIosSpeechBrowser */
{
  ok("① 함수 존재", typeof T.isIosSpeechBrowser === "function");
  ok("① iPhone UA → iOS", T.isIosSpeechBrowser({ navigator: { userAgent: UA_IPHONE, maxTouchPoints: 5 } }) === true);
  ok("① iPad UA → iOS", T.isIosSpeechBrowser({ navigator: { userAgent: UA_IPAD, maxTouchPoints: 5 } }) === true);
  ok("① iPadOS 데스크톱 UA + 터치 → iOS", T.isIosSpeechBrowser({ navigator: { userAgent: UA_MAC, maxTouchPoints: 5 } }) === true);
  ok("① Mac Safari(터치 0) → iOS 아님", T.isIosSpeechBrowser({ navigator: { userAgent: UA_MAC, maxTouchPoints: 0 } }) === false);
  ok("① Android Chrome → iOS 아님", T.isIosSpeechBrowser({ navigator: { userAgent: UA_ANDROID, maxTouchPoints: 5 } }) === false);
  ok("① Windows Chrome → iOS 아님", T.isIosSpeechBrowser({ navigator: { userAgent: UA_WIN, maxTouchPoints: 0 } }) === false);
  ok("① navigator 없음·null → false(크래시 0)", T.isIosSpeechBrowser({}) === false && T.isIosSpeechBrowser(null) === false && T.isIosSpeechBrowser({ navigator: {} }) === false);
}

// 가짜 브라우저 — UA·voices·speaking·onstart 자동 여부를 고를 수 있다
const makeEnv = ({ ua = UA_IPHONE, voices = [{ lang: "ko-KR", name: "Google 한국의", localService: false }], paused = false, speaking = false, autoStart = true, withVoicesChanged = false } = {}) => {
  const log = [];
  const synth = {
    paused,
    speaking,
    pending: false,
    cancel() { log.push("cancel"); },
    resume() { log.push("resume"); synth.paused = false; },
    getVoices() { return voices; },
    speak(u) {
      log.push(["speak", u.text, u.lang, u.rate, u.voice ? u.voice.name : null]);
      if (autoStart && typeof u.onstart === "function") u.onstart({});
    },
    addEventListener(ev, fn) { log.push(["addEventListener", ev]); if (withVoicesChanged) synth._vc = fn; },
    removeEventListener(ev, fn) { log.push(["removeEventListener", ev]); },
  };
  class Utt {
    constructor(text) { this.text = text; this.lang = ""; this.rate = 1; this.voice = null; this.onstart = null; this.onerror = null; }
  }
  const nav = ua == null ? undefined : { userAgent: ua, maxTouchPoints: /iP(hone|ad|od)/.test(ua) ? 5 : 0 };
  const win = { speechSynthesis: synth, SpeechSynthesisUtterance: Utt, navigator: nav, dispatchEvent() {}, CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o && o.detail; } } };
  const spoken = () => log.filter((x) => Array.isArray(x) && x[0] === "speak");
  return { synth, log, win, Utt, spoken };
};

/* ②③④ speakKorean — iOS / Android·PC */
const prevWindow = globalThis.window;
try {
  // ② iOS: 이전에 말하고 있지 않으면 cancel 없이 · 같은 틱에 speak · voiceschanged 대기 0
  {
    const env = makeEnv();
    globalThis.window = env.win;
    const r = T.speakKorean("어서 오세요!", 1);
    const sp = env.spoken();
    ok("② iPhone — speakKorean 호출한 같은 틱에서 바로 speak(지연 0)", r === true && sp.length === 1 && sp[0][1] === "어서 오세요!" && sp[0][2] === "ko-KR" && sp[0][4] === "Google 한국의", JSON.stringify(env.log));
    ok("② iPhone — 쉬고 있을 때는 cancel 하지 않는다(WebKit 191745 회피)", !env.log.includes("cancel"), JSON.stringify(env.log));
    ok("② iPhone — __townLastUtterance 참조 유지(GC 방지)", globalThis.window.__townLastUtterance && globalThis.window.__townLastUtterance.text === "어서 오세요!");
    ok("② iPhone — voiceschanged 리스너를 걸지 않는다", !env.log.some((x) => Array.isArray(x) && x[0] === "addEventListener"));
    // 0.7배속
    env.log.length = 0;
    T.speakKorean("천천히 말해요", 0.7);
    const sp2 = env.spoken();
    ok("② iPhone — 0.7배속 → u.rate 0.7 · 같은 틱 speak", sp2.length === 1 && Math.abs(sp2[0][3] - 0.7) < 1e-6, JSON.stringify(sp2));
  }
  // ② iOS: 말하고 있으면 cancel → 같은 틱 speak · paused 면 resume
  {
    const env = makeEnv({ paused: true, speaking: true });
    globalThis.window = env.win;
    T.speakKorean("다음 문장", 1);
    const sp = env.spoken();
    const ci = env.log.indexOf("cancel");
    const si = env.log.findIndex((x) => Array.isArray(x) && x[0] === "speak");
    ok("② iPhone — 말하고 있을 때는 cancel → 같은 틱 speak · paused resume", ci >= 0 && si > ci && sp.length === 1 && env.log.includes("resume"), JSON.stringify(env.log));
  }
  // ② iOS: 첫 탭에서 getVoices() 가 비어 있어도 기다리지 않고 그 자리에서 speak (u.lang='ko-KR')
  {
    const env = makeEnv({ voices: [], withVoicesChanged: true });
    globalThis.window = env.win;
    const r = T.speakKorean("첫 탭이에요", 1);
    const sp = env.spoken();
    ok("② iPhone — 음성 목록이 비어도 voiceschanged 대기 없이 같은 틱 speak(lang ko-KR)", r === true && sp.length === 1 && sp[0][1] === "첫 탭이에요" && sp[0][2] === "ko-KR" && sp[0][4] === null, JSON.stringify(env.log));
    ok("② iPhone — 음성 목록이 비어도 addEventListener('voiceschanged') 0", !env.log.some((x) => Array.isArray(x) && x[0] === "addEventListener"));
  }
  // ③ iOS: 첫 발화가 조용히 버려지면(onstart 없음) 450ms 뒤 한 번만 다시 말한다
  {
    const env = makeEnv({ autoStart: false });
    globalThis.window = env.win;
    T.speakKorean("다시 말해 봐요", 1);
    ok("③ iPhone — 첫 speak 는 같은 틱 1회", env.spoken().length === 1);
    await sleep(250);
    ok("③ iPhone — 250ms 까지는 재시도 안 함", env.spoken().length === 1, JSON.stringify(env.spoken().length));
    await sleep(320);
    ok("③ iPhone — 450ms 뒤 onstart 가 없으면 1회 재시도", env.spoken().length === 2, JSON.stringify(env.spoken().length));
    await sleep(500);
    ok("③ iPhone — 재시도는 1회만(무한 반복 0)", env.spoken().length === 2, JSON.stringify(env.spoken().length));
  }
  // ③ iOS: onstart 가 오면 재시도 없음
  {
    const env = makeEnv({ autoStart: true });
    globalThis.window = env.win;
    T.speakKorean("바로 들려요", 1);
    await sleep(520);
    ok("③ iPhone — onstart 가 오면 450ms 재시도 없음(정확히 1회)", env.spoken().length === 1, JSON.stringify(env.spoken().length));
  }
  // ③ iOS: canceled/interrupted 오류는 안내 토스트를 띄우지 않는다 · 실제 실패는 안내
  {
    const env = makeEnv({ voices: [], autoStart: false });
    globalThis.window = env.win;
    const notices = [];
    T.speakKorean("취소 신호", 1, { onNotice: (m) => notices.push(m) });
    const u = globalThis.window.__townLastUtterance;
    u.onerror({ error: "canceled" });
    u.onerror({ error: "interrupted" });
    ok("③ iPhone — canceled/interrupted 오류는 안내 토스트 0", notices.length === 0, JSON.stringify(notices));
    u.onerror({ error: "synthesis-failed" });
    ok("③ iPhone — 실제 실패(음성 없음 + synthesis-failed)는 TOWN_TTS_NOTICE 안내 1회", notices.length === 1 && notices[0] === T.TOWN_TTS_NOTICE, JSON.stringify(notices));
    await sleep(1600);
    ok("③ iPhone — 실패 뒤 1500ms 감시 타이머가 같은 안내를 또 띄우지 않는다", notices.length === 1, JSON.stringify(notices));
  }
  // ④ Android·PC 회귀 없음 — v2.2.0 그대로 (cancel 즉시 · 같은 틱 speak 없음 · 70ms 뒤 speak)
  {
    const env = makeEnv({ ua: UA_ANDROID, paused: true });
    globalThis.window = env.win;
    const r = T.speakKorean("안녕하세요!", 1);
    ok("④ Android — 반환 true · cancel 즉시 호출 · paused resume", r === true && env.log.includes("cancel") && env.log.includes("resume"));
    ok("④ Android — 같은 틱에는 speak 안 함(v2.2.0 70ms 지연 유지)", env.spoken().length === 0, JSON.stringify(env.log));
    await sleep(120);
    const sp = env.spoken();
    ok("④ Android — 70ms 뒤 speak 1회 · ko-KR · ko 음성", sp.length === 1 && sp[0][2] === "ko-KR" && sp[0][4] === "Google 한국의", JSON.stringify(sp));
    ok("④ Android — __townLastUtterance 유지", globalThis.window.__townLastUtterance && globalThis.window.__townLastUtterance.text === "안녕하세요!");
  }
  {
    const env = makeEnv({ ua: UA_ANDROID, voices: [], withVoicesChanged: true });
    globalThis.window = env.win;
    const r = T.speakKorean("음성 기다리기", 1);
    await sleep(100);
    ok("④ Android — 음성 목록이 비면 voiceschanged 대기(v2.2.0 유지)", r === true && env.log.some((x) => Array.isArray(x) && x[0] === "addEventListener" && x[1] === "voiceschanged") && env.spoken().length === 0);
    env.synth.getVoices = () => [{ lang: "ko-KR", name: "Google 한국의", localService: false }];
    env.synth._vc();
    await sleep(20);
    const sp = env.spoken();
    ok("④ Android — voiceschanged 가 오면 ko 음성을 골라 speak", sp.length === 1 && sp[0][4] === "Google 한국의", JSON.stringify(sp));
  }
  {
    const env = makeEnv({ ua: UA_WIN });
    globalThis.window = env.win;
    T.speakKorean("PC 에서도", 1);
    ok("④ Windows Chrome — 70ms 지연 경로 유지", env.spoken().length === 0);
    await sleep(110);
    ok("④ Windows Chrome — 70ms 뒤 speak 1회", env.spoken().length === 1, JSON.stringify(env.spoken()));
  }
  // iPhone Safari UA 로 연달아 부르면 마지막 문장만 같은 틱에 말한다
  {
    const env = makeEnv();
    globalThis.window = env.win;
    T.speakKorean("첫 번째", 1);
    T.speakKorean("두 번째", 1);
    const sp = env.spoken();
    ok("② iPhone — 연달아 부르면 두 문장 모두 같은 틱에 speak(seq 가드로 앞 문장 취소 없음 · 마지막이 마지막에 울림)", sp.length === 2 && sp[1][1] === "두 번째", JSON.stringify(sp));
  }
  // ⑤ speechSynthesis 미지원 · window 없음
  {
    const notices = [];
    globalThis.window = { navigator: { userAgent: UA_IPHONE }, dispatchEvent() {}, CustomEvent: class {} };
    const r = T.speakKorean("안녕", 1, { onNotice: (m) => notices.push(m) });
    ok("② iPhone — speechSynthesis 미지원 → false · 안내 문구", r === false && notices[0] === T.TOWN_TTS_NOTICE);
    globalThis.window = undefined;
    ok("② window 없는 환경 → false (크래시 0)", T.speakKorean("안녕", 1) === false);
  }
} finally {
  globalThis.window = prevWindow;
}

/* ⑤ 배선 — 듣기 버튼 4곳이 클릭 핸들러에서 speakKorean 직접 호출 · v2.2.0 토스트 배선 유지 */
{
  const RP = src("components/town/TownRoleplay.jsx");
  const EX = src("components/town/TownExploreOverlay.jsx");
  const SH = src("components/town/TownShopPanel.jsx");
  const TOWN = src("pages/TownPage.jsx");
  const TOWNLIB = src("lib/town.js");
  ok("⑤ TownRoleplay — onClick 에서 speakKorean(npcLine, 1) 직접 호출(await 없음)", /onClick=\{\(\) => speakKorean\(npcLine, 1\)\}/.test(RP));
  ok("⑤ TownRoleplay — 예문 듣기(1x)·0.7배속 직접 호출", /onClick=\{\(\) => speakKorean\(sc\.model, 1\)\}/.test(RP) && /onClick=\{\(\) => speakKorean\(sc\.model, 0\.7\)\}/.test(RP));
  ok("⑤ TownExploreOverlay — 핫스팟 듣기·0.7배속 직접 호출", /onClick=\{\(\) => speakKorean\(active\.line, 1\)\}/.test(EX) && /onClick=\{\(\) => speakKorean\(active\.line, 0\.7\)\}/.test(EX));
  ok("⑤ TownShopPanel — 점주 말 듣기 직접 호출", /onClick=\{\(\) => speakKorean\(building\.greet, 1\)\}/.test(SH));
  ok("⑤ TownPage — 은행원 인사 듣기 직접 호출", /onClick=\{\(\) => speakKorean\(fullInside\.greet, 1\)\}/.test(TOWN));
  ok("⑤ 듣기 버튼 클릭 핸들러에 async/await 없음(제스처 체인 유지)", !/onClick=\{async[^}]*speakKorean/.test(RP + EX + SH + TOWN));
  ok("⑤ town.js — v2.3.3 수리 표식 · iOS 지연 0 · iOS 는 voiceschanged 대기 제외 · 450ms 재시도",
    TOWNLIB.includes("export function isIosSpeechBrowser") &&
    TOWNLIB.includes("const TOWN_TTS_IOS_RETRY_MS = 450;") &&
    TOWNLIB.includes("const delay = ios ? 0 :") &&
    TOWNLIB.includes("if (!ios && !voices.length && typeof synth.addEventListener === 'function')") &&
    TOWNLIB.includes("if (ios && typeof setTimeout === 'function')") &&
    TOWNLIB.includes("code === 'canceled' || code === 'interrupted'"));
  ok("⑤ town.js — 서버 호출·유료 API 0 (speechSynthesis 만 · fetch/XHR 없음)", !/fetch\(|XMLHttpRequest|firebase|generativelanguage|openai|gemini/i.test(TOWNLIB));
  ok("⑤ v2.2.0 듣기 기능 보존 — 70ms 상수 · __townLastUtterance · resume · pickKoreanVoice · TOWN_TTS_NOTICE",
    TOWNLIB.includes("const TOWN_TTS_DELAY_MS = 70;") && TOWNLIB.includes("window.__townLastUtterance = u;") && TOWNLIB.includes("synth.resume()") && TOWNLIB.includes("export function pickKoreanVoice") && TOWNLIB.includes("TOWN_TTS_NOTICE"));
  ok("⑤ TownPage — kcf-tts-notice 토스트 배선 유지", TOWN.includes('window.addEventListener("kcf-tts-notice"') && TOWN.includes('data-testid="town-tts-notice"'));
}

/* ⑥ SW malmunclick-v2.3.3 · 이전 버전 주석 보존 */
{
  const SW = read("public/sw.js");
  ok("⑥ SW 캐시 malmunclick-v2.3.3", /const CACHE = 'malmunclick-v2\.3\.3';/.test(SW) && !SW.includes("const CACHE = 'malmunclick-v2.3.2';"));
  ok("⑥ SW v2.3.3 변경 주석 — iPhone·iOS·듣기(TTS)·isIosSpeechBrowser·voiceschanged·malmunclick-v2.3.3",
    SW.includes("(v2.3.3)") && SW.includes("iPhone") && SW.includes("iOS") && SW.includes("듣기(TTS)") && SW.includes("isIosSpeechBrowser") && SW.includes("voiceschanged") && SW.includes("malmunclick-v2.3.3"));
  ok("⑥ SW 이전 버전 주석 보존 — (v2.3.2)(v2.3.1)(v2.3.0)(v2.2.2)(v2.2.0)", ["(v2.3.2)", "(v2.3.1)", "(v2.3.0)", "(v2.2.2)", "(v2.2.0)"].every((v) => SW.includes(v)));
  ok("⑥ SW v2.3.3 블록에 결제·서버 호출 없음(₩0)", !/payment|checkout|stripe|http:\/\//i.test(SW.slice(0, SW.indexOf("(v2.3.2)"))));
}

console.log(`\n📱 미니 서울 v2.3.3 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
if (fails.length) {
  for (const f of fails.slice(0, 30)) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`📱 미니 서울 v2.3.3(아이폰 듣기 TTS 묵음 수리 · iOS 동기 speak · Android 70ms 유지 · SW malmunclick-v2.3.3) 회귀 테스트: ${pass}/${pass} PASS`);
