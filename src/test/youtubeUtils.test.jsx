import { describe, it, expect } from "vitest";
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  isValidYouTubeUrl,
} from "@/lib/youtubeUtils";

const ID = "dQw4w9WgXcQ";

describe("youtubeUtils", () => {
  it("watch URL에서 ID 추출", () => {
    expect(extractYouTubeVideoId(`https://www.youtube.com/watch?v=${ID}`)).toBe(ID);
  });
  it("youtu.be URL에서 ID 추출", () => {
    expect(extractYouTubeVideoId(`https://youtu.be/${ID}`)).toBe(ID);
  });
  it("shorts URL에서 ID 추출", () => {
    expect(extractYouTubeVideoId(`https://www.youtube.com/shorts/${ID}`)).toBe(ID);
  });
  it("embed URL에서 ID 추출", () => {
    expect(extractYouTubeVideoId(`https://www.youtube.com/embed/${ID}`)).toBe(ID);
  });
  it("추가 파라미터 포함 URL에서 ID 추출", () => {
    expect(extractYouTubeVideoId(`https://www.youtube.com/watch?v=${ID}&t=10s&list=PL123`)).toBe(ID);
    expect(extractYouTubeVideoId(`https://youtu.be/${ID}?si=abc&t=5`)).toBe(ID);
  });
  it("잘못된 URL은 false", () => {
    expect(isValidYouTubeUrl("https://example.com/video")).toBe(false);
    expect(isValidYouTubeUrl("not a url")).toBe(false);
  });
  it("빈 값은 false", () => {
    expect(isValidYouTubeUrl("")).toBe(false);
    expect(isValidYouTubeUrl(null)).toBe(false);
    expect(isValidYouTubeUrl(undefined)).toBe(false);
  });
  it("HTML/iframe 입력 차단", () => {
    expect(extractYouTubeVideoId(`<iframe src="https://www.youtube.com/embed/${ID}"></iframe>`)).toBe("");
  });
  it("script 입력 차단", () => {
    expect(extractYouTubeVideoId("<script>alert(1)</script>")).toBe("");
    expect(extractYouTubeVideoId("javascript:alert(1)")).toBe("");
  });
  it("embed URL은 youtube-nocookie 사용", () => {
    expect(getYouTubeEmbedUrl(`https://www.youtube.com/watch?v=${ID}`)).toBe(
      `https://www.youtube-nocookie.com/embed/${ID}`
    );
  });
  it("썸네일 URL 생성", () => {
    expect(getYouTubeThumbnailUrl(`https://youtu.be/${ID}`)).toBe(
      `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`
    );
  });
  it("잘못된 URL은 빈 embed/thumbnail", () => {
    expect(getYouTubeEmbedUrl("https://example.com")).toBe("");
    expect(getYouTubeThumbnailUrl("https://example.com")).toBe("");
  });
});