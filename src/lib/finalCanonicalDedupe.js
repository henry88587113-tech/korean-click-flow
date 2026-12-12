// 🔁 말문클릭 FINAL CANONICAL DEDUPE(공통, 순수 함수).
// 최종 sentences 배열이 확정되기 직전(React setSentences 직전)에 딱 1회 적용해
// 정확히 동일한(EXACT/CANONICAL) 문장만 제거한다.
// 원칙:
//   - substring/유사도 기반 제거 금지 — 서로 다른 문장(먹어요/먹었어요)은 절대 병합하지 않는다.
//   - canonical key는 중복 비교용으로만 사용하고, 사용자에게 표시되는
//     원문 문자열 자체를 canonical 문자열로 교체하지 않는다.
//   - 첫 등장 순서를 유지한다(먼저 나온 문장을 보존, 나중 문장을 제거).

// 중복 비교용 canonical key 생성:
//   zero-width 제거 → NBSP → 일반 공백 → trim → 연속 공백 1개 → 문장부호 앞 공백 정리.
export function canonicalSentenceKey(text) {
  return (text || "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // zero-width 제거
    .replace(/\u00A0/g, " ") // NBSP → 일반 공백
    .trim()
    .replace(/\s+/g, " ") // 연속 공백 → 1개
    .replace(/\s+([.,!?])/g, "$1"); // 문장부호 앞 공백 정리
}

// EXACT/CANONICAL 동일 문장 dedupe. 첫 등장만 유지(원문 그대로).
export function dedupeExactSentences(list) {
  const seen = new Set();
  const out = [];
  for (const s of list || []) {
    if (!s || !s.trim()) continue;
    const key = canonicalSentenceKey(s);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}