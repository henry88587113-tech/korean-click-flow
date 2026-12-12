// 단어 폭주(word_rush) 공용 서버 유틸.
//
// 세션 진실 원본은 WordRushSession Entity(서버 저장값)이다.
// 클라이언트가 보내는 started_at / accepted_words / score / count 를 신뢰하지 않는다.
// HMAC·BASE44_APP_ID·하드코딩 fallback 문자열 기반 서명은 사용하지 않는다.
// 중복 단어 판정은 서버의 accepted_words_json 을 기준으로 한다.

export const WORD_RUSH_DURATION_SECONDS = 90;
export const WORD_RUSH_GRACE_SECONDS = 2;
export const WORD_RUSH_ALLOWED_THEMES = ["음식과 요리"];
export const WORD_RUSH_ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);
export const WORD_RUSH_ALLOWED_LANGUAGES = new Set(["korean"]);

// 단어 정규화 — Unicode NFKC · 앞뒤/내부 공백 제거 · 일반 문장부호·기호 제거.
// 한국어 글자 자체가 다르면 다른 단어(예: 김치≠김취). 공백/문장부호 차이는 같은 단어.
export function normalizeWordRushWord(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[.,!?:;~'"`\-_(){}\[\]\\|·。、，！？：；]/g, "");
}

// 안전한 JSON 배열 파싱 — 깨진 값이면 빈 배열.
export function safeParseJsonArray(raw: string | undefined | null): unknown[] {
  try {
    const parsed = JSON.parse(String(raw ?? "[]"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function stringifyJsonArray(arr: unknown[]): string {
  return JSON.stringify(arr ?? []);
}

// 입력이 정상적인 한국어 단어 형태인지 판정.
// 정규화(공백/문장부호 제거) 뒤 한글 음절이 하나라도 있으면 정상 단어로 본다.
// 빈값·숫자만·기호만·한글 없는 입력은 false → 명백히 잘못된 입력(rejected).
export function isPlausibleKoreanWordForm(normalized: string): boolean {
  return /[가-힣]/.test(String(normalized ?? ""));
}

// 서버 전용 고유 식별자 생성.
export function generateServerId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}