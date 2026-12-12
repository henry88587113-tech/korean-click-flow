import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/AuthContext", () => ({
  useAuth: vi.fn(),
}));
vi.mock("@/hooks/useUserProfile", () => ({
  useUserProfile: vi.fn(),
}));
vi.mock("@/components/ui/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));
vi.mock("@/components/student/ProfileEditModal", () => ({
  __esModule: true,
  default: () => null,
}));

import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import StudentProfileCard from "@/components/student/StudentProfileCard";

const profileState = {
  profile: {
    nickname: "홍길동",
    ui_language: "ko",
    country_code: "KR",
    native_language: "ko",
    timezone: "Asia/Seoul",
    ranking_visibility: "public",
  },
  profileCount: 1,
  profileLoading: false,
  profileError: false,
  accountStatus: { current_level: "beginner", premium_status: "free" },
  accountStatusCount: 1,
  accountStatusLoading: false,
  saving: false,
  fetchProfile: vi.fn(),
  createProfile: vi.fn(),
  updateProfile: vi.fn(),
};

function setup(authUser, isLoadingAuth = false) {
  useAuth.mockReturnValue({ user: authUser, isLoadingAuth });
  useUserProfile.mockReturnValue(profileState);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("StudentProfileCard — 로그인 이메일 표시", () => {
  it("로그인한 사용자 이메일을 '로그인 이메일' 항목에 표시한다", () => {
    setup({ id: "u1", email: "example@gmail.com", full_name: "홍길동" });
    render(<StudentProfileCard />);
    expect(screen.getByText("로그인 이메일")).toBeInTheDocument();
    expect(screen.getByText("example@gmail.com")).toBeInTheDocument();
  });

  it("다른 계정으로 로그인하면 그 계정 이메일로 바뀐다", () => {
    setup({ id: "u2", email: "other@naver.com" });
    render(<StudentProfileCard />);
    expect(screen.getByText("other@naver.com")).toBeInTheDocument();
    expect(screen.queryByText("example@gmail.com")).not.toBeInTheDocument();
  });

  it("인증 확인 중에는 '확인 중'을 표시한다", () => {
    setup(null, true);
    render(<StudentProfileCard />);
    expect(screen.getByText("확인 중")).toBeInTheDocument();
  });

  it("이메일이 없으면 '정보 없음'을 표시한다('설정되지 않음' 아님)", () => {
    setup({ id: "u3", email: "" });
    render(<StudentProfileCard />);
    expect(screen.getByText("정보 없음")).toBeInTheDocument();
    // 이메일 항목이 '설정되지 않음'으로 잘못 표시되지 않는지 확인:
    // '정보 없음' 라벨 옆의 값이 이메일 항목
    const emailRow = screen.getByText("로그인 이메일").closest("div");
    expect(emailRow).not.toBeNull();
    expect(emailRow.textContent).toContain("정보 없음");
    expect(emailRow.textContent).not.toContain("설정되지 않음");
  });

  it("기존 내 정보 항목이 그대로 유지된다", () => {
    setup({ id: "u1", email: "example@gmail.com" });
    render(<StudentProfileCard />);
    expect(screen.getByText("닉네임")).toBeInTheDocument();
    expect(screen.getByText("화면 언어")).toBeInTheDocument();
    expect(screen.getByText("국가")).toBeInTheDocument();
    expect(screen.getByText("모국어")).toBeInTheDocument();
    expect(screen.getByText("시간대")).toBeInTheDocument();
    // '랭킹 공개'는 라벨과 값(RANKING_LABELS.public)이 모두 같아 getAllByText로 확인
    expect(screen.getAllByText("랭킹 공개").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("현재 레벨")).toBeInTheDocument();
    expect(screen.getByText("프리미엄 상태")).toBeInTheDocument();
    expect(screen.getByText("홍길동")).toBeInTheDocument();
  });

  it("닉네임 바로 다음에 로그인 이메일이 표시된다", () => {
    setup({ id: "u1", email: "example@gmail.com" });
    render(<StudentProfileCard />);
    const labels = screen.getAllByText(/닉네임|로그인 이메일|화면 언어/);
    const texts = labels.map((l) => l.textContent);
    expect(texts.indexOf("닉네임")).toBeLessThan(texts.indexOf("로그인 이메일"));
    expect(texts.indexOf("로그인 이메일")).toBeLessThan(texts.indexOf("화면 언어"));
  });
});