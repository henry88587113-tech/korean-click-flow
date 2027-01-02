/**
 * career-center-tests.mjs — 💼 말문클릭 취업센터 경기데이터드림 실측 데이터 · 상단 4탭 회귀 테스트
 *   (2026-12-30 · malmunclick-v1.1.83)
 *
 *   · auto.json(외국인 채용 86건) · support.json(지원정책·비자·교원 14건) · centers.json(센터 45곳 · 대표자/센터장 실명 0)
 *   · 상단 4탭(외국인 채용 · 지원정책·비자·교원 · 외국인·다문화 센터 · 해외·원격 공식 링크) · 시군 필터
 *   · 기존 법적 고지 유지(등록민간자격 제2022-005474 · 무료 정보 서비스 · 채용/알선 주체 아님) · 금지어 0
 *   · 키 노출 0% (openapi.gg.go.kr · KEY= 없음) · 수집기 UA/필터/중복 제거 · 워크플로우 매일 06:00 KST
 *   · SW malmunclick-v1.1.83
 *
 *   node qa-gate/career-center-tests.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CAREER_CENTERS_PATH,
  CAREER_GLOBAL_LINKS,
  CAREER_PORTALS,
  CAREER_SUPPORT_PATH,
  normalizeCenter,
  normalizeSupportItem,
  sigunguOf,
} from "../src/lib/careerCenter.js";
import { P18_TRANSLATIONS } from "../src/i18n/p18-phase3-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const readJson = (p) => JSON.parse(read(p));

let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? ` — ${detail}` : ""}`);
};

const LANGS10 = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];
const auto = readJson("public/content/career-jobs/auto.json");
const support = readJson("public/content/career-jobs/support.json");
const centers = readJson("public/content/career-jobs/centers.json");
const page = read("src/pages/CareerCenterPage.jsx");
const sw = read("public/sw.js");
const collector = read("scripts/collect-career-jobs.mjs");
const workflow = read(".github/workflows/career-jobs-daily.yml");
const careerI18n = JSON.stringify(Object.fromEntries(LANGS10.map((l) => [l, P18_TRANSLATIONS[l].career])));
const koCareer = P18_TRANSLATIONS.ko.career;

/* ① auto.json — 외국인 채용 (오늘 실측 86건) */
{
  ok("① auto.json 구조 — count = jobs.length · 50건 이상", Number.isInteger(auto.count) && auto.count === auto.jobs.length && auto.count >= 50, `count=${auto.count}`);
  ok("① updatedAt · source=gg_jobaba", !!auto.updatedAt && auto.source === "gg_jobaba");
  const uniq = new Set(auto.jobs.map((j) => `${j.company}|${j.title}|${j.source_url}`));
  ok("① (기업명, 공고명, URL) 중복 0", uniq.size === auto.jobs.length, `${uniq.size}/${auto.jobs.length}`);
  ok("① 모든 공고 원문 링크 http(s) · 마감일 형식", auto.jobs.every((j) => /^https?:\/\//.test(j.source_url) && (!j.deadline || /^\d{4}-\d{2}-\d{2}$/.test(j.deadline))));
  ok("① 지역은 경기 접두(경기 알약 필터 작동)", auto.jobs.filter((j) => j.region).every((j) => j.region.startsWith("경기 ")));
  ok("① 급여·마감일·원문 링크 필드 보존", auto.jobs.some((j) => j.salary_summary) && auto.jobs.some((j) => j.deadline) && auto.jobs.every((j) => j.apply_url));
  ok("① 연락처(이메일·전화) 누출 0", !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(JSON.stringify(auto.jobs)));
  ok("① 자동 수집 표시(auto=true · active=true)", auto.jobs.every((j) => j.auto === true && j.active === true));
}

/* ② support.json — 지원정책·비자·교원 */
{
  ok("② support.json 구조 — count = items.length · 5건 이상", support.count === support.items.length && support.count >= 5, `count=${support.count}`);
  ok("② kind 는 policy / public 만", support.items.every((i) => i.kind === "policy" || i.kind === "public"));
  ok("② 모든 항목 http(s) 원문 링크", support.items.every((i) => /^https?:\/\//.test(i.url)));
  ok("② 외국인·비자 지원정책 포함", support.items.some((i) => i.kind === "policy"));
  ok("② 한국어교육·세종학당·교원 등 공공 채용 포함", support.items.some((i) => i.kind === "public"));
  ok("② 항목 id 유일", new Set(support.items.map((i) => i.id)).size === support.items.length);
}

/* ③ centers.json — 외국인·다문화 센터 45곳 (대표자/센터장 실명 0) */
{
  ok("③ centers.json 45곳 — 외국인 14 + 가족 31", centers.count === 45 && centers.centers.length === 45
    && centers.centers.filter((c) => c.kind === "foreigner").length === 14
    && centers.centers.filter((c) => c.kind === "family").length === 31, `count=${centers.count}`);
  const allow = new Set(["id", "kind", "name", "sigungu", "address", "phone", "source", "collected_at"]);
  ok("③ 필드 화이트리스트만 (기관명·시군·주소·전화)", centers.centers.every((c) => Object.keys(c).every((k) => allow.has(k))));
  const ctrText = JSON.stringify(centers);
  ok("③ 대표자/센터장 실명 필드 0 (REPRSNTV_NM·CENTRCHEF_NM)", !/REPRSNTV|CENTRCHEF|대표자|센터장/i.test(ctrText));
  ok("③ 전화·주소 필드 — 전화 숫자만(tel 안전) · 45곳 전화번호 있음", centers.centers.every((c) => c.phone && /^[\d()+-]+$/.test(c.phone)) && centers.centers.every((c) => c.address.length > 0));
  ok("③ 시군 필터 가능 — 시군 >= 20곳", new Set(centers.centers.map((c) => c.sigungu).filter(Boolean)).size >= 20);
}

/* ④ 키 노출 0% — 정적 JSON·페이지·i18n 어디에도 openapi 키 없음 */
{
  const all = read("public/content/career-jobs/auto.json") + read("public/content/career-jobs/support.json")
    + read("public/content/career-jobs/centers.json") + page + careerI18n;
  ok("④ 공개 산출물에 openapi.gg.go.kr · KEY= 노출 0 (키 노출 0%)", !/openapi\.gg\.go\.kr|(?:^|[^A-Za-z_])KEY=|api[_-]?key\s*[:=]\s*['"][A-Za-z0-9]/.test(all));
  ok("④ 수집기 — 키 하드코딩 0 (환경변수만 사용)", collector.includes("process.env.DATA_GG_GO_KR_API_KEY") && !/KEY\s*=\s*['"][A-Za-z0-9]{8,}['"]/.test(collector));
}

/* ⑤ 상단 4탭 UI + 기존 문구 100% 유지 */
{
  ok("⑤ TABS 4개 정의 (jobs·support·centers·global)", ["jobs", "support", "centers", "global"].every((id) => page.includes(`id: "${id}"`)));
  ok("⑤ 탭 버튼 data-testid career-tab-* · aria-selected", page.includes("career-tab-${tb.id}") && page.includes("career-tab-count-${tb.id}") && page.includes('aria-selected='));
  ok("⑤ 4개 패널 — jobs·support·centers·global", ["career-jobs", "career-panel-support", "career-panel-centers", "career-panel-global"].every((id) => page.includes(id)));
  ok("⑤ 시군 필터 2개(채용 · 센터)", page.includes("career-sigungu-filter") && page.includes("career-center-sigungu-filter"));
  ok("⑤ 카드 — 원문 링크 · 급여 · 마감일 · 전화", page.includes("career-job-apply") && page.includes("salaryLabel") && page.includes("jobDeadline") && page.includes("career-center-phone"));
  ok("⑤ 지원정책·교원 카드 · 해외 공식 링크 카드", page.includes('data-testid="career-support-card"') && page.includes("career-global-link-${g.id}"));
  ok("⑤ 해외·원격 공식 링크 4곳 https", CAREER_GLOBAL_LINKS.length === 4 && CAREER_GLOBAL_LINKS.every((g) => /^https:\/\//.test(g.url))
    && CAREER_GLOBAL_LINKS.some((g) => g.url.includes("worldjob.or.kr")) && CAREER_GLOBAL_LINKS.some((g) => g.url.includes("kotra.or.kr")));
  ok("⑤ 해외 탭 — 취업 알선·약속 아님 안내", page.includes("career-global-notice") && /약속하지 않아요/.test(koCareer.globalNotice));
  ok("⑤ 기존 법적 고지 유지 — 등록민간자격 제2022-005474 · 무료 정보 서비스 · 채용·알선 주체 아님",
    koCareer.certGuideLink.includes("2022-005474") && koCareer.disclaimer.includes("무료 정보 서비스") && koCareer.disclaimer.includes("채용·알선 주체가 아니며"));
  ok("⑤ 기존 공식 외국인 채용 포털 5곳 유지", CAREER_PORTALS.length === 5 && page.includes("career-portals"));
  ok("⑤ 금지어 0 (e스포츠 · 취업 보장 · 국가공인)", !/e스포츠|취업 보장|취업보장|국가공인/.test(page + careerI18n));
  ok("⑤ 경로 상수 — support.json · centers.json", CAREER_SUPPORT_PATH === "content/career-jobs/support.json" && CAREER_CENTERS_PATH === "content/career-jobs/centers.json");
}

/* ⑥ 순수 함수 */
{
  ok("⑥ sigunguOf — '경기 화성시'→화성시 · '경기 남양주시,의정부시'→남양주시", sigunguOf("경기 화성시") === "화성시" && sigunguOf("경기 남양주시,의정부시") === "남양주시" && sigunguOf("") === "");
  const c = normalizeCenter({ name: "수원시 외국인주민센터", kind: "foreigner", sigungu: "수원시", phone: "031-223-0075", address: "경기도 수원시" }, "c1");
  ok("⑥ normalizeCenter — tel 안전 전화", c && c.phone === "031-223-0075" && c.kind === "foreigner");
  ok("⑥ normalizeSupportItem — http(s) url 필수", !!normalizeSupportItem({ title: "t", url: "https://job.gg.go.kr/x" }) && normalizeSupportItem({ title: "t", url: "javascript:alert(1)" }) === null);
}

/* ⑦ i18n 10개 언어 — 새 탭 키 존재 · 한글 누출 0 */
{
  const newKeys = ["tabsTitle", "tabJobs", "tabSupport", "tabCenters", "tabGlobal", "supportTitle", "centersTitle", "globalTitle", "globalNotice"];
  for (const l of LANGS10) {
    const c = P18_TRANSLATIONS[l].career;
    const miss = newKeys.filter((k) => !c[k]);
    ok(`⑦ ${l} career 4탭 키 9개`, miss.length === 0, miss.join(","));
    if (l !== "ko") ok(`⑦ ${l} 한글 누출 0`, !/[가-힣]/.test(JSON.stringify(c)));
  }
}

/* ⑧ 수집기 · GitHub Actions */
{
  ok("⑧ 수집기 UA 필수 헤더", collector.includes("Mozilla/5.0 (malmunclick career center bot"));
  ok("⑧ PBANC_CONT=외국인 · pSize 500", collector.includes("PBANC_CONT=") && collector.includes("PAGE_SIZE = 500"));
  ok("⑧ (기업명, 공고명, URL) 중복 제거", collector.includes("byKey") && collector.includes("source_url"));
  ok("⑧ 센터 화이트리스트 — 실명 필드 미저장", collector.includes("REPRSNTV_NM") && collector.includes("CENTRCHEF_NM") && !collector.includes("...row"));
  ok("⑧ 키 없으면 안전 종료 0", collector.includes("DATA_GG_GO_KR_API_KEY") && collector.includes("GG_OPENAPI_KEY") && collector.includes("JSON 변경 없음"));
  ok("⑧ 워크플로우 — 3개 JSON 커밋 · 매일 06:00 KST · 시크릿 GG_OPENAPI_KEY",
    workflow.includes("auto.json") && workflow.includes("support.json") && workflow.includes("centers.json")
    && /cron:\s*"0 21 \* \* \*"/.test(workflow) && workflow.includes("secrets.GG_OPENAPI_KEY"));
}

/* ⑨ SW malmunclick-v1.1.83 */
{
  const m = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑨ SW malmunclick-v1.1.83", !!m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 83)))), m && m[0]);
  ok("⑨ SW 변경 주석 — v1.1.83 취업센터 상단 4탭 · 경기데이터드림 실측 데이터", sw.includes("v1.1.83") && sw.includes("취업센터 상단 4탭") && sw.includes("경기데이터드림 실측 데이터"));
}

if (fails.length) {
  console.log(`\n💼 취업센터 경기데이터드림 4탭 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`💼 취업센터 경기데이터드림 4탭 회귀 테스트: ${pass}/${pass} PASS`);
