/**
 * topikGameUtils.js — 📝 TOPIK I·II 실전 게임의 출제·채점 로직 (순수 함수)
 *
 * · 서버·AI 호출 없음: 모든 계산은 브라우저에서 끝난다(비용 0원, 결과가 항상 같다).
 * · 한 판 = 10문항 / 문항당 10점 / 100점 만점.
 * · 유형(어휘·문법·빈칸·순서 배열·중심 생각·내용 일치)이 골고루 나오도록 유형마다 2문항씩 뽑는다.
 */
import {
  TOPIK_LEVELS,
  TOPIK_QUESTIONS,
  TOPIK_TYPE_LABELS,
  TOPIK_TYPES,
} from "../data/koreanTopikQuestions.js";
import { spreadChoiceOptions } from "./choiceSpread.js";

export const TOPIK_QUESTIONS_PER_ROUND = 10;
export const TOPIK_POINTS_PER_QUESTION = 10;
export const TOPIK_MAX_SCORE = TOPIK_QUESTIONS_PER_ROUND * TOPIK_POINTS_PER_QUESTION;

export function shuffleArray(items, rand = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function getTopikLevel(levelId) {
  return TOPIK_LEVELS.find((l) => l.id === levelId) || TOPIK_LEVELS[0];
}

export function topikLevelIds() {
  return TOPIK_LEVELS.map((l) => l.id);
}

/** 문항 id → 문항 객체 (오답 복습에서 id로 다시 찾을 때 사용) */
const QUESTION_INDEX = (() => {
  const map = new Map();
  Object.values(TOPIK_QUESTIONS).forEach((byType) => {
    Object.values(byType).forEach((list) => {
      list.forEach((q) => map.set(q.id, q));
    });
  });
  return map;
})();

export function getTopikQuestionById(id) {
  return QUESTION_INDEX.get(id) || null;
}

export function getTopikPool(levelId) {
  const byType = TOPIK_QUESTIONS[levelId];
  if (!byType) return [];
  return TOPIK_TYPES.flatMap((type) => byType[type] || []);
}

/**
 * 한 판 구성 — 유형별로 2문항씩 고르고 순서를 섞는다.
 * 유형별 문항이 2개 미만이면 있는 만큼만 넣고, 모자란 수는 남은 문항에서 채운다.
 */
export function buildTopikRound(levelId, rand = Math.random) {
  const byType = TOPIK_QUESTIONS[levelId];
  if (!byType) return [];
  const perType = Math.floor(TOPIK_QUESTIONS_PER_ROUND / TOPIK_TYPES.length);
  const picked = [];
  const usedIds = new Set();

  TOPIK_TYPES.forEach((type) => {
    const pool = shuffleArray(byType[type] || [], rand);
    pool.slice(0, perType).forEach((q) => {
      if (!usedIds.has(q.id)) {
        usedIds.add(q.id);
        picked.push(q);
      }
    });
  });

  if (picked.length < TOPIK_QUESTIONS_PER_ROUND) {
    const rest = shuffleArray(
      getTopikPool(levelId).filter((q) => !usedIds.has(q.id)),
      rand
    );
    rest.slice(0, TOPIK_QUESTIONS_PER_ROUND - picked.length).forEach((q) => {
      usedIds.add(q.id);
      picked.push(q);
    });
  }

  const round = shuffleArray(picked, rand).slice(0, TOPIK_QUESTIONS_PER_ROUND);
  // 문제은행은 정답이 늘 ①에 있다 — 문항마다 보기를 Fisher–Yates 로 섞고 정답 위치를 ①~④에 고르게 퍼뜨린다.
  // 정답 판정은 문자열(q.answer) 비교라 그대로 동작하고, 같은 판(오답 복습 포함) 안에서는 순서가 유지된다.
  return spreadChoiceOptions(round, rand);
}

/**
 * 순서 배열 문항의 단어 칩 — 정답 순서 그대로 나오지 않도록 섞는다.
 * (2개짜리 문장은 섞어도 같을 수 있으므로 최대 8번 다시 섞고 넘어간다.)
 */
export function shuffleTokens(tokens, rand = Math.random) {
  const original = tokens.join(" ");
  let mixed = shuffleArray(tokens, rand);
  for (let i = 0; i < 8 && mixed.join(" ") === original; i += 1) {
    mixed = shuffleArray(tokens, rand);
  }
  return mixed;
}

function normalizeAnswer(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();
}

/** 채점 — 선택형은 문자열 일치, 순서 배열은 단어 순서 일치. */
export function judgeTopikAnswer(question, userAnswer) {
  if (!question) return { isCorrect: false, userAnswerText: "" };
  if (question.type === "order") {
    const userTokens = Array.isArray(userAnswer) ? userAnswer : String(userAnswer || "").split(" ");
    const userText = normalizeAnswer(userTokens.join(" "));
    return {
      isCorrect: userText === normalizeAnswer(question.answer),
      userAnswerText: userText,
    };
  }
  const userText = normalizeAnswer(userAnswer);
  return {
    isCorrect: userText === normalizeAnswer(question.answer),
    userAnswerText: userText,
  };
}

export function computeTopikScore(correctCount) {
  return Math.max(0, Math.min(TOPIK_MAX_SCORE, Number(correctCount || 0) * TOPIK_POINTS_PER_QUESTION));
}

/** 유형별 정확도 — 결과 화면·오답 분석에 쓴다. */
export function computeTopikTypeAccuracies(records = []) {
  const acc = {};
  TOPIK_TYPES.forEach((type) => {
    acc[type] = { correct: 0, total: 0, accuracy: 0 };
  });
  records.forEach((r) => {
    const type = r?.type || "vocab";
    if (!acc[type]) acc[type] = { correct: 0, total: 0, accuracy: 0 };
    acc[type].total += 1;
    if (r.isCorrect) acc[type].correct += 1;
  });
  Object.values(acc).forEach((v) => {
    v.accuracy = v.total > 0 ? Math.round((v.correct / v.total) * 100) : 0;
  });
  return acc;
}

export function topikTypeLabel(type) {
  return TOPIK_TYPE_LABELS[type] || type;
}

/** 오답 복습용 — 틀린 문항을 원래 문항 객체로 되살린다(은행에서 id로 조회). */
export function buildTopikReviewRound(records = []) {
  const wrongIds = records.filter((r) => !r.isCorrect && r.questionId).map((r) => r.questionId);
  return spreadChoiceOptions(wrongIds.map((id) => getTopikQuestionById(id)).filter(Boolean), Math.random);
}

export function formatTopikClock(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${String(rest).padStart(2, "0")}`;
}
