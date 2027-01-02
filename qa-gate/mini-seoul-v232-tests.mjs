// 2027-01-02 📤 미니 서울 v2.3.2 회귀 테스트 — /town 상단 바 공유 버튼 1개(📤 공유 / 📤 Share)
//   node qa-gate/mini-seoul-v232-tests.mjs
//
//  ① 공유 도우미(src/lib/townShare.js) — 라이브 URL https://malmoonclick.com/mini-seoul/?from=town_share
//     · 한·영 문구 자동(정확히 성헌님 시나리오 문구) · 버튼 이름 공유/Share · 토스트 문구
//  ② 공유 동작 — navigator.share 성공 → "shared" · 사용자가 닫은 취소(AbortError) → "cancelled"(토스트 없음)
//     · 미지원(PC 등) → navigator.clipboard.writeText 로 링크 복사 → "copied"
//     · clipboard 실패 → execCommand('copy') 폴백 → "copied" · 둘 다 실패 → "failed"
//  ③ TownPage 배선 — 첫 줄(내 방·🍚·📲·🔊)과 둘째 줄(제목·📤 공유) 분리(390px 겹침 0) · data-testid town-share · town-share-toast
//     · 앱 UI 언어(useI18n lang) 자동 반영 · 타이머 정리 · live_activity 억지 기록 없음
//  ④ 공유 주소가 실제 라이브에서 /town 으로 열린다 — /mini-seoul/ 진입 스크립트가 location.search(?from=town_share)를 유지 · fromTag 가 ?from= 를 읽는다
//  ⑤ 보존 — v2.3.1 바닥 터치 이동 · v2.3.0 학습 · 📲 앱 설치 · 미니룸 공유 그대로 · SW malmunclick-v2.3.2 · ₩0(서버 호출·유료 API 0)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as S from "../src/lib/townShare.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

/* ① 공유 도우미 — URL · 문구 · 이름 · 토스트 */
{
  const KO_TEXT = "귀여운 서울 마을 걸어 다니며 한국어 배우는 미니 서울! 나랑 같이 놀자 🇰🇷🍚";
  const EN_TEXT = "Explore Mini Seoul & learn real Korean by walking around Ikseondong, Hongdae & Gyeongbokgung! 🇰🇷🍚";
  ok("① 공유 주소 — https://malmoonclick.com/mini-seoul/?from=town_share", S.TOWN_SHARE_URL === "https://malmoonclick.com/mini-seoul/?from=town_share");
  ok("① 한국어 공유 문구 정확히 일치", S.TOWN_SHARE_TEXT.ko === KO_TEXT);
  ok("① 영어 공유 문구 정확히 일치", S.TOWN_SHARE_TEXT.en === EN_TEXT);
  ok("① 버튼 이름 — ko 공유 · en Share", S.townShareLabel("ko") === "공유" && S.townShareLabel("en") === "Share" && S.townShareLabel("en-US") === "Share");
  ok("① 그 밖의 언어(vi 등)는 한국어 문구로 안전 폴백", S.townShareLabel("vi") === "공유" && S.townSharePayload("vi").text === KO_TEXT && S.shareLangOf("") === "ko" && S.shareLangOf(null) === "ko");
  const pko = S.townSharePayload("ko");
  const pen = S.townSharePayload("en");
  ok("① 공유 페이로드 — ko/en 각각 title·text·url", pko.url === S.TOWN_SHARE_URL && pko.text === KO_TEXT && pko.title.includes("미니 서울") && pen.url === S.TOWN_SHARE_URL && pen.text === EN_TEXT && pen.title.includes("Mini Seoul"));
  ok("① 복사 토스트 — 한·영 정확히 일치", S.townShareToast("copied", "ko") === "링크가 복사됐어요! 친구에게 붙여넣기 하세요" && S.townShareToast("copied", "en") === "Link copied! Share it with a friend");
  ok("① 공유·실패 토스트 — 한·영 있고 취소(cancelled)는 토스트 없음", S.townShareToast("shared", "ko").length > 0 && S.townShareToast("shared", "en").length > 0 && S.townShareToast("failed", "ko").length > 0 && S.townShareToast("failed", "en").length > 0 && S.townShareToast("cancelled", "ko") === "");
  ok("① 접근성 이름 — 한·영", S.townShareAria("ko").includes("공유") && S.townShareAria("en").toLowerCase().includes("share"));
  ok("① townShare.js — 서버 호출·유료 API·결제 없음(₩0)", !/fetch\(|XMLHttpRequest|firebase|firestore|generativelanguage|openai|gemini|stripe|checkout/i.test(src("lib/townShare.js")));
}

/* ② 공유 동작 — share 시트 / 클립보드 / execCommand 폴백 / 실패 / 취소 */
{
  const noDoc = { body: null, createElement: null, execCommand: null };
  // 1) navigator.share 성공
  let sharedArg = null;
  const r1 = await S.shareTown("ko", {
    navigator: { share: async (arg) => { sharedArg = arg; }, clipboard: { writeText: async () => { throw new Error("should not copy"); } } },
    document: noDoc,
  });
  ok("② navigator.share 지원 — OS 공유 시트 호출 · 결과 shared", r1 === "shared" && sharedArg && sharedArg.url === S.TOWN_SHARE_URL && sharedArg.text === S.TOWN_SHARE_TEXT.ko && !!sharedArg.title);
  let sharedArgEn = null;
  const r1en = await S.shareTown("en", { navigator: { share: async (arg) => { sharedArgEn = arg; } }, document: noDoc });
  ok("② 영어 UI — 공유 시트에 영어 문구로 전달", r1en === "shared" && sharedArgEn.text === S.TOWN_SHARE_TEXT.en);
  // 2) 사용자가 공유 창을 닫음(AbortError) → cancelled · 복사 안 함
  let copiedOnAbort = 0;
  const abortErr = new Error("aborted"); abortErr.name = "AbortError";
  const r2 = await S.shareTown("ko", { navigator: { share: async () => { throw abortErr; }, clipboard: { writeText: async () => { copiedOnAbort += 1; } } }, document: noDoc });
  ok("② 공유 시트 취소(AbortError) — 결과 cancelled · 복사·토스트 없음", r2 === "cancelled" && copiedOnAbort === 0);
  // 3) share 가 취소 외 오류로 실패 → 클립보드 복사로 대체
  let copiedText = null;
  const r3 = await S.shareTown("ko", { navigator: { share: async () => { throw new Error("NotAllowedError"); }, clipboard: { writeText: async (t) => { copiedText = t; } } }, document: noDoc });
  ok("② 공유 시트 실패(취소 외) — 클립보드 복사로 대체 · 결과 copied · URL 정확", r3 === "copied" && copiedText === S.TOWN_SHARE_URL);
  // 4) PC 등 navigator.share 미지원 → 클립보드 복사
  let copiedText2 = null;
  const r4 = await S.shareTown("en", { navigator: { clipboard: { writeText: async (t) => { copiedText2 = t; } } }, document: noDoc });
  ok("② 미지원 기기(PC) — clipboard.writeText 로 링크 복사 · 결과 copied", r4 === "copied" && copiedText2 === S.TOWN_SHARE_URL);
  // 5) clipboard.writeText 가 거부 → execCommand('copy') 폴백
  let fallback = { value: "", selected: false, removed: false };
  const doc = {
    body: { appendChild() {}, removeChild(el) { fallback.removed = el === area; } },
    createElement() {
      const area = { value: "", style: {}, setAttribute() {}, focus() {}, select() { fallback.selected = true; } };
      fallback.area = area;
      return area;
    },
    execCommand(cmd) { fallback.cmd = cmd; fallback.value = fallback.area.value; return true; },
  };
  let area = null;
  const origCreate = doc.createElement;
  doc.createElement = () => { area = origCreate(); return area; };
  const r5 = await S.shareTown("ko", { navigator: { clipboard: { writeText: async () => { throw new Error("denied"); } } }, document: doc });
  ok("② clipboard 실패 — execCommand('copy') 폴백 · 결과 copied · URL 복사", r5 === "copied" && fallback.cmd === "copy" && fallback.value === S.TOWN_SHARE_URL && fallback.selected && fallback.removed);
  // 6) 둘 다 실패 → failed
  const r6 = await S.shareTown("ko", { navigator: { clipboard: { writeText: async () => { throw new Error("denied"); } } }, document: { body: { appendChild() {}, removeChild() {} }, createElement: () => ({ value: "", style: {}, setAttribute() {}, focus() {}, select() {} }), execCommand: () => false } });
  ok("② 복사조차 실패 — 결과 failed(토스트로 안내)", r6 === "failed");
  // 7) navigator 자체가 없는 환경(SSR/구형) — throw 없이 failed
  const r7 = await S.shareTown("ko", { navigator: null, document: null });
  ok("② navigator 없는 환경 — throw 없이 failed", r7 === "failed");
  ok("② shareTown 은 항상 shared|copied|cancelled|failed 중 하나만 돌려준다", ["shared", "copied", "cancelled", "failed"].includes(r1) && ["shared", "copied", "cancelled", "failed"].includes(r6));
}

/* ③ TownPage 배선 */
{
  const TOWN = src("pages/TownPage.jsx");
  ok("③ townShare import — shareTown · townShareAria · townShareLabel · townShareToast", TOWN.includes('import { shareTown, townShareAria, townShareLabel, townShareToast } from "@/lib/townShare";'));
  ok("③ 앱 UI 언어(useI18n)로 lang 을 읽어 공유 버튼·문구 자동 반영", TOWN.includes('import { useI18n } from "@/i18n/I18nContext";') && TOWN.includes("const { lang } = useI18n();"));
  ok("③ onShare — shareTown(lang) 호출 · 취소는 토스트 없음 · 결과 토스트 3초 뒤 사라짐", TOWN.includes("const res = await shareTown(lang);") && TOWN.includes('if (res === "cancelled") return;') && TOWN.includes("const msg = townShareToast(res, lang);") && TOWN.includes("shareToastTimer.current = setTimeout(() => setShareToast(\"\"), 3000);"));
  ok("③ 토스트 타이머 정리(unmount)", TOWN.includes("if (shareToastTimer.current) clearTimeout(shareToastTimer.current);"));
  ok("③ [📤 공유] 버튼 1개 — data-testid town-share · aria-label · 📤 아이콘 · 라벨 townShareLabel(lang)", TOWN.includes('data-testid="town-share"') && TOWN.includes("aria-label={townShareAria(lang)}") && TOWN.includes("onClick={onShare}") && TOWN.includes('<span aria-hidden="true">📤</span>') && TOWN.includes("<span className=\"whitespace-nowrap\">{townShareLabel(lang)}</span>"));
  ok("③ 결과 토스트 — data-testid town-share-toast · role status · aria-live polite", TOWN.includes('data-testid="town-share-toast"') && TOWN.includes("role=\"status\"") && TOWN.includes("aria-live=\"polite\""));
  // 상단 바 배치: 첫 줄에는 내 방·🍚·📲·🔊 만, 둘째 줄에 제목·공유 (미니룸 상단 바와 같은 구조 → 390px 겹침 0)
  const header = TOWN.slice(TOWN.indexOf('<header className="sticky top-0 z-40'), TOWN.indexOf("</header>", TOWN.indexOf('<header className="sticky top-0 z-40')));
  const titleIdx = header.indexOf('data-testid="town-title"');
  const shareIdx = header.indexOf('data-testid="town-share"');
  const soundIdx = header.indexOf('data-testid="town-sound-toggle"');
  const subsIdx = header.indexOf('data-testid="town-subway-switcher"');
  ok("③ 제목 줄 분리 — 첫 줄(내 방·🍚·📲·🔊) 다음에 제목(h1) → 공유 버튼 순서 · 지하철 스위처보다 위(가장 잘 보이는 상단)", header.includes("⬅ 내 방") && soundIdx > 0 && titleIdx > soundIdx && shareIdx > titleIdx && subsIdx > shareIdx);
  ok("③ 공유 버튼은 제목 옆 flex 줄에서 shrink-0 · 제목은 min-w-0 flex-1 truncate (겹침 0)", TOWN.includes('<div className="mt-1.5 flex items-center justify-between gap-2">') && TOWN.includes('shrink-0 items-center gap-1 rounded-full border-2 border-violet-300 bg-violet-50 px-3') && TOWN.includes('<h1 data-testid="town-title" className="min-w-0 flex-1 truncate text-[15px] font-black text-slate-900">'));
  ok("③ 공유 버튼은 1개만 (data-testid town-share 등장 1회)", (TOWN.match(/data-testid="town-share"/g) || []).length === 1);
  ok("③ live_activity 억지 기록 없음 — 허용 이벤트에 '공유'가 없어 다른 이벤트(visit·install_click 등)를 공유에 끼워 넣지 않는다", !TOWN.includes('trackLiveActivity("share")') && !TOWN.slice(TOWN.indexOf("const onShare"), TOWN.indexOf("const toggleSound")).includes("trackLiveActivity("));
  ok("③ 미니룸 공유 버튼은 그대로 (내 방 공유 손대지 않음)", src("pages/MiniRoomPage.jsx").includes('data-testid="miniroom-share"') && src("pages/MiniRoomPage.jsx").includes("const onShare = async () => {"));
}

/* ④ 공유 주소 → 실제 라이브 /mini-seoul/ 리다이렉트 · fromTag 유입 추적 */
{
  const GEN = read("scripts/gen-mini-seoul-entry.mjs");
  const FROM = src("lib/fromTag.js");
  ok("④ /mini-seoul/ 첫 진입 — 해시가 없으면 location.pathname+location.search 를 유지한 채 #/town 으로 연다(?from=town_share 보존)", GEN.includes('location.replace(location.pathname+location.search+"#/town")'));
  ok("④ fromTag.js 가 ?from= 꼬리표를 읽어 기억(받은 친구 유입 경로 town_share)", /sp\.get\(['"]from['"]\)/.test(FROM) && FROM.includes("captureFrom") && src("lib/liveActivityTracker.js").includes("captureFrom"));
  const MAN = JSON.parse(read("public/mini-seoul/manifest.json"));
  ok("④ /mini-seoul/ 매니페스트 — start_url·scope '/mini-seoul/' · display standalone", MAN.start_url === "/mini-seoul/" && MAN.scope === "/mini-seoul/" && MAN.display === "standalone");
}

/* ⑤ 보존 — v2.3.1 · v2.3.0 · v2.2.x · 📲 앱 설치 · SW malmunclick-v2.3.2 · ₩0 */
{
  const TOWN = src("pages/TownPage.jsx");
  const SW = read("public/sw.js");
  ok("⑤ v2.3.1 바닥 터치 이동 그대로 — planTownTapWalk · tapPathRef · town-tap-ripple", TOWN.includes("planTownTapWalk") && TOWN.includes("tapPathRef.current") && TOWN.includes('data-testid="town-tap-ripple"'));
  ok("⑤ v2.3.0 오답 맞춤 학습·보상 그대로 — TownRoleplay · rewardTownRoleplay", TOWN.includes("<TownRoleplay") && TOWN.includes("rewardTownRoleplay") && exists("src/lib/townMastery.js") && exists("src/lib/townVariation.js"));
  ok("⑤ 📲 앱 설치 버튼 그대로 · 🔊 효과음 토글 그대로 · 🚇 지하철 4구역 그대로", TOWN.includes("<MiniSeoulInstallButton />") && TOWN.includes('data-testid="town-sound-toggle"') && TOWN.includes("TOWN_DISTRICTS.map((d) => {"));
  // v2.3.3 에서 캐시 이름만 malmunclick-v2.3.3 으로 올라간다(v2.3.2 기능은 그대로) — v2.3.2 이상을 허용한다
  ok("⑤ SW 캐시 malmunclick-v2.3.2+ (이전 v2.3.1 캐시 문자열 없음)", /const CACHE = 'malmunclick-v2\.3\.[2-9]';/.test(SW) && !SW.includes("const CACHE = 'malmunclick-v2.3.1';"));
  ok("⑤ SW v2.3.2 변경 주석 — 공유 버튼 · townShare · town_share · malmunclick-v2.3.2", SW.includes("(v2.3.2)") && SW.includes("공유 버튼") && SW.includes("townShare") && SW.includes("town_share") && SW.includes("malmunclick-v2.3.2") && SW.includes("navigator.share"));
  ok("⑤ SW 이전 버전 주석 보존 — (v2.3.1)(v2.3.0)(v2.2.2)(v2.2.0)(v2.1.0)(v1.3.1)(v1.3.0)", ["(v2.3.1)", "(v2.3.0)", "(v2.2.2)", "(v2.2.0)", "(v2.1.0)", "(v1.3.1)", "(v1.3.0)"].every((v) => SW.includes(v)));
  ok("⑤ SW CORE 그대로 — mini-seoul/ · manifest · 아이콘", SW.includes("'./mini-seoul/'") && SW.includes("'./mini-seoul/manifest.json'") && SW.includes("'./mini-seoul/icon-192.png'"));
  ok("⑤ ₩0 · 안전 — townShare.js·v2.3.2 주석에 결제·서버 호출 없음", !/payment|checkout|stripe|결제 요청|http:\/\//i.test(SW.slice(0, SW.indexOf("(v2.3.1)"))) && SW.includes("₩0"));
  ok("⑤ 새 의존성 0 — package.json 에 공유 라이브러리 추가 없음", !/react-share|share-button|addtoany/i.test(read("package.json")));
}

if (fails.length) {
  console.log(`\n📤 미니 서울 v2.3.2 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`📤 미니 서울 v2.3.2 공유 버튼(📤 공유 · 한·영 자동 · OS 공유 시트/링크 복사 · SW malmunclick-v2.3.2) 회귀 테스트: ${pass}/${pass} PASS`);
