// 음성 훅 통일 회귀 테스트 — 실제 학생 게임이 검증 완료된 useSpeechPlayer를 사용하는지 정적 분석.
// useSpeechSynthesis를 직접 사용하는 실제 게임이 없는지 확인.
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const RUNNERS_USING_SPEECH = [
  "src/components/games/DictationGameRunner.jsx",
  "src/components/games/ImageSceneChoiceGameRunner.jsx",
  "src/components/games/VerbTypingGameRunner.jsx",
  "src/components/games/FillBlankGameRunner.jsx",
  "src/components/games/ListeningGameRunner.jsx",
  "src/components/games/TikitakaGameRunner.jsx",
  "src/features/initialConsonantAI/InitialConsonantAIGameRunner.jsx",
];

describe("음성 훅 통일 — 실제 게임은 useSpeechPlayer 사용", () => {
  RUNNERS_USING_SPEECH.forEach((relPath) => {
    it(`${relPath} 가 useSpeechPlayer 를 import 하고 useSpeechSynthesis 를 직접 사용하지 않는다`, () => {
      const full = path.resolve(relPath);
      const src = fs.existsSync(full) ? fs.readFileSync(full, "utf-8") : "";
      expect(src.length).toBeGreaterThan(0);
      expect(src).toContain("useSpeechPlayer");
      expect(src).not.toContain("useSpeechSynthesis");
    });
  });
});

describe("이미 useSpeechPlayer 사용 게임 — 회귀 확인", () => {
  const ALREADY_PLAYER = [
    "src/components/games/ListeningGameRunner.jsx",
    "src/components/games/TikitakaGameRunner.jsx",
    "src/components/games/MeaningPronunciation.jsx",
    "src/components/games/WrongAnswerPractice.jsx",
  ];
  ALREADY_PLAYER.forEach((relPath) => {
    it(`${relPath} 가 useSpeechPlayer 를 유지한다`, () => {
      const full = path.resolve(relPath);
      const src = fs.existsSync(full) ? fs.readFileSync(full, "utf-8") : "";
      expect(src).toContain("useSpeechPlayer");
    });
  });
});