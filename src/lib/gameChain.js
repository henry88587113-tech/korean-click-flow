/**
 * gameChain.js — 1분 게임 자연 연결 («다음 1판 바로 하기 ▶»)
 *
 * 2027-01-01 성헌님 지시: 빠른 게임의 결과·완료 화면에서 다음 게임으로 자연스럽게 이어지게 한다.
 *   한글 소리 룰렛 → 일상 짝꿍 동사 룰렛 → 4단계 자동 입트임 드릴 → K-드라마 말투 변신 → 전국 팔도 사투리 룰렛 → 읽기클릭
 *
 * · 공개 HTML(public/games/*.html) 안의 버튼은 외부 요청 0 · ₩0 로 같은 출처 해시 라우트만 쓴다.
 * · 마지막 '읽기클릭'은 별도 무료 PWA(henry88587113-tech.github.io/read-click)로 보낸다.
 * · 이 파일은 QA 가 HTML 버튼의 링크·testid 를 대조하는 기준표다.
 */

export const READ_CLICK_URL = "https://henry88587113-tech.github.io/read-click/?from=malmunclick-chain";

export const NEXT_GAME_BUTTON_TESTID = "next-game-btn";
export const NEXT_GAME_BUTTON_KO = "다음 1판 바로 하기 ▶";
export const NEXT_GAME_BUTTON_EN = "Next 1-min game ▶";

export const GAME_CHAIN = [
  {
    key: "hangul-roulette",
    file: "public/games/hangul-roulette.html",
    route: "/games/hangul-roulette",
    ko: "한글 소리 룰렛",
    en: "Hangul Sound Wheel",
    nextKey: "collocation-roulette",
    nextKo: "일상 짝꿍 동사 룰렛 100쌍",
    nextEn: "Everyday Collocation Roulette",
    nextHash: "#/games/collocation-roulette",
  },
  {
    key: "collocation-roulette",
    file: "public/games/collocation-roulette.html",
    route: "/games/collocation-roulette",
    ko: "일상 짝꿍 동사 룰렛 100쌍",
    en: "Everyday Collocation Roulette",
    nextKey: "pattern-drill",
    nextKo: "4단계 자동 입트임 드릴",
    nextEn: "4-Step Automatic Speaking Drill",
    nextHash: "#/games/pattern-drill",
  },
  {
    key: "pattern-drill",
    file: "public/games/pattern-drill.html",
    route: "/games/pattern-drill",
    ko: "4단계 자동 입트임 드릴",
    en: "4-Step Automatic Speaking Drill",
    nextKey: "kdrama-tone",
    nextKo: "K-드라마 말투 변신",
    nextEn: "K-Drama Tone Switch",
    nextHash: "#/games/kdrama-tone",
  },
  {
    key: "kdrama-tone",
    file: "public/games/kdrama-tone.html",
    route: "/games/kdrama-tone",
    ko: "K-드라마 말투 변신",
    en: "K-Drama Tone Switch",
    nextKey: "satoori-roulette",
    nextKo: "전국 팔도 사투리 룰렛",
    nextEn: "Korean Dialect Roulette",
    nextHash: "#/games/satoori-roulette",
  },
  {
    key: "satoori-roulette",
    file: "public/games/satoori-roulette.html",
    route: "/games/satoori-roulette",
    ko: "전국 팔도 사투리 룰렛",
    en: "Korean Dialect Roulette",
    nextKey: "read-click",
    nextKo: "읽기클릭",
    nextEn: "ReadClick",
    nextUrl: READ_CLICK_URL,
  },
];

export function nextGameOf(key) {
  return GAME_CHAIN.find((g) => g.key === key) || null;
}
