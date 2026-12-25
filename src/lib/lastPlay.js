// 2026-12-26 🃏 고스톱식 "탭 = 즉시 시작" — 마지막으로 친 게임·난이도를 기억한다.
//   · 첫 화면의 [▶ 바로 한 판] 은 이 기억으로 바로 게임 화면을 연다.
//   · 게임 화면(/games/<slug>/<level>)에 들어가면 자동으로 이 기억을 갱신한다(LastPlayTracker).
//   · 저장소(localStorage)가 막혀 있어도 항상 기본값(타이핑 · 초급)으로 안전하게 돌아간다.
//   · 순수 JS — Node 회귀 테스트(qa-gate/gostop-1226-tests.mjs)에서 그대로 import 한다.

export const LAST_PLAY_KEY = "kcf.lastPlay.v1";

// 카탈로그 game id ↔ URL slug · 그 게임이 실제로 가진 난이도(라우트 기준)
export const LAST_PLAY_GAMES = Object.freeze({
  typing: { slug: "typing", levels: ["beginner", "intermediate", "advanced"] },
  sentence_order: { slug: "sentence-order", levels: ["beginner", "intermediate", "advanced"] },
  fill_blank: { slug: "fill-blank", levels: ["beginner", "intermediate", "advanced"] },
  tikitaka: { slug: "tikitaka", levels: ["beginner", "intermediate", "advanced"] },
  listening: { slug: "listening", levels: ["beginner", "intermediate", "advanced"] },
  listening_dictation: { slug: "listening-dictation", levels: ["beginner", "intermediate", "advanced"] },
  image_word_typing: { slug: "image-word-typing", levels: ["beginner", "intermediate", "advanced", "intermediate_advanced"] },
  word_match: { slug: "word-match", levels: ["beginner", "intermediate_advanced"] },
  word_puzzle: { slug: "word-puzzle", levels: ["beginner", "intermediate", "advanced", "intermediate_advanced"] },
  sentence_transform: { slug: "sentence-transform", levels: ["beginner", "intermediate_advanced"] },
  verb_typing: { slug: "verb-typing", levels: ["beginner", "intermediate", "advanced"] },
});

export const DEFAULT_LAST_PLAY = Object.freeze({ gameId: "typing", level: "beginner" });

const SLUG_TO_ID = Object.keys(LAST_PLAY_GAMES).reduce((acc, id) => {
  acc[LAST_PLAY_GAMES[id].slug] = id;
  return acc;
}, {});

export const LEVEL_I18N_KEY = Object.freeze({
  beginner: "game.beginner",
  intermediate: "game.intermediate",
  advanced: "game.advanced",
  intermediate_advanced: "p20.gostop.levelMix",
});

function safeStorage() {
  try {
    return typeof globalThis !== "undefined" ? globalThis.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function normalizeLastPlay(value) {
  const src = value && typeof value === "object" ? value : {};
  const gameId = LAST_PLAY_GAMES[src.gameId] ? src.gameId : DEFAULT_LAST_PLAY.gameId;
  const levels = LAST_PLAY_GAMES[gameId].levels;
  const level = levels.includes(src.level) ? src.level : DEFAULT_LAST_PLAY.level;
  return { gameId, level };
}

export function readLastPlay(storage = safeStorage()) {
  try {
    const raw = storage && typeof storage.getItem === "function" ? storage.getItem(LAST_PLAY_KEY) : null;
    if (!raw) return { ...DEFAULT_LAST_PLAY };
    return normalizeLastPlay(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_LAST_PLAY };
  }
}

export function writeLastPlay(patch, storage = safeStorage()) {
  const current = readLastPlay(storage);
  const next = normalizeLastPlay({ ...current, ...(patch && typeof patch === "object" ? patch : {}) });
  try {
    if (storage && typeof storage.setItem === "function") storage.setItem(LAST_PLAY_KEY, JSON.stringify(next));
  } catch {
    /* 저장소 장애 — 기억만 못 할 뿐 게임은 그대로 진행 */
  }
  return next;
}

// [▶ 바로 한 판] 이 열 주소 — 마지막 게임·난이도 그대로.
export function lastPlayRoute(value) {
  const last = normalizeLastPlay(value);
  return `/games/${LAST_PLAY_GAMES[last.gameId].slug}/${last.level}`;
}

// 현재 경로가 게임 화면(/games/<slug>/<level>)이면 { gameId, level } 을 돌려준다.
// 목록(/games)·소개(/games/<slug>)·다른 화면은 null.
export function matchGamePath(pathname) {
  const m = String(pathname || "").match(/^\/games\/([a-z0-9-]+)\/([a-z_]+)\/?$/);
  if (!m) return null;
  const gameId = SLUG_TO_ID[m[1]];
  if (!gameId) return null;
  const level = m[2];
  if (!LAST_PLAY_GAMES[gameId].levels.includes(level)) return null;
  return { gameId, level };
}

// 버튼 옆 작은 설명 — "초급 · 타이핑 게임"
export function lastPlayLabel(value, t) {
  const last = normalizeLastPlay(value);
  const levelKey = LEVEL_I18N_KEY[last.level] || LEVEL_I18N_KEY.beginner;
  const nameKey = `game.catalog.${last.gameId}.name`;
  const tr = typeof t === "function" ? t : (k) => k;
  return `${tr(levelKey)} · ${tr(nameKey)}`;
}

// 게임 카드/결과 화면에서 같이 쓰는 이모지(버튼 장식용)
export function lastPlayEmoji(value) {
  const last = normalizeLastPlay(value);
  return (
    {
      typing: "⌨️",
      sentence_order: "🧩",
      fill_blank: "✏️",
      tikitaka: "💬",
      listening: "🎧",
      listening_dictation: "📝",
      image_word_typing: "🖼️",
      word_match: "🃏",
      word_puzzle: "🔤",
      sentence_transform: "🔄",
      verb_typing: "🏃",
    }[last.gameId] || "🎮"
  );
}
