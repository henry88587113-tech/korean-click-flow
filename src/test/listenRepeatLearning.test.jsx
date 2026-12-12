import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import useListenRepeatSessionTracker, {
  sourceConfigSignature,
} from "@/hooks/useListenRepeatSessionTracker";
import {
  formatStudySeconds,
  compareWeeks,
  rangeLabelFromNumbers,
  formatDateLabel,
} from "@/lib/listenRepeatStatsFormat";
import { buildPlaylistPages } from "@/lib/listenRepeatPlaylist";

// base44/shared는 서버 전용 번들이라 정적 import 불가 → 동적 import로 순수 유틸만 검증
const shared = await import(/* @vite-ignore */ "../../base44/shared/listenRepeatLearning.ts");

// saveListenRepeatSession 호출 모킹(네트워크 없이 tracker 동작 검증)
const saveMock = vi.fn(async () => ({ ok: true, session_id: "s1" }));
vi.mock("@/api/base44Client", () => ({
  base44: {
    auth: { isAuthenticated: async () => true },
  },
}));
vi.mock("@/services/listenRepeatLearningService", () => ({
  saveListenRepeatSession: (...args) => saveMock(...args),
  fetchMyListenRepeatStats: vi.fn(),
  fetchAdminListenRepeatAnalytics: vi.fn(),
}));

describe("듣고 따라 말하기 학습이력", () => {
  beforeEach(() => {
    saveMock.mockClear();
  });

  it("학습시간 포맷: 32분/4시간 18분 형태", () => {
    expect(formatStudySeconds(32 * 60)).toBe("32분");
    expect(formatStudySeconds(4 * 3600 + 18 * 60)).toBe("4시간 18분");
    expect(formatStudySeconds(0)).toBe("0분");
  });

  it("주간 비교: 증감 사실만 표시(실력 점수 없음)", () => {
    const cmp = compareWeeks({ seconds: 68 * 60, days: 4, plays: 135 }, { seconds: 42 * 60, days: 2, plays: 78 });
    expect(cmp.secondsDiffLabel).toBe("+26분");
    expect(cmp.daysDiff).toBe(2);
    expect(cmp.playsDiff).toBe(57);
  });

  it("PAGE/SET 범위 라벨", () => {
    expect(rangeLabelFromNumbers([3, 4])).toBe("3~4페이지");
    expect(rangeLabelFromNumbers([1, 2, 5])).toBe("1~2, 5페이지");
  });

  it("KST 날짜 라벨", () => {
    expect(formatDateLabel("2026-10-21T05:30:00.000Z")).toBe("10월 21일"); // KST 14:30
    expect(formatDateLabel("2026-10-21T15:30:00.000Z")).toBe("10월 22일"); // KST 자정 넘김
  });

  it("빌드 playlist에 SET 번호가 포함된다(학습이력 기록용, UI 무변경)", () => {
    const pages = buildPlaylistPages(
      [
        { step_number: 3, sentences: ["a"], set_number: 2 },
        { step_number: 4, sentences: ["b"] },
      ],
      [3, 4]
    );
    expect(pages[0].setNumber).toBe(2);
    expect(pages[1].setNumber).toBe(0); // SET 미지정 페이지는 자동 배정 금지
  });

  it("세션 페이로드 정규화: 개인 업로드는 카운터만 남기고 원문/파일 정보는 저장하지 않는다", () => {
    const p = shared.normalizeSessionPayload({
      client_session_id: "abcdefgh12345678",
      source_type: "personal_upload",
      book_id: "should_be_dropped",
      book_title: "should_be_dropped",
      raw_text: "문장 원문",
      file_name: "photo.jpg",
      base64: "AAAA",
      source_count: 10,
      listened_seconds: 120,
      sentence_play_count: 15,
      unique_sentence_count: 10,
      repeat_setting: "3",
      playback_rate: 1,
      finished_sentence_refs: ["1:0"],
    });
    expect(p.source_type).toBe("personal_upload");
    expect(p.book_id).toBe("");
    expect(p.book_title).toBe("");
    expect(p.page_numbers).toEqual([]);
    expect(p.finished_sentence_refs).toEqual([]); // 개인 업로드는 진도 참조 없음
    expect(p.sentence_play_count).toBe(15);
    expect(JSON.stringify(p)).not.toContain("photo.jpg");
    expect(JSON.stringify(p)).not.toContain("문장 원문");
  });

  it("세션 페이로드 정규화: 비정상 client_session_id는 거부", () => {
    expect(
      shared.normalizeSessionPayload({ client_session_id: "short", source_type: "official_book", book_id: "b1" })
    ).toBeNull();
    expect(
      shared.normalizeSessionPayload({ client_session_id: "abcdefgh12345678", source_type: "official_book" })
    ).toBeNull();
    expect(
      shared.normalizeSessionPayload({ client_session_id: "abcdefgh12345678", source_type: "official_book", book_id: "b1" })
    ).toBeTruthy();
  });

  it("연속 학습일: 오늘/어제 기준 연속 카운트, 같은 날 여러 세션은 1일", () => {
    const dates = ["2026-10-21", "2026-10-20", "2026-10-20", "2026-10-18"];
    expect(shared.streakFromDates(dates, "2026-10-21")).toBe(2); // 21·20 연속, 19 공백
    expect(shared.streakFromDates(["2026-10-18"], "2026-10-21")).toBe(0);
  });

  it("진도 참조 union 병합: 고유 문장 중복 증가 없음", () => {
    const merged = shared.unionRefs(["1:0", "1:1"], ["1:1", "1:2"]);
    expect(merged).toEqual(["1:0", "1:1", "1:2"]);
  });

  it("출처 시그니처: 개인 업로드 흐름(flowKey)이 바뀌면 새 세션", () => {
    const a = sourceConfigSignature({ sourceType: "personal_upload", flowKey: 1, sourceCount: 10 });
    const b = sourceConfigSignature({ sourceType: "personal_upload", flowKey: 2, sourceCount: 10 });
    expect(a).not.toBe(b);
  });

  it("첫 재생 시작에만 세션 생성 — 반복 begin에도 중복 생성 없음", async () => {
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    result.current.setSource({
      sourceType: "official_book",
      bookId: "b1",
      bookTitle: "교재1",
      sourceCount: 5,
      refForIndex: (i) => `1:${i}`,
    });
    await act(async () => {
      await result.current.begin();
      await result.current.begin(); // 재호출 → 새 세션 없음
    });
    act(() => result.current.recordSentenceFinish(0));
    act(() => result.current.recordSentenceFinish(0)); // 같은 문장 재청음: play는 +1, unique 유지
    act(() => result.current.recordSentenceFinish(1));
    await act(async () => {
      await result.current.flush({ final: true });
    });
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    const payload = saveMock.mock.calls[0][0];
    expect(payload.client_session_id).toBeTruthy();
    expect(payload.source_type).toBe("official_book");
    expect(payload.book_id).toBe("b1");
    expect(payload.sentence_play_count).toBe(3);
    expect(payload.unique_sentence_count).toBe(2);
    expect(payload.finished_sentence_refs.length).toBe(2);
    // 저장은 1회 checkpoint(중복 Session 생성 없음)
    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it("재생 시작 전에는 세션을 저장하지 않는다(페이지 진입만으로 기록 없음)", async () => {
    const { result } = renderHook(() => useListenRepeatSessionTracker());
    result.current.setSource({ sourceType: "personal_upload", sourceCount: 3 });
    act(() => result.current.onTtsStatus("idle"));
    await act(async () => {
      await result.current.flush({ final: true });
    });
    expect(saveMock).not.toHaveBeenCalled();
  });
});