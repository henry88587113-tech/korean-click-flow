import { base44 } from "@/api/base44Client";
import {
  listLegacyExams,
  getLegacyExamById,
  mergeExamRows,
  sortExamRows,
} from "@/api/legacyContent";

// 말문클릭 한국어 시험 — 클라이언트 데이터 서비스.
// 학습자는 공개된 시험 목록/본인 응시 요약만 읽고, 등록·수정·정답 반영은
// 관리자 전용 서버 함수(manageExam)를 통해서만 수행한다.
//
// 2026-12-23: 구버전(Base44) 모의고사 23탄(1탄~23탄, 460문항)을 정적 콘텐츠로 이식해
// Firestore 시험 목록에 병합한다(기존 Firestore 문서는 그대로 보존).

// 레벨테스트 세트(is_level_test=true)는 일반 시험보기 목록에서 제외한다(전용 화면에서 노출).
function withoutLevelTests(list) {
  return (list || []).filter((exam) => exam?.is_level_test !== true);
}

export async function listPublishedExams() {
  const [page, legacy] = await Promise.all([
    base44.entities.Exam.filter({ status: "published" }, { sort: "sort_order", limit: 100 }),
    listLegacyExams(),
  ]);
  const legacyPublished = (legacy || []).filter((e) => e.status === "published");
  return sortExamRows(withoutLevelTests(mergeExamRows(page.items, legacyPublished)));
}

// 시험보기 목록: 일반 학습자는 공개 시험만, 관리자는 비공개(작성중·마감·비활성) 시험까지 함께 본다.
export async function listExamsForLibrary(isAdmin = false) {
  if (!isAdmin) return listPublishedExams();
  const [page, legacy] = await Promise.all([
    base44.entities.Exam.list({ sort: "sort_order", limit: 100 }),
    listLegacyExams(),
  ]);
  const rows = Array.isArray(page) ? page : page.items;
  return sortExamRows(withoutLevelTests(mergeExamRows(rows, legacy)));
}

// 레벨테스트 세트 목록(공통 진단 1 + 왕초보·초보·중급·고급 A/B).
// 학습자에게는 공개(published)된 세트만 RLS로 내려온다.
export async function listLevelTestExams() {
  const page = await base44.entities.Exam.filter(
    { is_level_test: true },
    { sort: "sort_order", limit: 50 }
  );
  return page.items || [];
}

// 본인 레벨테스트 응시 결과(채점 완료, 관리자 테스트 응시 제외)
export async function listMyLevelTestAttempts(userId) {
  if (!userId) return [];
  const page = await base44.entities.ExamAttempt.filter(
    { owner_user_id: userId, is_level_test: true, status: "graded" },
    { sort: "-created_date", limit: 60 }
  );
  return (page.items || []).filter((a) => a.is_test_attempt !== true);
}

// 자동 레벨 판정 — 판정은 서버(getLevelTestRecommendation)에서만 계산한다.
export async function getLevelTestRecommendation() {
  const res = await base44.functions.invoke("getLevelTestRecommendation", {});
  return res.data;
}

export async function getExamById(examId) {
  // 이식 모의고사(정적 콘텐츠)는 id 규칙으로 바로 찾고, 아니면 Firestore → 이식분 순서로 확인한다.
  if (String(examId || "").startsWith("kcf-mock-")) {
    const legacy = await getLegacyExamById(examId);
    if (legacy) return legacy;
  }
  try {
    return await base44.entities.Exam.get(examId);
  } catch (e) {
    const legacy = await getLegacyExamById(examId);
    if (legacy) return legacy;
    throw e;
  }
}

// ── 시험 표지(카드 썸네일) ────────────────────────────────
// 표지는 시험 레코드에 새로 저장하지 않는다. 이미 등록된 웹진(Heyzine) 대표 이미지나
// 문제지 PDF 첫 페이지를 '서버에서 권한 확인 후' 그대로 재사용한다(표지 해석 전용 함수).
const coverCache = new Map(); // examId → { kind, url, at }
const COVER_TTL_MS = 30 * 60 * 1000;

export async function getExamCovers(examIds = []) {
  const ids = (examIds || []).filter((id) => typeof id === "string" && id);
  if (!ids.length) return new Map();

  const now = Date.now();
  const stale = ids.filter((id) => {
    const hit = coverCache.get(id);
    return !hit || now - hit.at > COVER_TTL_MS;
  });

  if (stale.length) {
    const res = await base44.functions.invoke("getExamCovers", { exam_ids: stale });
    const covers = res.data?.covers || {};
    Object.entries(covers).forEach(([id, cover]) => {
      const url = cover?.url || "";
      // 이식 모의고사는 표지(웹진 og:image)를 정적 데이터에 보관한다 — 함수 응답에 비면 여기서 채운다.
      if (url) coverCache.set(id, { kind: cover?.kind || "none", url, at: now });
    });
    const missing = stale.filter((id) => !coverCache.get(id)?.url);
    await Promise.all(
      missing.map(async (id) => {
        const legacy = await getLegacyExamById(id);
        const url = legacy?.cover_image_url || "";
        coverCache.set(id, { kind: url ? "image" : "none", url, at: now });
      })
    );
  }

  const map = new Map();
  ids.forEach((id) => {
    const hit = coverCache.get(id);
    if (hit) map.set(id, { kind: hit.kind, url: hit.url });
  });
  return map;
}

export async function listMyExamAttempts(userId) {
  if (!userId) return [];
  const page = await base44.entities.ExamAttempt.filter(
    { owner_user_id: userId },
    { sort: "-created_date", limit: 200 }
  );
  return page.items || [];
}

export async function listAllExamsForAdmin() {
  const page = await base44.entities.Exam.list({ sort: "-created_date", limit: 300 });
  return Array.isArray(page) ? page : page.items || [];
}

export async function saveExam(payload) {
  try {
    const res = await base44.functions.invoke("manageExam", { action: "save", ...payload });
    return res.data;
  } catch (e) {
    // 서버 검증 실패(422)는 오류 목록을 그대로 돌려주어 관리자 화면에 한글 사유를 보여 준다.
    // (상태 코드 422만 노출되지 않도록 응답 본문을 우선 사용)
    const body = e?.response?.data ?? e?.data;
    if (body && Array.isArray(body.errors) && body.errors.length > 0) return body;
    if (body && typeof body.error === "string" && body.error) {
      return { ok: false, errors: [{ row: null, message: body.error }] };
    }
    throw e;
  }
}

export async function setExamStatus(examId, status) {
  const res = await base44.functions.invoke("manageExam", { action: "set_status", exam_id: examId, status });
  return res.data;
}

// ── 응시·채점 (서버 전용 쓰기) ─────────────────────────────
// 응시 시작/이어서 응시: 진행 중 기록이 있으면 서버가 그 기록과 저장된 답안을 돌려준다.
// testMode: 관리자 전용 테스트 응시(비공개 시험도 응시 가능, 운영 지표 제외)
export async function startExamAttempt(examId, testMode = false) {
  const res = await base44.functions.invoke("startExamAttempt", {
    exam_id: examId,
    test_mode: testMode === true,
  });
  return res.data;
}

export async function saveExamAttemptAnswer(attemptId, questionNumber, selectedChoice) {
  const res = await base44.functions.invoke("saveExamAttemptAnswer", {
    attempt_id: attemptId,
    question_number: questionNumber,
    selected_choice: selectedChoice,
  });
  return res.data;
}

export async function submitExamAttempt(attemptId) {
  const res = await base44.functions.invoke("submitExamAttempt", { attempt_id: attemptId });
  return res.data;
}

export async function getExamAttemptResult(attemptId) {
  const res = await base44.functions.invoke("getExamAttemptResult", { attempt_id: attemptId });
  return res.data;
}

export async function refreshExamPaperUrl(examId) {
  const res = await base44.functions.invoke("getExamPaperUrl", { exam_id: examId });
  return res.data;
}

// 본인이 진행 중인 응시 (이어서 응시 안내용, RLS로 본인 기록만 조회된다)
export async function getMyActiveAttempt(examId, userId) {
  if (!userId) return null;
  const page = await base44.entities.ExamAttempt.filter(
    { exam_id: examId, owner_user_id: userId, status: "in_progress" },
    { sort: "-created_date", limit: 1 }
  );
  return (page.items || [])[0] || null;
}

// ── 관리자 운영 지표 ──────────────────────────────────────
export async function getAdminExamStats() {
  const res = await base44.functions.invoke("manageExam", { action: "stats" });
  return res.data?.stats || {};
}

export async function getAdminExamAttempts(examId) {
  const res = await base44.functions.invoke("manageExam", { action: "attempts", exam_id: examId });
  return res.data;
}