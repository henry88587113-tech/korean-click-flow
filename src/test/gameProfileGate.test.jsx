import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GameProfileGate from "@/components/games/GameProfileGate";
import { isGamePlayPath, isSafeGameReturnPath } from "@/lib/gamePlayPaths";

// ── Mock ──────────────────────────────────────────────────
const authState = vi.hoisted(() => ({ current: {} }));
const profileState = vi.hoisted(() => ({ current: {} }));
const fetchProfileMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => authState.current,
}));

vi.mock("@/hooks/useUserProfile", () => ({
  useUserProfile: () => profileState.current,
}));

vi.mock("@/api/base44Client", () => ({
  base44: {
    auth: { me: vi.fn() },
    entities: { UserProfile: { list: vi.fn() }, UserAccountStatus: { list: vi.fn() } },
  },
}));

const COMPLETE_PROFILE = {
  profile_image_url: "https://example.com/a.png",
  english_name: "KIM MINSU",
  country_code: "VN",
};

const renderGate = (path = "/games/typing/beginner") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <GameProfileGate>
        <div data-testid="game-content">GAME</div>
      </GameProfileGate>
    </MemoryRouter>
  );

beforeEach(() => {
  fetchProfileMock.mockReset();
  authState.current = {
    user: { id: "u1", role: "user" },
    isAuthenticated: true,
    isLoadingAuth: false,
  };
  profileState.current = {
    profile: COMPLETE_PROFILE,
    profileLoading: false,
    profileError: false,
    fetchProfile: fetchProfileMock,
  };
});

describe("GameProfileGate — 접근 판정", () => {
  it("1. 게스트(비회원)는 기존 체험 정책대로 통과한다", () => {
    authState.current = { user: null, isAuthenticated: false, isLoadingAuth: false };
    profileState.current = { ...profileState.current, profile: null };
    renderGate();
    expect(screen.getByTestId("game-content")).toBeInTheDocument();
  });

  it("2. 관리자는 프로필 미완료여도 통과한다", () => {
    authState.current = { user: { id: "a1", role: "admin" }, isAuthenticated: true, isLoadingAuth: false };
    profileState.current = { ...profileState.current, profile: null };
    renderGate();
    expect(screen.getByTestId("game-content")).toBeInTheDocument();
  });

  it("3. 국가 미설정 회원은 게임이 렌더되지 않고 안내가 표시된다", () => {
    profileState.current = {
      ...profileState.current,
      profile: { ...COMPLETE_PROFILE, country_code: "" },
    };
    renderGate();
    expect(screen.queryByTestId("game-content")).not.toBeInTheDocument();
    expect(screen.getByText("프로필을 먼저 완성해 주세요")).toBeInTheDocument();
  });

  it("4. 프로필 완료 회원은 게임이 렌더된다", () => {
    renderGate();
    expect(screen.getByTestId("game-content")).toBeInTheDocument();
  });

  it("5. 프로필 조회 실패 시 임의 통과하지 않고 재시도 화면을 보여준다", () => {
    profileState.current = {
      ...profileState.current,
      profile: COMPLETE_PROFILE,
      profileError: true,
    };
    renderGate();
    expect(screen.queryByTestId("game-content")).not.toBeInTheDocument();
    expect(screen.getByText("프로필 정보를 확인하지 못했어요")).toBeInTheDocument();
  });

  it("6. 재시도 버튼은 프로필을 다시 조회한다", () => {
    profileState.current = { ...profileState.current, profileError: true };
    renderGate();
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(fetchProfileMock).toHaveBeenCalledTimes(1);
  });

  it("7. 인증 확인 중에는 게임을 렌더하지 않는다", () => {
    authState.current = { user: null, isAuthenticated: false, isLoadingAuth: true };
    renderGate();
    expect(screen.queryByTestId("game-content")).not.toBeInTheDocument();
  });

  it("8. 프로필 로딩 중에는 게임을 렌더하지 않는다", () => {
    profileState.current = { ...profileState.current, profileLoading: true, profile: null };
    renderGate();
    expect(screen.queryByTestId("game-content")).not.toBeInTheDocument();
  });

  it("9. 게임 소개/목록 페이지는 게이트 대상이 아니다", () => {
    profileState.current = { ...profileState.current, profile: null };
    renderGate("/games/typing");
    expect(screen.getByTestId("game-content")).toBeInTheDocument();
  });
});

describe("gamePlayPaths — 직접 URL 진입 경로 판정", () => {
  const playPaths = [
    "/games/typing/beginner",
    "/games/typing/intermediate",
    "/games/typing/advanced",
    "/games/sentence-order/beginner",
    "/games/sentence-order/intermediate",
    "/games/sentence-order/advanced",
    "/games/fill-blank/beginner",
    "/games/fill-blank/intermediate",
    "/games/fill-blank/advanced",
    "/games/tikitaka/beginner",
    "/games/tikitaka/intermediate",
    "/games/tikitaka/advanced",
    "/games/listening/beginner",
    "/games/listening/intermediate",
    "/games/listening/advanced",
    "/games/listening-dictation/beginner",
    "/games/listening-dictation/advanced",
    "/games/image-word-typing/beginner",
    "/games/image-word-typing/intermediate_advanced",
    "/games/image-word-typing/v6-pilot/beginner",
    "/games/wrong-sentence/beginner",
    "/games/word-match/beginner",
    "/games/word-match/intermediate_advanced",
    "/games/word-puzzle/beginner",
    "/games/word-puzzle/intermediate",
    "/games/word-puzzle/advanced",
    "/games/sentence-transform/beginner",
    "/games/sentence-transform/intermediate_advanced",
    "/games/verb-typing/beginner",
    "/games/verb-typing/intermediate",
    "/games/verb-typing/advanced",
    "/games/verb-typing",
    "/games/pilot/initial-consonant-ai",
    "/games/pilot/sentence-chain-ai",
  ];

  it.each(playPaths)("플레이 경로로 판정된다: %s", (p) => {
    expect(isGamePlayPath(p)).toBe(true);
  });

  const nonPlayPaths = [
    "/",
    "/games",
    "/games/typing",
    "/games/sentence-order",
    "/games/fill-blank",
    "/games/tikitaka",
    "/games/listening",
    "/games/listening-dictation",
    "/games/image-word-typing",
    "/games/word-match",
    "/games/word-puzzle",
    "/games/sentence-transform",
    "/games/start/typing",
    "/my-learning",
    "/korean-exams",
  ];

  it.each(nonPlayPaths)("플레이 경로가 아니다: %s", (p) => {
    expect(isGamePlayPath(p)).toBe(false);
  });
});

describe("isSafeGameReturnPath", () => {
  it("게임 경로만 복귀 대상으로 허용한다", () => {
    expect(isSafeGameReturnPath("/games/typing/beginner")).toBe(true);
    expect(isSafeGameReturnPath("/my-learning")).toBe(false);
    expect(isSafeGameReturnPath("https://evil.example.com")).toBe(false);
    expect(isSafeGameReturnPath("//evil.example.com")).toBe(false);
    expect(isSafeGameReturnPath(null)).toBe(false);
  });
});