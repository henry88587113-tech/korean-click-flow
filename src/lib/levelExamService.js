/**
 * levelExamService.js — 📝 레벨별 종합 시험 저장소 (Firestore + localStorage 초안 · 0원)
 *
 * 컬렉션 (korean-click-flow 프로젝트 · 기존 보안 규칙 그대로 · 규칙 배포 불필요)
 *   · level_exam_results/{uid}_{timestamp}
 *       { owner_user_id, attempt_id, level, score100, grade, grade_label, passed,
 *         correct, total, duration_ms, areas:[{id,correct,total,accuracy}],
 *         started_at, finished_at, created_at }
 *       → 문서 id 가 uid 로 시작하고 owner_user_id = uid → create(로그인)·mine() 규칙 통과.
 *       → 이메일·이름·정답 원문은 저장하지 않는다(학습 결과 숫자만).
 *
 * 이어 풀기 초안은 이 기기(localStorage `kcf.level_exam_draft.v1`)에만 둔다.
 *   { attemptId, seed, level, answers:{[qid]:value}, startedAt, updatedAt }
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { EXAM_TOTAL } from "./levelExam";

export const LEVEL_EXAM_COLLECTION = "level_exam_results";
const DRAFT_KEY = "kcf.level_exam_draft.v1";

function nowIso() {
  return new Date().toISOString();
}

/* ───────────── 이어 풀기 초안 (localStorage) ───────────── */

function readDraftMap() {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(DRAFT_KEY) : null;
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}

function writeDraftMap(map) {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
  } catch (e) {
    /* 저장 실패 — 이어 풀기만 못 할 뿐 시험은 계속된다 */
  }
}

function draftOwner(uid) {
  return uid ? String(uid) : "local";
}

/** 이 기기에 남아 있는 내 시험 초안 */
export function readExamDraft(uid) {
  const map = readDraftMap();
  const d = map[draftOwner(uid)];
  if (!d || typeof d !== "object" || !d.attemptId || !d.seed) return null;
  return {
    attemptId: String(d.attemptId),
    seed: Number(d.seed) || 0,
    level: d.level === "intermediate" ? "intermediate" : "beginner",
    answers: d.answers && typeof d.answers === "object" ? d.answers : {},
    startedAt: String(d.startedAt || ""),
    updatedAt: String(d.updatedAt || ""),
  };
}

export function saveExamDraft(uid, draft) {
  if (!draft || !draft.attemptId) return;
  const map = readDraftMap();
  map[draftOwner(uid)] = {
    attemptId: String(draft.attemptId),
    seed: Number(draft.seed) || 0,
    level: draft.level === "intermediate" ? "intermediate" : "beginner",
    answers: draft.answers && typeof draft.answers === "object" ? draft.answers : {},
    startedAt: String(draft.startedAt || ""),
    updatedAt: nowIso(),
  };
  writeDraftMap(map);
}

export function clearExamDraft(uid) {
  const map = readDraftMap();
  if (map[draftOwner(uid)]) {
    delete map[draftOwner(uid)];
    writeDraftMap(map);
  }
}

/* ───────────── 결과 저장·조회 (Firestore) ───────────── */

function cleanAreas(areas) {
  return (Array.isArray(areas) ? areas : []).map((a) => ({
    id: String(a.id || ""),
    correct: Number(a.correct) || 0,
    total: Number(a.total) || 0,
    accuracy: Number(a.accuracy) || 0,
  }));
}

/**
 * 시험 결과 저장 — 컬렉션 level_exam_results · 문서 id {uid}_{timestamp}
 * @returns {{ok:boolean, docId?:string, synced?:boolean, error?:string}}
 */
export async function saveLevelExamResult(uid, result, meta = {}) {
  if (!uid) return { ok: false, error: "no_uid" };
  const finishedAt = meta.finishedAt || nowIso();
  const stamp = finishedAt.replace(/[:.]/g, "-");
  const docId = `${uid}_${stamp}`;
  const payload = {
    owner_user_id: String(uid),
    attempt_id: String(meta.attemptId || ""),
    level: meta.level === "intermediate" ? "intermediate" : "beginner",
    score100: Number(result.score100) || 0,
    grade: String(result.grade?.id || result.grade || "K1"),
    grade_label: String(result.grade?.label || result.gradeLabel || ""),
    passed: !!result.passed,
    correct: Number(result.correct) || 0,
    total: Number(result.total) || EXAM_TOTAL,
    duration_ms: Math.max(0, Number(meta.durationMs) || 0),
    areas: cleanAreas(result.areas),
    started_at: String(meta.startedAt || ""),
    finished_at: finishedAt,
    created_at: nowIso(),
  };
  try {
    await setDoc(doc(db, LEVEL_EXAM_COLLECTION, docId), payload);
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
    level: r.level === "intermediate" ? "intermediate" : "beginner",
    score100: Number(r.score100) || 0,
    grade: String(r.grade || "K1"),
    grade_label: String(r.grade_label || ""),
    passed: !!r.passed,
    correct: Number(r.correct) || 0,
    total: Number(r.total) || EXAM_TOTAL,
    duration_ms: Number(r.duration_ms) || 0,
    areas: cleanAreas(r.areas),
    started_at: String(r.started_at || ""),
    finished_at: String(r.finished_at || ""),
    created_at: String(r.created_at || r.finished_at || ""),
  };
}

/** 내 시험 결과 전체 (최신순) */
export async function loadMyExamResults(uid) {
  if (!uid) return [];
  try {
    const snap = await getDocs(
      query(collection(db, LEVEL_EXAM_COLLECTION), where("owner_user_id", "==", String(uid)))
    );
    return snap.docs
      .map((d) => normalizeRow(d.id, d.data()))
      .sort((a, b) => String(b.finished_at || b.created_at).localeCompare(String(a.finished_at || a.created_at)));
  } catch (e) {
    return [];
  }
}

/** 관리자: 전체 학생 시험 결과 (최신순) */
export async function adminLoadExamResults() {
  try {
    const snap = await getDocs(collection(db, LEVEL_EXAM_COLLECTION));
    return snap.docs
      .map((d) => normalizeRow(d.id, d.data()))
      .sort((a, b) => String(b.finished_at || b.created_at).localeCompare(String(a.finished_at || a.created_at)));
  } catch (e) {
    return [];
  }
}

/** 검증용 단건 조회(관리자 화면에서 결과 하나 열기) */
export async function getExamResultById(docId) {
  if (!docId) return null;
  try {
    const snap = await getDoc(doc(db, LEVEL_EXAM_COLLECTION, docId));
    if (!snap.exists()) return null;
    return normalizeRow(snap.id, snap.data());
  } catch (e) {
    return null;
  }
}

export { serverTimestamp };
