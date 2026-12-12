/**
 * 관리자 문제 개별 수정용 공용 로직 (shared 단일 원본)
 *
 * QuestionBank JSON 페이로드(public_payload_json / secret_answer_payload_json)를
 * 게임별 구조를 깨뜨리지 않고 안전하게 평탄화·검증·재구성한다.
 * React/DOM/SDK에 의존하지 않는 순수 함수만 포함한다.
 *
 * 보안:
 * - flattenQuestionForAdmin은 비밀 JSON 문자열 원문을 반환하지 않고 평탄화된 필드만 반환한다.
 * - validateRevisionEdits는 저장 전 서버 검증을 담당한다.
 * - buildRevisedPayloads는 화이트리스트 필드만 교체하고 게임별 구조를 보존한다.
 */

import {
  parsePiecesFromQuestion,
  findCorrectOrderFromAnswer,
  isShuffledDifferentFromCorrect,
  normalizeForJudge,
  canBuildFromPieces,
} from "./sentenceOrderUtils.ts";

// 문자열 길이 제한
const MAX_QUESTION_LEN = 500;
const MAX_ANSWER_LEN = 500;
const MAX_WRONG_LEN = 200;
const MAX_MEANING_LEN = 200;
const MAX_PRON_LEN = 200;
const MAX_EXAMPLE_LEN = 500;
const MAX_HINT_LEN = 500;

export interface AdminQuestionView {
  questionRevisionKey: string;
  questionCode: string;
  revision: number;
  gameType: string;
  language: string;
  difficulty: string;
  status: string;
  sourceBatchCode: string;
  question: string;
  answer: string;
  wrong1: string;
  wrong2: string;
  wrong3: string;
  meaning: string;
  pronunciation: string;
  pronunciationSymbol: string;
  example: string;
  exampleTranslation: string;
  hint: string;
}

export interface RevisionEdits {
  question: string;
  answer: string;
  wrong1: string;
  wrong2: string;
  wrong3: string;
  meaning: string;
  pronunciation: string;
  example: string;
  exampleTranslation: string;
  hint: string;
}

function safeParseJson(value: unknown): Record<string, unknown> | null {
  if (value == null) return null;
  if (typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * QuestionBank 레코드를 관리자 화면용 평탄 모델로 변환.
 * secret_answer_payload_json 원문을 반환하지 않고, 게임별로 의미 있는 필드만 추출한다.
 * 파싱 실패 시 null 반환.
 */
export function flattenQuestionForAdmin(
  record: Record<string, unknown>
): AdminQuestionView | null {
  if (!record || typeof record !== "object") return null;
  const pub = safeParseJson(record.public_payload_json);
  const sec = safeParseJson(record.secret_answer_payload_json);
  if (!pub || !sec) return null;

  const gameType = String(record.game_type ?? "");
  const correctAnswer = String(sec.correct_answer ?? "");
  const meaning = String(pub.meaning ?? "");
  const pronunciation = String(pub.pronunciation ?? "");
  const pronunciationSymbol = String(
    (pub.pronunciation_symbol as unknown) ?? (pub.pronunciationSymbol as unknown) ?? ""
  );
  const example = String(pub.example ?? "");
  const exampleTranslation = String(
    (pub.example_translation as unknown) ?? (pub.exampleTranslation as unknown) ?? ""
  );
  const hint = String(pub.hint ?? "");

  let question = "";
  if (gameType === "sentence_order") {
    const segs = Array.isArray(pub.shuffled_segments) ? pub.shuffled_segments : [];
    question = segs
      .map((s: unknown) => String(s ?? ""))
      .filter((s: string) => s.length > 0)
      .join(" / ");
  } else if (gameType === "verb_typing") {
    question = String(pub.verb_prompt ?? "");
  } else {
    question = String(pub.prompt ?? "");
  }

  // 오답 선택지: secret.wrong_choices 우선, 없으면 public.options에서 정답 제외
  const wrongsRaw = Array.isArray(sec.wrong_choices)
    ? sec.wrong_choices
    : Array.isArray(pub.options)
    ? (pub.options as unknown[]).slice(1)
    : [];
  const wrongs = wrongsRaw
    .map((w: unknown) => String(w ?? ""))
    .filter((w: string) => w.length > 0);

  return {
    questionRevisionKey: String(record.question_revision_key ?? ""),
    questionCode: String(record.question_code ?? ""),
    revision: Number(record.revision ?? 0),
    gameType,
    language: String(record.language ?? ""),
    difficulty: String(record.difficulty ?? ""),
    status: String(record.status ?? ""),
    sourceBatchCode: String(record.source_batch_code ?? ""),
    question,
    answer: correctAnswer,
    wrong1: wrongs[0] ?? "",
    wrong2: wrongs[1] ?? "",
    wrong3: wrongs[2] ?? "",
    meaning,
    pronunciation,
    pronunciationSymbol,
    example,
    exampleTranslation,
    hint,
  };
}

/**
 * 게임별 수정 입력값 검증. 저장 전 서버에서 호출.
 * 검증 실패 시 기존 레코드를 변경해서는 안 된다(호출侧에서 실패 시 즉시 반환).
 */
export function validateRevisionEdits(
  gameType: string,
  e: RevisionEdits
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  const q = String(e?.question ?? "").trim();
  const a = String(e?.answer ?? "").trim();

  if (!q) errors.push("question이 비어 있습니다.");
  if (!a) errors.push("answer가 비어 있습니다.");
  if (q.length > MAX_QUESTION_LEN) errors.push(`question이 ${MAX_QUESTION_LEN}자를 초과합니다.`);
  if (a.length > MAX_ANSWER_LEN) errors.push(`answer가 ${MAX_ANSWER_LEN}자를 초과합니다.`);

  if (String(e?.meaning ?? "").length > MAX_MEANING_LEN) errors.push(`meaning이 ${MAX_MEANING_LEN}자를 초과합니다.`);
  if (String(e?.pronunciation ?? "").length > MAX_PRON_LEN) errors.push(`pronunciation이 ${MAX_PRON_LEN}자를 초과합니다.`);
  if (String(e?.example ?? "").length > MAX_EXAMPLE_LEN) errors.push(`example이 ${MAX_EXAMPLE_LEN}자를 초과합니다.`);
  if (String(e?.exampleTranslation ?? "").length > MAX_EXAMPLE_LEN) errors.push(`example_translation이 ${MAX_EXAMPLE_LEN}자를 초과합니다.`);
  if (String(e?.hint ?? "").length > MAX_HINT_LEN) errors.push(`hint이 ${MAX_HINT_LEN}자를 초과합니다.`);

  const isFourChoice = gameType === "fill_blank" || gameType === "tikitaka" || gameType === "listening";
  if (isFourChoice) {
    const wrongs = [e.wrong1, e.wrong2, e.wrong3].map((w) => String(w ?? "").trim());
    if (wrongs.some((w) => !w)) {
      errors.push("wrong1·wrong2·wrong3 오답 선택지 3개가 모두 필요합니다.");
    }
    for (const w of wrongs) {
      if (w.length > MAX_WRONG_LEN) errors.push(`오답 선택지가 ${MAX_WRONG_LEN}자를 초과합니다.`);
    }
    const aKey = a.replace(/\s+/g, "");
    for (const w of wrongs) {
      if (w && w.replace(/\s+/g, "") === aKey) {
        errors.push("오답 선택지가 정답과 같습니다.");
        break;
      }
    }
    const wrongKeys = new Set<string>();
    for (const w of wrongs) {
      const key = w.replace(/\s+/g, "");
      if (key && wrongKeys.has(key)) {
        errors.push("오답 선택지끼리 서로 같습니다.");
        break;
      }
      if (key) wrongKeys.add(key);
    }
  }
  // listening_dictation: wrong1~3 빈칸 허용 (검사 없음)
  // typing·verb_typing: wrong 사용 안 함

  if (gameType === "sentence_order") {
    const pieces = parsePiecesFromQuestion(q);
    if (pieces.length < 2) errors.push("슬래시로 나눈 조각이 2개 이상이어야 합니다.");
    const pieceKeys = new Set<string>();
    for (const piece of pieces) {
      const key = normalizeForJudge(piece);
      if (!key) {
        errors.push("빈 조각이 있습니다.");
        continue;
      }
      if (pieceKeys.has(key)) {
        errors.push("같은 문장 안에 동일한 조각이 중복되어 있습니다.");
      }
      pieceKeys.add(key);
    }
    if (a && pieces.length >= 2) {
      const order = findCorrectOrderFromAnswer(pieces, a);
      if (!order) {
        errors.push("조각을 배열해 answer를 만들 수 없습니다.");
      } else if (!isShuffledDifferentFromCorrect(pieces, order)) {
        errors.push("정답 문장이 처음부터 question 순서와 동일합니다.");
      }
    }
    if (!String(e?.meaning ?? "").trim()) errors.push("meaning이 비어 있습니다.");
  }

  if (gameType === "tikitaka") {
    const blankCount = (q.match(/_{3,}/g) || []).length;
    if (blankCount !== 1) errors.push("question에 빈칸(___)이 정확히 1개 있어야 합니다.");
  }
  if (gameType === "fill_blank") {
    if (!/_{3,}|＿{3,}/.test(q)) errors.push("question에 빈칸(___)이 없습니다.");
    if (!String(e?.meaning ?? "").trim()) errors.push("meaning이 비어 있습니다.");
  }

  return { valid: errors.length === 0, errors };
}

/**
 * 게임별 기존 저장 구조를 보존하며 화이트리스트 필드만 교체한 새 public/secret 페이로드를 구성.
 * - question → public.prompt (verb_typing은 verb_prompt, sentence_order는 shuffled_segments)
 * - answer → secret.correct_answer (listening·listening_dictation은 accepted_answers도 [answer]로 갱신)
 * - wrong1~3 → secret.wrong_choices + public.options 일관성 유지 (4지선다 게임)
 * - meaning·pronunciation·example·example_translation·hint → public 필드
 */
export function buildRevisedPayloads(
  gameType: string,
  oldPublic: Record<string, unknown>,
  oldSecret: Record<string, unknown>,
  e: RevisionEdits
): { publicPayload: Record<string, unknown>; secretPayload: Record<string, unknown>; scoringPolicy: string } {
  const q = String(e?.question ?? "").trim();
  const a = String(e?.answer ?? "").trim();
  const meaning = String(e?.meaning ?? "").trim();
  const pronunciation = String(e?.pronunciation ?? "").trim();
  const hint = String(e?.hint ?? "").trim();
  const example = String(e?.example ?? "").trim();
  const exampleTranslation = String(e?.exampleTranslation ?? "").trim();
  const wrongs = [e.wrong1, e.wrong2, e.wrong3]
    .map((w) => String(w ?? "").trim())
    .filter((w: string) => w.length > 0);
  const pronunciationSymbol = String(
    (oldPublic.pronunciation_symbol as unknown) ?? (oldPublic.pronunciationSymbol as unknown) ?? ""
  ).trim();
  const displayInstruction = String(oldPublic.display_instruction ?? "");
  const normalizationPolicy = String(oldSecret.normalization_policy ?? "");

  let publicPayload: Record<string, unknown>;
  let secretPayload: Record<string, unknown>;
  let scoringPolicy: string;

  if (gameType === "sentence_order") {
    const pieces = parsePiecesFromQuestion(q);
    const correctOrder = findCorrectOrderFromAnswer(pieces, a) ?? pieces;
    const oldAccepted = Array.isArray(oldSecret.accepted_answers) ? oldSecret.accepted_answers : [];
    const keptAccepted = oldAccepted
      .map((x: unknown) => String(x ?? ""))
      .filter((cand: string) => {
        const cc = cand.trim();
        if (!cc) return false;
        if (normalizeForJudge(cc) === normalizeForJudge(a)) return false;
        return canBuildFromPieces(pieces, cc);
      });
    publicPayload = {
      ...oldPublic,
      shuffled_segments: pieces,
      meaning: meaning || undefined,
      pronunciation: pronunciation || undefined,
      pronunciation_symbol: pronunciationSymbol || undefined,
      hint: hint || undefined,
      display_instruction: displayInstruction || "조각을 올바른 순서로 나열하세요.",
    };
    secretPayload = {
      correct_order: correctOrder,
      correct_answer: a,
      accepted_answers: keptAccepted,
      normalization_policy: normalizationPolicy || "order_match",
    };
    scoringPolicy = "order_match";
  } else if (gameType === "verb_typing") {
    publicPayload = {
      ...oldPublic,
      verb_prompt: q,
      meaning: meaning || undefined,
      pronunciation: pronunciation || undefined,
      pronunciation_symbol: pronunciationSymbol || undefined,
      display_instruction: displayInstruction || "화면에 나온 동사 표현을 그대로 입력하세요.",
    };
    secretPayload = {
      correct_answer: a,
      accepted_answers: [a],
      normalization_policy: normalizationPolicy || "text_nfkc_ignore_spaces_punctuation",
    };
    scoringPolicy = "text_normalize";
  } else if (gameType === "fill_blank" || gameType === "tikitaka" || gameType === "listening") {
    publicPayload = {
      ...oldPublic,
      prompt: q,
      options: [a, ...wrongs],
      meaning: meaning || undefined,
      pronunciation: pronunciation || undefined,
      pronunciation_symbol: pronunciationSymbol || undefined,
      hint: hint || undefined,
      ...(gameType !== "listening"
        ? { example: example || undefined, example_translation: exampleTranslation || undefined }
        : {}),
      display_instruction:
        displayInstruction ||
        (gameType === "tikitaka"
          ? "나: ___ 에 들어갈 알맞은 답을 선택하세요."
          : gameType === "listening"
          ? "음성을 듣고 알맞은 답을 선택하세요."
          : "빈칸에 들어갈 올바른 단어를 선택하세요."),
    };
    secretPayload = {
      correct_answer: a,
      wrong_choices: wrongs,
      accepted_answers: [a],
      normalization_policy: normalizationPolicy || "exact_match",
    };
    scoringPolicy = "exact_match";
  } else if (gameType === "listening_dictation") {
    publicPayload = {
      ...oldPublic,
      prompt: q,
      meaning: meaning || undefined,
      pronunciation: pronunciation || undefined,
      pronunciation_symbol: pronunciationSymbol || undefined,
      hint: hint || undefined,
      display_instruction: displayInstruction || "음성을 듣고 들은 문장을 입력하세요.",
    };
    secretPayload = {
      correct_answer: a,
      accepted_answers: [a],
      normalization_policy: normalizationPolicy || "dictation_compare",
    };
    scoringPolicy = "dictation_compare";
  } else {
    // typing (기본)
    publicPayload = {
      ...oldPublic,
      prompt: q,
      meaning: meaning || undefined,
      pronunciation: pronunciation || undefined,
      pronunciation_symbol: pronunciationSymbol || undefined,
      display_instruction: displayInstruction || "화면에 나온 단어나 문장을 그대로 입력하세요.",
    };
    secretPayload = {
      correct_answer: a,
      accepted_answers: [a],
      normalization_policy: normalizationPolicy || "text_nfkc_ignore_spaces_punctuation",
    };
    scoringPolicy = "text_normalize";
  }

  return { publicPayload, secretPayload, scoringPolicy };
}