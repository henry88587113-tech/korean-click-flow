export function shuffleWrongSentenceOptions(options = []) {
  const result = [...options];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function normalizeWrongSentenceQuestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const options = Array.isArray(raw.options)
    ? raw.options.map((v) => String(v ?? "").trim()).filter(Boolean)
    : [];
  if (!raw.question_code || options.length !== 4) return null;
  return {
    question_code: String(raw.question_code),
    revision: Number(raw.revision) || 1,
    source_batch_code: String(raw.source_batch_code || ""),
    instruction: String(raw.instruction || "다음 중 틀린 문장을 찾으세요."),
    question_mode: String(raw.question_mode || "find_wrong"),
    options,
    corrected_sentence: String(raw.corrected_sentence || ""),
    translation: String(raw.translation || ""),
    pronunciation: String(raw.pronunciation || ""),
    explanation: String(raw.explanation || ""),
    topic: String(raw.topic || ""),
  };
}
