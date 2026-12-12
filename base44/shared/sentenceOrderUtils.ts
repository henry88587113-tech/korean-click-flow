/**
 * 문장 나열(sentence_order) 게임 공통 유틸리티 (shared 단일 원본)
 *
 * 클라이언트와 Backend Function이 동일한 조각 파싱·판정·검증 로직을 사용합니다.
 * React, DOM, window, document, localStorage, Base44 Entity, SDK에 의존하지 않습니다.
 *
 * 핵심 규칙:
 * - question 필드는 슬래시 “/” 구분자로 섞인 문장 조각이다.
 * - answer는 올바른 완성 문장이며, 조각을 올바른 순서로 공백 1칸으로 연결한 것과 일치한다.
 * - answer를 공백 기준으로 다시 분리하지 않는다. 조각은 반드시 question을 “/”로 파싱한다.
 * - 학생용 game_type은 항상 “sentence_order”, level은 “beginner”로 정규화한다.
 * - source_batch_code, question_code, revision, original_file_name 등 출처 추적 정보는 유지한다.
 */

export interface SentencePiece {
  /** 조각 인스턴스 고유 ID (같은 문장 안에서 동일 단어 반복 시에도 안전) */
  piece_instance_id: string;
  /** 화면 표시값 (원래 문장부호 유지) */
  text: string;
}

export interface SelectionState {
  available: SentencePiece[];
  selected: SentencePiece[];
}

export interface SentenceOrderJudgment {
  isCorrect: boolean;
  userAnswer: string;
  correctAnswer: string;
  normalizedUserAnswer: string;
  normalizedCorrectAnswer: string;
  errorType: "none" | "empty" | "word_order" | "other";
  errorDetail: string;
  explanation: string;
  /** 실제로 일치한 정답 문장 (정답 시에만 의미 있음) */
  matched_answer: string;
  /** 일치 종류: primary(공식 answer) | accepted(추가 인정 정답) | flexible(한국어 유연 어순) | none(오답·빈 선택) */
  matched_answer_type: "primary" | "accepted" | "flexible" | "none";
}

/**
 * question을 “/” 기준으로 분리한다.
 * - 각 조각 앞뒤 공백 제거
 * - 빈 조각 제거
 * - 원래 문장부호 유지
 */
export function parsePiecesFromQuestion(question: unknown): string[] {
  return String(question ?? "")
    .split("/")
    .map((piece) => piece.normalize("NFKC").trim())
    .filter((piece) => piece.length > 0);
}

/**
 * 판정 전 정규화.
 * - Unicode NFKC
 * - 모든 일반 공백 제거 (띄어쓰기 차이 무시)
 * - 일반 문장부호 제거 (. ! ? , : ; ~ … 및 전각 변형)
 * - 한글 글자·단어·순서는 변경하지 않음
 */
export function normalizeForJudge(value: unknown): string {
  const s = String(value ?? "").normalize("NFKC").trim();
  // 모든 공백 제거
  const noSpace = s.replace(/\s+/g, "");
  // 일반 문장부호 제거
  return noSpace.replace(/[.!?,;:~…．！？，；：～]/g, "");
}

/**
 * 선택한 조각 순서대로 한 칸의 공백으로 연결하여 user_answer를 만든다.
 */
export function buildUserAnswerFromOrder(order: string[] | SentencePiece[]): string {
  const texts = Array.isArray(order)
    ? order.map((item) => (typeof item === "string" ? item : item?.text ?? ""))
    : [];
  return texts.join(" ").trim();
}

/**
 * 문장 조각 인스턴스를 생성한다.
 * 같은 문장 안에서 동일 단어가 반복되어도 piece_instance_id로 구분된다.
 */
export function createPieceInstances(
  parts: string[],
  questionIndex: number
): SentencePiece[] {
  return parts.map((text, partIndex) => ({
    piece_instance_id: `q${questionIndex}-p${partIndex}`,
    text: String(text ?? ""),
  }));
}

/**
 * 초기 선택 상태: 모든 조각이 선택 영역 위쪽(available)에 있고 아래쪽(selected)은 비어 있다.
 */
export function createInitialSelection(pieces: SentencePiece[]): SelectionState {
  return { available: [...pieces], selected: [] };
}

/**
 * 위쪽 조각 클릭 → 아래쪽 선택 영역으로 이동.
 * 이미 판정 잠금 상태이거나 피드백 표시 중이면 무시한다(호출侧에서 가드).
 */
export function selectPiece(state: SelectionState, pieceInstanceId: string): SelectionState {
  const piece = state.available.find((p) => p.piece_instance_id === pieceInstanceId);
  if (!piece) return state;
  return {
    available: state.available.filter((p) => p.piece_instance_id !== pieceInstanceId),
    selected: [...state.selected, piece],
  };
}

/**
 * 아래쪽 조각 클릭 → 다시 위쪽으로 복귀.
 */
export function deselectPiece(state: SelectionState, pieceInstanceId: string): SelectionState {
  const piece = state.selected.find((p) => p.piece_instance_id === pieceInstanceId);
  if (!piece) return state;
  return {
    available: [...state.available, piece],
    selected: state.selected.filter((p) => p.piece_instance_id !== pieceInstanceId),
  };
}

/**
 * “다시 배열” — 현재 문제의 선택만 초기화한다.
 */
export function resetSelection(state: SelectionState): SelectionState {
  if (state.selected.length === 0) return state;
  return {
    available: [...state.available, ...state.selected],
    selected: [],
  };
}

/**
 * 모든 조각이 선택 영역으로 이동했는지 확인.
 */
export function isAllSelected(state: SelectionState): boolean {
  return state.available.length === 0 && state.selected.length > 0;
}

/**
 * “정답 확인” 활성화 조건 — 모든 조각이 선택되어 있어야 한다.
 */
export function canSubmit(state: SelectionState): boolean {
  return isAllSelected(state);
}

// ============================================================
// 한국어 sentence_order 유연 어순(flexible order) 지원 (runtime 전용)
// ============================================================
//
// CSV/QuestionBank/accepted_answers는 일절 수정하지 않고, runtime 판정에서만
// 한국어 자연스러운 어순 변형을 추가 정답으로 인정한다.
// - language==="korean" && gameType==="sentence_order" 일 때만 적용.
// - 학생 답안은 원본 pieces를 정확히 한 번씩 모두 사용해야 한다.
// - correct_answer 기준 마지막 종결 서술어 조각은 반드시 마지막이어야 한다.
// - non-final 조각에 연결형 어미(clause) 조각이 하나라도 있으면 flexible 미적용(fail-closed).
// - clause가 없는 단순 명사구/부사구 문장에서만 non-final scrambling을 허용한다.

const KOREAN_CONNECTIVE_SUFFIXES = [
  "아서", "어서", "여서",
  "으니까", "니까",
  "기 때문에", "때문에",
  "지만", "으나",
  "은데", "는데", "ㄴ데",
  "면서", "으면서",
  "으면", "면",
  "으려고", "려고",
  "기 전에", "전에",
  "고 나서", "나서",
  "다가",
  "는데도",
  "거든",
  "고",
  "러",
];

/**
 * 조각이 한국어 연결형 어미로 끝나는 clause piece인지 판정한다.
 * 보수 정책:
 * - 가장 긴 접미사를 우선 매칭한다(예: "고 나서" > "서").
 * - -고/-러는 단일 명사(예: 사고, 달러) 오탐 방지를 위해
 *   정규화(공백·문장부호 제거) 길이 4 미만이면 clause로 분류하지 않는다.
 */
function isKoreanClausePiece(pieceText: unknown): boolean {
  const n = normalizeForJudge(pieceText);
  if (!n) return false;
  let matched = "";
  for (const suf of KOREAN_CONNECTIVE_SUFFIXES) {
    if (n.length >= suf.length && n.endsWith(suf) && suf.length > matched.length) {
      matched = suf;
    }
  }
  // 축약형 -서 연결절(-아서/-어서/-여서 축약: 와서, 가서, 해서, 아파서, 막혀서, …라고 해서 등) 보강 감지.
  // -에서(처소격 명사구)는 clause로 오인하지 않는다. 보수 fail-closed 보강.
  if (!matched && n.length >= 2 && n.endsWith("서") && !n.endsWith("에서")) {
    return true;
  }
  if (!matched) return false;
  if ((matched === "고" || matched === "러") && n.length < 4) return false;
  return true;
}

/**
 * 한국어 sentence_order 유연 어순 판정.
 * primary/accepted 불일치 시 호출되며, 안전한 scrambling만 정답으로 인정한다.
 */
function judgeKoreanFlexibleOrder(params: {
  selectedTexts: string[];
  pieces: string[];
  correctAnswer: string;
}): boolean {
  const { selectedTexts, pieces, correctAnswer } = params;
  if (!Array.isArray(pieces) || pieces.length < 2) return false;
  if (!Array.isArray(selectedTexts) || selectedTexts.length !== pieces.length) return false;

  // F1. 조각 무결성: 정규화 multiset 일치 (누락/추가/중복/내부변경 → FALSE)
  const selNorm = selectedTexts.map((t) => normalizeForJudge(t)).filter((x) => x.length > 0).sort();
  const pieceNorm = pieces.map((p) => normalizeForJudge(p)).filter((x) => x.length > 0).sort();
  if (selNorm.length !== pieceNorm.length) return false;
  for (let i = 0; i < selNorm.length; i += 1) {
    if (selNorm[i] !== pieceNorm[i]) return false;
  }

  // 원본 정답 순서 식별 → 종결 서술어(final) 조각 확정
  const correctOrder = findCorrectOrderFromAnswer(pieces, correctAnswer);
  if (!correctOrder) return false;
  const finalPiece = correctOrder[correctOrder.length - 1];
  const finalNorm = normalizeForJudge(finalPiece);

  // F2. 학생 답안의 마지막 조각이 종결 서술어여야 함
  const selLastNorm = normalizeForJudge(selectedTexts[selectedTexts.length - 1]);
  if (!finalNorm || selLastNorm !== finalNorm) return false;

  // F3/F4. non-final 조각 중 clause piece가 하나라도 있으면 fail-closed (flexible 미적용)
  const nonFinalPieces = correctOrder.slice(0, correctOrder.length - 1);
  for (const p of nonFinalPieces) {
    if (isKoreanClausePiece(p)) return false;
  }

  // 통과: non-final 자유 scrambling 허용, final 고정
  return true;
}

/**
 * 정답 판정.
 * 학생이 선택한 조각을 선택 순서대로 한 칸의 공백으로 연결하여 user_answer를 만들고,
 * 공식 answer와 정규화 후 비교한다.
 *
 * 한국어 sentence_order인 경우, primary/accepted 불일치 시 보수 규칙으로
 * 유연 어순(flexible) 정답을 추가 인정한다. pieces/language/gameType를 전달하지 않으면
 * 기존과 완전히 동일하게 동작한다(기존 호출자 호환).
 */
export function judgeSentenceOrder(params: {
  selectedOrder: string[] | SentencePiece[];
  correctAnswer: string;
  /** 추가 인정 정답 목록(공식 answer 제외, 정규화 기준 중복 제거된 것). */
  acceptedAnswers?: string[];
  /** sentence_order 유연 어순 판정용 원본 조각 목록(선택). */
  pieces?: string[];
  /** 언어 코드(선택). "korean"일 때만 flexible 적용. */
  language?: string;
  /** 게임 타입(선택). "sentence_order"일 때만 flexible 적용. */
  gameType?: string;
}): SentenceOrderJudgment {
  const userAnswer = buildUserAnswerFromOrder(params.selectedOrder);
  const normalizedUserAnswer = normalizeForJudge(userAnswer);
  const normalizedCorrectAnswer = normalizeForJudge(params.correctAnswer);
  const acceptedList = Array.isArray(params.acceptedAnswers) ? params.acceptedAnswers : [];

  if (normalizedUserAnswer === "") {
    return {
      isCorrect: false,
      userAnswer,
      correctAnswer: params.correctAnswer,
      normalizedUserAnswer,
      normalizedCorrectAnswer,
      errorType: "empty",
      errorDetail: "선택한 조각이 없습니다.",
      explanation: "모든 조각을 선택해 주세요.",
      matched_answer: "",
      matched_answer_type: "none",
    };
  }

  if (normalizedUserAnswer === normalizedCorrectAnswer) {
    return {
      isCorrect: true,
      userAnswer,
      correctAnswer: params.correctAnswer,
      normalizedUserAnswer,
      normalizedCorrectAnswer,
      errorType: "none",
      errorDetail: "문장 순서가 정확합니다.",
      explanation: "정답입니다.",
      matched_answer: params.correctAnswer,
      matched_answer_type: "primary",
    };
  }

  // 추가 인정 정답과 일치하면 정답(공식 answer와는 다른 순서지만 문법적으로 인정).
  for (const accepted of acceptedList) {
    if (normalizeForJudge(accepted) === normalizedUserAnswer) {
      return {
        isCorrect: true,
        userAnswer,
        correctAnswer: params.correctAnswer,
        normalizedUserAnswer,
        normalizedCorrectAnswer,
        errorType: "none",
        errorDetail: "문법적으로 인정된 정답 순서입니다.",
        explanation: "문법적으로 인정된 정답입니다.",
        matched_answer: accepted,
        matched_answer_type: "accepted",
      };
    }
  }

  // 한국어 sentence_order 유연 어순(flexible) 판정 — runtime 전용, 보수 fail-closed.
  const language = String(params.language ?? "").toLowerCase();
  const gameType = String(params.gameType ?? "").toLowerCase();
  if (
    language === "korean" &&
    gameType === "sentence_order" &&
    Array.isArray(params.pieces) &&
    params.pieces.length >= 2
  ) {
    const selectedTexts = (Array.isArray(params.selectedOrder) ? params.selectedOrder : [])
      .map((item) => (typeof item === "string" ? item : (item as SentencePiece)?.text ?? ""));
    if (
      judgeKoreanFlexibleOrder({
        selectedTexts,
        pieces: params.pieces as string[],
        correctAnswer: params.correctAnswer,
      })
    ) {
      return {
        isCorrect: true,
        userAnswer,
        correctAnswer: params.correctAnswer,
        normalizedUserAnswer,
        normalizedCorrectAnswer,
        errorType: "none",
        errorDetail: "한국어 자연스러운 어순으로 인정된 정답입니다.",
        explanation: "한국어 어순 변형이 인정된 정답입니다.",
        matched_answer: userAnswer,
        matched_answer_type: "flexible",
      };
    }
  }

  return {
    isCorrect: false,
    userAnswer,
    correctAnswer: params.correctAnswer,
    normalizedUserAnswer,
    normalizedCorrectAnswer,
    errorType: "word_order",
    errorDetail: "문장 순서가 다릅니다.",
    explanation: "올바른 문장 순서와 다릅니다.",
    matched_answer: "",
    matched_answer_type: "none",
  };
}

/**
 * 조각들을 올바른 순서(correct_order)로 배열한다.
 * 조각을 선택 순서대로 공백 1칸으로 연결한 결과가 answer와 정규화 후 일치하는 순열을 찾는다.
 *
 * 접두사 가지치기 백트래킹으로 접두사가 겹치는 조각(예: "안녕" / "안녕하세요.")도
 * 정확히 처리하며, 큰 n에서도 빠르게 동작한다.
 * 일치하는 순열이 없으면 null을 반환한다.
 */
export function findCorrectOrderFromAnswer(
  pieces: string[],
  answer: string
): string[] | null {
  if (!Array.isArray(pieces) || pieces.length < 2) return null;
  const normAnswer = normalizeForJudge(answer);
  if (!normAnswer) return null;

  const normPieces = pieces.map((p) => normalizeForJudge(p));
  const used = new Array(pieces.length).fill(false);
  const order: string[] = [];

  function backtrack(prefix: string): boolean {
    if (order.length === pieces.length) {
      return prefix === normAnswer;
    }
    for (let i = 0; i < pieces.length; i += 1) {
      if (used[i]) continue;
      const np = normPieces[i];
      if (!np) continue;
      // 정규화가 모든 공백을 제거하므로 조각도 공백 없이 이어붙인다.
      const candidate = order.length === 0 ? np : `${prefix}${np}`;
      if (normAnswer.startsWith(candidate)) {
        used[i] = true;
        order.push(pieces[i]);
        if (backtrack(candidate)) return true;
        order.pop();
        used[i] = false;
      }
    }
    return false;
  }

  if (backtrack("")) return order;
  return null;
}

/**
 * 섞인 조각 순서가 정답 순서와 동일한지 확인 (동일하면 게임으로 부적합).
 */
export function isShuffledDifferentFromCorrect(
  shuffled: string[],
  correctOrder: string[]
): boolean {
  if (!Array.isArray(shuffled) || !Array.isArray(correctOrder)) return false;
  if (shuffled.length !== correctOrder.length) return true;
  for (let i = 0; i < shuffled.length; i += 1) {
    if (normalizeForJudge(shuffled[i]) !== normalizeForJudge(correctOrder[i])) {
      return true;
    }
  }
  return false;
}

export interface SentenceOrderRowValidation {
  ok: boolean;
  errors: string[];
  pieces: string[];
  correctOrder: string[] | null;
}

/**
 * 문장 나열 문제 1행 유효성 검사.
 *
 * 조건:
 * - language_type=korean, level=beginner, game_type=sentence_order (호출侧에서 metadata 검증)
 * - question 필수, answer 필수, meaning 필수
 * - 슬래시로 나눈 조각 2개 이상
 * - 빈 조각 없음
 * - 같은 문장 안의 조각 중복 없음
 * - 모든 조각을 한 번씩 배열해 answer를 만들 수 있음
 * - 정답 문장이 처음부터 question 순서와 동일하지 않음
 */
export function validateSentenceOrderRow(params: {
  question: string;
  answer: string;
  meaning: string;
}): SentenceOrderRowValidation {
  const errors: string[] = [];
  const question = String(params?.question ?? "").trim();
  const answer = String(params?.answer ?? "").trim();
  const meaning = String(params?.meaning ?? "").trim();

  if (!question) errors.push("question이 비어 있습니다.");
  if (!answer) errors.push("answer가 비어 있습니다.");
  if (!meaning) errors.push("meaning이 비어 있습니다.");

  const pieces = parsePiecesFromQuestion(question);
  if (pieces.length < 2) {
    errors.push("슬래시로 나눈 조각이 2개 이상이어야 합니다.");
  }

  // 같은 문장 안의 조각 중복 검사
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

  let correctOrder: string[] | null = null;
  if (answer && pieces.length >= 2) {
    correctOrder = findCorrectOrderFromAnswer(pieces, answer);
    if (!correctOrder) {
      errors.push("조각을 배열해 answer를 만들 수 없습니다.");
    } else if (!isShuffledDifferentFromCorrect(pieces, correctOrder)) {
      errors.push("정답 문장이 처음부터 question 순서와 동일합니다.");
    }
  }

  return { ok: errors.length === 0, errors, pieces, correctOrder };
}

/**
 * 정규화된 answer 기준으로 중복 문제를 제거한다 (활성 전체 풀에서 answer 중복 제거).
 */
export function dedupeByAnswer<T extends { answer?: string }>(records: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const record of records) {
    const key = normalizeForJudge(record?.answer);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(record);
  }
  return result;
}

// ============================================================
// 복수 정답(accepted_answers) 지원
// ============================================================

/**
 * accepted_answers CSV 셀 값을 "||" 구분자로 분리한다.
 * - Unicode NFKC 정규화
 * - 앞뒤 공백 제거
 * - 빈 항목 제거
 *
 * 반환은 원문 문자열 배열이며, 중복 제거는 normalizeAcceptedAnswers에서 수행한다.
 */
export function parseAcceptedAnswersCell(value: unknown): string[] {
  const raw = String(value ?? "").normalize("NFKC");
  return raw
    .split("||")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * accepted_answers 후보에서 공식 answer와 동일한 것, 서로 중복되는 것을 제거해
 * "추가 인정 정답" 목록을 만든다.
 * - answer는 자동으로 정답 목록의 primary가 되므로 추가 목록에서는 제외.
 * - 정규화(normalizeForJudge) 기준으로 중복을 판정해 띄어쓰기·문장부호 차이를 무시.
 * - 반환은 원문(트림만 수행) 문자열 배열.
 */
export function normalizeAcceptedAnswers(answer: string, rawAccepted: string[]): string[] {
  const answerKey = normalizeForJudge(answer);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const candidate of rawAccepted) {
    const key = normalizeForJudge(candidate);
    if (!key) continue;
    if (key === answerKey) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(String(candidate).trim());
  }
  return result;
}

/**
 * 하나의 후보 문장이 pieces를 모두 정확히 한 번씩 사용해 만들 수 있는지 확인한다.
 * - findCorrectOrderFromAnswer를 재사용: 각 조각 인스턴스를 정확히 한 번씩 사용하는
 *   순열 중 정규화 후 후보와 일치하는 것이 존재하면 true.
 * - 조각 누락 / 추가 / 중복 사용 / 내용 변경은 모두 순열 불가능으로 false.
 * - 동일 조각이 중복된 문장도 인스턴스 단위 사용 횟수로 정확 판정.
 */
export function canBuildFromPieces(pieces: string[], candidate: string): boolean {
  if (!Array.isArray(pieces) || pieces.length < 2) return false;
  const candidateTrimmed = String(candidate ?? "").trim();
  if (!candidateTrimmed) return false;
  return findCorrectOrderFromAnswer(pieces, candidateTrimmed) !== null;
}