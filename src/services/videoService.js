import { base44 } from "@/api/base44Client";

/**
 * 말문클릭 TV service layer.
 * UI는 이 모듈을 통해서만 Backend Function을 호출한다.
 * - 일반 사용자: getPublicVideos / getPublicVideo (공개 영상만, 서버 단 공개 판정)
 * - 관리자: manageVideoPost (서버에서 role=admin 검증)
 */

function unwrap(resp) {
  if (resp && typeof resp === "object" && "data" in resp) return resp.data;
  return resp;
}

/** 공개 영상 목록 (published만). */
export async function fetchPublicVideos() {
  const resp = await base44.functions.invoke("getPublicVideos", {});
  const data = unwrap(resp);
  return data?.videos || [];
}

/** 공개 영상 단건 + 관련 영상 (published만, 비공개는 null 반환). */
export async function fetchPublicVideo(slug) {
  const resp = await base44.functions.invoke("getPublicVideo", { slug });
  const data = unwrap(resp);
  if (!data || !data.video) return null;
  return { video: data.video, related: data.related || [] };
}

/** 관리자: 전체 영상 목록 (비공개 포함). */
export async function fetchAdminVideos() {
  const resp = await base44.functions.invoke("manageVideoPost", { action: "list" });
  const data = unwrap(resp);
  if (data && data.ok === false) throw new Error(data.error || "request_failed");
  return data?.videos || [];
}

/** 관리자: 신규 영상 등록. */
export async function createVideoPost(payload) {
  const resp = await base44.functions.invoke("manageVideoPost", {
    action: "create",
    data: payload,
  });
  const data = unwrap(resp);
  if (data && data.ok === false) throw new Error(data.error || "request_failed");
  return data;
}

/** 관리자: 영상 수정. */
export async function updateVideoPost(id, payload) {
  const resp = await base44.functions.invoke("manageVideoPost", {
    action: "update",
    id,
    data: payload,
  });
  const data = unwrap(resp);
  if (data && data.ok === false) throw new Error(data.error || "request_failed");
  return data;
}

/** 관리자: 영상 삭제 (VideoPost만 삭제). */
export async function deleteVideoPost(id) {
  const resp = await base44.functions.invoke("manageVideoPost", { action: "delete", id });
  const data = unwrap(resp);
  if (data && data.ok === false) throw new Error(data.error || "request_failed");
  return data;
}

/** 관리자: 공개/비공개 전환. */
export async function setVideoPublished(id, published) {
  const resp = await base44.functions.invoke("manageVideoPost", {
    action: "set_published",
    id,
    published,
  });
  const data = unwrap(resp);
  if (data && data.ok === false) throw new Error(data.error || "request_failed");
  return data;
}