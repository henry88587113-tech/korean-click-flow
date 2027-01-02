// 2027-01-01 🔐 말문클릭 Google 로그인 팝업 우회 · 인앱 브라우저 주소 복사 배너 · 🔗 「다음 1판 바로 하기 ▶」 연결 회귀 테스트
//   node qa-gate/google-auth-chain-tests.mjs
//  ① googleAuth.js — 인앱 브라우저 감지(카카오톡·인스타·페북·왓츠앱·라인) · 취소/팝업차단 코드 분류 · 같은 출처 returnTo 정규화 · 클립보드 복사
//  ② auth.js — 중복 클릭 in-flight 가드 · 취소는 신고 0(조용한 반환) · popup-blocked → signInWithRedirect + pending returnTo · getRedirectResult 복귀 · 실패만 신고
//  ③ AuthContext · Login · Register — 리디렉트 결과 1회 확인 · 열림 중 버튼 잠금 · 조용한 취소 안내 + 무료 게임 링크 · 인앱 배너
//  ④ InAppBrowserBanner — 1탭 [📋 주소 복사해서 Chrome/Safari로 열기] · 복사 완료/실패 안내 · 클립보드 폴백
//  ⑤ p32.googleAuth i18n — 10개 언어 빈 값 0 · ko/en 정확 문구 · 비한국어 한글 누출 0
//  ⑥ 게임 5종 결과·완료 화면 큰 [다음 1판 바로 하기 ▶] — 한글 룰렛 → 짝꿍 동사 → 입트임 드릴 → 드라마 말투 → 사투리 → 읽기클릭
//  ⑦ 첫 화면 단순화(v1.1.93)·기존 라우트 그대로 · 게스트 무료 플레이 막힘 0 · SW malmunclick-v1.1.94+ · 유료 API 0(₩0)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { P32_TRANSLATIONS, P32_LANG_ORDER } from "../src/i18n/p32-google-auth-translations.js";
import {
  detectInAppBrowser,
  isInAppBrowser,
  isGoogleUserCancelCode,
  isGooglePopupFallbackCode,
  classifyGoogleAuthError,
  normalizeReturnPath,
  copyTextToClipboard,
  saveGoogleRedirectPending,
  readGoogleRedirectPending,
  clearGoogleRedirectPending,
  writeGoogleAuthNotice,
  takeGoogleAuthNotice,
  GOOGLE_USER_CANCEL_CODES,
} from "../src/lib/googleAuth.js";
import { GAME_CHAIN, READ_CLICK_URL, NEXT_GAME_BUTTON_TESTID } from "../src/lib/gameChain.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};
const okAsync = async (name, fn) => {
  try {
    const r = await fn();
    ok(name, r === undefined ? true : !!r);
  } catch (e) {
    ok(name, false, e && e.message ? e.message : String(e));
  }
};

const auth = src("api/auth.js");
const google = src("lib/googleAuth.js");
const login = src("pages/Login.jsx");
const register = src("pages/Register.jsx");
const authCtx = src("lib/AuthContext.jsx");
const banner = src("components/auth/InAppBrowserBanner.jsx");
const sw = read("public/sw.js");
const app = src("App.jsx");

/* ① googleAuth.js */
{
  ok("① 카카오톡 UA 감지", detectInAppBrowser("Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 10.4.5") === "kakaotalk");
  ok("① 인스타그램 UA 감지", detectInAppBrowser("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Mobile Safari/537.36 Instagram 320.0.0.0") === "instagram");
  ok("① 페이스북 UA 감지 (FBAN/FBAV)", detectInAppBrowser("Mozilla/5.0 (iPhone) Mobile [FBAN/FBIOS;FBAV/450.0]") === "facebook");
  ok("① 왓츠앱 UA 감지", detectInAppBrowser("Mozilla/5.0 (Android) Mobile WhatsApp/2.24.1") === "whatsapp");
  ok("① 라인 UA 감지", detectInAppBrowser("Mozilla/5.0 (iPhone) Mobile Safari/537.36 Line/14.0.0") === "line");
  ok("① 일반 Chrome·Safari·카톡 아닌 UA 는 인앱 아님", !isInAppBrowser("Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36"));
  ok("① 카카오톡은 인앱 브라우저", isInAppBrowser("Mozilla/5.0 KAKAOTALK 10.0"));
  ok("① 취소 코드 = popup-closed-by-user · cancelled-popup-request · redirect-cancelled-by-user",
    isGoogleUserCancelCode("auth/popup-closed-by-user") && isGoogleUserCancelCode("auth/cancelled-popup-request") && isGoogleUserCancelCode("auth/redirect-cancelled-by-user"));
  ok("① 실제 실패(invalid-credential·network)는 취소가 아님", !isGoogleUserCancelCode("auth/invalid-credential") && !isGoogleUserCancelCode("auth/network-request-failed"));
  ok("① 팝업 차단 코드 = popup-blocked · operation-not-supported-in-this-environment",
    isGooglePopupFallbackCode("auth/popup-blocked") && isGooglePopupFallbackCode("auth/operation-not-supported-in-this-environment"));
  ok("① 오류 분류 — cancel · redirect · inapp · error",
    classifyGoogleAuthError("auth/popup-closed-by-user") === "cancel" &&
    classifyGoogleAuthError("auth/popup-blocked") === "redirect" &&
    classifyGoogleAuthError("Error: disallowed_useragent") === "inapp" &&
    classifyGoogleAuthError("auth/invalid-credential") === "error");
  ok("① returnTo 정규화 — 같은 출처 경로만(//evil·역슬래시·외부 URL 차단)", normalizeReturnPath("/my-learning") === "/my-learning" && normalizeReturnPath("//evil.com") === "/" && normalizeReturnPath("/\\evil.com") === "/" && normalizeReturnPath("https://evil.com") === "/" && normalizeReturnPath("") === "/");
  ok("① 취소 코드 목록에 popup-closed-by-user · cancelled-popup-request 포함", GOOGLE_USER_CANCEL_CODES.includes("auth/popup-closed-by-user") && GOOGLE_USER_CANCEL_CODES.includes("auth/cancelled-popup-request"));
  // 클립보드 폴백 (Node 에는 clipboard·document 없음 → false 로 안전)
  await okAsync("① 클립보드 복사 — 환경 미지원이어도 예외 없이 false", async () => (await copyTextToClipboard("hello")) === false);
  // sessionStorage 모의 — 리디렉트 pending · 안내 1회 꺼내기
  const mem = new Map();
  globalThis.sessionStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  saveGoogleRedirectPending("/my-learning", 1000);
  ok("① 리디렉트 pending 저장 → 10분 안이면 읽힌다", (() => { const p = readGoogleRedirectPending(1000 + 60 * 1000); return p && p.returnTo === "/my-learning"; })());
  ok("① 리디렉트 pending 10분 지나면 버린다", readGoogleRedirectPending(1000 + 11 * 60 * 1000) === null);
  clearGoogleRedirectPending();
  writeGoogleAuthNotice({ kind: "cancel", code: "auth/popup-closed-by-user" });
  const n1 = takeGoogleAuthNotice();
  ok("① 인증 안내는 한 번 꺼내면 사라진다", n1 && n1.kind === "cancel" && takeGoogleAuthNotice() === null);
  delete globalThis.sessionStorage;
}

/* ② auth.js — 팝업 우회·폴백·취소 텔레메트리 0 */
{
  ok("② Firebase signInWithRedirect · getRedirectResult 를 가져온다", /signInWithRedirect/.test(auth) && /getRedirectResult/.test(auth) && /from 'firebase\/auth'/.test(auth));
  ok("② 중복 팝업 in-flight 가드 — googleSignInInFlight + '{ ok:false, inFlight:true }'", /let googleSignInInFlight = false/.test(auth) && /if \(googleSignInInFlight\) return \{ ok: false, inFlight: true \}/.test(auth) && /googleSignInInFlight = true/.test(auth) && /googleSignInInFlight = false/.test(auth));
  ok("② 인앱 브라우저는 팝업을 띄우지 않고 { inAppBrowser:true } 반환", /if \(isInAppBrowser\(\)\) \{/.test(auth) && /inAppBrowser: true/.test(auth));
  ok("② 사용자 취소는 reportUserBlock 없이 { canceled:true } 로 조용히 반환", /if \(isGoogleUserCancelCode\(code\)\) \{\s*return \{ ok: false, canceled: true, code \};/.test(auth));
  ok("② popup-blocked 등 → 리디렉트 폴백 + returnTo 기억", /if \(isGooglePopupFallbackCode\(code\)\) \{/.test(auth) && /saveGoogleRedirectPending\(safeReturn\)/.test(auth) && /await signInWithRedirect\(auth, prov\)/.test(auth) && /redirecting: true/.test(auth));
  ok("② 리디렉트 실패 시에만 신고 + pending 정리", /clearGoogleRedirectPending\(\);\s*reportUserBlock\(\{ site: 'malmun', action: 'login', code: re\?\.code \|\| code \|\| 'google-redirect-failed'/.test(auth));
  ok("② 실제 실패(invalid-credential 등)만 신고 유지", /reportUserBlock\(\{ site: 'malmun', action: 'login', code: code \|\| 'google-login-failed'/.test(auth));
  ok("② completeGoogleRedirect — getRedirectResult 1회 · 성공 시 returnTo 로 replace · 실패/취소는 안내", /completeGoogleRedirect\(\) \{/.test(auth) && /const result = await getRedirectResult\(auth\)/.test(auth) && /window\.location\.replace\(nextUrl\)/.test(auth) && /writeGoogleAuthNotice\(\{ kind: 'cancel'/.test(auth) && /writeGoogleAuthNotice\(\{ kind: 'error'/.test(auth));
  ok("② 리디렉트 확인은 한 번만(googleRedirectCheck 캐시)", /if \(googleRedirectCheck\) return googleRedirectCheck/.test(auth));
  ok("② 이메일 로그인 실패 신고는 그대로(기존 동작 무손상)", /loginViaEmailPassword/.test(auth) && /reportUserBlock\(\{ site: 'malmun', action: 'login', code: e\?\.code \|\| 'login-failed'/.test(auth));
}

/* ③ AuthContext · Login · Register */
{
  ok("③ AuthContext 가 페이지 로드 때 completeGoogleRedirect 를 부른다", authCtx.includes("authApi.completeGoogleRedirect?.()"));
  ok("③ Login — 인앱 배너 + 열림 중 버튼 잠금 + 조용한 취소 안내 + 무료 게임 링크", login.includes("<InAppBrowserBanner />") && login.includes("disabled={googleBusy}") && login.includes("data-testid=\"google-auth-cancel-msg\"") && login.includes("data-testid=\"google-auth-guest-link\"") && login.includes("to=\"/games/hangul-roulette\""));
  ok("③ Login — 중복 클릭 가드(if (googleBusy) return) · 팝업 대신 인앱 안내 · 취소 시 kind:'cancel'", /if \(googleBusy\) return;/.test(login) && /if \(inApp\) \{/.test(login) && /if \(res\?\.canceled\) setGoogleNotice\(\{ kind: \"cancel\" \}\)/.test(login));
  ok("③ Login — 리디렉트 복귀 안내를 1회 꺼내고 이벤트도 듣는다", login.includes("completeGoogleRedirect?.()") && login.includes("takeGoogleAuthNotice?.()") && login.includes("GOOGLE_AUTH_NOTICE_EVENT"));
  ok("③ Register — 인앱 배너 + 열림 중 잠금 + 조용한 취소 안내 + 무료 게임 링크", register.includes("<InAppBrowserBanner />") && register.includes("disabled={googleBusy}") && register.includes("data-testid=\"google-auth-cancel-msg\"") && register.includes("data-testid=\"google-auth-guest-link\"") && register.includes("to=\"/games/hangul-roulette\""));
  ok("③ Register — 취소 시 임시 동의 제거 · 리디렉트 때는 유지", /if \(res\?\.canceled\) \{[\s\S]*?removeItem\("malmoonclick_pending_consent"\)[\s\S]*?setGoogleNotice\(\{ kind: "cancel" \}\)/.test(register) && /else if \(res\?\.redirecting\)/.test(register));
}

/* ④ InAppBrowserBanner */
{
  ok("④ 인앱 브라우저일 때만 배너 표시 (detectInAppBrowser)", banner.includes("detectInAppBrowser()") && banner.includes("if (!browser) return null;"));
  ok("④ 1탭 주소 복사 버튼 — data-testid inapp-copy-btn · min-h 52px 이상", banner.includes("data-testid=\"inapp-copy-btn\"") && /min-h-\[52px\]/.test(banner));
  ok("④ 복사 완료/실패 안내 — data-testid inapp-copy-msg", banner.includes("data-testid=\"inapp-copy-msg\"") && banner.includes("p32.googleAuth.copiedMsg") && banner.includes("p32.googleAuth.copyFailMsg"));
  ok("④ copyTextToClipboard — Clipboard API + textarea/execCommand 폴백", google.includes("navigator.clipboard.writeText") && google.includes("document.execCommand(\"copy\")") && google.includes("textarea"));
  ok("④ 배너 문구는 p32.googleAuth — inAppTitle · inAppBody · copyBtn", banner.includes("p32.googleAuth.inAppTitle") && banner.includes("p32.googleAuth.inAppBody") && banner.includes("p32.googleAuth.copyBtn"));
}

/* ⑤ p32 i18n */
{
  const keys = Object.keys(P32_TRANSLATIONS.ko.googleAuth);
  const val = (l, k) => P32_TRANSLATIONS[l]?.googleAuth?.[k];
  const want = ["inAppTitle", "inAppBody", "copyBtn", "copiedMsg", "copyFailMsg", "inAppBlockedMsg", "canceledMsg", "guestBtn", "openingMsg", "redirectingMsg", "failedMsg"];
  ok("⑤ p32.googleAuth 10개 언어에 필수 키 11개 모두 존재", want.every((k) => keys.includes(k)) && P32_LANG_ORDER.every((l) => want.every((k) => typeof val(l, k) === "string")));
  const empty = [];
  for (const l of P32_LANG_ORDER) for (const k of keys) if (!String(val(l, k) ?? "").trim()) empty.push(`${l}.${k}`);
  ok("⑤ p32.googleAuth 10개 언어 빈 값 0", empty.length === 0, empty.slice(0, 5).join(","));
  ok("⑤ ko 취소 안내 = 로그인이 취소됐어요. 다시 누르시거나 바로 무료 게임으로 체험할 수 있어요",
    val("ko", "canceledMsg") === "로그인이 취소됐어요. 다시 누르시거나 바로 무료 게임으로 체험할 수 있어요", val("ko", "canceledMsg"));
  ok("⑤ ko 주소 복사 버튼 = 📋 주소 복사해서 Chrome/Safari로 열기",
    val("ko", "copyBtn") === "📋 주소 복사해서 Chrome/Safari로 열기", val("ko", "copyBtn"));
  ok("⑤ ko 무료 게임 버튼 = 🎮 로그인 없이 무료 게임 해 보기", val("ko", "guestBtn").includes("로그인 없이 무료 게임"));
  ok("⑤ en 취소 안내 = Sign-in was cancelled. Tap again or try a free game right away.",
    val("en", "canceledMsg") === "Sign-in was cancelled. Tap again or try a free game right away.", val("en", "canceledMsg"));
  ok("⑤ en 주소 복사 버튼 = 📋 Copy address & open in Chrome/Safari",
    val("en", "copyBtn") === "📋 Copy address & open in Chrome/Safari", val("en", "copyBtn"));
  ok("⑤ en 인앱 제목·본문·복사 완료 문구에 Chrome/Safari 안내 포함", /Chrome\/Safari/.test(val("en", "copyBtn")) && /Chrome\/Safari/.test(val("en", "inAppBody")) && /Chrome\/Safari/.test(val("en", "copiedMsg")));
  const leaked = [];
  for (const l of P32_LANG_ORDER) {
    if (l === "ko") continue;
    for (const k of keys) if (/[가-힣]/.test(String(val(l, k) ?? ""))) leaked.push(`${l}.${k}`);
  }
  ok("⑤ 비한국어 9개 언어 한글 누출 0", leaked.length === 0, leaked.slice(0, 6).join(","));
  ok("⑤ locales/index.js 가 p32 를 deep-merge 한다", read("src/i18n/locales/index.js").includes("P32_TRANSLATIONS") && read("src/i18n/locales/index.js").includes("{ p32: P32_TRANSLATIONS[lang] }"));
}

/* ⑥ 게임 5종 다음 1판 연결 */
{
  ok("⑥ 체인 기준표 — 한글 룰렛 → 짝꿍 동사 → 입트임 드릴 → 드라마 말투 → 사투리 → 읽기클릭",
    GAME_CHAIN.map((g) => g.key).join(">") === "hangul-roulette>collocation-roulette>pattern-drill>kdrama-tone>satoori-roulette" &&
    GAME_CHAIN[0].nextHash === "#/games/collocation-roulette" &&
    GAME_CHAIN[1].nextHash === "#/games/pattern-drill" &&
    GAME_CHAIN[2].nextHash === "#/games/kdrama-tone" &&
    GAME_CHAIN[3].nextHash === "#/games/satoori-roulette" &&
    GAME_CHAIN[4].nextUrl === READ_CLICK_URL);
  ok("⑥ 버튼 문구 기준 — 다음 1판 바로 하기 ▶ / Next 1-min game ▶", read("src/lib/gameChain.js").includes("다음 1판 바로 하기 ▶") && read("src/lib/gameChain.js").includes("Next 1-min game ▶"));
  ok("⑥ testid 기준 = next-game-btn", NEXT_GAME_BUTTON_TESTID === "next-game-btn");

  // 1) 한글 소리 룰렛 → 짝꿍 동사 룰렛
  const hangul = read("public/games/hangul-roulette.html");
  const resultCard = hangul.slice(hangul.indexOf('id="result"'), hangul.indexOf('id="board"'));
  const dayDone = hangul.slice(hangul.indexOf('id="dayDone"'), hangul.indexOf('<script>'));
  ok("⑥ 한글 룰렛 — 결과 카드(#result)에 큰 next-game-btn · 주황 56px 버튼", resultCard.includes('data-testid="next-game-btn"') && resultCard.includes("다음 1판 바로 하기 ▶ 짝꿍 동사 룰렛") && /\.chain-btn\{[^}]*min-height:56px/.test(hangul));
  ok("⑥ 한글 룰렛 — Day 완료 배너(#dayDone)에도 next-game 버튼", dayDone.includes('data-testid="day-next-game-btn"') && dayDone.includes("다음 1판 바로 하기 ▶ 짝꿍 동사 룰렛"));
  ok("⑥ 한글 룰렛 — 클릭 시 #/games/collocation-roulette 로 이동(부모 화면 포함) · 외부 URL 0 유지", hangul.includes('"#/games/collocation-roulette"') && hangul.includes("window.top") && !/https?:\/\//i.test(hangul));
  ok("⑥ 한글 룰렛 — EN 문구 Next 1-min game ▶ Collocation Roulette (한글 누출 0)", hangul.includes('nextGame: "Next 1-min game ▶ Collocation Roulette"') && !/[가-힣]/.test((hangul.match(/nextGame: "([^"]*)"/g) || [])[1] || ""));

  // 2) 짝꿍 동사 룰렛 → 4단계 입트임 드릴
  const colloc = read("public/games/collocation-roulette.html");
  ok("⑥ 짝꿍 동사 룰렛 — 결과 카드(#result)에 next-game-btn · 큰 주황 버튼(56px)", colloc.includes('id="result"') && /<section class="result"[\s\S]*?data-testid="next-game-btn"[\s\S]*?<\/section>/.test(colloc) && /\.next-game\{[^}]*min-height:56px/.test(colloc));
  ok("⑥ 짝꿍 동사 룰렛 — 클릭 시 #/games/pattern-drill · EN 문구 함께", colloc.includes("'#/games/pattern-drill'") && colloc.includes("다음 1판 바로 하기 ▶ 4단계 입트임 드릴") && colloc.includes("Next 1-min game ▶ 4-Step Speaking Drill"));
  ok("⑥ 짝꿍 동사 룰렛 — 한국어/영어 모드에 맞춰 버튼 문구 갱신(renderLang)", /function renderLang\(\)\{[\s\S]*?el\.nextGameBtn\.textContent/.test(colloc));

  // 3) 4단계 자동 입트임 드릴 → K-드라마 말투 변신
  const drill = read("public/games/pattern-drill.html");
  ok("⑥ 입트임 드릴 — 1·2·3·4단계 완료 박스 모두에 chain-btn (다음 1판 바로 하기 ▶ K-드라마 말투 변신)", ["s1chain", "s2chain", "s3chain", "s4chain"].every((id) => drill.includes(`id="${id}"`)) && (drill.match(/class="chain-btn"/g) || []).length === 4 && drill.includes("다음 1판 바로 하기 ▶ K-드라마 말투 변신"));
  ok("⑥ 입트임 드릴 — 최종 완료(s4done)에 next-game-btn testid · 클릭 시 #/games/kdrama-tone", /<div class="done-box" id="s4done"[\s\S]*?data-testid="next-game-btn"[\s\S]*?<\/div>\s*<\/section>/.test(drill) && drill.includes("'#/games/kdrama-tone'"));
  ok("⑥ 입트임 드릴 — 영어 모드 문구 Next 1-min game ▶ K-Drama Tone Switch · syncChainBtns", drill.includes("Next 1-min game ▶ K-Drama Tone Switch") && drill.includes("function syncChainBtns") && drill.includes("syncChainBtns();"));

  // 4) K-드라마 말투 변신 → 전국 팔도 사투리 룰렛
  const kdrama = read("public/games/kdrama-tone.html");
  const kdramaSummary = kdrama.slice(kdrama.indexOf('id="quizSummary"'), kdrama.indexOf('<!-- ③ 따라 말하기 -->'));
  ok("⑥ K-드라마 말투 — 퀴즈 결과(#quizSummary)에 next-game-btn · 큰 주황 버튼(56px)", kdramaSummary.includes('data-testid="next-game-btn"') && kdramaSummary.includes("다음 1판 바로 하기 ▶ 전국 팔도 사투리 룰렛") && /\.chain-btn\{[^}]*min-height:56px/.test(kdrama));
  ok("⑥ K-드라마 말투 — 클릭 시 #/games/satoori-roulette 로 이동", kdrama.includes("'#/games/satoori-roulette'") && kdrama.includes("goNextGame"));

  // 5) 전국 팔도 사투리 룰렛 → 읽기클릭
  const satoori = read("public/games/satoori-roulette.html");
  const satooriSummary = satoori.slice(satoori.indexOf('id="quizSummary"'), satoori.indexOf('<!-- ③ 밥 한 끼 -->'));
  ok("⑥ 팔도 사투리 룰렛 — 퀴즈 결과(#quizSummary)에 next-game-btn · 다음 1판 바로 하기 ▶ 읽기클릭", satooriSummary.includes('data-testid="next-game-btn"') && satooriSummary.includes("다음 1판 바로 하기 ▶ 읽기클릭") && /\.chain-btn\{[^}]*min-height:56px/.test(satoori));
  ok("⑥ 팔도 사투리 룰렛 — 클릭 시 무료 읽기클릭 PWA(READ_CLICK_URL)로 이동", satoori.includes(READ_CLICK_URL) && satoori.includes("malmunclick-chain"));

  // 라우트는 그대로(연결 버튼만 추가 · 삭제 0)
  ok("⑥ 연결 대상 라우트 5개 그대로 존재", ["/games/hangul-roulette", "/games/collocation-roulette", "/games/pattern-drill", "/games/kdrama-tone", "/games/satoori-roulette"].every((p) => app.includes(`path="${p}"`)));
}

/* ⑦ 첫 화면·게스트·SW·₩0 */
{
  ok("⑦ v1.1.93 첫 화면 단순화 유지 — VisitorCatchHero 큰 주 버튼 1개 · 접힘 메뉴", src("components/home/VisitorCatchHero.jsx").includes('data-testid="catch-play-btn"') && src("components/home/VisitorCatchHero.jsx").includes('data-testid="home-more-panel"'));
  ok("⑦ 게스트 무료 플레이 막힘 0 — 게임 라우트는 ProtectedRoute 밖 · 게스트 차단 로직 추가 0", app.includes('<Route path="/games/hangul-roulette" element={<HangulRoulettePage />} />') && !/loginWithProvider[\s\S]{0,200}guest/i.test(auth));
  const m = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑦ SW malmunclick-v1.1.94+", !!m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 94)))), m && m[0]);
  ok("⑦ SW 변경 주석 — Google 로그인 팝업 우회 · 다음 1판 바로 하기", sw.includes("v1.1.94") && sw.includes("다음 1판 바로 하기") && sw.includes("주소 복사"));
  ok("⑦ 바뀐 코드에 유료 API 호출 0 (₩0)", ![auth, google, login, register, banner, src("lib/gameChain.js")].some((s) => /generativelanguage|openai|gemini|stripe/i.test(s)));
}

if (fails.length) {
  console.log(`\n🔐 Google 로그인 우회·다음 1판 연결 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🔐 Google 로그인 우회·다음 1판 연결 회귀 테스트: ${pass}/${pass} PASS`);
