// =============================================================================
// 초성 AI 게임 — 한글 완성형 음절에서 초성 추출 (공용 단일 원본).
// =============================================================================
// - NFKC 정규화 + 앞뒤/단어내 공백 제거 + 일반 구두점 제거 후 초성 계산.
// - Hangul syllable 가(0xAC00) ~ 힣(0xD7A3) 범위만 처리.
// - 초성 19자: ㄱ ㄲ ㄴ ㄷ ㄸ ㄹ ㅁ ㅂ ㅃ ㅅ ㅆ ㅇ ㅈ ㅉ ㅊ ㅋ ㅌ ㅍ ㅎ
// - 한글이 아닌 문자는 초성 계산에서 제외(무시).
// - 클라이언트/Backend Function 양쪽에서 import 가능(React/DOM 의존 없음).
// =============================================================================

export const HANGUL_INITIALS: string[] = [
  "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ",
  "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
];

/**
 * 학생 답에서 초성 문자열을 추출한다.
 * - NFKC 정규화
 * - 앞뒤 공백 제거
 * - 단어 중 공백 제거
 * - 초성 계산에 영향을 주지 않는 일반 구두점 제거
 * - Hangul syllable 범위에서 초성만 추출
 */
export function extractInitials(word: unknown): string {
  const raw = String(word ?? "").normalize("NFKC");
  const noSpace = raw.replace(/\s+/g, "");
  // 초성 계산에 영향을 주지 않는 일반 구두점 제거
  const cleaned = noSpace.replace(/[.!?,;:~…．！？，；：～\-'"`()\[\]/]/g, "");
  let out = "";
  for (const ch of cleaned) {
    const code = ch.codePointAt(0);
    if (code == null) continue;
    if (code >= 0xac00 && code <= 0xd7a3) {
      const syllable = code - 0xac00;
      const initialIndex = Math.floor(syllable / (21 * 28));
      const initial = HANGUL_INITIALS[initialIndex];
      if (initial) out += initial;
    }
    // 한글 완성형 음절이 아니면 초성에서 제외(무시)
  }
  return out;
}

/**
 * 출제된 초성(initials)과 학생 답의 초성이 일치하는지 판정.
 * - DB 조회 / level / category / theme 조건 없이 오직 초성 일치 여부만 사용.
 * - 빈 답은 오답 처리(is_correct=false).
 */
export function isInitialsMatch(
  questionInitials: unknown,
  studentAnswer: unknown,
): boolean {
  const q = String(questionInitials ?? "").trim();
  if (!q) return false;
  const studentInitials = extractInitials(studentAnswer);
  if (!studentInitials) return false;
  return studentInitials === q;
}

/**
 * 학생 답이 "한글 완성형 음절로만 이루어진 하나의 단어"인지 검증.
 * - NFKC 정규화 + 앞뒤 공백 trim(내부 공백은 제거하지 않음).
 * - 내부에 공백/숫자/영문/구두점/한글 자모(ㄴㅍ 등)가 포함되면 false.
 * - 정답 판정 STEP 4(사전 조회 이전)에서 사용. 숫자/특수문자를 "제거한 뒤" 판정하지 않도록
 *   반드시 이 검증을 extractInitials/사전 조회보다 먼저 실행한다.
 */
export function isValidHangulSyllables(word: unknown): boolean {
  const s = String(word ?? "").normalize("NFKC").trim();
  if (!s) return false;
  return /^[가-힣]+$/.test(s);
}