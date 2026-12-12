import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import useListenRepeatSessionTracker from "@/hooks/useListenRepeatSessionTracker";

const { authMock, saveMock } = vi.hoisted(() => ({
  authMock: { me: vi.fn() },
  saveMock: vi.fn(),
}));
vi.mock("@/api/base44Client", () => ({ base44: { auth: authMock } }));
vi.mock("@/services/listenRepeatLearningService", () => ({
  saveListenRepeatSession: (...args) => saveMock(...args),
  fetchMyListenRepeatStats: vi.fn(),
  fetchAdminListenRepeatAnalytics: vi.fn(),
}));

const SOURCE = {
  sourceType: "official_book",
  bookId: "b1",
  bookTitle: "교재1",
  pageNumbers: [3],
  setNumbers: [2],
  sourceCount: 5,
  refForIndex: (i) => `3:${i}`,
};

let clock = 0;
const advance = (ms) => {
  clock += ms;
};

function setVisibility(state) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  clock = 1_700_000_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => clock);
  saveMock.mockReset();
  saveMock.mockResolvedValue({ ok: true, session_id: "s1" });
  authMock.me.mockReset();
  authMock.me.mockResolvedValue({ id: "user-A" });
  setVisibility("visible");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("듣기 학습이력 저장 안정성", () => {
  it("1. 정상 로그인 상태에서 학습 후 저장", async () => {
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    act(() => {
      result.current.onTtsStatus("playing");
      advance(3000);
      result.current.recordSentenceFinish(0);
      result.current.onTtsStatus("paused");
    });
    await act(async () => {
      await result.current.flush({ final: true });
    });
    expect(saveMock).toHaveBeenCalledTimes(1);
    const payload = saveMock.mock.calls[0][0];
    expect(payload.source_type).toBe("official_book");
    expect(payload.listened_seconds).toBe(3);
    expect(payload.sentence_play_count).toBe(1);
    expect(payload.finished_sentence_refs).toEqual(["3:0"]);
  });

  it("2. 인증 확인 일시 실패 후 복구 — 영구 게스트 확정 없이 보관 후 반영", async () => {
    authMock.me.mockRejectedValueOnce(new Error("network down"));
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    expect(saveMock).not.toHaveBeenCalled();

    // 미확인 구간 학습 이벤트 보관
    act(() => {
      result.current.onTtsStatus("playing");
      advance(4000);
      result.current.recordSentenceFinish(0);
      result.current.recordSentenceFinish(1);
      result.current.onTtsStatus("paused");
    });
    expect(saveMock).not.toHaveBeenCalled();

    // 인증 복구 → 세션 확정 시 보관된 이벤트가 중복 없이 1회 반영
    await act(async () => {
      await result.current.begin();
    });
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    expect(saveMock).toHaveBeenCalledTimes(1);
    const payload = saveMock.mock.calls[0][0];
    expect(payload.listened_seconds).toBe(4);
    expect(payload.sentence_play_count).toBe(2);
    expect(payload.unique_sentence_count).toBe(2);
  });

  it("3. 실제 게스트(401)는 저장하지 않고, 로그인 후 이전 게스트 이벤트를 오귀속하지 않는다", async () => {
    const err = Object.assign(new Error("unauthorized"), { response: { status: 401 } });
    authMock.me.mockRejectedValue(err);
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    act(() => {
      result.current.recordSentenceFinish(0);
      result.current.recordSentenceFinish(1);
    });
    await act(async () => {
      await result.current.flush({ final: true });
    });
    expect(saveMock).not.toHaveBeenCalled();

    // 같은 탭에서 로그인(게스트 재확인 주기 경과 후)
    advance(31 * 1000);
    authMock.me.mockResolvedValue({ id: "user-A" });
    await act(async () => {
      await result.current.begin();
    });
    act(() => result.current.recordSentenceFinish(2));
    await act(async () => {
      await result.current.flush({ final: true });
    });
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    const payload = saveMock.mock.calls[saveMock.mock.calls.length - 1][0];
    // 게스트 구간 2회는 포함되지 않고, 로그인 후 1회만 기록된다.
    expect(payload.sentence_play_count).toBe(1);
    expect(payload.unique_sentence_count).toBe(1);
  });

  it("4. 재생 시작 후 즉시 이탈(언마운트) 시 세션이 저장된다", async () => {
    const { result, unmount } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    act(() => {
      result.current.onTtsStatus("playing");
      advance(1200);
      result.current.recordSentenceFinish(0);
    });
    unmount();
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    expect(saveMock.mock.calls[0][0].sentence_play_count).toBe(1);
  });

  it("5. 모바일 탭 숨김·복귀 — 숨김 시 저장, 복귀 후 이어서 누적", async () => {
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    act(() => {
      result.current.onTtsStatus("playing");
      advance(2000);
      result.current.recordSentenceFinish(0);
      setVisibility("hidden");
    });
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    const first = saveMock.mock.calls[0][0];
    expect(first.listened_seconds).toBe(2);

    act(() => {
      setVisibility("visible");
      advance(10 * 1000);
      result.current.onTtsStatus("playing");
      advance(3000);
      result.current.recordSentenceFinish(1);
      result.current.onTtsStatus("paused");
    });
    await act(async () => {
      await result.current.flush({ final: true });
    });
    const last = saveMock.mock.calls[saveMock.mock.calls.length - 1][0];
    expect(last.client_session_id).toBe(first.client_session_id);
    expect(last.listened_seconds).toBe(5);
    expect(last.sentence_play_count).toBe(2);
  });

  it("6. 브라우저 종료 직전(pagehide) 저장 요청을 발행한다", async () => {
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    act(() => {
      result.current.recordSentenceFinish(0);
      advance(1000);
      window.dispatchEvent(new Event("pagehide"));
    });
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
  });

  it("7. 같은 세션 요청 중복 전송을 막는다", async () => {
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    act(() => result.current.recordSentenceFinish(0));
    await act(async () => {
      await result.current.flush();
      await result.current.flush();
    });
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it("8. 계정 A→B 전환 시 이전 카운터가 B에게 전달되지 않고 새 세션을 만든다", async () => {
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    act(() => result.current.recordSentenceFinish(0)); // A의 미전송 이벤트

    authMock.me.mockResolvedValue({ id: "user-B" });
    advance(61 * 1000); // 소유자 재확인 주기 경과
    await act(async () => {
      await result.current.begin();
    });
    expect(saveMock).not.toHaveBeenCalled(); // A의 카운터는 전송되지 않음

    act(() => result.current.recordSentenceFinish(0));
    await act(async () => {
      await result.current.flush({ final: true });
    });
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    const payload = saveMock.mock.calls[0][0];
    expect(payload.sentence_play_count).toBe(1);
    expect(payload.unique_sentence_count).toBe(1);
  });

  it("9. 전체 듣기·개별 듣기 모두 동일 세션에 기록된다", async () => {
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    // 전체 듣기 시작
    await act(async () => {
      await result.current.begin();
    });
    // 개별 듣기(같은 흐름): begin 재호출해도 세션 유지
    await act(async () => {
      await result.current.begin();
    });
    act(() => {
      result.current.recordSentenceFinish(0); // 전체 듣기 문장
      result.current.recordSentenceFinish(2); // 개별 듣기 문장
    });
    await act(async () => {
      await result.current.flush({ final: true });
    });
    expect(saveMock).toHaveBeenCalledTimes(1);
    const payload = saveMock.mock.calls[0][0];
    expect(payload.sentence_play_count).toBe(2);
    expect(payload.unique_sentence_count).toBe(2);
  });

  it("10. Reader 패널과 전용 화면은 같은 훅을 쓰되 세션이 분리된다", async () => {
    const page = renderHook(() => useListenRepeatSessionTracker());
    const reader = renderHook(() => useListenRepeatSessionTracker());
    act(() => page.result.current.setSource(SOURCE));
    act(() =>
      reader.result.current.setSource({ ...SOURCE, bookId: "b2", bookTitle: "교재2" })
    );
    await act(async () => {
      await page.result.current.begin();
      await reader.result.current.begin();
    });
    act(() => {
      page.result.current.recordSentenceFinish(0);
      reader.result.current.recordSentenceFinish(0);
    });
    await act(async () => {
      await page.result.current.flush({ final: true });
      await reader.result.current.flush({ final: true });
    });
    expect(saveMock).toHaveBeenCalledTimes(2);
    const ids = saveMock.mock.calls.map((c) => c[0].client_session_id);
    expect(new Set(ids).size).toBe(2);
    const books = saveMock.mock.calls.map((c) => c[0].book_id).sort();
    expect(books).toEqual(["b1", "b2"]);
  });

  it("추가: 계정 전환 전에 발행된 이전 요청 응답이 새 세션에 영향을 주지 않는다", async () => {
    let resolveOld;
    saveMock.mockImplementationOnce(
      () => new Promise((resolve) => { resolveOld = resolve; })
    );
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    act(() => result.current.setSource(SOURCE));
    await act(async () => {
      await result.current.begin();
    });
    act(() => result.current.recordSentenceFinish(0));
    let oldFlush;
    act(() => {
      oldFlush = result.current.flush({ final: true }); // A의 요청(응답 대기)
    });
    // 응답 전에 계정 전환
    authMock.me.mockResolvedValue({ id: "user-B" });
    advance(61 * 1000);
    await act(async () => {
      await result.current.begin();
    });
    // 늦게 도착한 이전 사용자 응답
    await act(async () => {
      resolveOld({ ok: false, error: "unauthorized" });
      await oldFlush;
    });
    // B는 게스트로 강등되지 않고, 이후 기록이 계속 저장된다.
    act(() => result.current.recordSentenceFinish(0));
    await act(async () => {
      await result.current.flush({ final: true });
    });
    const payload = saveMock.mock.calls[saveMock.mock.calls.length - 1][0];
    expect(payload.sentence_play_count).toBe(1);
    expect(saveMock.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});