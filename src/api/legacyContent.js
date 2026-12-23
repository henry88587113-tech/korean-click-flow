/**
 * legacyContent.js — 구버전(Base44) 말문클릭 학습 콘텐츠 이식분(2026-12-23) 로더.
 *
 *   public/content/kcf-bank/legacy_exams.json    모의고사 23탄 × 20문항(정답·해설·웹진 문제지 URL)
 *   public/content/kcf-bank/exam_trial_set.json  무료 체험 세트 5문항(모의고사 1탄)
 *   public/content/kcf-bank/initial_consonant.json 초성 스무고개 단어 DB 1,700개(테마 11종)
 *
 * - Firestore 콘텐츠(exams, exam_questions)와 "병합"해서 쓴다: 기존 문서를 덮어쓰지 않는다.
 * - 파일이 없거나 네트워크가 실패하면 조용히 빈 목록을 돌려주고, 기존 Firestore 콘텐츠만 동작한다.
 * - migratedBank.js 의 지연 로더(fetch → registerMigratedBank → 메모리 캐시)를 그대로 재사용한다.
 */
import { ensureBankKey } from './migratedBank';
import { getMigratedBank } from './questions';

const EMPTY_EXAMS = { exams: [], questions: [] };

/* ━━━━━━━━━━━ 모의고사 23탄 ━━━━━━━━━━━ */

export async function loadLegacyExamsBundle() {
  try {
    await ensureBankKey('legacy_exams');
    const data = getMigratedBank('legacy_exams');
    if (!data || typeof data !== 'object') return EMPTY_EXAMS;
    return {
      exams: Array.isArray(data.exams) ? data.exams : [],
      questions: Array.isArray(data.questions) ? data.questions : [],
    };
  } catch {
    return EMPTY_EXAMS;
  }
}

export async function listLegacyExams() {
  const { exams } = await loadLegacyExamsBundle();
  return exams;
}

export async function getLegacyExamById(examId) {
  const key = String(examId || '');
  if (!key) return null;
  const exams = await listLegacyExams();
  return exams.find((e) => e.id === key) || null;
}

export async function listLegacyExamQuestions(examId = '') {
  const { questions } = await loadLegacyExamsBundle();
  if (!examId) return questions;
  return questions.filter((q) => q.exam_id === examId);
}

/** Firestore Exam 행 + 이식 모의고사 23탄 병합(같은 id 면 Firestore 우선). */
export function mergeExamRows(rows, legacyExams = []) {
  const list = Array.isArray(rows) ? rows : (rows?.items || []);
  const byId = new Map();
  for (const e of list) if (e?.id) byId.set(e.id, e);
  for (const e of legacyExams || []) if (e?.id && !byId.has(e.id)) byId.set(e.id, e);
  return [...byId.values()];
}

/** Firestore ExamQuestion 행 + 이식 정답·해설 병합(같은 id 는 Firestore 우선). */
export function mergeExamQuestionRows(rows, legacyQuestions = []) {
  const list = Array.isArray(rows) ? rows : [];
  const byId = new Map();
  for (const q of list) if (q?.id) byId.set(q.id, q);
  for (const q of legacyQuestions || []) if (q?.id && !byId.has(q.id)) byId.set(q.id, q);
  return [...byId.values()];
}

/** 시험 목록 정렬: sort_order 오름차순(같으면 회차 번호 → 제목). */
export function sortExamRows(rows) {
  return [...(rows || [])].sort((a, b) => {
    const sa = Number(a?.sort_order) || 0;
    const sb = Number(b?.sort_order) || 0;
    if (sa !== sb) return sa - sb;
    const ra = Number(String(a?.round_label || '').replace(/[^0-9]/g, ''));
    const rb = Number(String(b?.round_label || '').replace(/[^0-9]/g, ''));
    if (ra !== rb) return ra - rb;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

/* ━━━━━━━━━━━ 무료 체험 세트(5문항) ━━━━━━━━━━━ */

export async function loadLegacyTrialSet() {
  try {
    await ensureBankKey('exam_trial_set');
    const data = getMigratedBank('exam_trial_set');
    if (!data || typeof data !== 'object') return null;
    return Array.isArray(data.questions) && data.questions.length ? data : null;
  } catch {
    return null;
  }
}

/** 해당 시험에 공개(active)된 체험 세트가 있으면 돌려준다. */
export async function getLegacyTrialSetForExam(examId) {
  const set = await loadLegacyTrialSet();
  if (!set || set.active !== true) return null;
  if (String(set.exam_id) !== String(examId)) return null;
  return set;
}

/* ━━━━━━━━━━━ 초성 스무고개 단어 DB ━━━━━━━━━━━ */

export async function loadInitialConsonantBank() {
  try {
    await ensureBankKey('initial_consonant');
    const data = getMigratedBank('initial_consonant');
    if (!data || typeof data !== 'object' || !Array.isArray(data.words)) return null;
    return data;
  } catch {
    return null;
  }
}
