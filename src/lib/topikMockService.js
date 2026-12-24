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
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { normalizeMockLevel, normalizeMockMode } from "./topikMock";

export const TOPIK_MOCK_COLLECTION = "topik_mock_results";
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
