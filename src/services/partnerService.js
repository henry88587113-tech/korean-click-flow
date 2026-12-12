import { base44 } from "@/api/base44Client";

function unwrap(resp) {
  if (resp && typeof resp === "object" && "data" in resp) return resp.data;
  return resp;
}

function normalizePartnerCode(value) {
  const code = String(value || "").trim().toUpperCase();
  return /^[A-Z]{2}\d{4}$/.test(code) ? code : "";
}

export async function submitPartnerApplication({ motivation, countryCode, countryName, promotionChannel, promotionChannelInfo }) {
  const resp = await base44.functions.invoke("submitPartnerApplication", {
    motivation,
    country_code: countryCode || "",
    country_name: countryName || "",
    promotion_channel: promotionChannel || "",
    promotion_channel_info: promotionChannelInfo || "",
  });
  return unwrap(resp);
}

export async function getPartnerDashboard() {
  const resp = await base44.functions.invoke("getPartnerDashboard", {});
  return unwrap(resp);
}

// 자신의 신청 내역은 RLS로 owner 읽기 가능
export async function getMyPartnerApplication() {
  const list = await base44.entities.PartnerApplication.filter({}, "-created_date", 10, 0);
  return Array.isArray(list) ? list : [];
}

export async function getAdminPartnerData(tab, extra = {}) {
  const resp = await base44.functions.invoke("getAdminPartnerData", { tab, ...extra });
  return unwrap(resp);
}

export async function reviewPartnerApplication(applicationId, action, reviewNote = "") {
  const resp = await base44.functions.invoke("reviewPartnerApplication", {
    application_id: applicationId,
    action,
    review_note: reviewNote,
  });
  return unwrap(resp);
}

export async function manageStudentPartner(partnerId, action, extra = {}) {
  const resp = await base44.functions.invoke("manageStudentPartner", {
    partner_id: partnerId,
    action,
    ...extra,
  });
  return unwrap(resp);
}

export async function reassignPartnerReferral(referralId, newPartnerId, reason = "") {
  const resp = await base44.functions.invoke("reassignPartnerReferral", {
    referral_id: referralId,
    new_partner_id: newPartnerId,
    reason,
  });
  return unwrap(resp);
}

export async function trackPartnerClick(refCode, isAuthenticated = false, visitorKey = "") {
  const code = normalizePartnerCode(refCode);
  if (!code) return { ok: false, reason: "invalid_code_format" };
  try {
    const resp = await base44.functions.invoke("trackPartnerClick", {
      ref_code: code,
      is_authenticated: !!isAuthenticated,
      visitor_key: visitorKey || "",
    });
    return unwrap(resp);
  } catch {
    return { ok: false, reason: "track_failed" };
  }
}

export async function claimPartnerReferral(refCode, visitorKey = "") {
  const code = normalizePartnerCode(refCode);
  if (!code) return { ok: false, reason: "invalid_code_format" };
  try {
    const resp = await base44.functions.invoke("claimPartnerReferral", {
      ref_code: code,
      visitor_key: visitorKey || "",
    });
    return unwrap(resp);
  } catch (e) {
    return { ok: false, error: e?.message || "claim_failed" };
  }
}

export const PARTNER_LINK_DOMAIN = "https://malmoonclick.com";

export function buildPartnerLink(partnerCode) {
  const code = normalizePartnerCode(partnerCode);
  if (!code) return "";
  // Student Partner 공식 추천 URL은 ref 파라미터 하나만 사용한다.
  // URL API로 조립한다(문자열 직접 조립 금지).
  const url = new URL(PARTNER_LINK_DOMAIN);
  url.searchParams.set("ref", code);
  return url.toString();
}

export function buildQrImageUrl(url, size = 240) {
  if (!url) return "";
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(url)}`;
}