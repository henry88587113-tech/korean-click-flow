/**
 * hangulStamps.js — ⭐ 한글 소리 룰렛 140칸 마스터 도장 (localStorage + Firestore 동기화 · ₩0)
 *
 *  · 14자음 × 10모음 = 140음절(가~하 · 기~히) 도장을 기기에 저장(localStorage `hangul_roulette_stamps_v1`)
 *    하고, 같은 학생 통합 이력 문서 student_history/{key}.hangul_stamps 에도 합쳐 둔다.
 *  · 반드시 "처음 익힌 시각"을 유지한다 — 합칠 때 둘 중 더 이른 시각을 남긴다.
 *  · Firestore 읽기(batchGet)는 커스텀 도메인에서도 되고, 쓰기는 kc2027Research.patchStudentDoc 그대로
 *    (malmoonclick.com → github.io kc2027-writer.html 위임 / github.io → 직접 commit).
 *  · 이 모듈은 절대 throw 하지 않는다 — 게임 화면은 도장 동기화 실패와 무관하게 그대로 동작한다.
 */
import { patchStudentDoc, readStudentHistoryDoc } from "./kc2027Research.js";

export const HANGUL_STAMPS_KEY = "hangul_roulette_stamps_v1";
export const HANGUL_STAMPS_FIELD = "hangul_stamps";

export const HANGUL_CONSONANTS = ["ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];
export const HANGUL_VOWELS = ["ㅏ", "ㅑ", "ㅓ", "ㅕ", "ㅗ", "ㅛ", "ㅜ", "ㅠ", "ㅡ", "ㅣ"];

// 유니코드 한글 음절 조합식(0xAC00 + (초성×21 + 중성)×28) — 초성/중성 인덱스
const L_IDX = { "ㄱ": 0, "ㄴ": 2, "ㄷ": 3, "ㄹ": 5, "ㅁ": 6, "ㅂ": 7, "ㅅ": 9, "ㅇ": 11, "ㅈ": 12, "ㅊ": 14, "ㅋ": 15, "ㅌ": 16, "ㅍ": 17, "ㅎ": 18 };
const V_IDX = { "ㅏ": 0, "ㅑ": 2, "ㅓ": 4, "ㅕ": 6, "ㅗ": 8, "ㅛ": 12, "ㅜ": 13, "ㅠ": 17, "ㅡ": 18, "ㅣ": 20 }; // ㅢ(19) 건너뜀

/** 140음절(가~하 · 기~히) — SYLLABLES_BY_CONSONANT[자음][모음] 과 같은 순서 */
export const HANGUL_SYLLABLES_BY_CONSONANT = HANGUL_CONSONANTS.map((c) =>
  HANGUL_VOWELS.map((v) => String.fromCharCode(0xac00 + (L_IDX[c] * 21 + V_IDX[v]) * 28))
);
export const HANGUL_SYLLABLES = HANGUL_SYLLABLES_BY_CONSONANT.flat();
const VALID = new Set(HANGUL_SYLLABLES);

/** 도장 맵 정리 — 140음절 키만, 값은 40자 이하 문자열(없으면 지금 시각) */
export function sanitizeStamps(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const k of Object.keys(raw)) {
    if (!VALID.has(k)) continue;
    const v = raw[k];
    out[k] = typeof v === "string" && v.length > 0 && v.length <= 40 ? v : new Date().toISOString();
  }
  return out;
}

export function readLocalStamps() {
  try {
    return sanitizeStamps(JSON.parse(localStorage.getItem(HANGUL_STAMPS_KEY) || "{}"));
  } catch (e) {
    return {};
  }
}

export function writeLocalStamps(map) {
  try {
    localStorage.setItem(HANGUL_STAMPS_KEY, JSON.stringify(sanitizeStamps(map)));
  } catch (e) { /* 무시 */ }
}

/** 두 도장 맵 합치기 — 같은 음절은 "더 이른 시각(먼저 익힌 때)"을 남긴다 */
export function mergeStamps(a, b) {
  const out = { ...sanitizeStamps(a) };
  const inc = sanitizeStamps(b);
  for (const k of Object.keys(inc)) {
    if (!out[k] || String(inc[k]) < String(out[k])) out[k] = inc[k];
  }
  return out;
}

export function stampCount(map) {
  return Object.keys(sanitizeStamps(map)).length;
}

/** localStorage 에 저장된 통합 이력 키(uh_key_v1)만 읽는다 — 로그인 이메일 연결은 페이지(unifiedHistory)가 맡는다 */
export function readStoredStudentKey() {
  try {
    const raw = JSON.parse(localStorage.getItem("uh_key_v1") || "null");
    return raw && typeof raw.key === "string" ? raw.key : "";
  } catch (e) {
    return "";
  }
}

/** Firestore student_history/{key}.hangul_stamps → 정리된 도장 맵 (실패 시 {}) */
export async function loadCloudStamps(key) {
  try {
    if (!key) return {};
    const r = await readStudentHistoryDoc(key);
    const doc = r && r.ok ? r.doc : null;
    return sanitizeStamps(doc && doc[HANGUL_STAMPS_FIELD]);
  } catch (e) {
    return {};
  }
}

/** 도장 맵을 student_history/{key}.hangul_stamps 에 병합 저장 (절대 throw 하지 않음) */
export async function saveCloudStamps(key, stamps) {
  try {
    const s = sanitizeStamps(stamps);
    if (!key || !Object.keys(s).length) return { ok: false, skipped: true };
    const res = await patchStudentDoc(
      key,
      (cur) => ({
        [HANGUL_STAMPS_FIELD]: mergeStamps(cur && cur[HANGUL_STAMPS_FIELD], s),
        updated_at: new Date().toISOString(),
      }),
      [HANGUL_STAMPS_FIELD, "updated_at"]
    );
    return res && typeof res === "object" ? res : { ok: false };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  }
}
