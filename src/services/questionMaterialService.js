import { base44 } from "@/api/base44Client";

function unwrap(response) {
  return response?.data ?? response;
}

function safeParseJson(value) {
  if (value == null) return null;
  if (typeof value === "object") return Array.isArray(value) ? null : value;
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function pickFirstObject(...candidates) {
  for (const candidate of candidates) {
    const parsed = safeParseJson(candidate);
    if (parsed) return parsed;
  }
  return null;
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  return [];
}

function normalizeForJudge(value) {
  let s = String(value ?? "").normalize("NFKC").trim();
  s = s.replace(/\s+/g, " ");
  s = s.replace(/\s+([.,!?:;])/g, "$1");
  return s.trim();
}

function normalizePreviewQuestion(raw) {
  if (!raw || typeof raw !== "object") {
    return { parseError: true, validationStatus: "데이터 누락", shuffledSegments: [], correctAnswer: "", correctOrder: [], meaning: "", hint: "" };
  }

  // 평탄화된 표준 모델이 이미 전달된 경우 (백엔드에서 평탄화) — 우선 사용
  const flatShuffled = Array.isArray(raw.shuffledSegments) ? raw.shuffledSegments : null;
  const flatAnswer = typeof raw.correctAnswer === "string" ? raw.correctAnswer : null;
  const flatOrder = Array.isArray(raw.correctOrder) ? raw.correctOrder : null;
  const flatValidation = typeof raw.validationStatus === "string" && raw.validationStatus ? raw.validationStatus : null;
  const gameType = raw.gameType ?? raw.game_type ?? "";

  const parsedPublic = pickFirstObject(raw.publicPayload, raw.public_payload, raw.public_payload_json);
  const parsedSecret = pickFirstObject(raw.secretAnswerPayload, raw.secret_answer_payload, raw.secret_answer_payload_json);
  const publicPayload = parsedPublic || {};
  const secretPayload = parsedSecret || {};

  const shuffledSegments = flatShuffled ?? toArray(
    publicPayload.shuffled_segments ?? publicPayload.shuffledSegments ?? publicPayload.sentence_parts
  );
  const correctOrder = flatOrder ?? toArray(secretPayload.correct_order ?? secretPayload.correctOrder);

  let correctAnswer = flatAnswer ?? secretPayload.correct_answer ?? secretPayload.correctAnswer;
  if (correctAnswer == null && Array.isArray(secretPayload.accepted_answers)) {
    correctAnswer = secretPayload.accepted_answers[0];
  }
  if (correctAnswer == null) correctAnswer = raw.answer;
  if (correctAnswer == null && correctOrder.length > 0) correctAnswer = correctOrder.join(" ");
  if (correctAnswer == null) correctAnswer = "";

  const flatAccepted = Array.isArray(raw.acceptedAnswers) ? raw.acceptedAnswers : null;
  const allAcceptedRaw = Array.isArray(secretPayload.accepted_answers) ? secretPayload.accepted_answers : [];
  const acceptedAnswers = flatAccepted
    ? flatAccepted
    : allAcceptedRaw
        .map((a) => String(a ?? ""))
        .filter((a) => a.trim().length > 0 && normalizeForJudge(a) !== normalizeForJudge(String(correctAnswer)));

  const meaning = typeof raw.meaning === "string" && raw.meaning ? raw.meaning : (publicPayload.meaning ?? "");
  const hint = typeof raw.hint === "string" && raw.hint ? raw.hint : (publicPayload.hint ?? "");
  const theme = typeof raw.theme === "string" && raw.theme ? raw.theme : (publicPayload.theme ?? "");
  const pronunciation = typeof raw.pronunciation === "string" ? raw.pronunciation : (publicPayload.pronunciation ?? "");
  const pronunciationSymbol = typeof raw.pronunciationSymbol === "string"
    ? raw.pronunciationSymbol
    : (publicPayload.pronunciation_symbol ?? publicPayload.pronunciationSymbol ?? "");
  const prompt = typeof raw.prompt === "string" && raw.prompt ? raw.prompt : (publicPayload.prompt ?? publicPayload.verb_prompt ?? "");

  // 빈칸 채우기(fill_blank): 백엔드 평탄값 우선, 없으면 secret/public 페이로드에서 추출
  const flatWrongChoices = Array.isArray(raw.wrongChoices) ? raw.wrongChoices : null;
  const wrongChoices = (flatWrongChoices ?? toArray(secretPayload.wrong_choices))
    .map((s) => String(s ?? ""))
    .filter((s) => s.length > 0);
  const flatOptions = Array.isArray(raw.options) ? raw.options : null;
  const options = (flatOptions ?? toArray(publicPayload.options))
    .map((s) => String(s ?? ""))
    .filter((s) => s.length > 0);
  const example = typeof raw.example === "string" && raw.example ? raw.example : (publicPayload.example ?? "");
  const exampleTranslation = (typeof raw.example_translation === "string" && raw.example_translation)
    ? raw.example_translation
    : (typeof raw.exampleTranslation === "string" && raw.exampleTranslation
        ? raw.exampleTranslation
        : (publicPayload.example_translation ?? ""));
  const backendValidationReasons = Array.isArray(raw.validationReasons)
    ? raw.validationReasons.map((s) => String(s ?? ""))
    : [];

  const secretJsonRaw = raw.secret_answer_payload_json;
  const publicJsonRaw = raw.public_payload_json;
  const parseError = Boolean(raw.parseError) || Boolean(
    (typeof secretJsonRaw === "string" && secretJsonRaw.trim() !== "" && parsedSecret === null) ||
    (typeof publicJsonRaw === "string" && publicJsonRaw.trim() !== "" && parsedPublic === null)
  );

  // 표준 일관성 기준으로 validationStatus 산출 (백엔드 값이 있으면 우선)
  const orderJoined = correctOrder.join(" ");
  const orderMatch = correctAnswer !== "" && correctOrder.length > 0 && normalizeForJudge(orderJoined) === normalizeForJudge(correctAnswer);
  let validationStatus;
  let validationReasons = backendValidationReasons;
  if (gameType === "fill_blank") {
    // 프론트 일관성 보장: 오답 3개 미만이면 백엔드 값과 무관하게 오류 처리
    if (wrongChoices.length < 3) {
      validationStatus = "오류";
      validationReasons = ["오답 선택지가 3개 미만입니다"];
    } else if (flatValidation) {
      validationStatus = flatValidation;
    } else if (parseError) {
      validationStatus = "정답 데이터 파싱 오류";
    } else {
      validationStatus = "정상";
    }
  } else if (flatValidation) {
    validationStatus = flatValidation;
  } else if (parseError) {
    validationStatus = "정답 데이터 파싱 오류";
  } else if (shuffledSegments.length >= 2 && correctAnswer !== "" && correctOrder.length > 0 && orderMatch) {
    validationStatus = "정상";
  } else {
    validationStatus = "데이터 누락";
  }

  const isValid = validationStatus === "정상";

  return {
    questionCode: raw.questionCode ?? raw.question_code ?? "",
    gameType: raw.gameType ?? raw.game_type ?? "",
    status: raw.status ?? "",
    sourceBatchCode: raw.sourceBatchCode ?? raw.source_batch_code ?? "",
    shuffledSegments: Array.isArray(shuffledSegments) ? shuffledSegments : [],
    correctAnswer: typeof correctAnswer === "string" ? correctAnswer : String(correctAnswer ?? ""),
    correctOrder: Array.isArray(correctOrder) ? correctOrder : [],
    acceptedAnswers: Array.isArray(acceptedAnswers) ? acceptedAnswers : [],
    meaning,
    hint,
    pronunciation,
    pronunciationSymbol,
    prompt,
    wrongChoices,
    options,
    example,
    exampleTranslation,
    theme,
    parseError,
    validationStatus,
    validationReasons,
    isValid,
  };
}


function needsDirectAdminPreviewFallback(result) {
  if (!result?.ok || !Array.isArray(result.questions) || result.questions.length === 0) return false;
  return result.questions.some((question) =>
    question?.gameType === "sentence_order" &&
    Array.isArray(question?.shuffledSegments) &&
    question.shuffledSegments.length >= 2 &&
    !question.correctAnswer
  );
}

async function fetchAdminPreviewQuestionsDirectly(batchCode) {
  const questionBank = base44?.entities?.QuestionBank;
  if (!questionBank || typeof questionBank.filter !== "function") return [];

  const rows = await questionBank.filter(
    { source_batch_code: batchCode },
    "question_code",
    50,
    0
  );

  return Array.isArray(rows) ? rows.map(normalizePreviewQuestion) : [];
}

function normalizePreviewResponse(result) {
  if (!result || !result.ok) return result;
  const batch = result.batch || null;
  const questions = Array.isArray(result.questions)
    ? result.questions.map(normalizePreviewQuestion)
    : [];
  return { ok: true, batch, questions };
}

export async function importQuestionMaterial(payload) {
  try {
    const response = await base44.functions.invoke("importQuestionMaterial", payload);
    return unwrap(response);
  } catch (error) {
    const data = error?.response?.data;
    const firstValidation = Array.isArray(data?.errors) ? data.errors[0] : null;
    const detail = firstValidation?.message || data?.message || data?.error || error?.message || "import_failed";
    const wrapped = new Error(detail);
    wrapped.code = data?.error || "import_failed";
    wrapped.details = data?.errors || null;
    throw wrapped;
  }
}

export async function manageQuestionMaterial(operation, batchCode = undefined) {
  const response = await base44.functions.invoke("manageQuestionMaterial", {
    operation,
    ...(batchCode ? { batchCode } : {}),
  });
  const result = unwrap(response);
  if (operation !== "preview") return result;

  const normalized = normalizePreviewResponse(result);
  if (!needsDirectAdminPreviewFallback(normalized)) return normalized;

  // Base44 Backend Function 배포가 프론트 소스보다 늦어져 구버전 preview 응답이
  // 정답 필드를 누락하는 경우, 관리자 RLS가 적용된 QuestionBank를 읽기 전용으로
  // 직접 조회해 미리보기만 복구합니다. 데이터 생성·수정·승인은 수행하지 않습니다.
  try {
    const directQuestions = await fetchAdminPreviewQuestionsDirectly(batchCode);
    if (directQuestions.length > 0) {
      return { ...normalized, questions: directQuestions, previewSource: "admin_entity_fallback" };
    }
  } catch {
    // 직접 조회가 허용되지 않거나 네트워크 오류가 나면 기존 Backend 응답을 유지합니다.
  }

  return normalized;
}

export async function listQuestions({
  batchCode,
  page,
  pageSize,
  gameType,
  language,
  difficulty,
  status,
  questionCode,
} = {}) {
  const response = await base44.functions.invoke("manageQuestionMaterial", {
    operation: "listQuestions",
    batchCode,
    page,
    pageSize,
    gameType,
    language,
    difficulty,
    status,
    questionCode,
  });
  return unwrap(response);
}

export async function searchQuestions({
  batchCode,
  query,
  page,
  pageSize,
  gameType,
  language,
  difficulty,
  status,
  questionCode,
} = {}) {
  const response = await base44.functions.invoke("manageQuestionMaterial", {
    operation: "searchQuestions",
    batchCode,
    query,
    page,
    pageSize,
    gameType,
    language,
    difficulty,
    status,
    questionCode,
  });
  return unwrap(response);
}

export async function getQuestionDetail({ questionRevisionKey } = {}) {
  const response = await base44.functions.invoke("manageQuestionMaterial", {
    operation: "getQuestionDetail",
    questionRevisionKey,
  });
  return unwrap(response);
}

export async function reviseQuestion({
  questionRevisionKey,
  question,
  answer,
  wrong1,
  wrong2,
  wrong3,
  meaning,
  pronunciation,
  example,
  exampleTranslation,
  hint,
  isActive,
  reason,
} = {}) {
  const response = await base44.functions.invoke("manageQuestionMaterial", {
    operation: "reviseQuestion",
    questionRevisionKey,
    question,
    answer,
    wrong1,
    wrong2,
    wrong3,
    meaning,
    pronunciation,
    example,
    exampleTranslation,
    hint,
    isActive,
    reason,
  });
  return unwrap(response);
}

export async function retireQuestion({ questionRevisionKey } = {}) {
  const response = await base44.functions.invoke("manageQuestionMaterial", {
    operation: "retireQuestion",
    questionRevisionKey,
  });
  return unwrap(response);
}

export async function fetchPracticeTypingQuestions({
  gameType,
  language = "korean",
  difficulty,
  count = 10,
  issuanceId = "",
}) {
  const response = await base44.functions.invoke("getPracticeTypingQuestions", {
    gameType,
    language,
    difficulty,
    count,
    issuanceId,
  });
  return unwrap(response);
}

export {
  normalizePreviewQuestion,
  normalizePreviewResponse,
  needsDirectAdminPreviewFallback,
  fetchAdminPreviewQuestionsDirectly,
};