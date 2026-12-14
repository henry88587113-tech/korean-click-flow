/**
 * escapeQuiz.js — 한국어 미로 방탈출의 잠긴 문 문제 출제
 *
 * · 문제 은행(src/data/koreanEscapeQuestions.js + koreanEscapeQuestionsExtra.js, 466문항)에서 코스 난이도에 맞는 문제만 골라 쓴다.
 * · Fisher-Yates 셔플(시드 고정)로 한 판의 순서를 섞고, 한 판에서 같은 문제는 두 번 나오지 않는다.
 * · 최근에 푼 문제(브라우저에 마지막 60개 기억)는 뒤로 밀어서, 다시 도전해도 같은 문제가 반복되지 않게 한다.
 * · 문제·정답·해설은 전부 브라우저에서만 계산한다 → 추가 서버 비용 0원.
 */
import { KOREAN_ESCAPE_QUESTIONS } from '../data/koreanEscapeQuestions.js';
import { koreanMissionPool } from '../data/koreanEscapeMissions.js';
import { escapeCourse, mulberry32 } from './escapeMaze.js';
import {
  MISSION_BOSS, MISSION_CHOICE, MISSION_ORDER, MISSION_TYPING,
  bossMissionSize, bossMissionTypes, missionPlan, shuffleTokens,
} from './escapeMissions.js';

const RECENT_KEY = 'malmun_escape_recent_v1';
const RECENT_LIMIT = 60;

/** Fisher-Yates — 시드가 있으면 같은 순서가 나온다 */
export function shuffle(list, rand = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function readRecent() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
  } catch (e) {
    return [];
  }
}

function writeRecent(ids) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(ids.slice(-RECENT_LIMIT)));
  } catch (e) {
    /* 저장 실패해도 게임은 계속된다 */
  }
}

/** 방금 푼 문제 id 목록 (최근 60개) */
export function getRecentQuestionIds() {
  return readRecent();
}

/**
 * 한 판에 쓸 문제 덱을 만든다.
 * @param {string} courseId 입문 | 초급 | 중급 | TOPIK
 * @param {number} seed 방 시드 (같은 방 참가자는 같은 덱을 받는다)
 */
export function buildEscapeDeck(courseId, seed) {
  const meta = escapeCourse(courseId);
  const allowed = new Set(meta.levels);
  const pool = KOREAN_ESCAPE_QUESTIONS.filter((q) => allowed.has(q.level));
  const rand = mulberry32(Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) + 7919 : Date.now());
  const shuffled = shuffle(pool, rand);
  // 최근에 푼 문제는 뒤로 -> 새 문제가 먼저 나온다
  const recent = new Set(readRecent());
  const fresh = shuffled.filter((q) => !recent.has(q.id));
  const old = shuffled.filter((q) => recent.has(q.id));
  return [...fresh, ...old].map((q) => ({ ...q }));
}

/**
 * 문제 하나를 뽑는다.
 * @param {object[]} deck buildEscapeDeck 결과
 * @param {Set<string>} usedIds 이번 판에서 이미 낸 문제 id
 */
export function drawEscapeQuestion(deck, usedIds) {
  if (!Array.isArray(deck) || !deck.length) return null;
  const fresh = deck.filter((q) => !usedIds.has(q.id));
  const pickFrom = fresh.length ? fresh : deck;
  const quiz = pickFrom[Math.floor(Math.random() * pickFrom.length)];
  if (!quiz) return null;
  usedIds.add(quiz.id);
  const recent = readRecent().filter((id) => id !== quiz.id);
  recent.push(quiz.id);
  writeRecent(recent);
  return { ...quiz, options: shuffle(quiz.options) };
}

export function isEscapeQuizCorrect(quiz, choice) {
  return !!quiz && String(choice) === String(quiz.answer);
}

/** 안내 문구용 — 문제 은행 전체 수 */
export const ESCAPE_QUESTION_TOTAL = KOREAN_ESCAPE_QUESTIONS.length;

/* ─────────────────── 미니게임(타이핑·문장 나열·보스 미션) ─────────────────── */

/** 코스의 문 개수에 맞춘 미션 배치 — 마지막 문은 언제나 보스 */
export function escapeMissionPlan(courseId) {
  const meta = escapeCourse(courseId);
  return missionPlan(meta.doors);
}

/** 문 번호(d1·d2…)로 그 문의 미션 종류를 찾는다 */
export function missionKindForDoor(courseId, doorId) {
  const plan = escapeMissionPlan(courseId);
  const no = Number(String(doorId || '').replace(/\D/g, '')) || 1;
  return plan[no - 1] || MISSION_CHOICE;
}

/** 보스 미션 개수(3~5) */
export function bossSizeForCourse(courseId) {
  return bossMissionSize(escapeCourse(courseId).doors);
}

/**
 * 타이핑·문장 나열 문제 하나를 뽑는다 (이번 판에서 안 낸 문제 먼저).
 * @param {string} courseId 입문 | 초급 | 중급 | TOPIK
 * @param {string} type typing | order
 * @param {Set<string>} usedIds 이번 판에서 이미 낸 문제 id
 */
export function drawMissionQuestion(courseId, type, usedIds) {
  const meta = escapeCourse(courseId);
  const pool = koreanMissionPool(meta.levels, type);
  const used = usedIds || new Set();
  const fresh = pool.filter((q) => !used.has(q.id));
  const pickFrom = fresh.length ? fresh : pool;
  const quiz = pickFrom[Math.floor(Math.random() * pickFrom.length)];
  if (!quiz) return null;
  used.add(quiz.id);
  const base = { ...quiz, type };
  if (type === MISSION_ORDER) base.tokens = shuffleTokens(quiz.tokens);
  return base;
}

/** 보스 미션에 쓸 문제 묶음 — 타이핑·나열·객관식이 섞인 3~5문제 */
export function drawBossMission(courseId, deck, usedIds) {
  const size = bossSizeForCourse(courseId);
  const kinds = bossMissionTypes(size);
  const items = [];
  for (const kind of kinds) {
    const q = kind === MISSION_TYPING || kind === MISSION_ORDER
      ? drawMissionQuestion(courseId, kind, usedIds)
      : drawEscapeQuestion(deck, usedIds);
    if (!q) continue;
    items.push(kind === MISSION_TYPING || kind === MISSION_ORDER ? q : { ...q, type: MISSION_CHOICE });
  }
  return items;
}

export { MISSION_BOSS, MISSION_CHOICE, MISSION_ORDER, MISSION_TYPING };
