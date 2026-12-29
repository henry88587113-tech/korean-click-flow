// 🎬 2027 시작 안내 영상(90초) 배너 — 전용 i18n 키.
// 기존 locale JSON 은 건드리지 않고 locales/index.js 에서 p29.* 네임스페이스로 deep-merge 한다.
// ko · en 전체 번역, 그 밖의 언어는 기존 FALLBACK_CHAIN(en) 으로 영어를 보여 준다.
// 화면에서는 지금 언어(ko → 한국어 / 그 밖 → English)를 먼저 보여 주고,
// 아래 [English / 한국어] 토글로 다른 언어 요약을 펼쳐 볼 수 있다(한·영 병기).

export const P29_TRANSLATIONS = {
  ko: {
    onboardingVideo: {
      badge: "🎬 2027 시작 가이드 · 90초",
      freeBadge: "무료",
      title: "🎬 90초 2027 안내 영상 보기",
      sub: "2027 수업에 필요한 모든 것을 90초로 정리했어요. 영상부터 보고 시작하세요!",

      item1Title: "① 코리언클릭 톡",
      item1Desc: "공지·숙제·선생님 1:1 메시지",
      item2Title: "② 레벨테스트 (30문항)",
      item2Desc: "약 15분, 딱 한 번! 자동으로 반이 정해져요",
      item3Title: "③ 주 3회 60분 수업 + Day 1/2/3 게임 영상",
      item3Desc: "게임 영상은 마이페이지 Step 5에 링크를 붙여 저장해요",
      item4Title: "④ 한영 입트임 — 매일 5분!",
      item4Desc: "수업 없는 날에도 매일 소리 내어 말해요",

      watchBtn: "▶ 90초 안내 영상 보기",
      watchHint: "새 창에서 열려요 · 로그인 없이 바로 볼 수 있어요",
      talkLink: "💬 코리언클릭 톡 열기 ↗",
      otherLangToggle: "🇺🇸 English로 보기",
      otherLangClose: "접기",
    },
  },
  en: {
    onboardingVideo: {
      badge: "🎬 2027 Start Guide · 90 sec",
      freeBadge: "Free",
      title: "🎬 Watch the 90-sec 2027 Guide Video",
      sub: "Everything you need for your 2027 class in 90 seconds. Watch first, then start!",

      item1Title: "① KoreanClick Talk",
      item1Desc: "Class news · homework · 1:1 teacher messages",
      item2Title: "② Level Test (30 Qs)",
      item2Desc: "About 15 min · once · your level is set automatically",
      item3Title: "③ 3×/week 60-min Class + Day 1/2/3 Game Clip",
      item3Desc: "Day 1 Lingo Match · Day 2 Word Rain · Day 3 Monster Word Defense / Malmun World 3D — paste your clip link in My Page Step 5 and Save",
      item4Title: "④ KO·EN Speak — 5 min EVERY DAY!",
      item4Desc: "Outside class days too — speak out loud for 5 minutes",

      watchBtn: "▶ Watch the 90-sec Guide Video",
      watchHint: "Opens in a new tab · no login needed",
      talkLink: "💬 Open KoreanClick Talk ↗",
      otherLangToggle: "🇰🇷 한국어로 보기",
      otherLangClose: "Close",
    },
  },
};

export default P29_TRANSLATIONS;
