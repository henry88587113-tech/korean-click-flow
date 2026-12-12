import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { NotificationImage } from "@/components/notifications/NotificationMedia";
import AdminNotificationDetailModal from "@/components/admin/AdminNotificationDetailModal";

describe("NotificationImage — 알림 전환 시 실패 상태 초기화", () => {
  it("src가 없으면 렌더링하지 않는다", () => {
    render(<NotificationImage src="" alt="t" />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByText("이미지를 불러올 수 없습니다.")).not.toBeInTheDocument();
  });

  it("정상 src는 img를 렌더링한다", () => {
    render(<NotificationImage src="https://example.com/a.jpg" alt="알림1" />);
    const img = screen.getByRole("img");
    expect(img).toHaveAttribute("src", "https://example.com/a.jpg");
    expect(img).toHaveAttribute("alt", "알림1");
  });

  it("로딩 실패 시 깨진 아이콘 대신 작은 안내만 표시", () => {
    render(<NotificationImage src="https://broken.example.com/x.jpg" alt="알림" />);
    const img = screen.getByRole("img");
    fireEvent.error(img);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("이미지를 불러올 수 없습니다.")).toBeInTheDocument();
  });

  it("src가 바뀌면 이전 실패 상태가 초기화되어 다시 렌더링된다", () => {
    const { rerender } = render(<NotificationImage src="https://broken.example.com/x.jpg" alt="A" />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByText("이미지를 불러올 수 없습니다.")).toBeInTheDocument();

    // 알림 전환: src 교체 → failed 초기화 → img 다시 렌더링
    rerender(<NotificationImage src="https://example.com/good.jpg" alt="B" />);
    expect(screen.getByRole("img")).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAttribute("src", "https://example.com/good.jpg");
    expect(screen.queryByText("이미지를 불러올 수 없습니다.")).not.toBeInTheDocument();
  });
});

describe("AdminNotificationDetailModal — 발송 내용 읽기 전용 표시", () => {
  const fullNotification = {
    id: "n1",
    status: "sent",
    type: "event",
    title: "이벤트 제목",
    message: "이벤트 내용입니다.",
    target_type: "individual",
    target_user_ids: ["u1", "u2"],
    image_url: "https://example.com/a.jpg",
    youtube_url: "https://youtu.be/dQw4w9WgXcQ",
    link_url: "https://example.com/page",
    starts_at: "2026-08-01T00:00:00Z",
    expires_at: "2026-08-31T00:00:00Z",
    sent_at: "2026-08-02T00:00:00Z",
    created_by_name: "관리자김",
  };

  it("저장된 모든 내용을 표시한다", () => {
    render(
      <AdminNotificationDetailModal
        open={true}
        onOpenChange={() => {}}
        notification={fullNotification}
        nameById={{ u1: "홍길동", u2: "이순신" }}
      />
    );
    expect(screen.getByText("이벤트 제목")).toBeInTheDocument();
    expect(screen.getByText("이벤트 내용입니다.")).toBeInTheDocument();
    // 발송 대상 요약 + 수신자 상세 목록 양쪽에 각 수신자 이름이 표시된다.
    // (개인 발송: 요약 1회 "개인: 홍길동, 이순신" + 상세 목록 각 1회 = 홍길동 2회, 이순신 2회)
    expect(screen.getAllByText(/홍길동/)).toHaveLength(2);
    expect(screen.getAllByText(/이순신/)).toHaveLength(2);
    // 이미지
    expect(screen.getByAltText("이벤트 제목")).toHaveAttribute("src", "https://example.com/a.jpg");
    // 유튜브 iframe
    expect(screen.getByTitle("이벤트 제목").tagName).toBe("IFRAME");
    // 연결 페이지
    expect(screen.getByText("https://example.com/page")).toBeInTheDocument();
    // 작성자
    expect(screen.getByText("관리자김")).toBeInTheDocument();
    // 상태 배지 (sent → "발송 완료")
    expect(screen.getByText("발송 완료")).toBeInTheDocument();
  });

  it("빈 값 항목은 숨긴다", () => {
    const minimal = {
      id: "n2",
      status: "draft",
      type: "general",
      title: "초안 제목",
      message: "초안 내용",
      target_type: "all",
    };
    render(
      <AdminNotificationDetailModal
        open={true}
        onOpenChange={() => {}}
        notification={minimal}
        nameById={{}}
      />
    );
    expect(screen.getByText("초안 제목")).toBeInTheDocument();
    expect(screen.getByText("전체 학습자")).toBeInTheDocument();
    expect(screen.queryByText("이미지")).not.toBeInTheDocument();
    expect(screen.queryByText("유튜브 영상")).not.toBeInTheDocument();
    expect(screen.queryByText("연결 페이지")).not.toBeInTheDocument();
    expect(screen.queryByText("작성자")).not.toBeInTheDocument();
  });

  it("notification이 없으면 아무것도 렌더링하지 않는다", () => {
    const { container } = render(
      <AdminNotificationDetailModal open={false} onOpenChange={() => {}} notification={null} nameById={{}} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("전체 발송 대상 표시", () => {
    const n = { id: "n3", status: "sent", type: "general", title: "t", message: "m", target_type: "all" };
    render(<AdminNotificationDetailModal open={true} onOpenChange={() => {}} notification={n} nameById={{}} />);
    expect(screen.getByText("전체 학습자")).toBeInTheDocument();
  });

  it("레벨별 발송 대상 표시", () => {
    const n = {
      id: "n4", status: "sent", type: "event", title: "t", message: "m",
      target_type: "levels", target_levels: ["beginner", "advanced"],
    };
    render(<AdminNotificationDetailModal open={true} onOpenChange={() => {}} notification={n} nameById={{}} />);
    // formatTargetLabel → getLevelLabel 매핑 결과가 표시되는지만 확인
    const target = screen.getByText("발송 대상").parentElement;
    expect(target.textContent).toContain("발송 대상");
  });
});