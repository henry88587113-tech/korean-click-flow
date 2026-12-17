/**
 * battleQuestions.js — 실시간 대결방 문제 만들기 (말문클릭 한국어 문제은행 → 4지선다)
 *
 * 2026-12-18 성헌님 요청([#37941]) — "이거는 영고.말문클릭.플레이온 탑재해줘".
 * 영고 이식판(speak-young-go)의 대결방 문제 빌더를 말문클릭 한국어 문제은행에 맞춰 옮겼다.
 *
 *  · 난이도 4종
 *      초급  — 방탈출 문제은행(KOREAN_ESCAPE_QUESTIONS)의 초급 190문항
 *      중급  — 같은 은행의 중급 165문항
 *      고급  — 같은 은행의 고급 111문항
 *      TOPIK — TOPIK I·II 실전 은행(TOPIK_QUESTIONS)의 4지선다 59문항 (어휘·빈칸·중심 생각·내용 일치)
 *  · 방탈출·TOPIK 은행은 이미 qa-gate 를 통과한 문항이라, 문제 문장의 말투(해요체/시험체)와
 *    보기·해설이 문항 안에서 일관된다. 한 판은 한 난이도에서만 뽑으므로 말투가 섞이지 않는다.
 *  · 보기는 항상 4개·정답 1개. 앞뒤 공백을 다듬고 대소문자만 다른 중복 보기는 하나로 합친 뒤,
 *    4개가 남지 않거나 정답이 보기 안에 없거나 정답이 두 번 들어간 문항은 출제에서 뺀다.
 *  · 문제·정답은 방 문서 1건에 그대로 담긴다 — 학생 기기는 문제은행을 따로 읽지 않는다.
 */
import { KOREAN_ESCAPE_QUESTIONS } from '../data/koreanEscapeQuestions.js';
import { TOPIK_QUESTIONS } from '../data/koreanTopikQuestions.js';

export const BATTLE_DIFFICULTIES = [
  { id: 'beginner', label: '초급', emoji: '🌱', desc: '기초 어휘·문법·조사', accent: '#22C55E' },
  { id: 'intermediate', label: '중급', emoji: '📘', desc: '중급 어휘·문법·생활', accent: '#3B82F6' },
  { id: 'advanced', label: '고급', emoji: '🎓', desc: '고급 어휘·맞춤법·표현', accent: '#8B5CF6' },
  { id: 'topik', label: 'TOPIK', emoji: '📝', desc: 'TOPIK I·II 실전 유형', accent: '#F59E0B' },
];

export const BATTLE_QUESTION_COUNTS = [5, 10, 15, 20];

export function battleDifficulty(id) {
  return BATTLE_DIFFICULTIES.find((d) => d.id === id) || BATTLE_DIFFICULTIES[0];
}

/** Fisher–Yates — 원본 배열은 건드리지 않는다 */
export function shuffleArray(list) {
  const arr = [...(list || [])];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 보기 정리 — 공백 제거 · 대소문자 중복 제거 · 정답은 정확히 1개 */
export function cleanBattleOptions(options, answer) {
  const ans = String(answer ?? '').trim();
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(options) ? options : []) {
    const text = String(raw ?? '').trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  if (!ans) return { options: [], answer: '' };
  if (out.filter((o) => o === ans).length !== 1) return { options: [], answer: '' };
  if (out.length !== 4) return { options: [], answer: '' };
  return { options: out, answer: ans };
}

function toBattleQuestion(raw, idx) {
  const prompt = String(raw?.q ?? raw?.question ?? '').trim();
  if (!prompt) return null;
  const { options, answer } = cleanBattleOptions(raw?.options, raw?.answer);
  if (options.length !== 4) return null;
  return {
    id: `bq${idx + 1}`,
    q: prompt,
    passage: String(raw?.passage ?? '').trim(),
    options: shuffleArray(options),
    answer,
    why: String(raw?.why ?? '').trim(),
  };
}

/** TOPIK 은행은 급수(topik1·topik2) → 유형(vocab·blank·order·main·match) 순으로 들어 있다 */
function topikCandidates() {
  const rows = [];
  for (const byType of Object.values(TOPIK_QUESTIONS || {})) {
    for (const list of Object.values(byType || {})) {
      for (const q of list || []) {
        if (!Array.isArray(q?.options) || q.options.length !== 4) continue; // 순서 배열(order)은 4지선다가 아니다
        rows.push({
          id: q.id,
          q: q.question,
          passage: q.passage || '',
          options: q.options,
          answer: q.answer,
          why: q.why || '',
        });
      }
    }
  }
  return rows;
}

/** 난이도별 출제 후보(정리된 원본) — 빌더·검증 스크립트가 함께 본다 */
export function collectBattleCandidates(difficultyId = 'beginner') {
  const diff = battleDifficulty(difficultyId);
  if (diff.id === 'topik') return topikCandidates();
  return KOREAN_ESCAPE_QUESTIONS.filter((q) => q.level === diff.label);
}

/**
 * 방에 담을 문제 목록을 만든다.
 * @param {object} opts
 * @param {string} opts.difficultyId  beginner | intermediate | advanced | topik
 * @param {number} opts.count         문제 수 (5·10·15·20)
 * @returns {Promise<Array>} [{ id, q, passage, options[4], answer, why }]
 */
export async function buildBattleQuestions({ difficultyId = 'beginner', count = 10 } = {}) {
  const want = Math.max(3, Math.min(30, Number(count) || 10));
  const seen = new Set();
  const built = [];

  for (const raw of shuffleArray(collectBattleCandidates(difficultyId))) {
    if (built.length >= want) break;
    const key = String(raw?.q ?? raw?.question ?? '').trim();
    if (!key || seen.has(key)) continue;
    const q = toBattleQuestion(raw, built.length);
    if (!q) continue;
    seen.add(key);
    built.push(q);
  }

  return built;
}

/** 방 제목 — 난이도와 문제 수를 한 줄로 */
export function battleUnitTitle(difficultyId, count) {
  const diff = battleDifficulty(difficultyId);
  return `${diff.label} ${diff.desc} · ${count}문제`;
}
