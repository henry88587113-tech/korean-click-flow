/**
 * wordDefense.js — 👾 몬스터 단어 막기 (Word Defense) 순수 게임 규칙 (말문클릭)
 *
 * 2026-12-28 정식 탑재 — 브라우저·React·캔버스에 의존하지 않는 순수 함수만 모아 둔다.
 *  → 화면(WordDefensePage.jsx)과 qa-gate/word-defense-tests.mjs(노드 회귀 테스트)가 같은 규칙을 쓴다.
 *
 *  · 문제 순서: 시제(과거·현재·미래) 45 + 뜻 3지선다 66 = 111문항을 섞어서 무한 반복(다 쓰면 다시 섞음)
 *  · 뜻 문항은 만들 때마다 보기 3개를 섞는다 → 정답 위치가 늘 같지 않다
 *  · 점수 = 10 + min(콤보, 9) × 2 · 하트 3 · 5마리 잡을 때마다 웨이브 업
 *  · 읽어주기 언어: 시제 문장 = 한국어(ko-KR) · 영어 낱말 = 영어(en-US) — 모두 무료 speechSynthesis
 *  · 유료 API·네트워크 호출 0건
 */

// Node(qa-gate) 에서도 그대로 import 할 수 있게 상대 경로(.js)만 쓴다
import { WD_TENSE_KEYS, WD_TENSE_BANK, WD_MEANING_BANK } from "../data/wordDefenseQuestions.js";

export { WD_TENSE_KEYS, WD_TENSE_BANK, WD_MEANING_BANK };

export const WD_MAX_HEARTS = 3;
export const WD_WAVE_KILLS = 5;
export const WD_BEST_KEY = "kcf.wordDefense.best.v1";
export const WD_SOUND_KEY = "kcf.wordDefense.sound.v1";
export const WD_CANVAS_W = 400;
export const WD_CANVAS_H = 520;

/** Fisher–Yates 섞기 — 원본 배열을 건드리지 않는다 */
export function shuffle(list, rng = Math.random) {
  const arr = Array.isArray(list) ? list.slice() : [];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/** 테스트용 결정적 난수 (같은 seed → 같은 순서) */
export function seededRng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * 문제 하나를 무작위 순서의 3지선다로 만든다.
 *  - 시제: 과거(0)·현재(1)·미래(2) 대포 위치가 곧 정답 ans
 *  - 뜻  : [정답 + 오답 2개] 를 섞어 choices 로 두고 ans = 정답의 위치
 */
export function buildWordDefenseQueue({ tenseBank = WD_TENSE_BANK, meaningBank = WD_MEANING_BANK, rng = Math.random } = {}) {
  const items = [];
  WD_TENSE_KEYS.forEach((key, idx) => {
    (tenseBank[key] || []).forEach((prompt) => {
      items.push({ kind: "tense", prompt, ans: idx });
    });
  });
  (meaningBank || []).forEach((m) => {
    const choices = shuffle([m.answer, ...(m.wrong || [])], rng);
    items.push({ kind: "meaning", prompt: m.prompt, choices, ans: choices.indexOf(m.answer) });
  });
  return shuffle(items, rng);
}

/** 정답 1개의 점수 — 기본 10점, 콤보 9까지 2점씩 더 */
export function scoreForCombo(combo) {
  const c = Math.max(0, Math.floor(Number(combo) || 0));
  return 10 + Math.min(c, 9) * 2;
}

/** 웨이브가 오를수록 몬스터가 빨라진다 */
export function speedForWave(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return 24 + (w - 1) * 5;
}

/** 웨이브가 오를수록 몬스터가 자주 나온다 (최소 1.6초) */
export function spawnIntervalForWave(wave) {
  const w = Math.max(1, Math.floor(Number(wave) || 1));
  return Math.max(1.6, 3.0 - (w - 1) * 0.22);
}

/** 화면에 동시에 있을 수 있는 몬스터 수 */
export function maxAliveForWave(wave) {
  return Math.max(1, Math.floor(Number(wave) || 1)) >= 4 ? 4 : 3;
}

/** 읽어주기 언어 — 말문클릭은 시제 문장이 한국어, 영어 낱말은 영어로 읽는다 */
export function speakLocaleFor(kind) {
  return kind === "meaning" ? "en-US" : "ko-KR";
}

/** 오답일 때 보여 줄 정답 이름 — 시제는 대포 이름, 뜻은 정답 단어 */
export function answerLabelFor(item, tenseLabels) {
  if (!item) return "";
  if (item.kind === "tense") return (tenseLabels && tenseLabels[item.ans]) || "";
  return item.choices ? item.choices[item.ans] : "";
}

/** 뜻 보기 버튼 글씨 크기 — 글자가 길수록 조금 작게 */
export function cannonFontSizeFor(label) {
  const len = String(label || "").length;
  if (len <= 4) return "21px";
  if (len <= 6) return "17px";
  if (len <= 8) return "14px";
  return "12px";
}

/** 최고 점수 읽기/저장 (localStorage 없거나 막혀도 안전) */
export function loadBestScore() {
  try {
    const raw = localStorage.getItem(WD_BEST_KEY);
    const n = parseInt(raw || "0", 10);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (e) {
    return 0;
  }
}

export function saveBestScore(score) {
  try {
    const n = Math.max(0, Math.floor(Number(score) || 0));
    localStorage.setItem(WD_BEST_KEY, String(n));
  } catch (e) {
    /* 저장 실패는 게임 진행에 영향 없음 */
  }
}

/** 소리 설정 읽기/저장 */
export function loadSoundOn() {
  try {
    return localStorage.getItem(WD_SOUND_KEY) !== "0";
  } catch (e) {
    return true;
  }
}

export function saveSoundOn(on) {
  try {
    localStorage.setItem(WD_SOUND_KEY, on ? "1" : "0");
  } catch (e) {
    /* 무시 */
  }
}
