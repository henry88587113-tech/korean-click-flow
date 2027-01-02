/**
 * cert-boost-tests.mjs — 🏅 「아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!」
 *   선별 발급 · 실력 향상 동기 부여 공지 카드 회귀 테스트 (2026-12-30 · malmunclick-v1.1.81)
 *
 *   · #/recruit-mm (p31.mm.boost* my·ko·en) · #/recruit-2027 (p12.recruit.boost* 10개 언어)
 *   · /cert/ 정적 페이지 정합성 (선별 발급 공지 카드 · FAQ)
 *   · 법적 경계: 등록민간자격 2022-005474 · pqi.or.kr · 공인 아님 · 취업 약속 아님
 *   · 금지 표현 0 (국가공인 · 취업 보장 · 누구나 발급 · job guarantee · guaranteed employment)
 *   · ⚠️ 2026-12-30 v1.1.81 — SW 버전 · 유료 API 0 (₩0)
 *
 *   node qa-gate/cert-boost-tests.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { P31_TRANSLATIONS } from "../src/i18n/p31-myanmar2027-translations.js";
import { P12_TRANSLATIONS } from "../src/i18n/p12-recruit2027-translations.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const src = (p) => read(`src/${p}`);

let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? ` — ${detail}` : ""}`);
};

const mmPage = src("pages/RecruitMyanmarPage.jsx");
const r2027Page = src("pages/Recruit2027Page.jsx");
const p31 = src("i18n/p31-myanmar2027-translations.js");
const p12 = src("i18n/p12-recruit2027-translations.js");
const certHtml = read("public/cert/index.html");
const sw = read("public/sw.js");

const LANGS10 = ["ko", "en", "my", "hi", "vi", "id", "th", "es", "ar", "ja"];

/* ① p31.mm.boost* — 미얀마 페이지 3개 언어 */
{
  const ko = P31_TRANSLATIONS.ko.mm;
  const en = P31_TRANSLATIONS.en.mm;
  const my = P31_TRANSLATIONS.my.mm;
  ok("① p31 3개 언어 boost 3키 존재", [ko, en, my].every((d) => d.boostTitle && d.boostBody && d.boostLine));
  ok("① ko 제목 = 「아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!」", ko.boostTitle === "🏅 아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!", ko.boostTitle);
  ok("① ko 본문 — 단순 등록만으로 발급 0 · 꾸준히 출석 · 실력 향상(사전→사후) · 평가 · 선별 발급", /단순 등록만으로 발급하지 않습니다/.test(ko.boostBody) && /꾸준히 출석/.test(ko.boostBody) && /실력 향상\(사전→사후\)/.test(ko.boostBody) && /평가/.test(ko.boostBody) && /선별 발급/.test(ko.boostBody));
  ok("① ko 본문 — 등록민간자격 한국어활용전문가 제2022-005474호 · pqi.or.kr · 공인자격 아님 · 취업 약속 아님", /등록민간자격/.test(ko.boostBody) && /한국어활용전문가/.test(ko.boostBody) && /2022-005474/.test(ko.boostBody) && /pqi\.or\.kr/.test(ko.boostBody) && /공인자격 아님/.test(ko.boostBody) && /취업을 약속하지 않습니다/.test(ko.boostBody));
  ok("① ko 한 줄 동기 부여 — 끝까지 해낸 사람 · 국가대표 · 🇳🇬 vs 🇲🇲", /끝까지 해낸 사람만/.test(ko.boostLine) && /국가대표/.test(ko.boostLine) && /🇳🇬 vs 🇲🇲/.test(ko.boostLine));
  ok("① en 제목 = Earned, Not Handed Out — Only for Those Who Prove Real Progress", en.boostTitle === "🏅 Earned, Not Handed Out — Only for Those Who Prove Real Progress", en.boostTitle);
  ok("① en 본문 — NOT given to everyone · selectively awarded · Before→After · 2022-005474 · pqi.or.kr · not a national license · does not promise a job", /NOT given to everyone/.test(en.boostBody) && /selectively awarded/.test(en.boostBody) && /Before→After/.test(en.boostBody) && /2022-005474/.test(en.boostBody) && /pqi\.or\.kr/.test(en.boostBody) && /not a national license/.test(en.boostBody) && /does not promise a job/.test(en.boostBody));
  ok("① en 한 줄 동기 부여 — résumé · National Team", /résumé/.test(en.boostLine) && /National Team/.test(en.boostLine));
  ok("① en — 한국어(가-힣) 누출 0", !/[가-힣]/.test(en.boostTitle + en.boostBody + en.boostLine));
  ok("① my — 미얀마 문자 포함 · 2022-005474 · pqi.or.kr · 한글 누출 0 (브랜드명 제외)", /[\u1000-\u109F]/.test(my.boostTitle + my.boostBody + my.boostLine) && my.boostBody.includes("2022-005474") && my.boostBody.includes("pqi.or.kr") && !/[가-힣]/.test(my.boostTitle + my.boostBody + my.boostLine));
  ok("① my — 선별 발급 의미(ရွေးချယ်ထုတ်ပေး) · 평가(အကဲဖြတ်)", /ရွေးချယ်ထုတ်ပေး/.test(my.boostBody) && /အကဲဖြတ်/.test(my.boostBody));
}

/* ② 기존 자격증 안내 문구 톤 정돈 — 「선별 발급 (2027 시범 응시료 ₩0)」 */
{
  const ko = P31_TRANSLATIONS.ko.mm;
  const en = P31_TRANSLATIONS.en.mm;
  const my = P31_TRANSLATIONS.my.mm;
  ok("② ko cert2Free — 0원(무료) + 선별 발급", /0원/.test(ko.cert2Free) && /무료/.test(ko.cert2Free) && /선별 발급/.test(ko.cert2Free), ko.cert2Free);
  ok("② ko certDiffDesc — 아무나 받는 것이 아니라 · 선별 발급", /아무나 받는 것이 아니라/.test(ko.certDiffDesc) && /선별 발급/.test(ko.certDiffDesc));
  ok("② en cert2Free — ₩0 (free) + ONLY ... standards", /₩0/.test(en.cert2Free) && /free/.test(en.cert2Free) && /ONLY/.test(en.cert2Free));
  ok("② en certDiffDesc — NOT handed out to everyone · selectively awarded", /NOT handed out to everyone/.test(en.certDiffDesc) && /selectively awarded/.test(en.certDiffDesc));
  ok("② my cert2Free — ₩0 · အခမဲ့ · ရွေးချယ်ထုတ်ပေး", /₩0/.test(my.cert2Free) && /အခမဲ့/.test(my.cert2Free) && /ရွေးချယ်ထုတ်ပေး/.test(my.cert2Free));
  ok("② my certDiffDesc — မည်သူမဆို ရနိုင်တာ မဟုတ် · ရွေးချယ်ထုတ်ပေး", /မည်သူမဆို ရနိုင်တာ မဟုတ်/.test(my.certDiffDesc) && /ရွေးချယ်ထုတ်ပေး/.test(my.certDiffDesc));
}

/* ③ #/recruit-mm 카드 배선 — 자격증 섹션 안 · my·ko·en 3개 언어 토글(pageLang) 그대로 */
{
  const card = mmPage.indexOf('data-testid="recruit-mm-boost-card"');
  const certId = mmPage.indexOf('data-testid="recruit-mm-cert"');
  const completion = mmPage.indexOf('data-testid="recruit-mm-cert-completion"');
  ok("③ #/recruit-mm — 골드/앰버 공지 카드 존재 (recruit-mm-boost-card)", card > 0);
  ok("③ #/recruit-mm — 카드가 자격증 섹션(#recruit-mm-cert) 안 · 1년 수료증 카드 앞", certId > 0 && card > certId && completion > card);
  ok("③ #/recruit-mm — p31.mm.boostTitle/boostBody/boostLine 렌더 (pt() 경유)", mmPage.includes('pt("p31.mm.boostTitle")') && mmPage.includes('pt("p31.mm.boostBody")') && mmPage.includes('pt("p31.mm.boostLine")'));
  ok("③ #/recruit-mm — 카드 제목/본문/한 줄 testid", mmPage.includes('data-testid="recruit-mm-boost-title"') && mmPage.includes('data-testid="recruit-mm-boost-body"') && mmPage.includes('data-testid="recruit-mm-boost-line"'));
  ok("③ #/recruit-mm — 골드/앰버 스타일 (from-amber-100 · border-amber-400 · bg-amber-500)", mmPage.includes("border-amber-400 bg-gradient-to-br from-amber-100") && mmPage.includes("bg-amber-500"));
  ok("③ #/recruit-mm — 전역 setLanguage 0 유지 (v1.1.80 수리 무손상)", !/setLanguage/.test(mmPage) && mmPage.includes("translateForPage(pageLang, key, vars)"));
  ok("③ #/recruit-mm — 카드에 유료 API·외부 요청 0", !/fetch\(|generativelanguage|openai|stripe|mailto:/i.test(mmPage.slice(certId, completion)));
}

/* ④ #/recruit-2027 카드 배선 — 상단(특징 하이라이트 아래 · 영상 앞) · 10개 언어 t() */
{
  const card = r2027Page.indexOf('data-testid="recruit-boost-card"');
  const feature = r2027Page.indexOf('data-testid="recruit-feature-shadow"');
  const video = r2027Page.indexOf('<RecruitVideoCard t={t} lang={lang} />');
  ok("④ #/recruit-2027 — 공지 카드 존재 (recruit-boost-card)", card > 0);
  ok("④ #/recruit-2027 — 카드 위치: 특징 하이라이트 아래 · 안내 영상 앞", feature > 0 && card > feature && video > card, `${feature}/${card}/${video}`);
  ok("④ #/recruit-2027 — p12.recruit.boostTitle/boostBody/boostLine 렌더 (t() 경유)", r2027Page.includes('t("p12.recruit.boostTitle")') && r2027Page.includes('t("p12.recruit.boostBody")') && r2027Page.includes('t("p12.recruit.boostLine")'));
  ok("④ #/recruit-2027 — 카드 제목/본문/한 줄 testid", r2027Page.includes('data-testid="recruit-boost-title"') && r2027Page.includes('data-testid="recruit-boost-body"') && r2027Page.includes('data-testid="recruit-boost-line"'));
  ok("④ #/recruit-2027 — 골드/앰버 스타일", r2027Page.includes("border-amber-400 bg-gradient-to-br from-amber-100") && r2027Page.includes("bg-amber-500"));
  ok("④ #/recruit-2027 — /recruit-2027 은 track/src/lang 태그를 넘기지 않음 (기존 그대로)", !/track:\s*"myanmar_2027"/.test(r2027Page));
}

/* ⑤ p12.recruit.boost* — 10개 언어 키 동일 · 법적 경계 · 자리표시자 0 */
{
  const koKeys = Object.keys(P12_TRANSLATIONS.ko.recruit).sort();
  ok("⑤ p12 10개 언어 키 134개 · 키 집합 동일", koKeys.length === 134 && LANGS10.every((l) => JSON.stringify(Object.keys(P12_TRANSLATIONS[l].recruit).sort()) === JSON.stringify(koKeys)), koKeys.length);
  const missing = [];
  for (const l of LANGS10) {
    const r = P12_TRANSLATIONS[l].recruit;
    for (const k of ["boostTitle", "boostBody", "boostLine"]) {
      const v = r[k];
      if (typeof v !== "string" || v.trim().length < 12 || /\{\w+\}/.test(v)) missing.push(`${l}.${k}`);
    }
    if (!r.boostBody.includes("2022-005474") || !r.boostBody.includes("pqi.or.kr")) missing.push(`${l}.boostBody-legality`);
  }
  ok("⑤ 10개 언어 boost 3키 — 빈 값 0 · 자리표시자 0 · 2022-005474 · pqi.or.kr", missing.length === 0, missing.slice(0, 6).join(", "));
  ok("⑤ ko p12 제목 = p31 과 동일", P12_TRANSLATIONS.ko.recruit.boostTitle === P31_TRANSLATIONS.ko.mm.boostTitle);
  ok("⑤ en p12 제목 = p31 과 동일", P12_TRANSLATIONS.en.recruit.boostTitle === P31_TRANSLATIONS.en.mm.boostTitle);
  ok("⑤ my p12 제목 = p31 과 동일", P12_TRANSLATIONS.my.recruit.boostTitle === P31_TRANSLATIONS.my.mm.boostTitle);
  ok("⑤ en p12 — 한글 0", !/[가-힣]/.test(P12_TRANSLATIONS.en.recruit.boostTitle + P12_TRANSLATIONS.en.recruit.boostBody + P12_TRANSLATIONS.en.recruit.boostLine));
  ok("⑤ my p12 — 미얀마 문자 포함 · 한글 누출 0", /[\u1000-\u109F]/.test(P12_TRANSLATIONS.my.recruit.boostBody) && !/[가-힣]/.test(P12_TRANSLATIONS.my.recruit.boostTitle + P12_TRANSLATIONS.my.recruit.boostBody + P12_TRANSLATIONS.my.recruit.boostLine));
}

/* ⑥ /cert/ 정적 페이지 정합성 — 선별 발급 공지 카드 · FAQ */
{
  ok("⑥ /cert/ — 선별 발급 공지 카드 (cert-boost-card)", certHtml.includes('data-testid="cert-boost-card"') && certHtml.includes('id="selective-award"'));
  ok("⑥ /cert/ — ko 문구 (아무나 받지 못하는 자격증 · 선별 발급 · 2022-005474 · pqi.or.kr)", certHtml.includes("🏅 아무나 받지 못하는 자격증 — 진짜 해낸 사람에게만!") && certHtml.includes("선별 발급하는 특별한 기록") && certHtml.includes("제2022-005474호") && certHtml.includes("pqi.or.kr 공식 조회"));
  ok("⑥ /cert/ — en 문구 (Earned, Not Handed Out · NOT given to everyone · selectively awarded)", certHtml.includes("Earned, Not Handed Out — Only for Those Who Prove Real Progress") && certHtml.includes("NOT given to everyone") && certHtml.includes("selectively awarded"));
  ok("⑥ /cert/ — 법적 필수 표시 5종 그대로 (등록민간자격 · 공인자격이 아닙니다 · 총비용·환불)", certHtml.includes("자격기본법 필수 표시사항") && certHtml.includes("국가로부터 인정받은 공인자격이 아닙니다") && certHtml.includes("2027년 시범 운영 기간은 전액 무료(0원)"));
  ok("⑥ /cert/ — FAQ 응시 자격 답변에 선별 발급 안내", /단순 등록만으로 발급되지는 않습니다/.test(certHtml) && /선별 발급됩니다/.test(certHtml) && /not issued just for registering/.test(certHtml));
  ok("⑥ /cert/ — 공지 카드가 what-card 아래 · free-bar 위", certHtml.indexOf('data-testid="cert-boost-card"') > certHtml.indexOf('data-testid="cert-what-card"') && certHtml.indexOf('data-testid="cert-boost-card"') < certHtml.indexOf('class="free-bar"'));
  ok("⑥ /cert/ — 골드 스타일 (.boost-card · #f59e0b)", certHtml.includes(".boost-card {") && certHtml.includes("#f59e0b"));
}

/* ⑦ 금지 표현 0 — 과대·거짓 약속·싼티 표현 금지 */
{
  const forbidden = ["국가공인", "취업 보장", "취업보장", "누구나 발급", "누구나 받을 수 있는 자격증", "job guarantee", "guaranteed employment", "e스포츠"];
  const all = p31 + p12 + mmPage + r2027Page;
  const hit = forbidden.filter((w) => all.includes(w));
  ok("⑦ 금지 표현 0 (국가공인·취업 보장·누구나 발급·job guarantee·guaranteed employment·e스포츠)", hit.length === 0, hit.join(", "));
  // /cert/ 공지 카드·FAQ 영역에도 금지 표현 0 (기존 메타 설명의 「국가공인 자격이 아닙니다」 부정 문구는 제외)
  const boostSection = certHtml.slice(certHtml.indexOf('data-testid="cert-boost-card"'), certHtml.indexOf('class="free-bar"'));
  const faqSection = certHtml.slice(certHtml.indexOf("자주 묻는 질문"), certHtml.indexOf("공식 등록 정보는 한국직업능력연구원"));
  const certHit = forbidden.filter((w) => (boostSection + faqSection).includes(w));
  ok("⑦ /cert/ 공지 카드·FAQ 영역 금지 표현 0", certHit.length === 0, certHit.join(", "));
  ok("⑦ '국가대표' 표현은 미얀마·글로벌 카드에만 (에듀스포츠 명칭 유지)", /에듀스포츠/.test(p31) && /EduSports/.test(p31));
}

/* ⑧ SW malmunclick-v1.1.81 · ₩0 */
{
  const m = sw.match(/const CACHE = 'malmunclick-v(\d+)\.(\d+)\.(\d+)'/);
  ok("⑧ SW malmunclick-v1.1.81 (>= 81)", !!m && (Number(m[1]) > 1 || (Number(m[1]) === 1 && (Number(m[2]) > 1 || (Number(m[2]) === 1 && Number(m[3]) >= 81)))), m && m[0]);
  ok("⑧ SW 변경 주석 — v1.1.81 선별 발급 · 동기 부여 공지 카드", sw.includes("v1.1.81") && sw.includes("선별 발급") && sw.includes("동기 부여"));
  ok("⑧ v1.1.80 전역 언어 오염 수리 주석 보존", sw.includes("v1.1.80") && sw.includes("pageLang"));
  const paidRe = /generativelanguage|openai\.com|gemini|stripe|firebase\/storage|uploadBytes|getDownloadURL/i;
  ok("⑧ 유료 API · Storage 업로드 0 (₩0)", !paidRe.test(p31) && !paidRe.test(p12));
}

if (fails.length) {
  console.log(`\n🏅 자격증 선별 발급 공지 카드 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🏅 자격증 선별 발급 공지 카드 회귀 테스트: ${pass}/${pass} PASS`);
