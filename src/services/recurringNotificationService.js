import { base44 } from "@/api/base44Client";

function unwrap(r) {
  return r?.data ?? r;
}

function extractMsg(e) {
  const b = e?.response?.data || e?.data;
  if (b && typeof b === "object") {
    const m = b.errors
      ? Object.values(b.errors).join(" ")
      : b.error || b.message || "";
    if (m) return String(m);
  }
  return "요청 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.";
}

export async function createRecurringApi(payload) {
  let res;
  try {
    res = await base44.functions.invoke("createRecurringNotification", payload);
  } catch (e) {
    throw new Error(extractMsg(e));
  }
  const d = unwrap(res);
  if (!d || d.ok !== true) {
    const msg = d?.errors
      ? Object.values(d.errors).join(" ")
      : d?.error || "반복 알림 생성에 실패했습니다.";
    throw new Error(msg);
  }
  return d;
}

export async function manageRecurringApi(id, action, extra = {}) {
  let res;
  try {
    res = await base44.functions.invoke("manageRecurringNotification", {
      id,
      action,
      ...extra,
    });
  } catch (e) {
    throw new Error(extractMsg(e));
  }
  const d = unwrap(res);
  if (!d || d.ok !== true) {
    const msg = d?.errors
      ? Object.values(d.errors).join(" ")
      : d?.message || d?.error || "처리에 실패했습니다.";
    throw new Error(msg);
  }
  return d;
}

export async function listRecurring() {
  try {
    const list = await base44.entities.Notification.filter(
      { send_method: "recurring" },
      "-created_date",
      200
    );
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function listOccurrences(parentId) {
  try {
    const list = await base44.entities.NotificationOccurrence.filter(
      { recurrence_parent_id: parentId },
      "-created_date",
      100
    );
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}