// 2027-01-01 ✨ 말문클릭 듀오링고식 첫 화면 · 2027 학생 화면 「다음 1단계」 강조 회귀 테스트
//   node qa-gate/duolingo-home-tests.mjs
//  ① 방문자 첫 화면 — 한 줄 소개 + 큰 주 버튼 1개(▶ 지금 1분 게임 해 보기 → #/games/hangul-roulette)
//     + 작은 보조 링크 1개(2027 학생 로그인 → #/login?returnTo=%2Fmy-learning) + v1.3.0 미니 서울 간판 링크 1개(→ /town) · 첫 화면(visitor-catch-hero)에는 카드가 없다
//  ② [전체 게임·메뉴 보기] 접힘(기본 닫힘) 안에 기존 큰 카드 4개 · 자격증/취업센터 · 기존 홈 섹션(children) 100% 보존
//  ③ i18n p30 — 10개 언어 모두 빈 값 0 · ko/en 정확 문구 · 비한국어 한글 누출 0
//  ④ i18n p28 — 새 키 8개가 ko/en 키 일치 · EN 한글 누출 0 · 10개 언어 채움
//  ⑤ Class60Section — 다음 1단계만 next 강조(펄스) · 완료는 작은 ✓ · 5단계 후기 폼은 다음 차례/펼침일 때만
//  ⑥ SW malmunclick-v1.1.93+ · 기존 라우트 유지 · ₩0(유료 API 0)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { P30_TRANSLATIONS, P30_LANG_ORDER } from "../src/i18n/p30-visitor-catch-translations.js";
import { P28_TRANSLATIONS } from "../src/i18n/p28-class60-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

const hero = src("components/home/VisitorCatchHero.jsx");
const home = src("pages/Home.jsx");
const c60 = src("components/student/Class60Section.jsx");
const app = src("App.jsx");
const sw = read("public/sw.js");

/* ① 첫 화면 — 버튼 2개만 */
{
  const heroSection = hero.slice(hero.indexOf('data-testid="visitor-catch-hero"'), hero.indexOf('data-testid="home-more"'));
  ok("① 큰 주 버튼 1개 — data-testid catch-play-btn → /games/hangul-roulette", hero.includes('data-testid="catch-play-btn"') && /to="\/games\/hangul-roulette"/.test(hero));
  ok("① 작은 보조 링크 1개 — 2027 학생 로그인 → /login?returnTo=%2Fmy-learning", hero.includes('data-testid="catch-login-link"') && hero.includes('const LOGIN_RETURN_TO = "/login?returnTo=%2Fmy-learning"'));
  ok("① 한 줄 소개 — catch-intro (h1, p30.catch.title)", hero.includes('data-testid="catch-intro"') && hero.includes('t("p30.catch.title")'));
  ok("① hero 안에는 주 버튼·보조 링크만 (큰 카드·자격증 띠 없음)", !heroSection.includes("catch-card-grid") && !heroSection.includes("home-career-strip") && !heroSection.includes("catch-card-roulette"));
  ok("① hero 버튼 = 주 버튼 1 + 로그인 링크 1 + v1.3.0 미니 서울 간판 링크 1 (Link 3 · 버튼 태그 0)", (heroSection.match(/data-testid="catch-(play-btn|login-link|mini-seoul-btn)"/g) || []).length === 3 && !/<button/.test(heroSection) && (heroSection.match(/<Link/g) || []).length === 3, String((heroSection.match(/<Link/g) || []).length));
  ok("① v1.3.0 미니 서울 (Mini Seoul) 간판 링크 — 홈 첫 화면 · /town 직행", heroSection.includes('data-testid="catch-mini-seoul-btn"') && heroSection.includes('to="/town"') && heroSection.includes('t("p30.catch.miniSeoulBtn")'));
  ok("① 접힘 기본 닫힘 — moreOpen 초기값 false", /useState\(false\)/.test(hero) && hero.includes("const [moreOpen, setMoreOpen] = useState(false)"));
}

/* ② 접힘 안 보존 100% */
{
  const panel = hero.slice(hero.indexOf('data-testid="home-more-panel"'));
  ok("② [전체 게임·메뉴 보기] 토글 유지 (home-more-toggle · home-more-panel)", hero.includes('data-testid="home-more-toggle"') && hero.includes('data-testid="home-more-panel"'));
  ok("② 기존 큰 카드 4개 + 시트 5옵션 그대로 보존", ["catch-card-grid", "catch-card-roulette", "catch-card-spelling", "catch-card-speed", "catch-card-world", "catch-opt-defense", "catch-opt-lingo", "catch-opt-rain", "catch-opt-cafe", "catch-opt-read"].every((id) => hero.includes(`"${id}"`)));
  ok("② 카드 그리드·자격증 띠·취업센터는 접힘 패널 안", panel.includes('data-testid="catch-card-grid"') && panel.includes('data-testid="home-career-strip"') && panel.includes('data-testid="home-cert-guide-link"') && panel.includes('data-testid="home-career-center-link"'));
  ok("② 기존 홈 섹션(children) 100% 보존 — {children} 패널 안 + Home.jsx変わらず", panel.includes("{children}") && ["InstantQuizHero", "LandingHero", "HomeRecruit2027Banner", "Home3dTownSection", "HomeTextbookPreview", "InstantPlaySection", "LandingReviews", "HomeFinalCta"].every((n) => home.includes(`<${n}`)));
  ok("② 다운로드(앱 설치) 버튼 — 기존 홈 섹션(InstantQuizHero) 안 그대로", src("components/home/InstantQuizHero.jsx").includes("InstallAppButton"));
  ok("② 스피드/3D 선택 시트 유지", hero.includes("SHEETS") && hero.includes('setSheet("speed")') && hero.includes('setSheet("world")'));
}

/* ③ i18n p30 — 10개 언어 */
{
  const rows = Object.keys(P30_TRANSLATIONS.ko.catch);
  const val = (lang, key) => P30_TRANSLATIONS[lang]?.catch?.[key];
  const missingKeys = [];
  for (const l of P30_LANG_ORDER) for (const k of rows) if (typeof val(l, k) !== "string") missingKeys.push(`${l}.${k}`);
  ok("③ p30 10개 언어 모두 같은 키 세트", missingKeys.length === 0, missingKeys.slice(0, 4).join(","));
  const empty = [];
  for (const k of rows) for (const l of P30_LANG_ORDER) { if (!String(val(l, k) ?? "").trim()) empty.push(`${l}.${k}`); }
  ok("③ p30 10개 언어 빈 값 0", empty.length === 0, empty.slice(0, 6).join(","));
  ok("③ ko 정확 문구 — 게임으로 한국어, 1분이면 돼요! · ▶ 지금 1분 게임 해 보기 · 2027 학생 로그인 · 📂 전체 게임·메뉴 보기",
    val("ko", "title") === "게임으로 한국어, 1분이면 돼요!" && val("ko", "playBtn") === "▶ 지금 1분 게임 해 보기" && val("ko", "loginBtn") === "2027 학생 로그인" && val("ko", "more") === "📂 전체 게임·메뉴 보기",
    JSON.stringify([val("ko", "title"), val("ko", "playBtn"), val("ko", "loginBtn"), val("ko", "more")]));
  ok("③ en 정확 문구 — Learn Korean with 1-minute games! · ▶ Play a 1-Min Game Now · 2027 Student Login · 📂 See All Games & Menu",
    val("en", "title") === "Learn Korean with 1-minute games!" && val("en", "playBtn") === "▶ Play a 1-Min Game Now" && val("en", "loginBtn") === "2027 Student Login" && val("en", "more") === "📂 See All Games & Menu",
    JSON.stringify([val("en", "title"), val("en", "playBtn"), val("en", "loginBtn"), val("en", "more")]));
  const leaked = [];
  for (const l of P30_LANG_ORDER) {
    if (l === "ko") continue;
    for (const k of ["title", "playBtn", "loginBtn", "myStudyBtn", "more", "moreClose"]) {
      if (/[가-힣]/.test(String(val(l, k)))) leaked.push(`${l}.${k}`);
    }
  }
  ok("③ 비한국어(en 포함 9개 언어) 첫 화면 문구에 한글 누출 0", leaked.length === 0, leaked.slice(0, 6).join(","));
  ok("③ 새 키 loginBtn · myStudyBtn 이 10개 언어 모두 있음", ["loginBtn", "myStudyBtn"].every((k) => P30_LANG_ORDER.every((l) => String(val(l, k) ?? "").trim().length > 0)));
}

/* ④ i18n p28 — 새 키 */
{
  const NEW = ["nextStripLabel", "nextBadge", "nextReviewCta", "allDoneBadge", "openReviewBtn", "viewReviewBtn", "closeReviewBtn", "step5WaitHint"];
  const koK = Object.keys(P28_TRANSLATIONS.ko.class60).sort().join("|");
  const enK = Object.keys(P28_TRANSLATIONS.en.class60).sort().join("|");
  ok("④ p28 ko·en 키 완전 일치", koK === enK);
  ok("④ p28 새 키 8개 ko·en 빈 값 0", NEW.every((k) => String(P28_TRANSLATIONS.ko.class60[k] || "").trim() && String(P28_TRANSLATIONS.en.class60[k] || "").trim()));
  ok("④ p28 EN 새 키 한글 누출 0", NEW.every((k) => !/[가-힣]/.test(String(P28_TRANSLATIONS.en.class60[k]))), NEW.filter((k) => /[가-힣]/.test(String(P28_TRANSLATIONS.en.class60[k]))).join(","));
  const miss10 = [];
  for (const l of P30_LANG_ORDER) for (const k of NEW) if (!String(P28_TRANSLATIONS[l]?.class60?.[k] || "").trim()) miss10.push(`${l}.${k}`);
  ok("④ p28 새 키 8개 10개 언어 빈 값 0", miss10.length === 0, miss10.slice(0, 6).join(","));
  ok("④ ko 다음 1단계 배지 = 👉 지금 이것만 누르세요!", P28_TRANSLATIONS.ko.class60.nextBadge === "👉 지금 이것만 누르세요!");
  ok("④ en 다음 1단계 배지 = 👉 Just tap this one now!", P28_TRANSLATIONS.en.class60.nextBadge === "👉 Just tap this one now!");
  const leak10 = [];
  for (const l of P30_LANG_ORDER) if (!["ko", "ja"].includes(l)) for (const k of NEW) if (/[가-힣]/.test(String(P28_TRANSLATIONS[l]?.class60?.[k] || ""))) leak10.push(`${l}.${k}`);
  ok("④ p28 새 키 비한국어 8개 언어 한글 누출 0", leak10.length === 0, leak10.slice(0, 6).join(","));
}

/* ⑤ Class60Section — 다음 1단계만 크게 */
{
  ok("⑤ nextStepNo = 1→2→3→4 중 첫 미완료, 다 했으면 5(후기), 다 되면 null", c60.includes("const nextStepNo = useMemo") && c60.includes("for (const n of [1, 2, 3, 4])") && c60.includes("return doneStepsForDay.includes(5) ? null : 5;"));
  ok("⑤ 화면 맨 위 다음 1단계 띠 — class60-next-strip / class60-next-cta", c60.includes('data-testid="class60-next-strip"') && c60.includes('data-testid="class60-next-cta"') && c60.includes("p28.class60.nextStripLabel"));
  ok("⑤ 다음 1단계 카드 — data-state next + 배지 + 큰 CTA(nextCtaCls ≥64px)", c60.includes('data-state="next"') && c60.includes('data-testid="class60-next-step-badge"') && /nextCtaCls = "mt-2\.5 flex min-h-\[64px\]/.test(c60));
  ok("⑤ 완료한 단계 — 작은 ✓ 한 줄 (done 카드)", c60.includes('data-state="done"') && c60.includes('text-[13px] font-black leading-tight text-emerald-900'));
  ok("⑤ 은은한 펄스 하이라이트 + prefers-reduced-motion 존중", c60.includes("@keyframes kcfClass60Next") && c60.includes(".kcf-class60-next { animation: kcfClass60Next") && c60.includes("prefers-reduced-motion"));
  ok("⑤ 완료하면 다음 1단계로 부드럽게 이동 (scrollIntoView)", c60.includes('scrollIntoView({ behavior: "smooth", block: "start" })'));
  ok("⑤ 5단계 후기 폼 — 다음 차례/펼침일 때만, 그 전에는 [후기 쓰기] 토글", c60.includes("const reviewFormVisible = reviewIsNext || reviewOpen;") && c60.includes('data-testid="class60-step-5-toggle"') && c60.includes("p28.class60.openReviewBtn") && c60.includes("p28.class60.viewReviewBtn"));
  ok("⑤ 기존 testid·저장 로직 그대로 (데이터 스키마·컬렉션 변경 0 — 서비스 호출만, 직접 쓰기 0)", ["class60-step-${step.no}-link", "class60-step-${step.no}-done", "class60-step-5", "class60-summary", "class60-save", "class60-video-url", "class60-sns-consent", "class60-review-text", "class60-save-notice"].every((s) => c60.includes(s)) && c60.includes("saveClass60Review({") && !/setDoc\(|addDoc\(|collection\(/.test(c60));
  ok("⑤ localStorage 체크 키 그대로 (kcf_class60_checks_v1)", c60.includes('const CHECKS_KEY = "kcf_class60_checks_v1";'));
  ok("⑤ 유료 API 호출 0 (₩0)", !/generativelanguage|openai|gemini|stripe/i.test(c60) && !/generativelanguage|openai|gemini|stripe/i.test(hero));
}

/* ⑥ SW · 라우트 */
{
  const m = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑥ SW malmunclick-v1.1.93+", !!m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 93)))), m && m[0]);
  ok("⑥ SW 변경 주석 — 듀오링고식 첫 화면 · 다음 1단계", sw.includes("듀오링고식 첫 화면") && sw.includes("지금 이것만 누르세요") && sw.includes("Play a 1-Min Game Now"));
  ok("⑥ 기존 라우트 그대로 — /games/hangul-roulette · /login · /my-learning · /recruit-2027 · /games · /career-center · /games/spelling-bee · /games/lingo-match",
    ["/games/hangul-roulette", "/login", "/my-learning", "/recruit-2027", "/games", "/career-center", "/games/spelling-bee", "/games/lingo-match", "/games/satoori-roulette", "/games/kdrama-tone"].every((p) => app.includes(`path="${p}"`)));
}

if (fails.length) {
  console.log(`\n✨ 듀오링고식 첫 화면·다음 1단계 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`✨ 듀오링고식 첫 화면·다음 1단계 회귀 테스트: ${pass}/${pass} PASS`);
