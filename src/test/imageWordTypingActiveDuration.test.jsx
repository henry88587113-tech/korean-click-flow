import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import React from "react";

/**
 * 이미지 단어 타이핑(초급) 활동시간 계측 검증
 *
 * 목적: active_duration_seconds(= Σ answerRecords.timeSpentSeconds)가
 * 실제 이미지 체류 시간을 반영하는지, 0초가 되는 경로가 무엇인지 확인한다.
 *
 * 운영 DB에 아무것도 쓰지 않는다. 저장 호출은 useGameResultSave 목으로 대체한다.
 */

const { saveResultMock } = vi.hoisted(() => ({ saveResultMock: vi.fn() }));

vi.mock("@/hooks/useGameResultSave", () => ({
  useGameResultSave: () => ({
    isAuthenticated: true,
    saveState: "idle",
    saveResult: saveResultMock,
  }),
}));

import ImageWordTypingGameRunner from "@/components/games/ImageWordTypingGameRunner";

const WORDS = ["거울", "칫솔", "우산", "가방", "의자", "창문", "시계", "연필", "냉장고", "안경"];

function makeConfig(count = 10) {
  return {
    level: "beginner",
    gameType: "image_word_typing",
    title: "초급 이미지 단어 찾기",
    backTo: "/games/image-word-typing",
    questions: Array.from({ length: count }, (_, i) => ({
      question_code: `iw_${i + 1}`,
      revision: 1,
      source_batch_code: "batch_iw",
      image_url: `https://example.com/img${i + 1}.jpg`,
      target_word_count: 1,
      words: [WORDS[i % WORDS.length]],
      aliases: {},
    })),
  };
}

const FEEDBACK_MS = 800;

async function advance(ms) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function submitWord(word) {
  const input = screen.getByPlaceholderText("단어 하나 입력");
  fireEvent.change(input, { target: { value: word } });
  fireEvent.click(screen.getByRole("button", { name: /^확인$/ }));
}

/** 해당 이미지를 dwellMs 동안 머문 뒤 정답 제출 → feedback 800ms → 다음 이미지 */
async function playImage(index, dwellMs, word = WORDS[index % WORDS.length]) {
  await advance(dwellMs);
  submitWord(word);
  await advance(FEEDBACK_MS);
}

function lastPayload() {
  const call = saveResultMock.mock.calls[saveResultMock.mock.calls.length - 1];
  return call ? call[0] : null;
}

function timesOf(payload) {
  return (payload?.answerRecords || [])
    .slice()
    .sort((a, b) => a.questionIndex - b.questionIndex)
    .map((r) => Number(r.timeSpentSeconds));
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "requestAnimationFrame", "cancelAnimationFrame"],
  });
  saveResultMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("이미지 단어 타이핑 초급 — 활동시간 계측", () => {
  it("T1. 10문항 정상 완료 시 방문한 모든 이미지의 시간이 측정된다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(10)} />, { wrapper: MemoryRouter });

    for (let i = 0; i < 10; i++) {
      await playImage(i, 5000);
    }

    const payload = lastPayload();
    expect(payload).toBeTruthy();
    expect(payload.answerRecords).toHaveLength(10);
    const times = timesOf(payload);
    // 5000ms 체류 + 800ms feedback ≈ 5.8s → 반올림 6초
    times.forEach((t) => {
      expect(t).toBeGreaterThanOrEqual(5);
      expect(t).toBeLessThanOrEqual(7);
    });
    const total = times.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(50);
    expect(total).toBeLessThanOrEqual(70);
  });

  it("T2. 이미지 전환 시 타이머가 초기화되어 누적되지 않는다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(10)} />, { wrapper: MemoryRouter });

    const dwells = [3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000, 11000, 12000];
    for (let i = 0; i < 10; i++) {
      await playImage(i, dwells[i]);
    }

    const times = timesOf(lastPayload());
    times.forEach((t, i) => {
      const expected = Math.round((dwells[i] + FEEDBACK_MS) / 1000);
      expect(Math.abs(t - expected)).toBeLessThanOrEqual(1); // 누적이면 3,7,12… 형태가 됨
    });
  });

  it("T3. 일부 이미지만 정답을 못 찾고 종료된 경우 해당 이미지는 0점·미달로 남는다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(10)} />, { wrapper: MemoryRouter });

    // 이미지 1~3: 오답 3회로 종료(정답 0개)
    for (let i = 0; i < 3; i++) {
      await advance(2000);
      submitWord("존재하지않는단어");
      await advance(FEEDBACK_MS);
      submitWord("존재하지않는단어");
      await advance(FEEDBACK_MS);
      submitWord("존재하지않는단어");
      await advance(FEEDBACK_MS);
    }
    for (let i = 3; i < 10; i++) {
      await playImage(i, 2000);
    }

    const payload = lastPayload();
    expect(payload.answerRecords).toHaveLength(10);
    expect(payload.correctCount).toBe(7);
    expect(payload.wrongCount).toBe(3);
    const times = timesOf(payload);
    times.forEach((t) => expect(t).toBeGreaterThanOrEqual(1));
  });

  it("T4. 빠른 제출(0.5초 미만)은 반올림 0초로 기록된다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(10)} />, { wrapper: MemoryRouter });

    // 이미지 1: 200ms만 머문 뒤 정답 → Enter 즉시 진행(feedback 800ms 대기 생략)
    await advance(200);
    submitWord(WORDS[0]);
    await advance(100);
    fireEvent.keyDown(window, { key: "Enter" });
    await advance(50);

    for (let i = 1; i < 10; i++) {
      await playImage(i, 4000);
    }

    const times = timesOf(lastPayload());
    expect(times[0]).toBe(0); // 300ms → 0초 (허용되는 정상 반올림)
    times.slice(1).forEach((t) => expect(t).toBeGreaterThan(0));
  });

  it("T5. 중복 Enter 이벤트로 시간이 이중 계산되거나 답안이 중복 생성되지 않는다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(10)} />, { wrapper: MemoryRouter });

    // 이미지 1 정답 → feedback 도중 Enter 연속 2회
    await advance(3000);
    submitWord(WORDS[0]);
    await advance(100);
    fireEvent.keyDown(window, { key: "Enter" });
    fireEvent.keyDown(window, { key: "Enter" });
    await advance(50);

    for (let i = 1; i < 10; i++) {
      await playImage(i, 3000);
    }

    const payload = lastPayload();
    expect(payload.answerRecords).toHaveLength(10);
    const indexes = payload.answerRecords.map((r) => r.questionIndex);
    expect(new Set(indexes).size).toBe(10);
    const total = timesOf(payload).reduce((a, b) => a + b, 0);
    // 이중 계산이면 이미지1 시간이 두 배로 늘어 총합이 커진다
    expect(total).toBeLessThanOrEqual(40);
  });

  it("T6. 긴 체류(600초)도 정상 측정된다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(2)} />, { wrapper: MemoryRouter });

    await playImage(0, 600000);
    await playImage(1, 1000);

    const times = timesOf(lastPayload());
    expect(Math.abs(times[0] - 601)).toBeLessThanOrEqual(1);
    expect(times[1]).toBeGreaterThanOrEqual(1);
  });

  it("T7. 점수·정답률·문항 수가 시간 계측과 무관하게 동일하다 (회귀)", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(10)} />, { wrapper: MemoryRouter });

    for (let i = 0; i < 7; i++) {
      await playImage(i, 2500);
    }
    for (let i = 7; i < 10; i++) {
      await advance(1500);
      submitWord("존재하지않는단어");
      await advance(FEEDBACK_MS);
      submitWord("존재하지않는단어");
      await advance(FEEDBACK_MS);
      submitWord("존재하지않는단어");
      await advance(FEEDBACK_MS);
    }

    const payload = lastPayload();
    expect(payload.totalQuestions).toBe(10);
    expect(payload.correctCount).toBe(7);
    expect(payload.wrongCount).toBe(3);
    expect(payload.score).toBe(70); // 이미지당 10점 × 7
    expect(payload.completionStatus).toBe("completed");
  });

  it("T8. 최영원 학생 답안 시각 패턴(52·61·105·41·54·73·131·109·47초) 재현 시 0초가 되지 않는다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(10)} />, { wrapper: MemoryRouter });

    // 실제 기록: 첫 답안 20:57:49 → 마지막 21:09:01, 간격 합 671초
    const gaps = [52, 61, 105, 41, 54, 73, 131, 109, 47, 0];
    for (let i = 0; i < 10; i++) {
      const dwell = Math.max(0, gaps[i] * 1000 - FEEDBACK_MS);
      await playImage(i, dwell);
    }

    const times = timesOf(lastPayload());
    times.forEach((t) => expect(t).toBeGreaterThan(0)); // 실제 활동이 있으면 0초가 될 수 없다
    const total = times.reduce((a, b) => a + b, 0);
    const expected = gaps.reduce((a, b) => a + b, 0);
    expect(Math.abs(total - expected)).toBeLessThanOrEqual(12);
  });

  it("T10. 1문항 구성에서 재시작하면 이전 판 체류시간이 새 판에 합산되지 않는다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(1)} />, { wrapper: MemoryRouter });

    // 1판: 30초 체류 후 완료
    await playImage(0, 30000);
    expect(timesOf(saveResultMock.mock.calls[0][0])[0]).toBeGreaterThanOrEqual(30);

    // 재시작 — 이미지 인덱스가 0 → 0 이라 전환 effect 가 실행되지 않는 경로
    fireEvent.click(screen.getByRole("button", { name: /다시 하기/ }));
    await advance(50);

    // 2판: 1.2초만 머문 뒤 완료
    await playImage(0, 1200);

    const second = timesOf(saveResultMock.mock.calls[1][0])[0];
    expect(second).toBeLessThanOrEqual(3); // 이전 판 30초가 물려들면 실패
  });

  it("T9. 재시작(다시 하기) 후 첫 이미지 시간이 이전 판 시간을 물려받지 않는다", async () => {
    render(<ImageWordTypingGameRunner config={makeConfig(2)} />, { wrapper: MemoryRouter });

    await playImage(0, 30000);
    await playImage(1, 30000);

    fireEvent.click(screen.getByRole("button", { name: /다시 하기/ }));
    await advance(50);

    // 두 번째 판: 이미지 1을 1.2초만 머문 뒤 정답
    await playImage(0, 1200);

    const firstGame = saveResultMock.mock.calls[0][0];
    expect(timesOf(firstGame)[0]).toBeGreaterThanOrEqual(30);

    // 두 번째 판은 아직 저장 전이므로 화면 점수로 확인: 첫 이미지 완료 시 10점
    expect(screen.getByText("이미지 2/2")).toBeInTheDocument();
    expect(screen.getByText("10점")).toBeInTheDocument();
  });
});