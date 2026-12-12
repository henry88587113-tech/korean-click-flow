import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("@/lib/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/hooks/useUserProfile", () => ({ useUserProfile: vi.fn() }));
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

let modalOpenState = false;
vi.mock("@/components/student/ProfileEditModal", () => ({
  __esModule: true,
  default: ({ open }) => {
    modalOpenState = open;
    return open ? <div data-testid="profile-edit-modal">ProfileEditModal</div> : null;
  },
}));

import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useUserProfile";
import StudentProfileCard from "@/components/student/StudentProfileCard";

function setup(profile) {
  modalOpenState = false;
  useAuth.mockReturnValue({ user: { id: "u1", email: "ex@gmail.com" }, isLoadingAuth: false });
  useUserProfile.mockReturnValue({
    profile,
    profileCount: profile ? 1 : 0,
    profileLoading: false,
    profileError: false,
    accountStatus: { current_level: "beginner", premium_status: "free" },
    accountStatusCount: 1,
    accountStatusLoading: false,
    saving: false,
    fetchProfile: vi.fn(),
    createProfile: vi.fn(),
    updateProfile: vi.fn(),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  modalOpenState = false;
});

describe("StudentProfileCard — 프로필 사진 표시", () => {
  it("profile_image_url 있으면 실제 사진 표시", () => {
    setup({
      nickname: "홍길동",
      ui_language: "ko",
      country_code: "KR",
      native_language: "ko",
      profile_image_url: "https://media.base44.com/photo.png",
    });
    render(<StudentProfileCard />);
    const img = screen.getByAltText("프로필 사진");
    expect(img).toBeInTheDocument();
    expect(img.getAttribute("src")).toBe("https://media.base44.com/photo.png");
    expect(img.className).toContain("object-cover");
  });

  it("profile_image_url 없으면 카메라 아이콘(사진 미표시)", () => {
    setup({ nickname: "홍길동", ui_language: "ko", country_code: "KR", native_language: "ko" });
    render(<StudentProfileCard />);
    expect(screen.queryByAltText("프로필 사진")).not.toBeInTheDocument();
  });

  it("사진 로드 실패 시 카메라 아이콘으로 폴백", () => {
    setup({
      nickname: "홍길동",
      ui_language: "ko",
      country_code: "KR",
      native_language: "ko",
      profile_image_url: "https://broken.example.com/x.png",
    });
    render(<StudentProfileCard />);
    const img = screen.getByAltText("프로필 사진");
    fireEvent.error(img);
    // onError → photoError=true → img 제거, 카메라 아이콘 표시
    expect(screen.queryByAltText("프로필 사진")).not.toBeInTheDocument();
  });

  it("'사진 업로드는 준비 중입니다.' 문구 제거됨", () => {
    setup({ nickname: "홍길동", ui_language: "ko", country_code: "KR", native_language: "ko" });
    render(<StudentProfileCard />);
    expect(screen.queryByText("사진 업로드는 준비 중입니다.")).not.toBeInTheDocument();
  });

  it("'사진 변경' 버튼 비활성화 해제 및 클릭 시 ProfileEditModal 열림", () => {
    setup({ nickname: "홍길동", ui_language: "ko", country_code: "KR", native_language: "ko" });
    render(<StudentProfileCard />);
    const btn = screen.getByRole("button", { name: /사진 변경/ });
    expect(btn).not.toBeDisabled();
    fireEvent.click(btn);
    expect(modalOpenState).toBe(true);
    expect(screen.getByTestId("profile-edit-modal")).toBeInTheDocument();
  });

  it("사진 변경과 프로필 수정 버튼 모두 같은 모달을 연다", () => {
    setup({ nickname: "홍길동", ui_language: "ko", country_code: "KR", native_language: "ko" });
    render(<StudentProfileCard />);
    const editBtn = screen.getByRole("button", { name: /프로필 수정/ });
    fireEvent.click(editBtn);
    expect(modalOpenState).toBe(true);
  });
});