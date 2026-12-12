import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminPromotionVideoForm from "@/components/admin/AdminPromotionVideoForm";
import HomePromoVideo from "@/components/home/HomePromoVideo";
import { base44 } from "@/api/base44Client";

vi.mock("@/api/base44Client", () => ({
  base44: {
    entities: {
      PromotionVideo: { create: vi.fn(), update: vi.fn(), filter: vi.fn(), get: vi.fn() },
    },
  },
}));
vi.mock("@/lib/AuthContext", () => ({ useAuth: () => ({ user: { email: "admin@test.com" } }) }));
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/admin/AdminPageShell", () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock("@/components/common/YouTubePreview", () => ({ default: () => null }));
vi.mock("@/components/common/ResponsiveYouTubeEmbed", () => ({ default: () => <div data-testid="embed" /> }));
vi.mock("@/components/home/Reveal", () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock("@/components/home/PromoVideoCard", () => ({ default: () => <div data-testid="promo-card" /> }));
vi.mock("@/components/ui/button", () => ({ Button: (props) => <button {...props} /> }));
vi.mock("@/components/ui/switch", () => ({ Switch: (props) => <button role="switch" {...props} /> }));

const navigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => navigate };
});

beforeEach(() => {
  vi.clearAllMocks();
  base44.entities.PromotionVideo.create.mockResolvedValue({ id: "draft-1" });
  base44.entities.PromotionVideo.update.mockResolvedValue({ id: "draft-1" });
});

describe("홍보영상 임시저장", () => {
  it("제목만 입력해도 임시저장 시 status=draft, isPublished=false 로 create", async () => {
    render(<MemoryRouter><AdminPromotionVideoForm mode="new" /></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText(/말문클릭/), { target: { value: "초안 제목" } });
    fireEvent.click(screen.getByRole("button", { name: "임시저장" }));
    await waitFor(() => expect(base44.entities.PromotionVideo.create).toHaveBeenCalledTimes(1));
    const payload = base44.entities.PromotionVideo.create.mock.calls[0][0];
    expect(payload.status).toBe("draft");
    expect(payload.isPublished).toBe(false);
    expect(payload.title).toBe("초안 제목");
  });

  it("연속 임시저장은 같은 id로 update (중복 생성 금지)", async () => {
    render(<MemoryRouter><AdminPromotionVideoForm mode="new" /></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText(/말문클릭/), { target: { value: "초안 제목" } });
    fireEvent.click(screen.getByRole("button", { name: "임시저장" }));
    await waitFor(() => expect(base44.entities.PromotionVideo.create).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "임시저장" }));
    await waitFor(() => expect(base44.entities.PromotionVideo.update).toHaveBeenCalledTimes(1));
    expect(base44.entities.PromotionVideo.update.mock.calls[0][0]).toBe("draft-1");
    expect(base44.entities.PromotionVideo.create).toHaveBeenCalledTimes(1);
  });

  it("최종 저장 시 status=published", async () => {
    render(<MemoryRouter><AdminPromotionVideoForm mode="new" /></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText(/말문클릭/), { target: { value: "완성 제목" } });
    fireEvent.change(screen.getByPlaceholderText(/watch\?v=/), { target: { value: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(base44.entities.PromotionVideo.create).toHaveBeenCalledTimes(1));
    const payload = base44.entities.PromotionVideo.create.mock.calls[0][0];
    expect(payload.status).toBe("published");
  });
});

describe("HomePromoVideo 임시저장 제외", () => {
  it("status=draft 항목은 노출되지 않고, status 없는 기존 데이터는 노출", async () => {
    base44.entities.PromotionVideo.filter.mockResolvedValue([
      { id: "a", status: "draft", isPublished: true, title: "초안영상", embedUrl: "x", sortOrder: 0 },
      { id: "b", isPublished: true, title: "기존영상", embedUrl: "y", sortOrder: 1 },
    ]);
    render(<MemoryRouter><HomePromoVideo /></MemoryRouter>);
    await waitFor(() => expect(base44.entities.PromotionVideo.filter).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText("기존영상")).toBeInTheDocument());
    expect(screen.queryByText("초안영상")).not.toBeInTheDocument();
  });
});