import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AdminNoticeForm from "@/components/admin/AdminNoticeForm";
import { base44 } from "@/api/base44Client";

vi.mock("@/api/base44Client", () => ({
  base44: {
    entities: {
      Notice: { create: vi.fn(), update: vi.fn(), get: vi.fn() },
    },
  },
}));
vi.mock("@/lib/AuthContext", () => ({ useAuth: () => ({ user: { email: "admin@test.com" } }) }));
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/admin/AdminPageShell", () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock("@/components/admin/NoticePreview", () => ({ default: () => null }));
vi.mock("@/components/notices/ImageUrlListEditor", () => ({ default: () => null }));
vi.mock("@/components/common/YouTubePreview", () => ({ default: () => null }));
vi.mock("@/components/ui/button", () => ({ Button: (props) => <button {...props} /> }));
vi.mock("@/components/ui/switch", () => ({ Switch: (props) => <button role="switch" {...props} /> }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ children, value, onValueChange }) => (
    <select data-testid="cat-select" value={value} onChange={(e) => onValueChange && onValueChange(e.target.value)}>
      {["공지", "대회 일정", "이벤트", "업데이트", "점검", "기타"].map((c) => (
        <option key={c} value={c}>{c}</option>
      ))}
      {children}
    </select>
  ),
  SelectContent: ({ children }) => <>{children}</>,
  SelectItem: ({ children }) => <option>{children}</option>,
  SelectTrigger: ({ children }) => <>{children}</>,
  SelectValue: () => null,
}));

const navigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return { ...actual, useNavigate: () => navigate };
});

beforeEach(() => {
  vi.clearAllMocks();
  base44.entities.Notice.create.mockResolvedValue({ id: "notice-draft-1" });
  base44.entities.Notice.update.mockResolvedValue({ id: "notice-draft-1" });
});

describe("공지사항 임시저장", () => {
  it("제목만 입력해도 임시저장 시 status=draft, isPublished=false 로 create", async () => {
    render(<MemoryRouter><AdminNoticeForm mode="new" /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/제목/), { target: { value: "공지 초안" } });
    fireEvent.click(screen.getByRole("button", { name: "임시저장" }));
    await waitFor(() => expect(base44.entities.Notice.create).toHaveBeenCalledTimes(1));
    const payload = base44.entities.Notice.create.mock.calls[0][0];
    expect(payload.status).toBe("draft");
    expect(payload.isPublished).toBe(false);
    expect(payload.title).toBe("공지 초안");
    expect(payload.content).toBe("");
  });

  it("연속 임시저장은 같은 id로 update (중복 생성 금지)", async () => {
    render(<MemoryRouter><AdminNoticeForm mode="new" /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/제목/), { target: { value: "공지 초안" } });
    fireEvent.click(screen.getByRole("button", { name: "임시저장" }));
    await waitFor(() => expect(base44.entities.Notice.create).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "임시저장" }));
    await waitFor(() => expect(base44.entities.Notice.update).toHaveBeenCalledTimes(1));
    expect(base44.entities.Notice.update.mock.calls[0][0]).toBe("notice-draft-1");
    expect(base44.entities.Notice.create).toHaveBeenCalledTimes(1);
  });

  it("최종 저장 시 status=published", async () => {
    render(<MemoryRouter><AdminNoticeForm mode="new" /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/제목/), { target: { value: "완성 공지" } });
    fireEvent.change(screen.getByLabelText(/본문/), { target: { value: "완성된 본문입니다." } });
    fireEvent.click(screen.getByRole("button", { name: "저장" }));
    await waitFor(() => expect(base44.entities.Notice.create).toHaveBeenCalledTimes(1));
    const payload = base44.entities.Notice.create.mock.calls[0][0];
    expect(payload.status).toBe("published");
    expect(payload.title).toBe("완성 공지");
  });
});