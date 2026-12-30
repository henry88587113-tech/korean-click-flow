/**
 * myanmar2027-tests.mjs — 🇲🇲 미얀마 2027 전용 모집·신청 페이지 (#/recruit-mm) 회귀 테스트
 *   · p31.mm.* i18n (my · ko · en 3개 언어 키 동일 · 빈 값 0)
 *   · 법적 경계 문구 (등록민간자격 · 2022-005474 · pqi.or.kr · 공인 아님 · 취업 약속 아님)
 *   · 과대 표기·금지 표현 0 ("국가공인" · "취업 보장" · "주무부처" · "e스포츠")
 *   · 신청서 저장 태그 (track:"myanmar_2027" · src:"mm" · lang:"my") · /recruit-2027 무손상
 *   · 라우트 · Zoom 미얀마어 참여 · 5종 무료 학습 · NG vs MM 대항전 골든 타임
 *   · SW malmunclick-v1.1.78 이상 · 유료 API 0 (₩0)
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
  ok("④ 미얀마어 기본 (MM_LANGS · RECRUIT_MM_LANG = \"my\")", /MM_LANGS = \["my", "ko", "en"\]/.test(page) && /RECRUIT_MM_LANG = "my"/.test(page) && /setLanguage\(want\)/.test(page));
  ok("④ 한·영·미얀마어 토글 버튼 (data-testid)", page.includes("recruit-mm-lang-toggle") && page.includes("`recruit-mm-lang-${item.code}`") && page.includes('{ code: "my", label: "မြန်မာ" }') && page.includes('{ code: "ko", label: "한국어" }') && page.includes('{ code: "en", label: "English" }'));
  ok("④ ?from= 쿼리 허용 (HashRouter useSearchParams)", page.includes("useSearchParams"));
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
  const m = sw.match(/const CACHE = 'malmunclick-v1\.1\.(\d+)'/);
  ok("⑥ SW malmunclick-v1.1.78 이상", !!m && Number(m[1]) >= 78, m && m[0]);
  ok("⑥ SW 변경 주석 — 미얀마 2027 페이지", sw.includes("미얀마 2027 전용 모집·신청 페이지") && sw.includes("recruit-mm"));
  const paidRe = /generativelanguage|openai\.com|gemini|stripe|firebase\/storage|uploadBytes|getDownloadURL/i;
  ok("⑥ 유료 API · Storage 업로드 0 (₩0)", !paidRe.test(page) && !paidRe.test(p31));
  ok("⑥ Noto Sans Myanmar 사용 (my lang CSS 기존 그대로)", src("index.css").includes("Noto Sans Myanmar"));
}

if (fails.length) {
  console.log(`\n🇲🇲 미얀마 2027 모집 페이지 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🇲🇲 미얀마 2027 모집 페이지 회귀 테스트: ${pass}/${pass} PASS`);
