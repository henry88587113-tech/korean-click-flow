// 2026-12-29 🎬 2027 시작 안내 영상(90초) 배너 — 마이페이지 최상단 회귀 테스트
//   node qa-gate/onboarding-video-tests.mjs
//
//  ① i18n p29 ko/en 키 일치 · {자리표시자} 0 · EN 한글 누출 0(언어 토글 라벨 제외) · ko/en 모두 4줄 요약 포함
//  ② locales 병합 — p29.onboardingVideo 가 ko/en 에 들어갔는지
//  ③ 배선 — StudentDashboard 가 OnboardingVideoBanner 를 Class60Section 보다 위에 렌더
//  ④ 컴포넌트 — data-testid 핵심 · 1탭 버튼(target=_blank rel=noopener) · 언어 토글 · 한국어 우선/English 우선
//  ⑤ 링크 — https · Drive 공개 링크 · 코리언클릭 톡 링크
//  ⑥ SW malmunclick-v1.1.69 + 변경 주석 · 유료 API 0 · Storage 업로드 0
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { P29_TRANSLATIONS } from "../src/i18n/p29-onboarding-video-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

/* ① i18n p29 ko/en 키 일치 */
{
  const ko = P29_TRANSLATIONS.ko?.onboardingVideo || {};
  const en = P29_TRANSLATIONS.en?.onboardingVideo || {};
  const koKeys = Object.keys(ko).sort().join(",");
  const enKeys = Object.keys(en).sort().join(",");
  ok("① ko/en 키 일치", koKeys === enKeys && koKeys.length > 0, `${koKeys} | ${enKeys}`);
  const flat = (o) => Object.values(o).map(String);
  const koHangulMissing = flat(ko).filter((v) => !/[가-힣]/.test(v));
  ok("① ko 모든 문구에 한글", koHangulMissing.length === 0, koHangulMissing.join(" | ").slice(0, 120));
  const enHangulLeak = Object.entries(en)
    .filter(([k]) => k !== "otherLangToggle")
    .filter(([, v]) => /[가-힣]/.test(String(v)))
    .map(([k]) => k);
  ok("① EN 한글 누출 0 (언어 토글 라벨 제외)", enHangulLeak.length === 0, enHangulLeak.join(","));
  ok("① ko/en 자리표시자({}) 없음", [...flat(ko), ...flat(en)].every((v) => !/\{[^}]+\}/.test(v)));
  for (const lang of ["ko", "en"]) {
    const o = P29_TRANSLATIONS[lang].onboardingVideo;
    ok(`① ${lang} 4줄 요약 키(item1~4)`, ["item1", "item2", "item3", "item4"].every((k) => o[`${k}Title`] && o[`${k}Desc`]));
    ok(`① ${lang} ① KoreanClick Talk 포함`, /KoreanClick Talk|코리언클릭 톡/.test(o.item1Title));
    ok(`① ${lang} ② Level Test (30 Qs) 포함`, /Level Test \(30 Qs\)|레벨테스트 \(30문항\)/.test(o.item2Title));
    if (lang === "en") {
      ok(`① en ③ 3×/week 60-min + Day 1/2/3 Game Clip (My Page Step 5) 포함`, /3×\/week 60-min/.test(o.item3Title) && /Day 1\/2\/3 Game Clip/.test(o.item3Title) && /My Page Step 5/.test(o.item3Desc));
      ok(`① en ④ KO·EN Speak 5 min EVERY DAY 포함`, /KO·EN Speak/.test(o.item4Title) && /5 min EVERY DAY/.test(o.item4Title));
    } else {
      ok("① ko ③ 주 3회 60분 + Day 1/2/3 게임 영상 + Step 5", /주 3회 60분/.test(o.item3Title) && /Day 1\/2\/3/.test(o.item3Title) && /Step 5/.test(o.item3Desc));
      ok("① ko ④ 한영 입트임 — 매일 5분", /한영 입트임/.test(o.item4Title) && /매일 5분/.test(o.item4Title));
    }
    ok(`① ${lang} 영상 버튼 · 안내 문구 있음`, !!o.watchBtn && !!o.watchHint && !!o.title);
  }
}

/* ② locales 병합 */
{
  const locales = src("i18n/locales/index.js");
  ok("② locales/index.js — P29_TRANSLATIONS import + deep-merge", locales.includes('import { P29_TRANSLATIONS } from "../p29-onboarding-video-translations"') && locales.includes("const p29 = P29_TRANSLATIONS[lang] ? { p29: P29_TRANSLATIONS[lang] } : {}") && locales.includes("p28, p29, battle"));
  ok("② 병합 배열에 p29 위치 — p28 다음", locales.indexOf("p28, p29") > locales.indexOf("const p29"));
  ok("② p29 는 ko·en 만 (다른 언어는 en 폴백)", Object.keys(P29_TRANSLATIONS).sort().join(",") === "en,ko");
}

/* ③ 배선 */
{
  const dash = src("pages/StudentDashboard.jsx");
  ok("③ StudentDashboard — OnboardingVideoBanner import", dash.includes('import OnboardingVideoBanner from "@/components/student/OnboardingVideoBanner"'));
  ok("③ StudentDashboard — Class60Section 보다 위에 렌더", dash.indexOf("<OnboardingVideoBanner />") > 0 && dash.indexOf("<OnboardingVideoBanner />") < dash.indexOf("<Class60Section />"));
}

/* ④ 컴포넌트 */
{
  const comp = src("components/student/OnboardingVideoBanner.jsx");
  ok("④ data-testid 핵심", ["onboarding-video-banner", "onboarding-video-title", "onboarding-video-items", "onboarding-video-item-${i + 1}", "onboarding-video-btn", "onboarding-video-talk-link", "onboarding-video-other-toggle", "onboarding-video-other"].every((id) => comp.includes(id)));
  ok("④ 1탭 버튼 — 새 창 + noopener", comp.includes('href={KC2027_GUIDE_VIDEO_URL}') && comp.includes('target="_blank"') && comp.includes('rel="noopener noreferrer"'));
  ok("④ 한국어 사용자 → ko 먼저, 그 밖 → en 먼저", comp.includes('const isKo = lang === "ko"') && comp.includes("isKo ? P29_TRANSLATIONS.ko.onboardingVideo : P29_TRANSLATIONS.en.onboardingVideo"));
  ok("④ 다른 언어 토글 (aria-expanded · showOther)", comp.includes("aria-expanded=") && comp.includes("showOther ?"));
  ok("④ 4줄 요약 ITEM_KEYS · data-lang-primary", comp.includes('const ITEM_KEYS = ["item1", "item2", "item3", "item4"]') && comp.includes("data-lang-primary="));
}

/* ⑤ 링크 */
{
  const comp = src("components/student/OnboardingVideoBanner.jsx");
  const m = comp.match(/KC2027_GUIDE_VIDEO_URL =\s*\n?\s*"(https:\/\/[^"]+)"/);
  ok("⑤ 영상 링크 https", !!m && m[1].startsWith("https://"));
  ok("⑤ 영상 링크 — 비로그인 공개 호스팅(GitHub Pages · mp4)", !!m && m[1] === "https://henry88587113-tech.github.io/kc2027-guide/kc2027_onboarding_v2_9x16.mp4", m && m[1]);
  ok("⑤ 코리언클릭 톡 링크", /KC2027_TALK_URL =\s*\n?\s*"https:\/\/henry88587113-tech\.github\.io\/koreanclick-talk\/"/.test(comp));
}

/* ⑥ SW · ₩0 */
{
  const sw = read("public/sw.js");
  const m = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑥ SW malmunclick-v1.1.69 이상 (현재 v1.1.70 · 2026-12-29 스펠링 비)", !!m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 69)))), m && m[0]);
  ok("⑥ SW 변경 주석 — 안내 영상(90초) 배너", sw.includes("2027 시작 안내 영상(90초) 배너") && sw.includes("p29(onboardingVideo)"));
  const comp = src("components/student/OnboardingVideoBanner.jsx");
  const p29 = src("i18n/p29-onboarding-video-translations.js");
  const paidRe = /generativelanguage|openai|gemini|stripe|firebase\/storage|uploadBytes|getDownloadURL/i;
  ok("⑥ 유료 API · Storage 업로드 0 (₩0)", !paidRe.test(comp) && !paidRe.test(p29));
  ok("⑥ 네트워크 fetch 없음 (정적 배너)", !/\bfetch\s*\(|XMLHttpRequest|axios/.test(comp));
}

if (fails.length) {
  console.log(`\n🎬 2027 시작 안내 영상 배너 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🎬 2027 시작 안내 영상 배너 회귀 테스트: ${pass}/${pass} PASS`);
