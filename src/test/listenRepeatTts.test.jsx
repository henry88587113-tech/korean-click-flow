import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import useListenRepeatTts from "@/hooks/useListenRepeatTts";

// 게임용 useSpeechPlayer와 독립인 F-1 전용 TTS 훅 테스트.
// window.speechSynthesis를 모킹해 반복/정지/일시정지 동작만 검증한다.

class FakeUtterance {
  constructor(text) {
    this.text = text;
    this.lang = "";
    this.voice = null;
    this.rate = 1;
    this.onend = null;
    this.onerror = null;
  }
}

function makeSynthMock() {
  const spoken = [];
  const synth = {
    cancel: vi.fn(),
    speak: vi.fn((u) => {
      spoken.push(u);
      synth.speaking = true;
    }),
    pause: vi.fn(() => {
      synth.paused = true;
    }),
    resume: vi.fn(() => {
      synth.paused = false;
    }),
    speaking: false,
    paused: false,
    getVoices: vi.fn(() => []),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  return { synth, spoken };
}

describe("useListenRepeatTts", () => {
  let mock;
  beforeEach(() => {
    vi.useFakeTimers();
    mock = makeSynthMock();
    window.speechSynthesis = mock.synth;
    window.SpeechSynthesisUtterance = FakeUtterance;
  });
  afterEach(() => {
    vi.useRealTimers();
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
  });

  const endLast = () =>
    act(() => {
      const u = mock.spoken[mock.spoken.length - 1];
      mock.synth.speaking = false;
      u.onend && u.onend({});
    });

  it("반복 3회: 각 문장을 3번 읽고 idle로 종료", async () => {
    const { result } = renderHook(() => useListenRepeatTts());
    act(() => {
      result.current.playAll(["안녕하세요."], { repeat: 3, rate: 1, gapSeconds: 0 });
    });
    expect(result.current.status).toBe("playing");
    for (let i = 0; i < 2; i++) {
      endLast();
      act(() => {
        vi.advanceTimersByTime(0);
      });
    }
    expect(mock.spoken.length).toBe(3);
    endLast();
    expect(result.current.status).toBe("idle");
    expect(result.current.currentIndex).toBe(-1);
  });

  it("2문장: 1번 문장 3회 후 2번 문장으로 이동, 현재 문장 인덱스 강조", async () => {
    const { result } = renderHook(() => useListenRepeatTts());
    act(() => {
      result.current.playAll(["첫 문장.", "둘째 문장."], { repeat: 3, rate: 1, gapSeconds: 0 });
    });
    // 1번 문장 1회 종료
    endLast();
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(result.current.currentIndex).toBe(0);
    // 나머지 2회 종료 → 2번 문장 진입
    endLast();
    act(() => {
      vi.advanceTimersByTime(0);
    });
    endLast();
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(result.current.currentIndex).toBe(1);
    expect(mock.spoken.length).toBe(4);
  });

  it("정지: 재생 중 stop하면 cancel되고 idle", async () => {
    const { result } = renderHook(() => useListenRepeatTts());
    act(() => {
      result.current.playAll(["안녕하세요.", "반갑습니다."], { repeat: 1, rate: 1, gapSeconds: 3 });
    });
    act(() => {
      result.current.stop();
    });
    expect(mock.synth.cancel).toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
  });

  it("일시정지/재개: 문장 사이 대기 중 pause → resume → 다음 문장 재생", async () => {
    const { result } = renderHook(() => useListenRepeatTts());
    act(() => {
      result.current.playAll(["첫 문장.", "둘째 문장."], { repeat: 1, rate: 1, gapSeconds: 3 });
    });
    endLast(); // 1번 문장 종료 → 3초 쉬는 시간 진입
    act(() => {
      result.current.pause();
    });
    expect(result.current.status).toBe("paused");
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(mock.spoken.length).toBe(1); // 정지 상태에서는 다음 문장이 재생되지 않음
    act(() => {
      result.current.resume();
    });
    expect(result.current.status).toBe("playing");
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    expect(mock.spoken.length).toBe(2);
    expect(result.current.currentIndex).toBe(1);
  });

  it("무한 반복: 마지막 문장 뒤 다시 첫 문장으로 순환, 정지로 종료", async () => {
    const { result } = renderHook(() => useListenRepeatTts());
    act(() => {
      result.current.playAll(["첫 문장.", "둘째 문장."], {
        repeat: "infinite",
        rate: 1,
        gapSeconds: 0,
      });
    });
    // 1번 → 2번 → 다시 1번
    endLast();
    act(() => {
      vi.advanceTimersByTime(0);
    });
    endLast();
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(mock.spoken.length).toBe(3);
    expect(result.current.currentIndex).toBe(0);
    act(() => {
      result.current.stop();
    });
    expect(result.current.status).toBe("idle");
  });

  it("문장별 듣기(speakOne): 1개만 읽고, 전체 재생을 먼저 정지", async () => {
    const { result } = renderHook(() => useListenRepeatTts());
    act(() => {
      result.current.playAll(["전체 문장."], { repeat: 1, rate: 1, gapSeconds: 3 });
    });
    act(() => {
      result.current.speakOne("혼자 듣는 문장.", 1);
    });
    expect(mock.spoken.length).toBe(2);
    expect(mock.spoken[1].text).toBe("혼자 듣는 문장.");
    endLast();
    expect(result.current.status).toBe("idle");
  });

  it("unmount 시 speechSynthesis.cancel로 정리", async () => {
    const { result, unmount } = renderHook(() => useListenRepeatTts());
    act(() => {
      result.current.playAll(["안녕하세요."], { repeat: 1, rate: 1, gapSeconds: 0 });
    });
    unmount();
    expect(mock.synth.cancel).toHaveBeenCalled();
  });
});