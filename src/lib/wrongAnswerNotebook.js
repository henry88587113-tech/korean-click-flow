/**
 * wrongAnswerNotebook.js — 오답노트 저장소/계산 로직(화면과 분리).
 *
 * 게임이 끝날 때 틀린 문항을 기기(localStorage)에 누적하고,
 * 결과 화면·누적 오답노트 화면이 같은 규칙으로 읽는다.
 * 개인정보를 서버로 보내지 않는다.
 */

import { clearReviewStore, removeReviewCard, syncReviewCards } from "./fsrsReview.js";

export const WRONG_NOTEBOOK_KEY = "kcf.wrong_notebook.v1";
const MAX_ITEMS = 300;

/** 오답노트에 표시할 게임 이름(내부 game key → 한국어 표시명). */
export const GAME_DISPLAY_LABELS = {
  typing: "타이핑 게임",
  verb_typing: "동사 타이핑",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 배열",
  sentence_transform: "문장 바꾸기",
  tikitaka: "티키타카",
  listening: "듣고 고르기",
  listening_dictation: "받아쓰기",
  image_word_typing: "이미지 단어",
  wrong_sentence: "틀린 문장 찾기",
  word_match: "단어 매칭",
  word_puzzle: "낱말 퍼즐",
  word_rush: "워드 러시",
  topik_exam: "TOPIK 실전",
  topik_mock: "TOPIK 모의고사",
  sentence_chain_ai: "문장 연결 AI",
  initial_consonant_ai: "초성 AI",
  // 🔑 방탈출 — 혼자 공부·대결방에서 틀린 모든 문제가 오답노트로 자동 저장된다(2026-12-18 #40086)
  escape: "방탈출",
  escape_room: "방탈출",
};

export function gameLabelFor(code) {
  const key = String(code || "").trim();
  return GAME_DISPLAY_LABELS[key] || key || "게임";
}

export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "");
}

function safeParse(raw) {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** 틀린 문항 한 줄 해설 — 게임이 준 해설이 없으면 뜻/정답으로 최소한의 안내를 만든다. */
export function buildOneLineExplanation(record) {
  const explicit = String(record?.explanation || "").trim();
  if (explicit) return explicit;
  const meaning = String(record?.meaning || "").trim();
  const answer = String(record?.correctAnswer || "").trim();
  const hint = String(record?.hint || record?.errorDetail || "").trim();
  if (hint) return hint;
  if (answer && meaning) return `정답은 ‘${answer}’이고, 뜻은 ‘${meaning}’이에요.`;
  if (answer) return `정답은 ‘${answer}’예요. 소리 내어 한 번 더 읽어 보세요.`;
  return "이 문제의 정답을 다시 확인해 보세요.";
}

/** 오답 record 목록(정답 판정이 false 인 것만). */
export function listWrongRecords(records) {
  return (Array.isArray(records) ? records : []).filter((r) => r && !r.isCorrect);
}

/** 오답 문항의 고유 id — 오답노트 저장과 복습 카드(FSRS)가 같은 id 를 쓴다. */
export function notebookItemId(record, gameType = "") {
  const type = gameType || record?.gameType || "";
  return `${type || "game"}:${normalizeText(record?.prompt)}:${normalizeText(record?.correctAnswer)}`;
}

function toNotebookItem(record, context = {}) {
  const gameType = context.gameType || record.gameType || "";
  return {
    id: notebookItemId(record, gameType),
    gameType,
    gameName: context.gameName || gameLabelFor(gameType),
    prompt: record.prompt || "",
    userAnswer: record.userAnswer || "",
    correctAnswer: record.correctAnswer || "",
    explanation: buildOneLineExplanation(record),
    languageType: record.languageType || "korean",
    meaning: record.meaning || "",
    pronunciation: record.pronunciation || record.pronunciationSymbol || "",
    options: Array.isArray(record.options) ? record.options : [],
    savedAt: new Date().toISOString(),
  };
}

export function loadWrongNotebook() {
  try {
    const rows = safeParse(localStorage.getItem(WRONG_NOTEBOOK_KEY));
    return rows.filter((r) => r && r.prompt);
  } catch {
    return [];
  }
}

/** 결과 저장 시점에 한 번 호출 — 틀린 문항을 기기에 누적한다(같은 문제는 최신 것만). */
export function recordWrongAnswers(records, context = {}) {
  const wrongs = listWrongRecords(records);
  if (!wrongs.length) return loadWrongNotebook();
  const items = wrongs.map((r) => toNotebookItem(r, context));
  let existing = [];
  try {
    existing = safeParse(localStorage.getItem(WRONG_NOTEBOOK_KEY));
  } catch {
    existing = [];
  }
  const incoming = new Set(items.map((i) => i.id));
  const merged = [...items, ...existing.filter((row) => row?.id && !incoming.has(row.id))].slice(0, MAX_ITEMS);
  try {
    localStorage.setItem(WRONG_NOTEBOOK_KEY, JSON.stringify(merged));
  } catch {
    /* 저장 실패(용량/프라이빗 모드) — 조용히 무시 */
  }
  // 마이페이지 오답노트 카드가 같은 탭에서 바로 숫자를 다시 읽도록 알린다.
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("kcf-wrong-notebook-changed"));
  } catch {
    /* 알림 실패는 무시 */
  }
  // 망각곡선 복습 카드 준비 — 새 오답은 오늘부터 복습 대상이 된다.
  try {
    syncReviewCards(merged);
  } catch {
    /* 복습 카드 계산이 실패해도 오답노트는 그대로 쓴다 */
  }
  return merged;
}

export function removeWrongNotebookItem(id) {
  const next = loadWrongNotebook().filter((row) => row.id !== id);
  try {
    localStorage.setItem(WRONG_NOTEBOOK_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  try {
    removeReviewCard(id);
  } catch {
    /* ignore */
  }
  return next;
}

export function clearWrongNotebook() {
  try {
    localStorage.removeItem(WRONG_NOTEBOOK_KEY);
  } catch {
    /* ignore */
  }
  try {
    clearReviewStore();
  } catch {
    /* ignore */
  }
  return [];
}

/** WrongAnswerPractice 가 그대로 다시 풀 수 있는 record 형태로 되돌린다. */
export function toPracticeRecords(items) {
  return (Array.isArray(items) ? items : []).map((item, index) => ({
    id: item.id || notebookItemId(item),
    questionIndex: index,
    prompt: item.prompt,
    userAnswer: item.userAnswer,
    correctAnswer: item.correctAnswer,
    isCorrect: false,
    explanation: item.explanation,
    gameType: item.gameType,
    languageType: item.languageType,
    meaning: item.meaning,
    pronunciation: item.pronunciation,
    options: item.options,
    points: 0,
    maxPoints: 0,
    timeSpentSeconds: 0,
    answerStatus: "answered",
  }));
}

/**
 * 결과 화면에서 한 번만 누적 저장하는 훅/컴포넌트용 헬퍼.
 * (게임 러너는 로그인 사용자만 결과를 저장하므로, 비회원도 오답노트가 쌓이도록
 *  결과 화면이 렌더될 때 같은 기록을 기기에 남긴다.)
 */
export function recordWrongAnswersOnce(records, gameType, marker) {
  try {
    const key = `kcf.wrong_notebook.seen.${marker || gameType || 'game'}`;
    const signature = `${(records || []).length}:${(records || []).filter((r) => r && !r.isCorrect).length}:${normalizeText((records || []).map((r) => r?.prompt).join('|')).slice(0, 40)}`;
    if (sessionStorage.getItem(key) === signature) return;
    sessionStorage.setItem(key, signature);
  } catch {
    /* sessionStorage 없음 — 그냥 기록 진행 */
  }
  recordWrongAnswers(records, { gameType });
}
