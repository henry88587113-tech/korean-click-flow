/**
 * kc2027ResearchService.js — 2027 레벨테스트·반배정·연구 동의를
 *  ① student_history/{key} (playon-academy · REST · 5대 앱 공용 · 연구 엔진의 정본)
 *  ② recruit_applications_2027/{appId} (korean-click-flow · 관리자 접수판 미러 · 소유자만 수정)
 * 두 곳에 함께 저장하는 서비스. (research-engine README_SCHEMA §4.5 주의 2)
 *
 * · 미러는 지원서가 있고 내가 소유자(owner_user_id == uid)일 때만 시도한다(규칙: 소유자 수정).
 *   소유자가 아니거나 실패해도 student_history 저장은 그대로 성공한다(엔진은 두 곳을 병합).
 * · 개인정보(이름·이메일)는 student_history 에 쓰지 않는다 — 점수 숫자·단계·동의 불리언만.
 */
import { doc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { RECRUIT_APPLICATIONS_COLLECTION, cleanEmail } from "./recruit2027.js";
import { loadMyRecruitApplication } from "./recruit2027Service";
import { autoConnectEmail, emailToKey, getKeyInfo } from "./unifiedHistory";
import {
  KC2027_CONSENT_VERSION,
  loadStudentResearch,
  saveLevelTest,
  savePlacement,
  setResearchConsent,
} from "./kc2027Research.js";
import {
  mergeLevelTests,
  normalizeConsent,
} from "./kc2027Growth.js";
import { KC2027_STAGES, normalizeClassId, recruitClassIdOf } from "./kc2027LevelTest.js";

/** 화면이 쓰는 내 통합 이력 키 — 저장된 키(이메일 해시 e_… 또는 학습 코드 c_…) 유지, 없으면 로그인 이메일로 자동 연결 */
export function resolveStudentKey(email) {
  const info = getKeyInfo();
  if (info && info.key) return info.key;
  if (email) {
    const made = autoConnectEmail(email);
    if (made && made.key) return made.key;
    return emailToKey(email);
  }
  return "";
}

/** 접수판(지원서)에 내 미러 저장 — 소유자일 때만. 실패해도 throw 하지 않는다 */
async function mirrorToApp(uid, email, patch) {
  try {
    const app = await loadMyRecruitApplication(uid, email);
    if (!app || !app.id) return { ok: false, skipped: true, reason: "no-application" };
    if (app.owner_user_id && uid && app.owner_user_id !== uid) return { ok: false, skipped: true, reason: "not-owner" };
    if (!patch || !Object.keys(patch).length) return { ok: false, skipped: true, reason: "empty" };
    await updateDoc(doc(db, RECRUIT_APPLICATIONS_COLLECTION, app.id), patch);
    return { ok: true, appId: app.id };
  } catch (e) {
    return { ok: false, error: String((e && e.code) || (e && e.message) || e) };
  }
}

/**
 * 마이페이지·레벨테스트 화면이 읽는 내 2027 연구 상태 (접수판 미러 → student_history 병합 · 엔진과 같은 순서)
 */
export async function loadMergedResearch({ uid, email } = {}) {
  const key = resolveStudentKey(email);
  const mail = cleanEmail(email);
  const [hist, app] = await Promise.all([
    key ? loadStudentResearch(key).catch(() => null) : Promise.resolve(null),
    (uid || mail) ? loadMyRecruitApplication(uid, mail).catch(() => null) : Promise.resolve(null),
  ]);
  const h = hist || { ok: false, level_tests: {}, placement: null, research_consent: false, sessions: [] };
  const level_tests = mergeLevelTests(app && app.level_tests, h.level_tests);
  const appPlacement = app && app.placement && typeof app.placement === "object" ? app.placement : null;
  const appClass = appPlacement && normalizeClassId(appPlacement.class_id) ? appPlacement
    : (app && app.class_id ? { class_id: normalizeClassId(app.class_id), basis: "application" } : null);
  const placement = appClass || h.placement || null;
  const consent = normalizeConsent({
    research_consent: (app && app.research_consent === true) || h.research_consent === true,
    research_consent_at: (h.research_consent_at || (app && app.research_consent_at) || ""),
    research_consent_version: (h.research_consent_version || (app && app.research_consent_version) || KC2027_CONSENT_VERSION),
  });
  return {
    key,
    emailKey: mail ? emailToKey(mail) : "",
    hist: h,
    app: app || null,
    level_tests,
    placement,
    consent,
    sessions: Array.isArray(h.sessions) ? h.sessions : [],
    historyOk: !!h.ok,
  };
}

/**
 * 레벨테스트 결과 저장 — student_history.level_tests[stage] (+ Pre 면 추천 반배정 placement) + 접수판 미러.
 * @param {object} p { uid, email, stage, record, recommendClassId? }
 *   record = { score, total, accuracy, form_id, difficulty, taken_at, exam_id?, elapsed_sec?, stage }
 */
export async function submitLevelTestResult({ uid, email, stage, record, recommendClassId } = {}) {
  const key = resolveStudentKey(email);
  if (!key) return { ok: false, error: "no-key" };
  const st = String(stage || "pre");
  const rec = { ...record, stage: st };
  const histRes = await saveLevelTest(key, st, rec);

  let placementRes = null;
  let placement = null;
  if (st === "pre" && recommendClassId) {
    const cid = normalizeClassId(recommendClassId);
    placementRes = await savePlacement(key, cid, { basis: "level_test_pre", by: "level_test_auto" });
    if (!placementRes.skipped && cid) {
      placement = {
        class_id: cid,
        assigned_at: new Date().toISOString(),
        assigned_by: "level_test_auto",
        basis: "level_test_pre",
      };
    }
  }

  // 접수판 미러 (지원서가 있고 내 소유일 때만)
  const patch = {};
  patch[`level_tests.${st}`] = rec;
  if (st === "pre") {
    patch.level_test_score = Math.max(0, Math.min(100, Math.round(Number(rec.accuracy) || 0)));
    if (placement) {
      patch.placement = placement;
      patch.class_id = recruitClassIdOf(placement.class_id);
    }
  }
  const mirror = (uid || email) ? await mirrorToApp(uid, email, patch) : { ok: false, skipped: true };

  return { ok: !!histRes.ok, key, stage: st, histRes, placementRes, placement, mirror };
}

/**
 * 익명 연구 활용 동의/철회 저장 — student_history.research_consent (+ 접수판 미러).
 * · 접수판 동의 미러는 이메일 키(e_…)로 저장된 학생만 — 학습 코드(c_…) 키 학생은 student_history 에만 기록해
 *   연구 엔진이 같은 학생을 두 번 세지 않게 한다(엔진은 신청서 이메일 → e_… 키로 student_history 를 찾는다).
 */
export async function submitResearchConsent({ uid, email, agree } = {}) {
  const key = resolveStudentKey(email);
  if (!key) return { ok: false, error: "no-key" };
  const on = !!agree;
  const histRes = await setResearchConsent(key, on);
  const nowIso = new Date().toISOString();
  const mail = cleanEmail(email);
  const isEmailKey = !!mail && key === emailToKey(mail);
  const mirror = (isEmailKey && (uid || mail))
    ? await mirrorToApp(uid, mail, {
      research_consent: on,
      research_consent_at: nowIso,
      research_consent_version: KC2027_CONSENT_VERSION,
    })
    : { ok: false, skipped: true, reason: "not-email-key" };
  return { ok: !!histRes.ok, key, agree: on, at: nowIso, version: KC2027_CONSENT_VERSION, histRes, mirror };
}

/**
 * 접수판 미러 자가 보정 — 학생이 '동의/레벨테스트 → 지원서 제출' 순서로 했거나 이전 미러가 실패했을 때,
 * 지원서를 불러오는 김에 student_history 쪽 2027 필드(동의·레벨테스트·배정)를 접수판에 한 번 채워 맞춘다.
 * (다른 게 없으면 쓰지 않음 · 이메일 키 학생만 · 소유자일 때만 · 실패해도 throw 안 함)
 */
export async function syncResearchMirror({ uid, email } = {}) {
  try {
    const key = resolveStudentKey(email);
    const mail = cleanEmail(email);
    if (!key || !mail) return { ok: false, skipped: true };
    if (key !== emailToKey(mail)) return { ok: false, skipped: true, reason: "not-email-key" };
    const h = await loadStudentResearch(key);
    if (!h || !h.ok) return { ok: false, skipped: true, reason: "no-history" };
    const app = await loadMyRecruitApplication(uid, mail);
    if (!app || !app.id) return { ok: false, skipped: true, reason: "no-application" };
    if (app.owner_user_id && uid && app.owner_user_id !== uid) return { ok: false, skipped: true, reason: "not-owner" };
    const patch = {};
    if ((app.research_consent === true) !== (h.research_consent === true)) {
      patch.research_consent = h.research_consent === true;
      patch.research_consent_at = h.research_consent_at || new Date().toISOString();
      patch.research_consent_version = h.research_consent_version || KC2027_CONSENT_VERSION;
    }
    const appTests = (app.level_tests && typeof app.level_tests === "object") ? app.level_tests : {};
    for (const st of KC2027_STAGES) {
      if (h.level_tests && h.level_tests[st] && !appTests[st]) patch[`level_tests.${st}`] = h.level_tests[st];
    }
    const pre = h.level_tests && h.level_tests.pre;
    if (pre && (app.level_test_score == null || app.level_test_score === "")) {
      patch.level_test_score = Math.max(0, Math.min(100, Math.round(Number(pre.accuracy) || 0)));
    }
    const hp = h.placement;
    if (hp && hp.class_id && !app.placement && !app.class_id) {
      patch.placement = hp;
      const cid = recruitClassIdOf(hp.class_id);
      if (cid) patch.class_id = cid;
    }
    if (!Object.keys(patch).length) return { ok: true, unchanged: true };
    await updateDoc(doc(db, RECRUIT_APPLICATIONS_COLLECTION, app.id), patch);
    return { ok: true, synced: true, keys: Object.keys(patch) };
  } catch (e) {
    return { ok: false, error: String((e && e.code) || (e && e.message) || e) };
  }
}

/** 관리자가 접수판에서 반을 바꿀 때 함께 저장할 placement 패치 (최종 반배정은 관리자 변경 가능) */
export function buildAdminPlacementPatch(classId, assignedBy = "admin", nowIso = new Date().toISOString()) {
  const value = String(classId || "");
  if (!value) return { class_id: "" };
  const cid = normalizeClassId(value);
  return {
    class_id: value,
    placement: {
      class_id: cid || String(value).toUpperCase(),
      assigned_at: nowIso,
      assigned_by: String(assignedBy || "admin"),
      basis: "admin_manual",
    },
  };
}
