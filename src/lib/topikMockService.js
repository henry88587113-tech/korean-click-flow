/**
 * topikMockService.js — 🏛️ TOPIK 모의 시험장 저장소 (Firestore + localStorage 초안 · 0원)
 *
 * 컬렉션 (korean-click-flow 프로젝트 · 기존 보안 규칙 그대로 · 규칙 배포 불필요)
 *   · topik_mock_results/{uid}_{timestamp}
 *       { owner_user_id, attempt_id, exam_level:'topik1'|'topik2', mode:'full'|'half',
 *         total_score, max_score, percent, grade:'3급'|'' , passed, next_grade, shortfall,
 *         sections:[{id,correct,total,score}], types:[{type,correct,total,accuracy}],
 *         duration_ms, started_at, finished_at, created_at }
 *       → 문서 id 가 uid 로 시작하고 owner_user_id = uid, contentCols 가 아님
 *         → 기존 규칙 create(로그인 사용자)·mine() 통과.
 *       → 이메일·이름·답안 원문은 저장하지 않는다(학습 결과 숫자만).
 *   · learning_logs/{uid} 자동 합산은 autoStudyService.appendLearningLog(uid, { id:'topik:{attemptId}' }) 재사용.
 *
 * 이어 풀기 초안은 이 기기(localStorage `kcf.topik_mock_draft.v1`)에만 둔다.
 *   { attemptId, seed, level, mode, answers:{[qid]:string}, self:{[qid]:'high'|'mid'|'low'},
 *     sectionIndex, remainingSec, startedAt, updatedAt }
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db, firebaseConfig } from "@/lib/firebase";
import { normalizeMockLevel, normalizeMockMode } from "./topikMock";

export const TOPIK_MOCK_COLLECTION = "topik_mock_results";
export const TOPIK_CALIBRATION_COLLECTION = "topik_calibration";
const DRAFT_KEY = "kcf.topik_mock_draft.v1";
const LAST_KEY = "kcf.topik_mock_last.v1";

function nowIso() {
  return new Date().toISOString();
}

function readMap(key) {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}

function writeMap(key, map) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(key, JSON.stringify(map));
  } catch (e) {
    /* 저장 실패 — 이어 풀기만 못 할 뿐 시험은 계속된다 */
  }
}

function ownerKey(uid) {
  return uid ? String(uid) : "local";
}

/* ───────────── 이어 풀기 초안 (localStorage) ───────────── */

export function readMockDraft(uid) {
  const map = readMap(DRAFT_KEY);
  const d = map[ownerKey(uid)];
  if (!d || typeof d !== "object" || !d.attemptId || !d.seed) return null;
  return {
    attemptId: String(d.attemptId),
    seed: Number(d.seed) || 0,
    level: normalizeMockLevel(d.level),
    mode: normalizeMockMode(d.mode),
    answers: d.answers && typeof d.answers === "object" ? d.answers : {},
    self: d.self && typeof d.self === "object" ? d.self : {},
    sectionIndex: Math.max(0, Math.round(Number(d.sectionIndex) || 0)),
    remainingSec: Math.max(0, Math.round(Number(d.remainingSec) || 0)),
    startedAt: String(d.startedAt || ""),
    updatedAt: String(d.updatedAt || ""),
  };
}

export function saveMockDraft(uid, draft) {
  if (!draft || !draft.attemptId) return;
  const map = readMap(DRAFT_KEY);
  map[ownerKey(uid)] = {
    attemptId: String(draft.attemptId),
    seed: Number(draft.seed) || 0,
    level: normalizeMockLevel(draft.level),
    mode: normalizeMockMode(draft.mode),
    answers: draft.answers && typeof draft.answers === "object" ? draft.answers : {},
    self: draft.self && typeof draft.self === "object" ? draft.self : {},
    sectionIndex: Math.max(0, Math.round(Number(draft.sectionIndex) || 0)),
    remainingSec: Math.max(0, Math.round(Number(draft.remainingSec) || 0)),
    startedAt: String(draft.startedAt || ""),
    updatedAt: nowIso(),
  };
  writeMap(DRAFT_KEY, map);
}

export function clearMockDraft(uid) {
  const map = readMap(DRAFT_KEY);
  if (map[ownerKey(uid)]) {
    delete map[ownerKey(uid)];
    writeMap(DRAFT_KEY, map);
  }
}

/* ───────────── 마지막 결과 (마이페이지 카드용 · localStorage) ───────────── */

export function saveLastMockResult(uid, summary) {
  if (!summary) return;
  const map = readMap(LAST_KEY);
  map[ownerKey(uid)] = {
    level: normalizeMockLevel(summary.level),
    mode: normalizeMockMode(summary.mode),
    totalScore: Number(summary.totalScore) || 0,
    maxScore: Number(summary.maxScore) || 0,
    grade: summary.grade ? String(summary.grade) : "",
    passed: !!summary.passed,
    nextGrade: summary.nextGrade ? String(summary.nextGrade) : "",
    shortfall: Number(summary.shortfall) || 0,
    finishedAt: String(summary.finishedAt || nowIso()),
  };
  writeMap(LAST_KEY, map);
}

export function readLastMockResult(uid) {
  const map = readMap(LAST_KEY);
  const r = map[ownerKey(uid)];
  if (!r || typeof r !== "object") return null;
  return {
    level: normalizeMockLevel(r.level),
    mode: normalizeMockMode(r.mode),
    totalScore: Number(r.totalScore) || 0,
    maxScore: Number(r.maxScore) || 0,
    grade: String(r.grade || ""),
    passed: !!r.passed,
    nextGrade: String(r.nextGrade || ""),
    shortfall: Number(r.shortfall) || 0,
    finishedAt: String(r.finishedAt || ""),
  };
}

/* ───────────── 실제 TOPIK 점수 제보 누적 보정표 (topik_calibration) ─────────────
 * · 이메일·이름·비번·토큰은 저장하지 않는다(익명 숫자만).
 * · 로그인 사용자는 SDK setDoc, 비로그인은 익명 REST 세션(추가 로그인 불필요 · 0원)으로 저장.
 * · 문서 id = {owner}_timestamp_random · owner_user_id 는 본인 삭제(mine 규칙)용 내부 키일 뿐
 *   화면에는 노출하지 않는다.
 */

function restValue(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number" && Number.isFinite(v)) return { integerValue: String(Math.round(v)) };
  if (v === "__ts__") return { timestampValue: nowIso() };
  return { stringValue: String(v).slice(0, 200) };
}

async function writeCalibrationViaAnonRest(payload) {
  const { apiKey, projectId } = firebaseConfig || {};
  if (!apiKey || !projectId) return { ok: false, error: "no_config" };
  try {
    const authRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ returnSecureToken: true }),
    });
    if (!authRes.ok) return { ok: false, error: `anon_auth_${authRes.status}` };
    const authJson = await authRes.json();
    const token = authJson.idToken || "";
    const anonUid = String(authJson.localId || "");
    if (!token || !anonUid) return { ok: false, error: "anon_auth_empty" };
    const fields = {};
    Object.entries({ ...payload, owner_user_id: anonUid }).forEach(([k, v]) => {
      const rv = restValue(v);
      if (rv) fields[k] = rv;
    });
    fields.created_at = { timestampValue: nowIso() };
    const stamp = nowIso().replace(/[:.]/g, "-");
    const docId = `${anonUid}_${stamp}_${Math.floor(Math.random() * 1e6)}`;
    const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${TOPIK_CALIBRATION_COLLECTION}?documentId=${encodeURIComponent(docId)}&key=${apiKey}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ fields }),
    });
    if (!res.ok) return { ok: false, error: `rest_${res.status}` };
    return { ok: true, docId, synced: true };
  } catch (e) {
    return { ok: false, error: String(e?.message || "network") };
  }
}

/**
 * 실제 TOPIK 점수 제보 저장 — topik_calibration
 * @returns {{ok:boolean, docId?:string, error?:string}}
 */
export async function saveTopikCalibration(uid, input = {}) {
  const actualLevel = normalizeMockLevel(input.actualLevel);
  const actualMax = actualLevel === "topik2" ? 300 : 200;
  const actualScore = Math.round(Number(input.actualScore));
  const mockMax = Math.max(1, Number(input.mockMax) || (normalizeMockLevel(input.mockLevel) === "topik2" ? 300 : 200));
  const mockScore = Math.max(0, Math.min(mockMax, Math.round(Number(input.mockScore) || 0)));
  if (!Number.isFinite(actualScore) || actualScore < 0 || actualScore > actualMax) {
    return { ok: false, error: "invalid_score" };
  }
  const payload = {
    mock_level: normalizeMockLevel(input.mockLevel),
    mock_mode: normalizeMockMode(input.mockMode),
    mock_score: mockScore,
    mock_max: mockMax,
    mock_percent: Math.round((mockScore / mockMax) * 100),
    actual_level: actualLevel,
    actual_score: actualScore,
    actual_max: actualMax,
    actual_percent: Math.round((actualScore / actualMax) * 100),
    actual_round: String(input.actualRound || "").trim().slice(0, 40),
  };
  if (!uid) return writeCalibrationViaAnonRest(payload);
  const stamp = nowIso().replace(/[:.]/g, "-");
  const docId = `${uid}_${stamp}_${Math.floor(Math.random() * 1e6)}`;
  try {
    await setDoc(doc(db, TOPIK_CALIBRATION_COLLECTION, docId), {
      ...payload,
      owner_user_id: String(uid),
      created_at: nowIso(),
    });
    return { ok: true, docId, synced: true };
  } catch (e) {
    return { ok: false, docId, synced: false, error: String(e?.code || e?.message || "save_failed") };
  }
}

function normalizeCalRow(id, d) {
  const r = d || {};
  return {
    id,
    mock_level: normalizeMockLevel(r.mock_level),
    mock_mode: normalizeMockMode(r.mock_mode),
    mock_score: Number(r.mock_score) || 0,
    mock_max: Number(r.mock_max) || 0,
    mock_percent: Number(r.mock_percent) || 0,
    actual_level: normalizeMockLevel(r.actual_level),
    actual_score: Number(r.actual_score) || 0,
    actual_max: Number(r.actual_max) || 0,
    actual_percent: Number(r.actual_percent) || 0,
    actual_round: String(r.actual_round || ""),
    created_at: String(r.created_at || ""),
  };
}

/** 누적 제보 표본 (최신 300건 · 공개 읽기) */
export async function loadTopikCalibrationSamples() {
  try {
    const snap = await getDocs(
      query(collection(db, TOPIK_CALIBRATION_COLLECTION), orderBy("created_at", "desc"), limit(300))
    );
    return snap.docs.map((d) => normalizeCalRow(d.id, d.data()));
  } catch (e) {
    try {
      const snap = await getDocs(query(collection(db, TOPIK_CALIBRATION_COLLECTION), limit(300)));
      return snap.docs.map((d) => normalizeCalRow(d.id, d.data()));
    } catch (e2) {
      return [];
    }
  }
}

/* ───────────── 응시 기록 (Firestore) ───────────── */

function cleanSections(list) {
  return (Array.isArray(list) ? list : []).map((s) => ({
    id: String(s.id || ""),
    correct: Number(s.correct) || 0,
    total: Number(s.total) || 0,
    score: Number(s.score) || 0,
  }));
}

function cleanTypes(list) {
  return (Array.isArray(list) ? list : []).map((t) => ({
    type: String(t.type || ""),
    correct: Number(t.correct) || 0,
    total: Number(t.total) || 0,
    accuracy: Number(t.accuracy) || 0,
  }));
}

/**
 * 모의시험 결과 저장 — 컬렉션 topik_mock_results · 문서 id {uid}_{timestamp}
 * @returns {{ok:boolean, docId?:string, synced?:boolean, error?:string}}
 */
export async function saveTopikMockResult(uid, result, meta = {}) {
  if (!uid) return { ok: false, error: "no_uid" };
  const finishedAt = meta.finishedAt || nowIso();
  const stamp = finishedAt.replace(/[:.]/g, "-");
  const docId = `${uid}_${stamp}`;
  const payload = {
    owner_user_id: String(uid),
    attempt_id: String(meta.attemptId || ""),
    exam_level: normalizeMockLevel(result.level),
    mode: normalizeMockMode(result.mode),
    total_score: Number(result.totalScore) || 0,
    max_score: Number(result.maxScore) || 0,
    percent: Number(result.percent) || 0,
    grade: result.grade?.grade ? String(result.grade.grade) : "",
    passed: !!result.grade?.passed,
    next_grade: result.grade?.nextGrade ? String(result.grade.nextGrade) : "",
    shortfall: Number(result.grade?.shortfall) || 0,
    sections: cleanSections(result.sections),
    types: cleanTypes(result.types),
    duration_ms: Math.max(0, Number(meta.durationMs) || 0),
    started_at: String(meta.startedAt || ""),
    finished_at: finishedAt,
    created_at: nowIso(),
  };
  try {
    await setDoc(doc(db, TOPIK_MOCK_COLLECTION, docId), payload);
    return { ok: true, docId, synced: true, payload };
  } catch (e) {
    return { ok: false, docId, synced: false, error: String(e?.code || e?.message || "save_failed") };
  }
}

function normalizeRow(id, d) {
  const r = d || {};
  return {
    id,
    owner_user_id: String(r.owner_user_id || ""),
    attempt_id: String(r.attempt_id || ""),
    level: normalizeMockLevel(r.exam_level),
    mode: normalizeMockMode(r.mode),
    totalScore: Number(r.total_score) || 0,
    maxScore: Number(r.max_score) || 0,
    percent: Number(r.percent) || 0,
    grade: String(r.grade || ""),
    passed: !!r.passed,
    nextGrade: String(r.next_grade || ""),
    shortfall: Number(r.shortfall) || 0,
    sections: cleanSections(r.sections),
    types: cleanTypes(r.types),
    durationMs: Number(r.duration_ms) || 0,
    startedAt: String(r.started_at || ""),
    finishedAt: String(r.finished_at || ""),
    createdAt: String(r.created_at || r.finished_at || ""),
  };
}

/** 내 모의시험 응시 기록 (최신순) */
export async function loadMyMockResults(uid) {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, TOPIK_MOCK_COLLECTION), where("owner_user_id", "==", String(uid)))
    );
    return snap.docs
      .map((d) => normalizeRow(d.id, d.data()))
      .sort((a, b) => String(b.finishedAt || b.createdAt).localeCompare(String(a.finishedAt || a.createdAt)));
  } catch (e) {
    return [];
  }
}
