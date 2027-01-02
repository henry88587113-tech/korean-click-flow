/**
 * 이미지 단어 찾기(image_word_typing) 게임 클라이언트 공용 순수 함수.
 *
 * - 판정은 클라이언트에서 수행: normalizeTextAnswer + Question aliases + Dictionary(alias→canonical).
 * - 별도의 Backend 판정 함수를 사용하지 않는다(정답 단어가 public_payload에 공개됨).
 * - Dictionary는 base44/shared/imageWordDictionary.ts 의 메모리 Map(단일 원본)을 조회한다.
 */
import { normalizeTextAnswer } from "./textAnswerUtils";
import { findDictionaryEntry } from "../../base44/shared/imageWordDictionary";
import { isV5BeginnerLexiconEligible, mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { isMalformedInput, isLikelyTypoOfPool, detectPoolWordWithParticle } from "../../base44/shared/beginnerWordTypoCheck";

export { isMalformedInput, isLikelyTypoOfPool, detectPoolWordWithParticle };

/**
 * 백엔드 문제 응답을 표준 이미지 단어 찾기 문제 모델로 정규화.
 * 유효하지 않은 문제는 null 반환.
 */
export function normalizeImageWordTypingQuestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const imageUrl = String(raw.image_url ?? raw.imageUrl ?? "").trim();
  const targetWordCount = Number(raw.target_word_count ?? raw.targetWordCount ?? 0) || 0;
  const sourceBatchCode = String(raw.source_batch_code ?? raw.sourceBatchCode ?? "").trim();
  const commonImageKey = String(raw.common_image_key ?? raw.commonImageKey ?? "").trim();
  const questionCode = String(raw.question_code ?? raw.questionCode ?? "").trim();
  const baseWords = Array.isArray(raw.words)
    ? raw.words.map((w) => String(w ?? "").trim()).filter((w) => w.length > 0)
    : [];
  const aliasesRaw = raw.aliases;
  let baseAliases = {};
  if (aliasesRaw && typeof aliasesRaw === "object" && !Array.isArray(aliasesRaw)) {
    baseAliases = { ...aliasesRaw };
  }
  // V5 beginner only: source-controlled supplemental lexicon merges obvious visible nouns
  // (places/people/objects) into the published DB pool. No runtime Vision/LLM call.
  const isV5Beginner = isV5BeginnerLexiconEligible({
    commonImageKey,
    sourceBatchCode,
    questionCode,
  });
  const expanded = isV5Beginner
    ? mergeV5BeginnerLexicon(commonImageKey, baseWords, baseAliases)
    : { words: baseWords, aliases: baseAliases };
  const words = expanded.words;
  const aliases = expanded.aliases;
  const timeLimit = Number(raw.time_limit ?? raw.timeLimit ?? 60) || 60;
  // 단어별 영어 뜻·발음 메타데이터 경로 연결(데이터가 있을 때만 사용, 임의 생성 금지).
  // 출제 응답에 word_meanings/word_pronunciations 맵이 있으면 그대로 전달한다.
  const wordMeanings =
    raw.word_meanings && typeof raw.word_meanings === "object" && !Array.isArray(raw.word_meanings)
      ? raw.word_meanings
      : {};
  const wordPronunciations =
    raw.word_pronunciations && typeof raw.word_pronunciations === "object" && !Array.isArray(raw.word_pronunciations)
      ? raw.word_pronunciations
      : {};
  const wordPronunciationSymbols =
    raw.word_pronunciation_symbols && typeof raw.word_pronunciation_symbols === "object" && !Array.isArray(raw.word_pronunciation_symbols)
      ? raw.word_pronunciation_symbols
      : {};
  if (!imageUrl || targetWordCount === 0 || words.length === 0) return null;
  return {
    question_code: questionCode,
    revision: Number(raw.revision) || 0,
    game_type: "image_word_typing",
    source_batch_code: sourceBatchCode,
    common_image_key: commonImageKey,
    image_url: imageUrl,
    target_word_count: targetWordCount,
    words,
    aliases,
    time_limit: timeLimit,
    word_meanings: wordMeanings,
    word_pronunciations: wordPronunciations,
    word_pronunciation_symbols: wordPronunciationSymbols,
  };
}

/**
 * 매칭 전용 키: NFKC 정규화 + 공백 제거 + 소문자.
 * - "휴대 전화" ↔ "휴대전화", "tv" ↔ "TV" 같은 표기 차이만 흡수한다(초급 학습자 배려).
 * - 글자 오타·다른 단어는 흡수하지 않는다(기존 오답 규칙 유지).
 */
function toMatchKey(value) {
  return normalizeTextAnswer(value).replace(/\s+/gu, "").toLowerCase();
}

/**
 * 입력 단어가 어떤 대상 단어에 해당하는지 해석.
 * - 직접 일치 / 문제 aliases / Dictionary(alias→canonical, canonical→대상) 모두 허용.
 * - alreadyFound(정규화된 문자열 배열)에 포함된 대상은 이미 찾은 것으로 간주.
 * 반환: { target: string|null, reason: "correct"|"duplicate"|"wrong"|"empty" }
 */
export function resolveImageWordTarget(typed, targetWords, questionAliases = {}, alreadyFound = []) {
  const norm = toMatchKey(typed);
  if (!norm) return { target: null, reason: "empty" };
  const foundSet = new Set((alreadyFound || []).map((w) => toMatchKey(w)));

  // 1) 직접 일치 / 문제 aliases
  for (const w of targetWords) {
    const aliasList = [w, ...(Array.isArray(questionAliases[w]) ? questionAliases[w] : [])];
    if (aliasList.some((a) => toMatchKey(a) === norm)) {
      return { target: w, reason: foundSet.has(toMatchKey(w)) ? "duplicate" : "correct" };
    }
  }

  // 2) Dictionary: 입력이 별칭 → canonical이 대상 단어
  const entry = findDictionaryEntry(typed);
  if (entry) {
    const canonNorm = toMatchKey(entry.canonical_word);
    for (const w of targetWords) {
      if (toMatchKey(w) === canonNorm) {
        return { target: w, reason: foundSet.has(toMatchKey(w)) ? "duplicate" : "correct" };
      }
    }
  }

  // 3) Dictionary: 대상 단어의 별칭에 입력이 포함
  for (const w of targetWords) {
    const e = findDictionaryEntry(w);
    if (e && (e.aliases || []).some((a) => toMatchKey(a) === norm)) {
      return { target: w, reason: foundSet.has(toMatchKey(w)) ? "duplicate" : "correct" };
    }
  }

  return { target: null, reason: "wrong" };
}

/**
 * 개발/미리보기용 샘플 문제(운영 교재가 없을 때 게임 동작 확인용).
 * 운영에서는 getPracticeTypingQuestions가 반환한 실제 교재 문제를 사용한다.
 */
/**
 * 이미지 단어 찾기 1회 판정(공식 규칙).
 * - 입력은 공백/쉼표/슬래시/줄바꿈으로 분리.
 * - 각 토큰을 normalizeTextAnswer 정규화 후, 직접/별칭/Dictionary 기반으로 canonical 대상 단어에 매핑.
 * - 중복 토큰은 한 번만 계산(정답 집합에 한 번만 포함).
 * - 학생의 매칭된 canonical 집합이 문제 정답 집합과 정확히 일치(누락·추가 없음)할 때만 정답.
 * 반환: { isCorrect, matchedTargets[], missingWords[], extraWords[], normalizedTokens[] }
 */
export function judgeImageWordTypingAnswer(rawInput, targetWords, questionAliases = {}) {
  const targets = Array.isArray(targetWords) ? targetWords.filter((w) => String(w || "").trim().length > 0) : [];
  const tokens = String(rawInput || "")
    .split(/[\s,\/\n\r]+/)
    .map((t) => normalizeTextAnswer(t))
    .filter((t) => t.length > 0);

  const matched = new Set();
  const extra = new Set();
  const seenTokens = new Set();
  for (const tok of tokens) {
    if (seenTokens.has(tok)) continue; // 중복 입력은 한 번만 계산
    seenTokens.add(tok);
    const res = resolveImageWordTarget(tok, targets, questionAliases, []);
    if (res.target) {
      matched.add(res.target);
    } else {
      extra.add(tok);
    }
  }
  const missing = targets.filter((w) => !matched.has(w));
  const isCorrect = missing.length === 0 && extra.size === 0 && matched.size === targets.length;
  return {
    isCorrect,
    matchedTargets: [...matched],
    missingWords: missing,
    extraWords: [...extra],
    normalizedTokens: tokens,
  };
}

export const IMAGE_WORD_TYPING_DEV_SAMPLE = [
  {
    question_code: "sample_iwt_001",
    revision: 1,
    game_type: "image_word_typing",
    source_batch_code: "sample",
    image_url: "https://images.unsplash.com/photo-1483985988355-763728e1935b?w=800&q=80",
    target_word_count: 4,
    words: ["우산", "모자", "장갑", "선글라스"],
    aliases: { 선글라스: ["썬글라스"] },
    time_limit: 45,
  },
  {
    question_code: "sample_iwt_002",
    revision: 1,
    game_type: "image_word_typing",
    source_batch_code: "sample",
    image_url: "https://images.unsplash.com/photo-1517423440428-a5a00ad493e8?w=800&q=80",
    target_word_count: 3,
    words: ["책상", "의자", "컴퓨터"],
    aliases: { 컴퓨터: ["컴퓨터 자판"], 책상: ["책상"] },
    time_limit: 40,
  },
  {
    question_code: "sample_iwt_003",
    revision: 1,
    game_type: "image_word_typing",
    source_batch_code: "sample",
    image_url: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=800&q=80",
    target_word_count: 4,
    words: ["사과", "바나나", "딸기", "포도"],
    aliases: {},
    time_limit: 45,
  },
];