/**
 * myanmar2027-tests.mjs — 🇲🇲 미얀마 2027 전용 모집·신청 페이지 (#/recruit-mm) 회귀 테스트
 *   · p31.mm.* i18n (my · ko · en 3개 언어 키 동일 · 빈 값 0)
 *   · 법적 경계 문구 (등록민간자격 · 2022-005474 · pqi.or.kr · 공인 아님 · 취업 약속 아님)
 *   · 과대 표기·금지 표현 0 ("국가공인" · "취업 보장" · "주무부처" · "e스포츠")
 *   · 신청서 저장 태그 (track:"myanmar_2027" · src:"mm" · lang:"my") · /recruit-2027 무손상
 *   · 라우트 · Zoom 미얀마어 참여 · 5종 무료 학습 · NG vs MM 대항전 골든 타임
 *   · ⏰ 마감 2027-01-10 연장 (D-11) · 🇲🇲 미얀마 별도 집계 (관리자 카드·1탭 필터 · 공개 실시간 숫자 · 개인정보 0)
 *   · SW malmunclick-v1.1.80 · 유료 API 0 (₩0)
 *   · 🛠️ 2026-12-30 긴급 수리 (v1.1.80) — #/recruit-mm 이 전역 앱 언어를 미얀마어(my)로 오염시키지 않는다 (pageLang 로컬 상태 · 전역 setLanguage 0 · localStorage 언어 키 쓰기 0)
 *   · 🏅 2026-12-30 (v1.1.81) — 「아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!」 선별 발급·동기 부여 공지 카드 (자격증 섹션 상단 · p31.mm.boost* 3개 언어)
 *   · 📊 2026-12-30 (v1.1.82) — 관리자 2027 모집현황 🌍 글로벌 팀 · 🇲🇲 미얀마 팀 분리 KPI 카드 + 트랙 필터 3버튼 (합계 = 전체)
 *
 *   node qa-gate/myanmar2027-tests.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { P31_TRANSLATIONS } from "../src/i18n/p31-myanmar2027-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const src = (p) => read(`src/${p}`);

let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? ` — ${detail}` : ""}`);
};

const page = src("pages/RecruitMyanmarPage.jsx");
const app = src("App.jsx");
const service = src("lib/recruit2027Service.js");
const sw = read("public/sw.js");
const p31 = src("i18n/p31-myanmar2027-translations.js");
const localesIndex = src("i18n/locales/index.js");
const original = src("pages/Recruit2027Page.jsx");

/* ① i18n 3개 언어 — 키 집합 동일 · 빈 값 0 */
{
  const langs = ["ko", "en", "my"];
  const keySets = langs.map((l) => Object.keys((P31_TRANSLATIONS[l] && P31_TRANSLATIONS[l].mm) || {}).sort());
  ok("① p31 3개 언어(ko·en·my) 존재", keySets.every((k) => k.length > 40), keySets.map((k) => k.length).join("/"));
  ok("① 3개 언어 키 집합 동일", JSON.stringify(keySets[0]) === JSON.stringify(keySets[1]) && JSON.stringify(keySets[1]) === JSON.stringify(keySets[2]));
  const empty = [];
  const hangulInMy = [];
  for (const l of langs) {
    const dict = (P31_TRANSLATIONS[l] && P31_TRANSLATIONS[l].mm) || {};
    for (const [k, v] of Object.entries(dict)) {
      if (typeof v !== "string" || !v.trim()) empty.push(`${l}.${k}`);
      if (l === "my") {
        // 미얀마어 문장에 미얀마 문자(U+1000–U+109F)가 반드시 들어가야 한다 (기호·라틴만 있는 키 제외)
        if (/[A-Za-z]/.test(v) && !/[\u1000-\u109F]/.test(v)) hangulInMy.push(`my.${k}`);
      }
    }
  }
  ok("① 빈 값 0", empty.length === 0, empty.slice(0, 5).join(", "));
  ok("① 미얀마어 키에 미얀마 문자 포함(라틴 전용 문구 0)", hangulInMy.length === 0, hangulInMy.slice(0, 5).join(", "));
  // 미얀마어 문장에 한국어 조사·어미 같은 비정상 한글 누출이 없는지 (브랜드 이름 4개만 허용)
  const allowedNames = ["읽기클릭", "말문클릭", "한영 입트임", "코리언클릭 톡"];
  let myText = Object.values(P31_TRANSLATIONS.my.mm).join(" ");
  for (const n of allowedNames) myText = myText.split(n).join(" ");
  ok("① 미얀마어 문구에 한글 누출 0 (허용 브랜드명 제외)", !/[가-힣]/.test(myText), (myText.match(/[가-힣]+/g) || []).slice(0, 5).join(", "));
  ok("① locales/index.js 에 P31 병합 등록", localesIndex.includes("P31_TRANSLATIONS") && localesIndex.includes("p31: P31_TRANSLATIONS[lang]"));
}

/* ② 법적 경계 — 등록민간자격 · 공인 아님 · 취업 약속 아님 */
{
  const ko = P31_TRANSLATIONS.ko.mm;
  const en = P31_TRANSLATIONS.en.mm;
  const my = P31_TRANSLATIONS.my.mm;
  ok("② 등록민간자격 표기 (ko)", /등록민간자격/.test(ko.cert2Title + ko.certLegal1));
  ok("② 등록번호 2022-005474 표기 (3개 언어)", [ko, en, my].every((d) => d.cert2NoValue.includes("2022-005474") && d.cert2NoValue.includes("2022")));
  ok("② pqi.or.kr 공식 조회 안내 (3개 언어)", [ko, en, my].every((d) => d.cert2LookupValue.includes("pqi.or.kr")));
  ok("② 자격기본법 근거 표기 (ko)", /자격기본법/.test(ko.certLegal1));
  ok("② 공인 아님 안내 (ko)", /공인자격이 아닙니다/.test(ko.certLegal1));
  ok("② 공인 아님 안내 (en)", /NOT a government-recognized qualification/.test(en.certLegal1));
  ok("② 공인 아님 안내 (my)", /မဟုတ်ပါ/.test(my.certLegal1));
  ok("② 취업 약속 아님 안내 (ko)", /취업을 약속하지 않습니다/.test(ko.certLegal2));
  ok("② 취업 약속 아님 안내 (en)", /does not promise employment/.test(en.certLegal2));
  ok("② 1년 수료증 · 빨간 직인 안내 (ko)", /1년 수료증/.test(ko.cert1Title) && /빨간 직인/.test(ko.cert1Title));
  ok("② 수료증 vs 자격증 구분 안내 (3개 언어)", [ko, en, my].every((d) => d.certDiffTitle && d.certDiffDesc && d.certDiffDesc.length > 20));
  ok("② 2027 시범 전액 무료(0원) 안내 (ko)", /0원/.test(ko.cert2Free) && /무료/.test(ko.cert2Free));
  // 금지 과대 표현 0 — 3개 언어 + 페이지 코드 전체
  const forbidden = ["국가공인", "취업 보장", "취업보장", "주무부처", "e스포츠", "job guarantee", "guaranteed employment"];
  const all = p31 + page;
  const hit = forbidden.filter((w) => all.includes(w));
  ok("② 과대·금지 표현 0 (국가공인·취업 보장·주무부처·e스포츠)", hit.length === 0, hit.join(", "));
  ok("② 에듀스포츠 명칭 사용", /에듀스포츠/.test(ko.zoomSub) && /EduSports/.test(en.zoomSub) && /အက်ဒူစပို့/.test(my.zoomSub));
}

/* ③ 모집 페이지 내용 — 5종 무료 학습 · Zoom · 자격증/취업 · NG vs MM */
{
  const ko = P31_TRANSLATIONS.ko.mm;
  const my = P31_TRANSLATIONS.my.mm;
  const en = P31_TRANSLATIONS.en.mm;
  ok("③ 무료 AI 학습 5종 카드", ["cardRTitle", "cardMTitle", "cardITitle", "cardKTitle", "cardVTitle"].every((k) => ko[k] && en[k] && my[k]));
  ok("③ 5종 이름 — 읽기클릭·말문클릭·한영 입트임·코리언클릭 톡·3분 보이스 짝꿍", ["읽기클릭", "말문클릭", "한영 입트임", "코리언클릭 톡", "3분 보이스 짝꿍"].every((n) => page.includes(n) || JSON.stringify(ko).includes(n)));
  ok("③ 학습 카드 외부 링크 4곳", page.includes("read-click") && page.includes("malmoonclick.com") && page.includes("drive-tikitaka") && page.includes("koreanclick-talk"));
  ok("③ Zoom 미얀마어 참여 3단계", /zoomStep1Title/.test(page) && /zoomStep3Desc/.test(page) && /recruit-mm-zoom-step/.test(page));
  ok("③ 초1·70대도 3초 이해 안내 (ko)", /초등 1학년과 70대도 3초/.test(ko.zoomSub));
  ok("③ NG vs MM 대항전 제목 (3개 언어)", /나이지리아 vs 🇲🇲 미얀마/.test(ko.matchTitle) && /Nigeria vs 🇲🇲 Myanmar/.test(en.matchTitle) && /နိုင်ဂျီးရီးယား vs 🇲🇲 မြန်မာ/.test(my.matchTitle));
  ok("③ 4팀 vs 4팀 · 30분", /4팀 vs 4팀/.test(ko.matchTeams) && /30분/.test(ko.matchTeams) && /4 teams vs 4 teams/.test(en.matchTeams));
  ok("③ 골든 타임 한국 21:00 · 미얀마 18:30 · 나이지리아 13:00", ko.matchKst.includes("21:00") && ko.matchMmt.includes("18:30") && ko.matchWat.includes("13:00"));
  ok("③ 영문 골든 타임 일치", en.matchKst.includes("21:00") && en.matchMmt.includes("18:30") && en.matchWat.includes("13:00"));
  ok("③ 미얀마어 골든 타임 일치 (၂၁:၀၀ · ၁၈:၃၀ · ၁၃:၀၀)", my.matchKst.includes("၂၁:၀၀") && my.matchMmt.includes("၁၈:၃၀") && my.matchWat.includes("၁၃:၀၀"));
  ok("③ 수료증 자세히 / 취업센터 버튼 링크", page.includes("./cert/") && page.includes('to="/career-center"'));
  ok("③ 미얀마어 안내 영상 임베드 (VnxPrl653PY)", page.includes("getRecruitVideoUrl(\"my\")") && page.includes("recruit-mm-video-frame"));
}

/* ④ 라우트 · 미얀마어 기본 · 한·영 토글 */
{
  ok("④ App.jsx 라우트 /recruit-mm", /path="\/recruit-mm"/.test(app) && /RecruitMyanmarPage/.test(app));
  ok("④ 기존 /recruit-2027 라우트 보존", /path="\/recruit-2027"/.test(app) && /Recruit2027Page/.test(app));
  ok("④ 미얀마어 기본 (MM_LANGS · RECRUIT_MM_LANG = \"my\" · 페이지 전용 pageLang 초기값)", /MM_LANGS = \["my", "ko", "en"\]/.test(page) && /RECRUIT_MM_LANG = "my"/.test(page) && /const \[pageLang, setPageLang\] = useState\(\(\) => \(MM_LANGS\.includes\(queryLang\) \? queryLang : RECRUIT_MM_LANG\)\)/.test(page));
  ok("④ 한·영·미얀마어 토글 버튼 (data-testid)", page.includes("recruit-mm-lang-toggle") && page.includes("`recruit-mm-lang-${item.code}`") && page.includes('{ code: "my", label: "မြန်မာ" }') && page.includes('{ code: "ko", label: "한국어" }') && page.includes('{ code: "en", label: "English" }'));
  ok("④ ?from= 쿼리 허용 (HashRouter useSearchParams)", page.includes("useSearchParams"));
}

/* ④-b 🛠️ 2026-12-30 긴급 수리 (v1.1.80) — #/recruit-mm 은 전역 앱 언어를 미얀마어로 덮어쓰지 않는다 */
{
  ok("④-b 전역 setLanguage 호출 0 (전역 I18nContext 언어를 건드리지 않음)", !/setLanguage/.test(page));
  ok("④-b useI18n 사용 0 — 페이지 전용 pageLang + translateForPage 로만 렌더", !/useI18n\s*\(/.test(page) && !/from "@\/i18n\/I18nContext"/.test(page) && page.includes("translateForPage(pageLang, key, vars)"));
  ok("④-b p31.mm.* / p12.recruit.* 사전 직접 조회 (locales 병합 사전)", page.includes('import locales from "@/i18n/locales"') && page.includes("locales[code] || {}") && page.includes("p31.mm."));
  ok("④-b localStorage 언어 키 쓰기 0", !/malmoonclick_lang_v1|malmoonclick_lang_manual_v1/.test(page) && !/localStorage\.setItem\(\s*["'`](lang|malmoonclick_lang)/.test(page));
  ok("④-b documentElement.lang 건드리지 않음 (html 언어 그대로)", !/document\.documentElement|applyHtmlDirLang/.test(page));
  ok("④-b 토글은 setPageLang 만 (onClick → setPageLang(item.code))", page.includes("onClick={() => setPageLang(item.code)}") && page.includes("const on = pageLang === item.code"));
  ok("④-b ?lang=ko|en|my 쿼리로 시작 언어 지원 (queryLang)", page.includes('searchParams.get("lang")') && page.includes("MM_LANGS.includes(queryLang)") && page.includes("setPageLang(queryLang)"));
  ok("④-b data-lang · main lang 은 pageLang", page.includes("data-lang={pageLang} lang={pageLang}"));
}

/* ⑤ 신청서 → recruit_applications_2027 태그 저장 · 기존 /recruit-2027 무손상 */
{
  ok("⑤ 페이지가 track·src·lang 전달", /track:\s*RECRUIT_MM_TRACK/.test(page) && /src:\s*RECRUIT_MM_SRC/.test(page) && /lang:\s*RECRUIT_MM_LANG/.test(page));
  ok("⑤ track 값 = myanmar_2027", /RECRUIT_MM_TRACK = "myanmar_2027"/.test(page));
  ok("⑤ src 값 = mm", /RECRUIT_MM_SRC = "mm"/.test(page));
  ok("⑤ 기본 국가 Myanmar", /DEFAULT_COUNTRY = "Myanmar"/.test(page) && /country: DEFAULT_COUNTRY/.test(page));
  ok("⑤ 서비스가 선택 태그 필드를 문서에 저장", /\.\.\.\(track \? \{ track: String\(track\) \} : \{\}\)/.test(service) && /\.\.\.\(src \? \{ src: String\(src\) \} : \{\}\)/.test(service) && /\.\.\.\(lang \? \{ lang: String\(lang\) \} : \{\}\)/.test(service));
  ok("⑤ 컬렉션 그대로 recruit_applications_2027", /RECRUIT_APPLICATIONS_COLLECTION = "recruit_applications_2027"/.test(src("lib/recruit2027.js")));
  ok("⑤ 기존 /recruit-2027 은 track/src/lang 을 넘기지 않음", !/track:\s*"myanmar_2027"/.test(original) && /submitRecruitApplication\(\{/.test(original));
  ok("⑤ 신청서 필수 검증 (이메일·영상 링크·동의 2개)", /isValidEmail\(email\)/.test(page) && /isValidVideoUrl\(form\.intro_video_url\)/.test(page) && /start_confirm/.test(page) && /push_ack/.test(page));
}

/* ⑥ SW · ₩0 */
{
  const m = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑥ SW malmunclick-v1.1.80 이상", !!m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 80)))), m && m[0]);
  ok("⑥ SW 변경 주석 — v1.1.81 선별 발급 공지 카드", sw.includes("v1.1.81") && sw.includes("선별 발급") && sw.includes("boost"));
  ok("⑥ SW 변경 주석 — 미얀마 2027 페이지", sw.includes("미얀마 2027 전용 모집·신청 페이지") && sw.includes("recruit-mm"));
  ok("⑥ SW 변경 주석 — v1.1.79 마감 연장·미얀마 별도 집계", sw.includes("v1.1.79") && sw.includes("2027-01-10") && sw.includes("미얀마 별도"));
  ok("⑥ SW 변경 주석 — v1.1.80 전역 언어 오염 수리", sw.includes("v1.1.80") && sw.includes("전역 언어 오염") && sw.includes("pageLang"));
  const paidRe = /generativelanguage|openai\.com|gemini|stripe|firebase\/storage|uploadBytes|getDownloadURL/i;
  ok("⑥ 유료 API · Storage 업로드 0 (₩0)", !paidRe.test(page) && !paidRe.test(p31));
  ok("⑥ Noto Sans Myanmar 사용 (my lang CSS 기존 그대로)", src("index.css").includes("Noto Sans Myanmar"));
}

/* ⑦ ⏰ 모집 마감 2027-01-10 (23:59 KST) 연장 — 2026-12-30 성헌님 지시 */
{
  const R = await import("../src/lib/recruit2027.js");
  ok(
    "⑦ 마감 상수 2027-01-10 23:59 KST",
    R.RECRUIT_2027_DEADLINE_DATE === "2027-01-10" && Date.parse(R.RECRUIT_2027_DEADLINE_ISO) === Date.parse("2027-01-10T23:59:59+09:00")
  );
  ok(
    "⑦ 시작 상수 2026-12-17 유지",
    R.RECRUIT_2027_START_DATE === "2026-12-17" && Date.parse(R.RECRUIT_2027_START_ISO) === Date.parse("2026-12-17T00:00:00+09:00")
  );
  const d11 = R.computeRecruitCountdown(Date.parse("2026-12-30T11:30:00+09:00"));
  ok("⑦ 2026-12-30 11:30 KST → D-11", d11.dLabel === "D-11" && d11.daysLeft === 11 && d11.closed === false);
  ok(
    "⑦ 2027-01-10 당일 D-DAY · 2027-01-11 CLOSED · 2027-01-02 는 아직 열림",
    R.computeRecruitCountdown(Date.parse("2027-01-10T09:00:00+09:00")).dLabel === "D-DAY" &&
      R.computeRecruitCountdown(Date.parse("2027-01-11T00:00:01+09:00")).closed === true &&
      R.computeRecruitCountdown(Date.parse("2027-01-02T12:00:00+09:00")).closed === false
  );
  ok("⑦ 관리자 안내 문구 마감 2027년 1월 10일", R.buildRecruitGuideText({ name: "테스트" }).includes("2027년 1월 10일"));
  const p12 = src("i18n/p12-recruit2027-translations.js");
  ok("⑦ p12 10개 언어 2027-01-10 · 옛 2027-01-02 0", p12.includes("2027-01-10") && !p12.includes("2027-01-02"));
  ok(
    "⑦ p12 옛 날짜 표기(1월 2일·Jan 2·1月2日·02/01/2027 등) 0",
    !/1월 2일|Jan 2\b|1月2日|02\/01\/2027|02-01-2027|2 Januari|2 ene\b|2 ม\.ค\. 2027|2 जनवरी|حتى 2 يناير|2 มกราคมเท่านั้น/.test(p12)
  );
  ok(
    "⑦ p31 3개 언어 마감 2027-01-10 · 옛 2027-01-02 0",
    ["ko", "en", "my"].every((l) => P31_TRANSLATIONS[l].mm.periodValue.includes("2027-01-10") && P31_TRANSLATIONS[l].mm.footerNote.includes("2027-01-10")) &&
      !p31.includes("2027-01-02")
  );
  ok("⑦ 홈 배너 2026-12-17 ~ 2027-01-10", src("components/home/HomeRecruit2027Banner.jsx").includes("2026-12-17 ~ 2027-01-10"));
  const adminSrc = src("components/admin/Recruit2027Section.jsx");
  ok("⑦ 관리자 마감 카드 상수 사용 · 옛 2027-01-02 0", adminSrc.includes("마감 {RECRUIT_2027_DEADLINE_DATE}") && !adminSrc.includes("2027-01-02"));
}

/* ⑧ 🇲🇲 미얀마 별도 집계 — 관리자 카드·1탭 필터 · 공개 페이지 실시간 숫자(개인정보 0) */
{
  const R = await import("../src/lib/recruit2027.js");
  const adminSrc = src("components/admin/Recruit2027Section.jsx");
  ok("⑧ track myanmar_2027 → 미얀마", R.isMyanmarApplication({ track: "myanmar_2027", country: "Korea" }) === true);
  ok("⑧ src mm · lang my → 미얀마", R.isMyanmarApplication({ src: "mm" }) === true && R.isMyanmarApplication({ lang: "my" }) === true);
  ok(
    "⑧ country Myanmar · Myany · မြန်မာ · Burma → 미얀마",
    ["Myanmar", "Myany", "မြန်မာ", "Burma"].every((c) => R.isMyanmarApplication({ country: c }) === true)
  );
  ok(
    "⑧ Nigeria 등 다른 나라는 미얀마 아님",
    ["Nigeria", "India", "Ghana", "Togo", "", undefined].every((c) => R.isMyanmarApplication({ country: c }) === false)
  );
  const fixture = [
    { id: "1", track: "myanmar_2027", country: "Myanmar", status: "received" },
    { id: "2", country: "Myanmar", status: "received" },
    { id: "3", country: "Myany", status: "rejected" },
    { id: "4", track: "myanmar_2027", country: "Myanmar", status: "assigned" },
    { id: "5", country: "Nigeria", status: "received" },
  ];
  const s = R.summarizeMyanmarApplications(fixture);
  ok("⑧ 미얀마 별도 집계 (total 4 · received 2 · rejected 1 · inProgress 1)", s.total === 4 && s.received === 2 && s.rejected === 1 && s.inProgress === 1);
  const g = R.summarizeGlobalApplications(fixture);
  ok("⑧ 글로벌 팀 집계 (total 1 · received 1 · rejected 0 · inProgress 0)", g.total === 1 && g.received === 1 && g.rejected === 0 && g.inProgress === 0);
  const tr = R.summarizeRecruitTracks(fixture);
  ok(
    "⑧ 합계 검증 — 글로벌 1 + 미얀마 4 === 전체 5",
    tr.all.total === 5 && tr.global.total === 1 && tr.myanmar.total === 4 && tr.global.total + tr.myanmar.total === tr.all.total
  );
  ok(
    "⑧ 트랙 1탭 필터 — trackFilter global(1) · myanmar(4) · main 별칭(1) · all(5)",
    R.filterRecruitApplications(fixture, { trackFilter: "global" }).length === 1 &&
      R.filterRecruitApplications(fixture, { trackFilter: "myanmar" }).length === 4 &&
      R.filterRecruitApplications(fixture, { trackFilter: "main" }).length === 1 &&
      R.filterRecruitApplications(fixture, {}).length === 5
  );
  ok(
    "⑧ 상태 필터와 함께 동작 (글로벌 + 반려 = 0 · 미얀마 + 반려 = 1)",
    R.filterRecruitApplications(fixture, { trackFilter: "global", status: "rejected" }).length === 0 &&
      R.filterRecruitApplications(fixture, { trackFilter: "myanmar", status: "rejected" }).length === 1
  );
  ok(
    "⑧ 관리자 KPI 카드 — 전체 지원자 · 🌍 글로벌 팀 · 🇲🇲 미얀마 팀 + 접수·전체·반려",
    [
      "recruit-kpi-total",
      "recruit-kpi-total-count",
      "recruit-kpi-total-global",
      "recruit-kpi-total-myanmar",
      "recruit-kpi-global",
      "recruit-kpi-global-total",
      "recruit-kpi-global-received",
      "recruit-kpi-global-all",
      "recruit-kpi-global-rejected",
      "recruit-kpi-myanmar",
      "recruit-kpi-myanmar-total",
      "recruit-kpi-myanmar-received",
      "recruit-kpi-myanmar-all",
      "recruit-kpi-myanmar-rejected",
      "전체 지원자",
      "글로벌 팀",
      "미얀마 팀",
      "kcf-flag",
    ].every((t) => adminSrc.includes(t)) &&
      adminSrc.includes("🌍") &&
      adminSrc.includes("🇲🇲")
  );
  ok(
    "⑧ 관리자 카드 1탭 토글 — 글로벌·미얀마 각각 data-active + 다시 누르면 전체",
    /data-testid="recruit-kpi-global"[\s\S]{0,300}prev === "global" \? "all" : "global"/.test(adminSrc) &&
      /data-testid="recruit-kpi-myanmar"[\s\S]{0,300}prev === "myanmar" \? "all" : "myanmar"/.test(adminSrc)
  );
  ok(
    "⑧ 관리자 트랙 필터 3버튼 — 전체 · 🌍 글로벌 팀 · 🇲🇲 미얀마 팀 + 인원수",
    adminSrc.includes("recruit-filter-track-all") &&
      adminSrc.includes("recruit-filter-track-global") &&
      adminSrc.includes("recruit-filter-track-myanmar") &&
      adminSrc.includes("`전체 (${kpi.total})`") &&
      adminSrc.includes("`글로벌 팀 (${globalTeam.total})`") &&
      adminSrc.includes("`미얀마 팀 (${myanmar.total})`") &&
      adminSrc.includes('flag: "🌍"') &&
      adminSrc.includes('flag: "🇲🇲"') &&
      /setTrackFilter/.test(adminSrc)
  );
  ok("⑧ 관리자 옛 「미얀마만」 단일 버튼 0", !adminSrc.includes("미얀마만"));
  ok("⑧ 관리자 행 배지 recruit-myanmar-badge", adminSrc.includes("recruit-myanmar-badge") && adminSrc.includes("isMyanmarApplication(row)"));
  {
    const swm = /const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/.exec(sw);
    ok(
      "⑧ SW malmunclick-v1.1.82 — 글로벌 팀 · 미얀마 팀 분리 표시",
      !!swm && (Number(swm[1]) > 1 || (Number(swm[1]) === 1 && (Number(swm[2]) > 1 || (Number(swm[2]) === 1 && Number(swm[3]) >= 82)))) && sw.includes("v1.1.82") && sw.includes("글로벌 팀") && sw.includes("미얀마 팀"),
      swm && swm[0]
    );
  }
  ok("⑧ 서비스 loadMyanmarRecruitCounts — 서버 집계 getCountFromServer(문서 미다운로드)", service.includes("getCountFromServer") && service.includes("loadMyanmarRecruitCounts") && service.includes("RECRUIT_MYANMAR_TRACK"));
  ok(
    "⑧ 공개 페이지가 loadMyanmarRecruitCounts 호출 · 숫자만 표시(recruit-mm-live-count)",
    page.includes("loadMyanmarRecruitCounts") && page.includes("recruit-mm-live-count") && page.includes("p31.mm.liveCount") && /\{ n: applicantCount \}/.test(page)
  );
  ok("⑧ 공개 집계 실패 시 조용히 숨김 (null 이면 미표시)", page.includes("applicantCount != null") && /return null/.test(service));
  ok("⑧ 공개 페이지에 신청자 이름·이메일 목록 표시 0 (숫자만)", !/applicantCount\.(name|email|rows|list|docs)/.test(page));
  ok(
    "⑧ liveCount 문구 3개 언어 (ko·en·my) + {n}",
    ["ko", "en", "my"].every((l) => typeof P31_TRANSLATIONS[l].mm.liveCount === "string" && P31_TRANSLATIONS[l].mm.liveCount.includes("{n}"))
  );
  ok(
    "⑧ 정원 40명 안내 유지 (3개 언어)",
    /40명/.test(P31_TRANSLATIONS.ko.mm.capacityNote) && /40 seats/.test(P31_TRANSLATIONS.en.mm.capacityNote) && /၄၀/.test(P31_TRANSLATIONS.my.mm.capacityNote)
  );
}

/* ⑨ 🏅 2026-12-30 (v1.1.81) — 선별 발급·실력 향상 동기 부여 공지 카드 (자격증 섹션 상단) */
{
  const ko = P31_TRANSLATIONS.ko.mm;
  const en = P31_TRANSLATIONS.en.mm;
  const my = P31_TRANSLATIONS.my.mm;
  ok("⑨ p31 3개 언어 boostTitle·boostBody·boostLine 존재", [ko, en, my].every((d) => d.boostTitle && d.boostBody && d.boostLine));
  ok("⑨ ko 제목 — 아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!", ko.boostTitle === "🏅 아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!");
  ok("⑨ ko 본문 — 선별 발급 · 실력 향상(사전→사후) · 평가 · 2022-005474 · pqi.or.kr", /선별 발급/.test(ko.boostBody) && /실력 향상\(사전→사후\)/.test(ko.boostBody) && /2022-005474/.test(ko.boostBody) && /pqi\.or\.kr/.test(ko.boostBody));
  ok("⑨ en 제목 — Earned, Not Handed Out", en.boostTitle === "🏅 Earned, Not Handed Out — Only for Those Who Prove Real Progress");
  ok("⑨ my 본문 — 미얀마 문자 · 2022-005474 · pqi.or.kr", /[\u1000-\u109F]/.test(my.boostBody) && my.boostBody.includes("2022-005474") && my.boostBody.includes("pqi.or.kr"));
  ok("⑨ #/recruit-mm — 골드 공지 카드가 자격증 섹션 · 1년 수료증 카드 앞", page.includes('data-testid="recruit-mm-boost-card"') && page.indexOf('data-testid="recruit-mm-boost-card"') > page.indexOf('data-testid="recruit-mm-cert"') && page.indexOf('data-testid="recruit-mm-boost-card"') < page.indexOf('data-testid="recruit-mm-cert-completion"'));
  ok("⑨ #/recruit-mm — pt('p31.mm.boostTitle/boostBody/boostLine') 렌더", page.includes('pt("p31.mm.boostTitle")') && page.includes('pt("p31.mm.boostBody")') && page.includes('pt("p31.mm.boostLine")'));
  ok("⑨ 기존 자격증 문구 — 선별 발급 톤 (cert2Free · certDiffDesc)", /선별 발급/.test(ko.cert2Free) && /선별 발급/.test(ko.certDiffDesc) && /selectively awarded/.test(en.certDiffDesc) && /ရွေးချယ်ထုတ်ပေး/.test(my.cert2Free));
  const forbidden2 = ["국가공인", "취업 보장", "취업보장", "누구나 발급", "job guarantee", "guaranteed employment"];
  const hit2 = forbidden2.filter((w) => (p31 + page).includes(w));
  ok("⑨ 공지 카드에 과대·금지 표현 0", hit2.length === 0, hit2.join(", "));
}

if (fails.length) {
  console.log(`\n🇲🇲 미얀마 2027 모집 페이지 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🇲🇲 미얀마 2027 모집 페이지 회귀 테스트: ${pass}/${pass} PASS`);
