import { describe, it, expect } from "vitest";
import {
  isSafeImageUrl,
  isSafeYouTubeUrl,
  validateNotificationPayload,
} from "../../base44/shared/notificationUtils";
import { validate, buildPayload } from "@/lib/notificationSendForm";
import { getYouTubeEmbedUrl, isValidYouTubeUrl } from "@/lib/youtubeUtils";

const baseForm = {
  type: "event",
  title: "이벤트 알림",
  message: "내용입니다.",
  targetType: "all",
  targetLevels: [],
  targetUserIds: [],
  linkUrl: "",
  imageUrl: "",
  youtubeUrl: "",
  startsAt: "",
  expiresAt: "",
};

describe("알림 이미지 링크 — isSafeImageUrl", () => {
  it("빈 값은 허용", () => {
    expect(isSafeImageUrl("")).toBe(true);
    expect(isSafeImageUrl(null)).toBe(true);
  });
  it("https:// 와 http:// 허용", () => {
    expect(isSafeImageUrl("https://example.com/a.jpg")).toBe(true);
    expect(isSafeImageUrl("http://example.com/a.png")).toBe(true);
  });
  it("javascript: 차단", () => {
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("JaVaScRiPt:alert(1)")).toBe(false);
  });
  it("data: 차단", () => {
    expect(isSafeImageUrl("data:image/png;base64,xxx")).toBe(false);
  });
  it("file: 차단", () => {
    expect(isSafeImageUrl("file:///etc/passwd")).toBe(false);
  });
  it("http/https 외 스킘마 차단", () => {
    expect(isSafeImageUrl("ftp://example.com/a.jpg")).toBe(false);
    expect(isSafeImageUrl("blob:https://example.com/x")).toBe(false);
  });
});

describe("알림 유튜브 링크 — isSafeYouTubeUrl", () => {
  it("빈 값은 허용", () => {
    expect(isSafeYouTubeUrl("")).toBe(true);
  });
  it("youtube watch / youtu.be / embed 허용", () => {
    expect(isSafeYouTubeUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(true);
    expect(isSafeYouTubeUrl("https://youtu.be/dQw4w9WgXcQ")).toBe(true);
    expect(isSafeYouTubeUrl("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe(true);
  });
  it("javascript: / data: 차단", () => {
    expect(isSafeYouTubeUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeYouTubeUrl("data:text/html,xxx")).toBe(false);
  });
  it("iframe HTML 코드 차단", () => {
    expect(isSafeYouTubeUrl('<iframe src="https://youtube.com/embed/x"></iframe>')).toBe(false);
    expect(isSafeYouTubeUrl("<script>x</script>")).toBe(false);
  });
  it("유튜브가 아닌 일반 웹사이트 차단", () => {
    expect(isSafeYouTubeUrl("https://example.com/video")).toBe(false);
    expect(isSafeYouTubeUrl("https://vimeo.com/12345")).toBe(false);
  });
});

describe("알림 유튜브 embed 변환 — 3가지 URL 형식 동일 영상 ID", () => {
  const ID = "dQw4w9WgXcQ";
  it("watch 주소", () => {
    expect(getYouTubeEmbedUrl(`https://www.youtube.com/watch?v=${ID}`)).toContain(`/embed/${ID}`);
  });
  it("youtu.be 짧은 주소", () => {
    expect(getYouTubeEmbedUrl(`https://youtu.be/${ID}`)).toContain(`/embed/${ID}`);
  });
  it("embed 주소", () => {
    expect(getYouTubeEmbedUrl(`https://www.youtube.com/embed/${ID}`)).toContain(`/embed/${ID}`);
  });
  it("잘못된 주소는 빈 문자열 반환(iframe 미생성)", () => {
    expect(getYouTubeEmbedUrl("https://example.com/video")).toBe("");
    expect(getYouTubeEmbedUrl("javascript:alert(1)")).toBe("");
  });
  it("isValidYouTubeUrl 검증", () => {
    expect(isValidYouTubeUrl(`https://youtu.be/${ID}`)).toBe(true);
    expect(isValidYouTubeUrl("https://example.com")).toBe(false);
  });
});

describe("알림 발송 검증 — 이미지/유튜브 (서버 단일 원본)", () => {
  const base = {
    type: "event",
    title: "제목",
    message: "내용",
    targetType: "all",
    targetLevels: [],
    targetUserIds: [],
    linkUrl: "",
    startsAt: "",
    expiresAt: "",
    status: "sent",
  };
  it("정상 이미지 URL 통과", () => {
    const r = validateNotificationPayload({ ...base, imageUrl: "https://example.com/a.jpg" });
    expect(r.ok).toBe(true);
    expect(r.normalized.imageUrl).toBe("https://example.com/a.jpg");
  });
  it("javascript: 이미지 URL 거부", () => {
    const r = validateNotificationPayload({ ...base, imageUrl: "javascript:alert(1)" });
    expect(r.ok).toBe(false);
    expect(r.errors.imageUrl).toBe("올바른 이미지 링크를 입력해 주세요.");
  });
  it("data: 이미지 URL 거부", () => {
    const r = validateNotificationPayload({ ...base, imageUrl: "data:image/png;base64,x" });
    expect(r.ok).toBe(false);
  });
  it("정상 유튜브 URL 통과", () => {
    const r = validateNotificationPayload({
      ...base,
      youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
    expect(r.ok).toBe(true);
    expect(r.normalized.youtubeUrl).toContain("youtube.com");
  });
  it("유튜브가 아닌 URL 거부", () => {
    const r = validateNotificationPayload({ ...base, youtubeUrl: "https://example.com/video" });
    expect(r.ok).toBe(false);
    expect(r.errors.youtubeUrl).toBe("올바른 유튜브 영상 링크를 입력해 주세요.");
  });
  it("iframe HTML 입력 거부", () => {
    const r = validateNotificationPayload({
      ...base,
      youtubeUrl: '<iframe src="https://youtube.com/embed/x"></iframe>',
    });
    expect(r.ok).toBe(false);
  });
  it("빈 이미지/유튜브는 통과(선택 필드)", () => {
    const r = validateNotificationPayload({ ...base, imageUrl: "", youtubeUrl: "" });
    expect(r.ok).toBe(true);
    expect(r.normalized.imageUrl).toBe("");
    expect(r.normalized.youtubeUrl).toBe("");
  });
  it("draft는 빈 이미지/유튜브 허용", () => {
    const r = validateNotificationPayload({ ...base, status: "draft", imageUrl: "", youtubeUrl: "" });
    expect(r.ok).toBe(true);
  });
});

describe("알림 발송 폼 — 클라이언트 검증/빌드", () => {
  it("validate: javascript: 이미지 차단", () => {
    const errs = validate({ ...baseForm, imageUrl: "javascript:alert(1)" });
    expect(errs.imageUrl).toBe("올바른 이미지 링크를 입력해 주세요.");
  });
  it("validate: data: 이미지 차단", () => {
    const errs = validate({ ...baseForm, imageUrl: "data:image/png;base64,x" });
    expect(errs.imageUrl).toBeTruthy();
  });
  it("validate: 정상 https 이미지 통과", () => {
    const errs = validate({ ...baseForm, imageUrl: "https://example.com/a.jpg" });
    expect(errs.imageUrl).toBeUndefined();
  });
  it("validate: 잘못된 유튜브 주소 차단", () => {
    const errs = validate({ ...baseForm, youtubeUrl: "https://example.com/video" });
    expect(errs.youtubeUrl).toBe("올바른 유튜브 영상 링크를 입력해 주세요.");
  });
  it("validate: 정상 유튜브 watch 통과", () => {
    const errs = validate({ ...baseForm, youtubeUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
    expect(errs.youtubeUrl).toBeUndefined();
  });
  it("buildPayload: image_url / youtube_url 스네이크케이스 포함", () => {
    const p = buildPayload({ ...baseForm, imageUrl: "https://x.com/a.jpg", youtubeUrl: "https://youtu.be/dQw4w9WgXcQ" }, false, null);
    expect(p.image_url).toBe("https://x.com/a.jpg");
    expect(p.youtube_url).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(p.status).toBe("sent");
  });
  it("buildPayload: draft도 image_url / youtube_url 포함", () => {
    const p = buildPayload({ ...baseForm, imageUrl: "https://x.com/a.jpg", youtubeUrl: "https://youtu.be/dQw4w9WgXcQ" }, true, null);
    expect(p.image_url).toBe("https://x.com/a.jpg");
    expect(p.youtube_url).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(p.status).toBe("draft");
  });
  it("buildPayload: 빈 값은 빈 문자열로 저장", () => {
    const p = buildPayload({ ...baseForm, imageUrl: "", youtubeUrl: "" }, false, null);
    expect(p.image_url).toBe("");
    expect(p.youtube_url).toBe("");
  });
  it("초안 복원 라운드트립: buildPayload 결과에서 snake_case 키 재매핑", () => {
    const editing = {
      type: "event",
      title: "제목",
      message: "내용",
      target_type: "individual",
      target_user_ids: ["u1"],
      link_url: "",
      image_url: "https://example.com/a.jpg",
      youtube_url: "https://youtu.be/dQw4w9WgXcQ",
      starts_at: "",
      expires_at: "",
      status: "draft",
    };
    // 다이얼로그 initial 매핑과 동일 방식
    const restored = {
      imageUrl: editing.image_url || "",
      youtubeUrl: editing.youtube_url || "",
    };
    expect(restored.imageUrl).toBe("https://example.com/a.jpg");
    expect(restored.youtubeUrl).toBe("https://youtu.be/dQw4w9WgXcQ");
    const p = buildPayload({ ...baseForm, targetType: "individual", targetUserIds: ["u1"], ...restored }, true, "draft-id-1");
    expect(p.image_url).toBe(editing.image_url);
    expect(p.youtube_url).toBe(editing.youtube_url);
    expect(p.id).toBe("draft-id-1");
  });
  it("기존 발송 대상 로직 미변경 — 개인 여러 명(빌드는 중복 제거 없이 전달, 서버 dedup)", () => {
    const p = buildPayload({ ...baseForm, targetType: "individual", targetUserIds: ["u1", "u2", "u1"], imageUrl: "", youtubeUrl: "" }, false, null);
    expect(p.target_type).toBe("individual");
    expect(p.target_user_ids).toEqual(["u1", "u2", "u1"]);
  });
});