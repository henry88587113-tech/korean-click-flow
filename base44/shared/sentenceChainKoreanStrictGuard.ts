// sentence_chain_ai V6 strict Korean guard.
// -----------------------------------------------------------------------------
// Purpose: reject ONLY high-confidence Korean errors before the LLM judge.
// Partial fragments such as "우산을", "헬스장에", "가족이랑" are allowed.
// Ambiguous grammar is deliberately NOT rejected here; it falls through to the
// compact LLM judge, where uncertainty becomes RETRY_NO_PENALTY.

export type StrictGuardResult = {
  verdict: "WRONG";
  source: "STRICT_GUARD";
  error_type: "PARTICLE" | "TYPO" | "ENDING" | "WORD_ORDER";
  wrong_part: string;
  correction_example: string;
  reason: string;
} | null;

function nfc(v: string): string {
  return String(v || "").normalize("NFC").replace(/\s+/g, " ").trim();
}

function hasBatchim(syllable: string): boolean | null {
  if (!syllable) return null;
  const code = syllable.charCodeAt(0);
  if (code < 0xac00 || code > 0xd7a3) return null;
  return (code - 0xac00) % 28 !== 0;
}

function correctObjectParticle(base: string): "을" | "를" | null {
  const last = Array.from(base).at(-1) || "";
  const batchim = hasBatchim(last);
  if (batchim == null) return null;
  return batchim ? "을" : "를";
}

function detectObjectParticleHarmony(answer: string): StrictGuardResult {
  // High-confidence phonological mismatch only: 밥를 -> 밥을, 사과을 -> 사과를.
  // This does not try to infer whether 을/를 is semantically required.
  const re = /([가-힣]{1,})(을|를)(?=$|[\s,.!?])/gu;
  for (const match of answer.matchAll(re)) {
    const base = match[1];
    const particle = match[2] as "을" | "를";
    const expected = correctObjectParticle(base);
    if (!expected || expected === particle) continue;
    const wrong = `${base}${particle}`;
    const corrected = `${base}${expected}`;
    return {
      verdict: "WRONG",
      source: "STRICT_GUARD",
      error_type: "PARTICLE",
      wrong_part: wrong,
      correction_example: answer.replace(wrong, corrected),
      reason: `받침에 맞는 목적격 조사 '${expected}'를 사용해야 합니다.`,
    };
  }
  return null;
}

function detectImpossibleParticleChain(answer: string): StrictGuardResult {
  // Narrow, high-confidence double-particle patterns only.
  // Valid combinations such as 에서는/에서도/에게는 are intentionally excluded.
  const re = /(?:을|를)(?:에서|에게|한테|에|으로|로|와|과|랑|이랑)/u;
  const m = answer.match(re);
  if (!m) return null;
  const fixed = answer.replace(re, (v) => v.replace(/^(을|를)/u, ""));
  return {
    verdict: "WRONG",
    source: "STRICT_GUARD",
    error_type: "PARTICLE",
    wrong_part: m[0],
    correction_example: fixed,
    reason: "조사가 겹쳐 사용되었습니다.",
  };
}

const ACTION_FINAL_PATTERNS = [
  /(?:먹어요|먹었어요|먹습니다|먹었습니다|먹어|먹었어|먹는다)[.!?]?$/u,
  /(?:공부해요|공부했어요|공부합니다|공부했습니다|공부해)[.!?]?$/u,
  /(?:일해요|일했어요|일합니다|일했습니다)[.!?]?$/u,
  /(?:운동해요|운동했어요|운동합니다|운동했습니다)[.!?]?$/u,
  /(?:놀아요|놀았어요|놉니다|놀았습니다)[.!?]?$/u,
  /(?:쇼핑해요|쇼핑했어요|쇼핑합니다|쇼핑했습니다)[.!?]?$/u,
  /(?:수영해요|수영했어요|수영합니다|수영했습니다)[.!?]?$/u,
  /(?:요리해요|요리했어요|요리합니다|요리했습니다)[.!?]?$/u,
  /(?:식사해요|식사했어요|식사합니다|식사했습니다)[.!?]?$/u,
  /(?:회의해요|회의했어요|회의합니다|회의했습니다)[.!?]?$/u,
  /(?:대화해요|대화했어요|대화합니다|대화했습니다)[.!?]?$/u,
  /(?:마셔요|마셨어요|마십니다|마셨습니다)[.!?]?$/u,
  /(?:봐요|봤어요|봅니다|봤습니다)[.!?]?$/u,
  /(?:읽어요|읽었어요|읽습니다|읽었습니다)[.!?]?$/u,
];

const BRIDGE_BETWEEN_LOCATION_AND_ACTION = /(?:가서|와서|가니까|오니까|도착해서|들어가서|들어와서|앉아서|서서|누워서|머물(?:러|면서)|들러서|가려고|가러|오려고|오러)/u;

function looksLikeCompletedActivity(answer: string): boolean {
  const compact = answer.replace(/\s+/g, " ").trim();
  return ACTION_FINAL_PATTERNS.some((re) => re.test(compact));
}

function detectEInsteadOfEseo(answer: string): StrictGuardResult {
  // Only evaluate when the STUDENT'S OWN answer contains a completed activity.
  // Partial fragments such as "식당에", "학교에" remain valid because a later
  // bridge such as "가서" can complete them naturally.
  if (!looksLikeCompletedActivity(answer)) return null;

  const tokens = answer.split(/\s+/u);
  for (let i = 0; i < tokens.length - 1; i += 1) {
    const raw = tokens[i].replace(/[,.!?]+$/u, "");
    if (!/^[가-힣]+에$/u.test(raw) || /에게$/u.test(raw)) continue;
    const suffix = tokens.slice(i + 1).join(" ");
    if (BRIDGE_BETWEEN_LOCATION_AND_ACTION.test(suffix)) continue;

    // A bare destination/location + completed action in the same student answer
    // is a high-confidence 에/에서 learner error: "식당에 밥을 먹었어요".
    const correctedToken = `${raw.slice(0, -1)}에서`;
    return {
      verdict: "WRONG",
      source: "STRICT_GUARD",
      error_type: "PARTICLE",
      wrong_part: raw,
      correction_example: answer.replace(raw, correctedToken),
      reason: "행동이 일어나는 장소에는 이 문맥에서 '에'보다 '에서'가 필요합니다.",
    };
  }
  return null;
}

export function runSentenceChainKoreanStrictGuard(studentAnswer: string): StrictGuardResult {
  const answer = nfc(studentAnswer);
  if (!answer) return null;

  return (
    detectImpossibleParticleChain(answer) ||
    detectObjectParticleHarmony(answer) ||
    detectEInsteadOfEseo(answer) ||
    null
  );
}
