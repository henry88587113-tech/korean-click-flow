/**
 * gameUiTheme.js — 학습게임 공통 UI 테마(A/B/C) 단일 소스.
 *
 *  - 관리자 화면(#/admin?section=game-theme)에서 테마를 고르면 Firestore
 *    `app_settings/game_ui_theme` 문서에 저장된다.
 *  - 학생·방문자 화면은 그 문서를 실시간(onSnapshot)으로 구독해
 *    <html data-game-theme="A|B|C"> 를 바꾼다. CSS 변수(index.css)가 그 값으로
 *    모든 학습게임 창의 색·글자 크기·간격을 즉시 바꾼다.
 *  - 문서를 아직 못 읽었거나 오프라인이면 localStorage 캐시 → 기본값 A 순서로 쓴다.
 *
 *  시안 정의: work/ui-drafts (A 클린 화이트 / B 전자칠판 고가독성 / C 프리미엄 네이비)
 */
import { doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { authApi } from "@/api/auth";

export const GAME_UI_THEME_STORAGE_KEY = "kcf.game_ui_theme";
export const GAME_UI_SETTINGS_COLLECTION = "app_settings";
export const GAME_UI_THEME_DOC_ID = "game_ui_theme";

/** 기본 테마 — 시안 A(클린 화이트). 관리자가 바꾸면 Firestore 값이 우선한다. */
export const DEFAULT_GAME_UI_THEME = "A";

export const GAME_UI_THEME_CODES = ["A", "B", "C"];

export const GAME_UI_THEMES = [
  {
    code: "A",
    name: "시안 A · 클린 화이트",
    shortName: "클린 화이트",
    tagline: "모던 교실형",
    description: "순백 카드 + 말문클릭 초록. 학생 폰·태블릿과 학부모가 보는 화면에 가장 깔끔합니다.",
    useFor: "개인 폰·태블릿, 학부모 화면",
    swatch: ["#12B76A", "#F4F7FB", "#0F172A"],
  },
  {
    code: "B",
    name: "시안 B · 전자칠판 고가독성",
    shortName: "전자칠판 고가독성",
    tagline: "초대형 고가독성형",
    description: "아이보리 카드 + 초대형 글자. 교실 전자칠판·대형 태블릿에서 3~5m 거리도 읽힙니다.",
    useFor: "교실 전자칠판, 대형 태블릿",
    swatch: ["#2E6FE0", "#FFFDF6", "#12253D"],
  },
  {
    code: "C",
    name: "시안 C · 프리미엄 네이비",
    shortName: "프리미엄 네이비",
    tagline: "B2B 납품형",
    description: "네이비 상단 바 + 골드 라인 + 밝은 본문 카드. 원장님 상담·기관 제안서에 어울립니다.",
    useFor: "원장님 상담, 기관·B2B 제안",
    swatch: ["#3B4FE0", "#0C1A38", "#C9A227"],
  },
];

export function normalizeGameUiTheme(value) {
  const code = String(value ?? "").trim().toUpperCase();
  return GAME_UI_THEME_CODES.includes(code) ? code : DEFAULT_GAME_UI_THEME;
}

export function getGameUiThemeMeta(value) {
  const code = normalizeGameUiTheme(value);
  return GAME_UI_THEMES.find((t) => t.code === code) || GAME_UI_THEMES[0];
}

/** 저장된 캐시(즉시 페인트용). 없거나 깨졌으면 기본값 A. */
export function readCachedGameUiTheme() {
  try {
    return normalizeGameUiTheme(localStorage.getItem(GAME_UI_THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_GAME_UI_THEME;
  }
}

/**
 * 문서 루트에 테마를 적용한다. CSS 는 `[data-game-theme="A|B|C"]` 스코프 변수를 쓴다.
 * 관리자 미리보기처럼 html 이 아닌 요소에도 같은 함수를 쓸 수 있게 element 를 받는다.
 */
export function applyGameUiTheme(value, element) {
  const theme = normalizeGameUiTheme(value);
  if (typeof document !== "undefined") {
    const el = element || document.documentElement;
    if (el?.setAttribute) el.setAttribute("data-game-theme", theme);
    if (!element) {
      try {
        localStorage.setItem(GAME_UI_THEME_STORAGE_KEY, theme);
      } catch {
        /* 사파리 프라이빗 모드 등 — 무시 */
      }
    }
  }
  return theme;
}

/** Firestore 에서 현재 테마를 읽어 적용한다(실패하면 캐시/기본값 유지). */
export async function fetchGameUiTheme() {
  const cached = readCachedGameUiTheme();
  try {
    const snap = await getDoc(doc(db, GAME_UI_SETTINGS_COLLECTION, GAME_UI_THEME_DOC_ID));
    if (!snap.exists()) {
      applyGameUiTheme(cached);
      return cached;
    }
    const theme = normalizeGameUiTheme(snap.data()?.value);
    applyGameUiTheme(theme);
    return theme;
  } catch {
    applyGameUiTheme(cached);
    return cached;
  }
}

/**
 * 관리자 저장 — Firestore 저장 후 즉시 화면에 적용한다.
 * 문서에 owner_user_id 를 남겨 규칙(update: mine())으로 관리자 본인만 수정할 수 있게 한다.
 */
export async function saveGameUiTheme(value) {
  const theme = normalizeGameUiTheme(value);
  let user = null;
  try {
    user = authApi.currentUserSync?.() || (await authApi.me());
  } catch {
    user = null;
  }
  const now = new Date().toISOString();
  await setDoc(
    doc(db, GAME_UI_SETTINGS_COLLECTION, GAME_UI_THEME_DOC_ID),
    {
      key: "game_ui_theme",
      value: theme,
      owner_user_id: user?.id || "",
      updated_by: user?.id || "",
      updated_by_email: user?.email || "",
      updated_date: now,
    },
    { merge: true }
  );
  applyGameUiTheme(theme);
  return theme;
}

/** 실시간 구독 — 관리자가 바꾸면 열려 있는 학생 화면도 즉시 바뀐다. */
export function subscribeGameUiTheme(onChange) {
  try {
    const unsubscribe = onSnapshot(
      doc(db, GAME_UI_SETTINGS_COLLECTION, GAME_UI_THEME_DOC_ID),
      (snap) => {
        const theme = snap.exists() ? normalizeGameUiTheme(snap.data()?.value) : DEFAULT_GAME_UI_THEME;
        applyGameUiTheme(theme);
        if (typeof onChange === "function") onChange(theme);
      },
      () => {
        /* 권한/네트워크 오류 — 캐시 테마 유지 */
      }
    );
    return unsubscribe;
  } catch {
    return () => {};
  }
}
