import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import ProfileRequiredDialog from "@/components/auth/ProfileRequiredDialog";

vi.mock("@/api/base44Client", () => ({
  base44: { auth: { me: vi.fn() }, entities: {} },
}));

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

const renderDialog = (returnTo) =>
  render(
    <MemoryRouter initialEntries={["/games/typing/beginner"]}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <ProfileRequiredDialog
                open
                onClose={vi.fn()}
                missingFields={["country"]}
                returnTo={returnTo}
              />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>
  );

describe("ProfileRequiredDialog — 프로필 완성 후 원래 게임 복귀", () => {
  it("returnTo가 안전한 게임 경로면 my-learning 이동 시 전달된다", () => {
    renderDialog("/games/typing/beginner");
    fireEvent.click(screen.getByRole("button", { name: "프로필 완성하기" }));
    const url = screen.getByTestId("location").textContent;
    expect(url).toBe(
      "/my-learning?tab=overview&openProfile=1&returnTo=%2Fgames%2Ftyping%2Fbeginner"
    );
  });

  it("외부 URL은 복귀 파라미터로 전달되지 않는다", () => {
    renderDialog("https://evil.example.com");
    fireEvent.click(screen.getByRole("button", { name: "프로필 완성하기" }));
    const url = screen.getByTestId("location").textContent;
    expect(url).toBe("/my-learning?tab=overview&openProfile=1");
  });
});