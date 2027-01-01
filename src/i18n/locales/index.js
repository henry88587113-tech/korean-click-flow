// 모든 언어 번역 사전을 한 곳에서 로드.
// 사전이 작아 동기 번들링으로 처리 — 언어 변경 시 흰 화면 없이 즉시 전환.
import ko from "./ko.json";
import en from "./en.json";
import my from "./my.json";
import hi from "./hi.json";
import vi from "./vi.json";
import id from "./id.json";
import th from "./th.json";
import es from "./es.json";
import ar from "./ar.json";
import ja from "./ja.json";
import { PREMIUM_TRANSLATIONS } from "../premium-translations";
import { P5_TRANSLATIONS } from "../p5-translations";
import { ABOUT_V2_TRANSLATIONS } from "../p5-aboutv2-translations";
import { TV_TRANSLATIONS } from "../p5-tv-translations";
import { P6_TRANSLATIONS } from "../p6-ai-escape-translations";
import { P7_TRANSLATIONS } from "../p7-ai-tutor-paywall-translations";
import { P8_TRANSLATIONS } from "../p8-topik-translations";
import { P9_TRANSLATIONS } from "../p9-3d-town-translations";
import { P10_TRANSLATIONS } from "../p10-howto-translations";
import { P11_TRANSLATIONS } from "../p11-classroom-translations";
import { P12_TRANSLATIONS } from "../p12-recruit2027-translations";
import { P13_TRANSLATIONS } from "../p13-unified-study-translations";
import { P14_TRANSLATIONS } from "../p14-sentence-guide-translations";
import { P15_TRANSLATIONS } from "../p15-auto-study-translations";
import { P16_TRANSLATIONS } from "../p16-phase2-translations";
import { P17_TRANSLATIONS } from "../p17-topik-mock-translations";
import { P18_TRANSLATIONS } from "../p18-phase3-translations";
import { P19_TRANSLATIONS } from "../p19-instant-quiz-translations";
import { P20_TRANSLATIONS } from "../p20-gostop-translations";
import { P21_TRANSLATIONS } from "../p21-messenger-translations";
import { P22_TRANSLATIONS } from "../p22-rewards-translations";
import { P23_TRANSLATIONS } from "../p23-word-defense-translations";
import { P24_TRANSLATIONS } from "../p24-lingo-translations";
import { P25_TRANSLATIONS } from "../p25-learning-nav-translations";
import { P26_TRANSLATIONS } from "../p26-research-growth-translations";
import { P27_TRANSLATIONS } from "../p27-hangul-roulette-translations";
import { P28_TRANSLATIONS } from "../p28-class60-translations";
import { P29_TRANSLATIONS } from "../p29-onboarding-video-translations";
import { P30_TRANSLATIONS } from "../p30-visitor-catch-translations";
import { P31_TRANSLATIONS } from "../p31-myanmar2027-translations";
import { P32_TRANSLATIONS } from "../p32-google-auth-translations";
import { BATTLE_TRANSLATIONS } from "../battle-translations";
import { UI_TRANSLATIONS } from "../ui-translations";

// Premium 결제 시스템 신규 키를 각 언어 사전에 deep-merge.
// 기존 JSON 파일은 수정하지 않고 런타임 병합만 수행한다.
function deepMerge(target, source) {
  const result = { ...target };
  for (const key of Object.keys(source || {})) {
    const val = source[key];
    if (val && typeof val === "object" && !Array.isArray(val)) {
      result[key] = deepMerge(result[key] || {}, val);
    } else {
      result[key] = val;
    }
  }
  return result;
}

const rawLocales = { ko, en, my, hi, vi, id, th, es, ar, ja };

const mergedLocales = {};
for (const lang of Object.keys(rawLocales)) {
  // P5_TRANSLATIONS는 각 언어별 { navGroups, about, classes } 내용만 담고 있으므로
  // p5.* 네임스페이스 래퍼로 감싸서 병합한다.
  const p5 = P5_TRANSLATIONS[lang] ? { p5: P5_TRANSLATIONS[lang] } : {};
  // 2차 about 개편 신규 키 — { p5: { about: {...} } } 형태로 이어서 병합한다.
  const aboutV2 = ABOUT_V2_TRANSLATIONS[lang] ? { p5: ABOUT_V2_TRANSLATIONS[lang] } : {};
  // 말문클릭 TV 신규 키 — { p5: { navGroups: { tv }, tv: {...} } } 형태로 이어서 병합한다.
  const tv = TV_TRANSLATIONS[lang] ? { p5: TV_TRANSLATIONS[lang] } : {};
  // AI 아바타 대화 · 미로 방탈출 신규 키 — { p6: { home, navGroups } } 형태로 병합한다.
  const p6 = P6_TRANSLATIONS[lang] ? { p6: P6_TRANSLATIONS[lang] } : {};
  // AI 아바타 대화 무료 체험 종료 안내 — { p7: { aiTutor: { trial } } } 형태로 병합한다.
  const p7 = P7_TRANSLATIONS[lang] ? { p7: P7_TRANSLATIONS[lang] } : {};
  // 📝 TOPIK I·II 실전 게임 — { topik: {...}, p5: { navGroups }, game: { catalog } } 형태로 병합한다.
  const p8 = P8_TRANSLATIONS[lang] || {};
  // ☕ 말문클릭 3D 한국어 타운(신규 3D 체험관) — { p9: { home } } 형태로 병합한다.
  const p9 = P9_TRANSLATIONS[lang] ? { p9: P9_TRANSLATIONS[lang] } : {};
  // 🎬 사용 가이드 영상 + PLAY ON 3D 월드 바로가기 — { p10: { howto } } 형태로 병합한다.
  const p10 = P10_TRANSLATIONS[lang] ? { p10: P10_TRANSLATIONS[lang] } : {};
  // 🎓 말문클릭 교실 · 💡 4칸 불빛 순서 공부 길 — { p11: { classroom } } 형태로 병합한다.
  const p11 = P11_TRANSLATIONS[lang] ? { p11: P11_TRANSLATIONS[lang] } : {};
  // 🎓 코리언클릭 국제교육원 2027 학생 모집 — { p12: { recruit } } 형태로 병합한다.
  const p12 = P12_TRANSLATIONS[lang] ? { p12: P12_TRANSLATIONS[lang] } : {};
  // 📚 말문클릭 × 말문 월드 통합 공부 현황 카드 — { p13: { unifiedStudy } } 형태로 병합한다.
  const p13 = P13_TRANSLATIONS[lang] ? { p13: P13_TRANSLATIONS[lang] } : {};
  // 🧩 문장 연결 웹진 — { p14: { sentenceGuide } } 형태로 병합한다.
  const p14 = P14_TRANSLATIONS[lang] ? { p14: P14_TRANSLATIONS[lang] } : {};
  // 🎓 2027 자동 학습 (주 3회 스케줄 · 오늘의 15분 코스 · 3·6·9·12개월 성장 리포트) — { p15: { autoStudy, autoCourse } }
  const p15 = P15_TRANSLATIONS[lang] ? { p15: P15_TRANSLATIONS[lang] } : {};
  // 📝🪪🚪 2027 2단계 (레벨 종합 시험 · 학생증 · 목요일 방탈출) — { p16: { levelExam, studentId, thuEscape } }
  const p16 = P16_TRANSLATIONS[lang] ? { p16: P16_TRANSLATIONS[lang] } : {};
  // 🏛️ TOPIK 실전 모의 시험장 — { p17: { topikMock } }
  const p17 = P17_TRANSLATIONS[lang] ? { p17: P17_TRANSLATIONS[lang] } : {};
  // 🎓💬💼 2027 3단계 (2027 정식 승인 잠금 · 1년 수료증 · 짝꿍 2분 대화 · 미접속 알림 · 취업센터) — { p18: {...} }
  const p18 = P18_TRANSLATIONS[lang] ? { p18: P18_TRANSLATIONS[lang] } : {};
  // ⚡ 첫 화면 "로그인 없이 1문제 바로 풀기" 즉시 퀴즈 카드 — { p19: { instantQuiz } }
  const p19 = P19_TRANSLATIONS[lang] ? { p19: P19_TRANSLATIONS[lang] } : {};
  // 🃏 고스톱식 손맛 + 탭=즉시 시작 — { p20: { gostop } }
  const p20 = P20_TRANSLATIONS[lang] ? { p20: P20_TRANSLATIONS[lang] } : {};
  // 📨 학생 전달함 — 학생용 「📬 선생님 메시지」 — { p21: { msg } }
  const p21 = P21_TRANSLATIONS[lang] ? { p21: P21_TRANSLATIONS[lang] } : {};
  // 🏆 학습 보상(스트릭·학습 별·꾸미기 상점·주간 리그·30일 완주) — { p22: { rewards } }
  const p22 = P22_TRANSLATIONS[lang] ? { p22: P22_TRANSLATIONS[lang] } : {};
  // 👾 몬스터 단어 막기 (Word Defense) — { p23: { wordDefense }, game: { catalog: { word_defense } } }
  const p23 = P23_TRANSLATIONS[lang]
    ? { p23: { wordDefense: P23_TRANSLATIONS[lang].wordDefense }, game: P23_TRANSLATIONS[lang].game }
    : {};
  // 🧩🌧️ 링고 매치 · 링고 클릭: 워드 레인 — { p24: { lingo }, game: { catalog: { lingo_match, word_rain } } }
  const p24 = P24_TRANSLATIONS[lang]
    ? { p24: P24_TRANSLATIONS[lang].p24, game: P24_TRANSLATIONS[lang].game }
    : {};
  // 🧭 2027 학생 마이페이지 '학습 내비게이션' — { p25: { learningNav } }
  const p25 = P25_TRANSLATIONS[lang] ? { p25: P25_TRANSLATIONS[lang] } : {};
  // 📈🎓 2027 Wave 3-B — 나의 향상 그래프 · 익명 연구 동의 · 입학 레벨테스트 — { p26: { growth, research, levelTest } }
  const p26 = P26_TRANSLATIONS[lang] ? { p26: P26_TRANSLATIONS[lang] } : {};
  // 🎡 2026-12-28 한글 소리 룰렛 (가나다 휠) 정식 탑재 — { p27: { roulette } }
  const p27 = P27_TRANSLATIONS[lang] ? { p27: P27_TRANSLATIONS[lang] } : {};
  // 🎓 2026-12-29 레벨별 주 3회 × 60분 자동 수업 + ⭐ 오늘 한 줄 후기 + 🎬 게임 영상 숙제 링크 — { p28: { class60 } }
  const p28 = P28_TRANSLATIONS[lang] ? { p28: P28_TRANSLATIONS[lang] } : {};
  // 🎬 2026-12-29 2027 시작 안내 영상(90초) 배너 — { p29: { onboardingVideo } }
  const p29 = P29_TRANSLATIONS[lang] ? { p29: P29_TRANSLATIONS[lang] } : {};
  // 🎯 2026-12-29 방문자 잡기 홈 (1버튼 + 4큰카드 + 더보기) — { p30: { catch } }
  const p30 = P30_TRANSLATIONS[lang] ? { p30: P30_TRANSLATIONS[lang] } : {};
  // ⚔️ 실시간 대결방 · 16:9 중계화면 — { battle: {...} } 형태로 병합한다.
  const battle = BATTLE_TRANSLATIONS[lang] || {};
  // 공용 UI 문구(헤더 앱 다운로드 버튼 등) — { ui: { appInstall: {...} } } 형태로 병합한다.
  const ui = UI_TRANSLATIONS[lang] || {};
  mergedLocales[lang] = [
    rawLocales[lang], PREMIUM_TRANSLATIONS[lang] || {}, p5, aboutV2, tv,
    p6, p7, p8, p9, p10, p11, p12, p13, p14, p15, p16, p17, p18, p19, p20, p21, p22, p23, p24, p25, p26, p27, p28, p29, battle, ui,
  ].reduce((acc, part) => deepMerge(acc, part), {});
  // 🎯 2026-12-29 방문자 잡기 홈 (1버튼 + 4큰카드 + 더보기) — 기존 병합 배열은 그대로 두고 p30 만 이어서 deep-merge 한다.
  if (P30_TRANSLATIONS[lang]) mergedLocales[lang] = deepMerge(mergedLocales[lang], p30);
  // 🇲🇲 2026-12-30 코리언클릭 미얀마 2027 도전반 (#/recruit-mm) — my · ko · en 3개 언어만 병합한다.
  if (P31_TRANSLATIONS[lang]) mergedLocales[lang] = deepMerge(mergedLocales[lang], { p31: P31_TRANSLATIONS[lang] });
  // 🔐 2027-01-01 Google 로그인 팝업 우회 · 인앱 브라우저 주소 복사 안내 — { p32: { googleAuth } }
  if (P32_TRANSLATIONS[lang]) mergedLocales[lang] = deepMerge(mergedLocales[lang], { p32: P32_TRANSLATIONS[lang] });
}

export default mergedLocales;