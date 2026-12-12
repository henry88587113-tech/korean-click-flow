/**
 * 공지사항 공통 유틸리티 (정렬/공개 판정/미리보기/날짜 포맷).
 */
import { getYouTubeEmbedUrl } from "@/lib/youtubeUtils";

export function isNoticeVisible(notice, now = Date.now()) {
  if (!notice) return false;
  if (!notice.isPublished) return false;
  if (notice.publishAt) {
    const t = new Date(notice.publishAt).getTime();
    if (!Number.isNaN(t) && t > now) return false;
  }
  return true;
}

function createdMs(n) {
  if (!n) return 0;
  if (n.created_date) return new Date(n.created_date).getTime() || 0;
  if (n.createdAt) return new Date(n.createdAt).getTime() || 0;
  return 0;
}

export function sortNotices(notices) {
  return [...notices].sort((a, b) => {
    const pa = (a.isPinned ? 1 : 0) - (b.isPinned ? 1 : 0);
    if (pa !== 0) return -pa; // pinned first
    const ta = a.publishAt ? new Date(a.publishAt).getTime() || 0 : 0;
    const tb = b.publishAt ? new Date(b.publishAt).getTime() || 0 : 0;
    const ka = ta || createdMs(a);
    const kb = tb || createdMs(b);
    return kb - ka; // 최신순
  });
}

export function getNoticePreview(content, max = 120) {
  if (!content) return "";
  const text = String(content).replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max) + "…" : text;
}

export function getNoticeThumbnail(notice) {
  if (notice?.imageUrls && notice.imageUrls.length > 0) return notice.imageUrls[0];
  return "";
}

export function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export function formatDateRange(start, end) {
  const s = formatDate(start);
  const e = formatDate(end);
  if (!s && !e) return "";
  if (s && e) return `${s} ~ ${e}`;
  return s || e;
}

export function toLocalDateTimeInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 16);
}

export function fromLocalDateTimeInput(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString();
}

export function buildNoticeEmbed(youtubeUrl) {
  if (!youtubeUrl) return { youtubeVideoId: "", embedUrl: "" };
  return {
    youtubeVideoId: "",
    embedUrl: getYouTubeEmbedUrl(youtubeUrl),
  };
}