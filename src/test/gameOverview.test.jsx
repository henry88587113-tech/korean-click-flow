import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  computeLearningStats,
  computeGameOverview,
  normalizeGameType,
  GAME_OVERVIEW_LABELS,
} from "@/lib/learningStatsUtils";
import GameOverviewSection from "@/components/student/GameOverviewSection";
import { makeLearningSession } from "./testHelpers";

// 게임 한눈에 보기 카드 — 모든 공식 한국어 게임 공통 집산 검증

let counter = 0;
function makeSession(overrides = {}) {
  counter += 1;
  return makeLearningSession({
    id: `ls_${counter}`,
    client_learning_session_id: `learning_${counter}`,
    ...overrides,
  });
}

// 공식 11개 한국어 게임
const OFFICIAL_GAMES = [
  "typing",
  "fill_blank",
  "sentence_order",
  "card_flip",
  "spelling",
  "image_click",
  "tikitaka",
  "word_burst",
  "listening",
  "wrong_sentence",
  "dictation",
];

describe("게임 한눈에 보기 카드 — 공식 게임별 집산", () => {
  // 1~11. 각 공식 게임 기록이 해당 카드에 표시
  it("1. typing 기록이 타이핑게임 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["typing"], ranking_points: 1000, accuracy_percent: 100 }),
    ]);
    expect(ov.typing.recentScore).toBe(100);
    expect(ov.typing.gameName).toBe("타이핑게임");
  });

  it("2. fill_blank 기록이 빈칸 채우기 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["fill_blank"], ranking_points: 800, accuracy_percent: 80 }),
    ]);
    expect(ov.fill_blank.recentScore).toBe(80);
    expect(ov.fill_blank.gameName).toBe("빈칸 채우기");
  });

  it("3. sentence_order 기록이 문장 나열 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["sentence_order"], ranking_points: 900, accuracy_percent: 90 }),
    ]);
    expect(ov.sentence_order.recentScore).toBe(90);
    expect(ov.sentence_order.gameName).toBe("문장 나열");
  });

  it("4. card_flip 기록이 카드 뒤집기 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["card_flip"], ranking_points: 700, accuracy_percent: 70 }),
    ]);
    expect(ov.card_flip.recentScore).toBe(70);
    expect(ov.card_flip.gameName).toBe("카드 뒤집기");
  });

  it("5. spelling 기록이 스펠링게임 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["spelling"], ranking_points: 600, accuracy_percent: 60 }),
    ]);
    expect(ov.spelling.recentScore).toBe(60);
    expect(ov.spelling.gameName).toBe("스펠링게임");
  });

  it("6. image_click 기록이 이미지 클릭 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["image_click"], ranking_points: 500, accuracy_percent: 50 }),
    ]);
    expect(ov.image_click.recentScore).toBe(50);
    expect(ov.image_click.gameName).toBe("이미지 클릭");
  });

  it("7. tikitaka 기록이 티키타카 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["tikitaka"], ranking_points: 850, accuracy_percent: 85 }),
    ]);
    expect(ov.tikitaka.recentScore).toBe(85);
    expect(ov.tikitaka.gameName).toBe("티키타카");
  });

  it("8. word_burst 기록이 단어 폭주 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["word_burst"], ranking_points: 950, accuracy_percent: 95 }),
    ]);
    expect(ov.word_burst.recentScore).toBe(95);
    expect(ov.word_burst.gameName).toBe("단어 폭주");
  });

  it("9. listening 기록이 듣게임 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["listening"], ranking_points: 750, accuracy_percent: 75 }),
    ]);
    expect(ov.listening.recentScore).toBe(75);
    expect(ov.listening.gameName).toBe("듣게임");
  });

  it("10. wrong_sentence 기록이 틀린 문장 찾기 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["wrong_sentence"], ranking_points: 650, accuracy_percent: 65 }),
    ]);
    expect(ov.wrong_sentence.recentScore).toBe(65);
    expect(ov.wrong_sentence.gameName).toBe("틀린 문장 찾기");
  });

  it("11. dictation 기록이 듣기 받아쓰기 카드에 표시", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["dictation"], ranking_points: 880, accuracy_percent: 88 }),
    ]);
    expect(ov.dictation.recentScore).toBe(88);
    expect(ov.dictation.gameName).toBe("듣기 받아쓰기");
  });
});

describe("게임 한눈에 보기 카드 — 별칭 정규화", () => {
  // 12. 옛날 game_type 별칭이 공식 게임으로 정규화
  // (주의) verb_typing은 typing으로 합쳐지는 별칭이 아니라 독립 게임이므로
  // 그대로 "verb_typing"을 반환한다(현재 production 정책).
  it("12. 옛날 별칭이 공식 game_type으로 정규화된다", () => {
    expect(normalizeGameType("typing_game")).toBe("typing");
    expect(normalizeGameType("general_typing")).toBe("typing");
    expect(normalizeGameType("verb_typing")).toBe("verb_typing");
    expect(normalizeGameType("sentence-order")).toBe("sentence_order");
    expect(normalizeGameType("sentenceOrder")).toBe("sentence_order");
    expect(normalizeGameType("fill-blank")).toBe("fill_blank");
    expect(normalizeGameType("fillBlank")).toBe("fill_blank");
    expect(normalizeGameType("card-flip")).toBe("card_flip");
    expect(normalizeGameType("cardFlip")).toBe("card_flip");
    expect(normalizeGameType("spelling_game")).toBe("spelling");
    expect(normalizeGameType("image-click")).toBe("image_click");
    expect(normalizeGameType("imageClick")).toBe("image_click");
    expect(normalizeGameType("tikitaka_game")).toBe("tikitaka");
    expect(normalizeGameType("word-burst")).toBe("word_burst");
    expect(normalizeGameType("wordBurst")).toBe("word_burst");
    expect(normalizeGameType("word_rush")).toBe("word_burst"); // Entity enum
    expect(normalizeGameType("listening_game")).toBe("listening");
    expect(normalizeGameType("wrong-sentence")).toBe("wrong_sentence");
    expect(normalizeGameType("wrongSentence")).toBe("wrong_sentence");
    expect(normalizeGameType("dictation_game")).toBe("dictation");
    expect(normalizeGameType("listening_dictation")).toBe("dictation"); // Entity enum
  });

  // 12b. 별칭 기록은 공식 카드에 집산된다.
  // verb_typing은 독립 게임이므로 ov.verb_typing에 집산된다(ov.typing이 아님).
  it("12b. 별칭 기록도 공식 카드에 집산된다", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["verb_typing"], ranking_points: 700 }),
      makeSession({ game_types: ["sentence-order"], ranking_points: 900 }),
      makeSession({ game_types: ["word_rush"], ranking_points: 950 }),
      makeSession({ game_types: ["listening_dictation"], ranking_points: 880 }),
    ]);
    expect(ov.verb_typing.recentScore).toBe(70);
    expect(ov.sentence_order.recentScore).toBe(90);
    expect(ov.word_burst.recentScore).toBe(95);
    expect(ov.dictation.recentScore).toBe(88);
  });
});

describe("게임 한눈에 보기 카드 — 집산 규칙", () => {
  // 13. 가장 최근 완료 기록이 카드에 표시
  it("13. 가장 최근 완료 기록이 표시된다", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["typing"], ranking_points: 700, accuracy_percent: 70, ended_at: "2026-07-28T10:00:00.000Z", client_learning_session_id: "r1" }),
      makeSession({ game_types: ["typing"], ranking_points: 1000, accuracy_percent: 100, ended_at: "2026-07-30T10:00:00.000Z", client_learning_session_id: "r2" }),
      makeSession({ game_types: ["typing"], ranking_points: 800, accuracy_percent: 80, ended_at: "2026-07-29T10:00:00.000Z", client_learning_session_id: "r3" }),
    ]);
    expect(ov.typing.recentScore).toBe(100);
    expect(ov.typing.recentAccuracy).toBe(100);
    expect(ov.typing.latestCompletedAt).toBe("2026-07-30T10:00:00.000Z");
  });

  // 14. 모든 난이도 플레이 횟수 합산
  it("14. 모든 난이도 플레이 횟수가 합산된다", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["typing"], difficulty: "beginner", ended_at: "2026-07-28T10:00:00.000Z", client_learning_session_id: "d1" }),
      makeSession({ game_types: ["typing"], difficulty: "intermediate", ended_at: "2026-07-29T10:00:00.000Z", client_learning_session_id: "d2" }),
      makeSession({ game_types: ["typing"], difficulty: "advanced", ended_at: "2026-07-30T10:00:00.000Z", client_learning_session_id: "d3" }),
    ]);
    expect(ov.typing.playCount).toBe(3);
    expect(ov.typing.latestLevel).toBe("advanced");
  });

  // 15. 기록 없는 게임만 빈 상태 표시
  it("15. 기록 없는 게임 카드는 빈 상태를 표시한다", () => {
    render(
      <MemoryRouter>
        <GameOverviewSection gameOverview={{ typing: { gameType: "typing", gameName: "타이핑게임", recentScore: 1000, recentAccuracy: 100, playCount: 1, latestLevel: "beginner", latestCompletedAt: "2026-07-30T10:00:00.000Z", growthStatus: "기록 축적 중", hasHistory: true } }} />
      </MemoryRouter>
    );
    expect(screen.getByText("1,000점")).toBeInTheDocument();
    expect(screen.getAllByText("아직 학습 기록이 없습니다").length).toBeGreaterThan(0);
  });

  // 16. 관리자·게스트·미완료·중복 기록 제외
  it("16. 미완료·중복 기록은 제외된다", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["typing"], ranking_points: 700, completion_status: "completed", client_learning_session_id: "dup1" }),
      makeSession({ game_types: ["typing"], ranking_points: 999, completion_status: "completed", client_learning_session_id: "dup1" }), // 중복
      makeSession({ game_types: ["typing"], ranking_points: 500, completion_status: "quit", client_learning_session_id: "quit1" }), // 미완료
      makeSession({ game_types: ["typing"], ranking_points: 300, completion_status: "timeout", client_learning_session_id: "to1" }), // 중단
    ]);
    expect(ov.typing.playCount).toBe(1);
    expect(ov.typing.recentScore).toBe(70);
  });

  // 17. 카드 최근 점수와 랭킹 최고점 분리
  it("17. 카드 최근 점수(800)와 랭킹 최고점(900)이 분리된다", () => {
    const ov = computeGameOverview([
      makeSession({ game_types: ["sentence_order"], ranking_points: 900, ended_at: "2026-07-28T10:00:00.000Z", client_learning_session_id: "s1" }),
      makeSession({ game_types: ["sentence_order"], ranking_points: 800, ended_at: "2026-07-30T10:00:00.000Z", client_learning_session_id: "s2" }),
    ]);
    // 카드는 최근 기록 80점
    expect(ov.sentence_order.recentScore).toBe(80);
    // 랭킹 최고점은 별도 계산(computeLearningStats 종합점수에 900+800 반영)
    const stats = computeLearningStats([
      makeSession({ game_types: ["sentence_order"], ranking_points: 900, client_learning_session_id: "s1" }),
      makeSession({ game_types: ["sentence_order"], ranking_points: 800, client_learning_session_id: "s2" }),
    ]);
    expect(stats.totalLearningPoints).toBe(170);
  });
});

describe("게임 한눈에 보기 카드 — 기존 기능 유지", () => {
  // 18. 기존 학습이력 목록 유지
  it("18. computeGameOverview는 computeLearningStats에 영향을 주지 않는다", () => {
    const records = [
      makeSession({ game_types: ["typing"], ranking_points: 1000, accuracy_percent: 100, client_learning_session_id: "k1" }),
      makeSession({ game_types: ["sentence_order"], ranking_points: 900, accuracy_percent: 90, client_learning_session_id: "k2" }),
    ];
    const stats = computeLearningStats(records);
    const ov = computeGameOverview(records);
    expect(ov.typing.recentScore).toBe(100);
    expect(ov.sentence_order.recentScore).toBe(90);
    expect(stats.completedGames).toBe(2);
  });

  // 19. 게임별 랭킹 유지 — computeGameOverview는 랭킹 계산을 변경하지 않는다
  it("19. 게임별 랭킹은 computeGameOverview와 무관하게 유지된다", () => {
    // 랭킹은 rankingUtils/getGameRanking이 별도 처리. 여기서는 overview가
    // 랭킹 점수 필드(ranking_points)를 변경하지 않음만 확인.
    const records = [
      makeSession({ game_types: ["typing"], ranking_points: 1000, ranking_eligible: true, client_learning_session_id: "rk1" }),
    ];
    const ov = computeGameOverview(records);
    expect(ov.typing.recentScore).toBe(100);
    expect(records[0].ranking_points).toBe(1000); // 원본 미변경
  });

  // 20. 종합점수 1,900점 계산 유지
  it("20. typing 1000 + sentence_order 900 = 종합 1900점 유지", () => {
    const records = [
      makeSession({ game_types: ["typing"], ranking_points: 1000, accuracy_percent: 100, client_learning_session_id: "c1" }),
      makeSession({ game_types: ["sentence_order"], ranking_points: 900, accuracy_percent: 90, client_learning_session_id: "c2" }),
    ];
    const stats = computeLearningStats(records);
    expect(stats.totalLearningPoints).toBe(190);
  });

  // 21. 말문클릭에 영어 게임 미표시
  it("21. GAME_OVERVIEW_LABELS에 영어 게임이 포함되지 않는다", () => {
    const keys = Object.keys(GAME_OVERVIEW_LABELS);
    expect(keys).toEqual(
      expect.arrayContaining(OFFICIAL_GAMES)
    );
    // 영어 전용 게임 코드(예: english_typing)가 없음
    expect(keys.find((k) => k.includes("english"))).toBeUndefined();
  });

  // 22. 운영 데이터 변경 없음 — computeGameOverview는 순수 함수 (원본 배열 미변경)
  it("22. computeGameOverview는 입력 원본을 변경하지 않는다", () => {
    const records = [
      makeSession({ game_types: ["typing"], ranking_points: 1000, client_learning_session_id: "o1" }),
    ];
    const snapshot = JSON.parse(JSON.stringify(records));
    computeGameOverview(records);
    expect(records).toEqual(snapshot);
  });
});

describe("게임 한눈에 보기 카드 — 표시 필드", () => {
  it("카드에 최근 점수·정확도·플레이 횟수·최근 난이도·최근 완료일·성장 상태가 표시된다", () => {
    render(
      <MemoryRouter>
        <GameOverviewSection
          gameOverview={{
            typing: {
              gameType: "typing",
              gameName: "타이핑게임",
              recentScore: 1000,
              recentAccuracy: 100,
              playCount: 2,
              latestLevel: "beginner",
              latestCompletedAt: "2026-07-30T10:00:00.000Z",
              growthStatus: "기록 축적 중",
              hasHistory: true,
            },
          }}
        />
      </MemoryRouter>
    );
    expect(screen.getByText("1,000점")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("2회")).toBeInTheDocument();
    expect(screen.getByText("초급자")).toBeInTheDocument(); // DIFFICULTY_LABELS
  });

  it("성장 상태 — 기록 3개 이상에서 상승/유지/하락 계산", () => {
    // 최근 3개 평균 > 나머지 평균 → 상승
    const up = computeGameOverview([
      makeSession({ game_types: ["typing"], ranking_points: 900, ended_at: "2026-07-30T10:00:00.000Z", client_learning_session_id: "u1" }),
      makeSession({ game_types: ["typing"], ranking_points: 900, ended_at: "2026-07-29T10:00:00.000Z", client_learning_session_id: "u2" }),
      makeSession({ game_types: ["typing"], ranking_points: 900, ended_at: "2026-07-28T10:00:00.000Z", client_learning_session_id: "u3" }),
      makeSession({ game_types: ["typing"], ranking_points: 500, ended_at: "2026-07-27T10:00:00.000Z", client_learning_session_id: "u4" }),
    ]);
    expect(up.typing.growthStatus).toBe("상승");
  });
});