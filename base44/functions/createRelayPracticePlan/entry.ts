import { createClientFromRequest } from "npm:@base44/sdk";
import {
  RELAY_PER_GAME_QUESTIONS,
  RELAY_PER_GAME_MAX_SCORE,
  RELAY_SUPPORTED_GAMES,
  allocateRelayQuestionCounts,
} from "../../shared/relayPracticeContract.ts";
import { sanitizeFillBlankQuestionForClient, parseJsonPayload } from "../../shared/fillBlankJudge.ts";
import { sanitizeTikitakaQuestionForClient } from "../../shared/tikitakaJudge.ts";
import { sanitizeListeningQuestionForClient } from "../../shared/listeningJudge.ts";
import { sanitizeDictationQuestionForClient } from "../../shared/dictationJudge.ts";
import { normalizeForJudge, dedupeByAnswer } from "../../shared/sentenceOrderUtils.ts";
import { consumeSentenceOrderQuestions } from "../../shared/sentenceOrderSeen.ts";
import {
  buildWordMatchRelayPool,
  wordMatchPublicFromRelayPoolEntry,
} from "../../shared/wordMatchJudge.ts";
import {
  parseWordPuzzlePayload,
  buildWordPuzzleRelayQuestions,
} from "../../shared/wordPuzzleUtils.ts";

const RELAY_LANGUAGE = "korean";
const ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const j = random[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

async function fetchActiveBatchCodes(base44: any, gameType: string, difficulty: string) {
  const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
    { game_type: gameType, language: RELAY_LANGUAGE, difficulty, status: "active" },
    "-activated_at",
    500,
    0,
    ["batch_code", "original_file_name"]
  );
  const codes: string[] = [];
  const fileByBatch = new Map<string, string>();
  for (const b of (batches as Record<string, unknown>[])) {
    const code = String(b.batch_code ?? "");
    if (!code) continue;
    codes.push(code);
    fileByBatch.set(code, String(b.original_file_name ?? ""));
  }
  return { codes, fileByBatch };
}

async function fetchPublishedRecords(
  base44: any,
  gameType: string,
  difficulty: string,
  batchCodes: string[]
) {
  if (batchCodes.length === 0) return [];
  return await base44.asServiceRole.entities.QuestionBank.filter(
    {
      game_type: gameType,
      language: RELAY_LANGUAGE,
      difficulty,
      status: "published",
      source_batch_code: { $in: batchCodes },
    },
    "-created_at",
    5000,
    0,
    [
      "question_code",
      "revision",
      "game_type",
      "public_payload_json",
      "secret_answer_payload_json",
      "source_batch_code",
    ]
  );
}

// ===== 게임별 풀 구성(내부 판정용 필드 포함) — getPracticeTypingQuestions와 동일 기준 =====

function buildTypingPool(records: Record<string, unknown>[]): Record<string, unknown>[] {
  const pool: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    const pub = parseJsonPayload(r.public_payload_json);
    if (!pub) continue;
    const sentence = String(pub.prompt || pub.verb_prompt || "").normalize("NFKC").trim();
    if (!sentence) continue;
    const code = String(r.question_code ?? "");
    if (!code || seen.has(code)) continue;
    seen.add(code);
    pool.push({
      question_code: code,
      revision: Number(r.revision) || 0,
      game_type: "typing",
      source_batch_code: String(r.source_batch_code ?? ""),
      sentence,
      meaning: String(pub.meaning ?? ""),
      pronunciation: String(pub.pronunciation ?? ""),
      pronunciation_symbol: String(pub.pronunciation_symbol ?? ""),
    });
  }
  return pool;
}

// typing fallback: 단판(usePracticeTypingQuestions)과 동일 정책.
// 활성 published typing 문제가 정확히 0개일 때만 intermediate/advanced 하드코딩 10문장 fallback 허용.
// (1~9개는 부족(insufficient) 처리 — fallback 사용 안 함, 단판과 정합)
// 문장은 단판 src/pages/TypingGame{Intermediate,Advanced}.jsx SENTENCES 와 동일 소스.
const TYPING_FALLBACK_SENTENCES: Record<string, string[]> = {
  intermediate: [
    "오늘 저녁에 같이 밥 먹을래요?",
    "지금 지하철을 타고 가는 중이에요.",
    "주말에는 보통 집에서 쉬어요.",
    "이 근처에 맛있는 식당이 있어요?",
    "회의가 끝나면 바로 연락드릴게요.",
    "생각보다 시간이 오래 걸렸어요.",
    "비가 올 것 같으니 우산을 챙기세요.",
    "저는 매운 음식을 잘 먹지 못해요.",
    "약속 시간보다 조금 늦을 것 같아요.",
    "다음 주에 다시 이야기해도 괜찮아요?",
  ],
  advanced: [
    "생각해 보고 다시 연락드려도 될까요?",
    "제가 말씀드린 의도는 그게 아니었어요.",
    "아무래도 오늘은 일찍 들어가야 할 것 같아요.",
    "시간이 괜찮으시면 잠깐 이야기 나눌 수 있을까요?",
    "그렇게까지 걱정하지 않으셔도 될 것 같아요.",
    "예상했던 것보다 결과가 훨씬 잘 나왔어요.",
    "제가 잘못 이해한 부분이 있다면 말씀해 주세요.",
    "상황을 조금 더 지켜본 뒤에 결정하는 게 좋겠어요.",
    "갑자기 일정이 변경돼서 미리 연락드리지 못했어요.",
    "서로의 입장을 충분히 이해하고 이야기했으면 좋겠어요.",
  ],
};

function buildTypingFallbackPool(difficulty: string): Record<string, unknown>[] {
  const sentences = TYPING_FALLBACK_SENTENCES[difficulty] || [];
  return sentences.map((sentence, i) => ({
    question_code: `fb_typing_${difficulty}_${String(i + 1).padStart(2, "0")}`,
    revision: 1,
    game_type: "typing",
    source_batch_code: "fallback_typing",
    sentence,
    meaning: "",
    pronunciation: "",
    pronunciation_symbol: "",
  }));
}

function buildSentenceOrderPool(records: Record<string, unknown>[]): Record<string, unknown>[] {
  const pool: Record<string, unknown>[] = [];
  for (const r of records) {
    const pub = parseJsonPayload(r.public_payload_json);
    const sec = parseJsonPayload(r.secret_answer_payload_json);
    if (!pub || !sec) continue;
    const segments = Array.isArray(pub.shuffled_segments) ? pub.shuffled_segments : [];
    const parts = segments.map((s: unknown) => String(s ?? "")).filter((s: string) => s.length > 0);
    const answer = String(sec.correct_answer ?? "");
    if (parts.length < 2 || !answer) continue;
    // 단판(getPracticeTypingQuestions)과 동일하게 accepted_answers를 파싱해 클라이언트 판정에 사용한다.
    const acceptedAll = Array.isArray(sec.accepted_answers) ? (sec.accepted_answers as unknown[]) : [];
    const answerKey = normalizeForJudge(answer);
    const accepted_answers = acceptedAll
      .map((a) => String(a ?? ""))
      .filter((a) => a.trim().length > 0 && normalizeForJudge(a) !== answerKey);
    pool.push({
      question_code: String(r.question_code ?? ""),
      revision: Number(r.revision) || 0,
      game_type: "sentence_order",
      source_batch_code: String(r.source_batch_code ?? ""),
      parts,
      answer,
      accepted_answers,
      meaning: String(pub.meaning ?? ""),
      hint: String(pub.hint ?? ""),
      pronunciation: String(pub.pronunciation ?? ""),
      pronunciation_symbol: String(pub.pronunciation_symbol ?? ""),
    });
  }
  return dedupeByAnswer(pool as Array<{ answer: string }>) as Record<string, unknown>[];
}

function buildFourChoicePool(
  records: Record<string, unknown>[],
  gameType: string
): Record<string, unknown>[] {
  const pool: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    const pub = parseJsonPayload(r.public_payload_json);
    const sec = parseJsonPayload(r.secret_answer_payload_json);
    if (!pub || !sec) continue;
    const prompt = String(pub.prompt ?? "").trim();
    const optionsRaw = Array.isArray(pub.options) ? pub.options : [];
    const options = optionsRaw.map((o: unknown) => String(o ?? "")).filter((o: string) => o.length > 0);
    const correctAnswer = String(sec.correct_answer ?? "").trim();
    const code = String(r.question_code ?? "");
    if (!prompt || !code || !correctAnswer || options.length !== 4) continue;
    const optKeys = new Set<string>();
    let hasDup = false;
    for (const o of options) {
      const k = o.replace(/\s+/g, "");
      if (!k || optKeys.has(k)) { hasDup = true; break; }
      optKeys.add(k);
    }
    if (hasDup) continue;
    if (!optKeys.has(correctAnswer.replace(/\s+/g, ""))) continue;
    if (seen.has(code)) continue;
    seen.add(code);
    pool.push({
      question_code: code,
      revision: Number(r.revision) || 0,
      game_type: gameType,
      source_batch_code: String(r.source_batch_code ?? ""),
      prompt,
      options,
      correct_answer: correctAnswer,
      meaning: String(pub.meaning ?? ""),
      hint: String(pub.hint ?? ""),
      example: String(pub.example ?? ""),
      example_translation: String(pub.example_translation ?? ""),
      pronunciation: String(pub.pronunciation ?? ""),
      pronunciation_symbol: String(pub.pronunciation_symbol ?? ""),
    });
  }
  return pool;
}

function buildDictationPool(records: Record<string, unknown>[]): Record<string, unknown>[] {
  const pool: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    const pub = parseJsonPayload(r.public_payload_json);
    const sec = parseJsonPayload(r.secret_answer_payload_json);
    if (!pub || !sec) continue;
    const prompt = String(pub.prompt ?? "").trim();
    const correctAnswer = String(sec.correct_answer ?? "").trim();
    const code = String(r.question_code ?? "");
    if (!prompt || !code || !correctAnswer) continue;
    if (seen.has(code)) continue;
    seen.add(code);
    pool.push({
      question_code: code,
      revision: Number(r.revision) || 0,
      game_type: "listening_dictation",
      source_batch_code: String(r.source_batch_code ?? ""),
      prompt,
      correct_answer: correctAnswer,
      meaning: String(pub.meaning ?? ""),
      hint: String(pub.hint ?? ""),
      pronunciation: String(pub.pronunciation ?? ""),
      pronunciation_symbol: String(pub.pronunciation_symbol ?? ""),
    });
  }
  return pool;
}

// 동사 타이핑(verb_typing): 단판과 동일하게 샘플 배치(beginner, draft)에서 조회.
// 클라이언트 판정(gradeVerbTyping)용 correct_answer/accepted_answers를 포함한다.
const VERB_TYPING_SAMPLE_BATCH = "verb_typing_korean_beginner__v1";

function buildVerbTypingPool(records: Record<string, unknown>[]): Record<string, unknown>[] {
  const pool: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    const pub = parseJsonPayload(r.public_payload_json);
    const sec = parseJsonPayload(r.secret_answer_payload_json);
    if (!pub || !sec) continue;
    const correctAnswer = String(sec.correct_answer ?? "").trim();
    const code = String(r.question_code ?? "");
    if (!correctAnswer || !code || seen.has(code)) continue;
    seen.add(code);
    pool.push({
      question_code: code,
      revision: Number(r.revision) || 0,
      game_type: "verb_typing",
      source_batch_code: String(r.source_batch_code ?? VERB_TYPING_SAMPLE_BATCH),
      verb_prompt: String(pub.verb_prompt ?? ""),
      prompt_translation: String(pub.prompt_translation ?? ""),
      verb_base: String(pub.verb_base ?? ""),
      requested_form: String(pub.requested_form ?? ""),
      answer_translation: String(pub.answer_translation ?? ""),
      correct_answer: correctAnswer,
      accepted_answers: Array.isArray(sec.accepted_answers)
        ? (sec.accepted_answers as unknown[]).map((a) => String(a ?? ""))
        : [],
    });
  }
  return pool;
}

// 맞는 문장·틀린 문장 찾기(wrong_sentence): 서버 판정(judgeWrongSentenceAnswer).
// 공개 필드만 포함하고 correct_answer는 미포함(판정 후 서버가 반환).
function buildWrongSentencePool(records: Record<string, unknown>[]): Record<string, unknown>[] {
  const pool: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    const pub = parseJsonPayload(r.public_payload_json);
    if (!pub) continue;
    const code = String(r.question_code ?? "");
    const options = Array.isArray(pub.options)
      ? (pub.options as unknown[]).map((o) => String(o ?? "").trim()).filter(Boolean)
      : [];
    if (!code || options.length !== 4 || seen.has(code)) continue;
    seen.add(code);
    pool.push({
      question_code: code,
      revision: Number(r.revision) || 1,
      game_type: "wrong_sentence",
      source_batch_code: String(r.source_batch_code ?? ""),
      instruction: String(pub.instruction ?? pub.display_instruction ?? ""),
      question_mode: String(pub.question_mode ?? "find_wrong"),
      options,
      corrected_sentence: String(pub.corrected_sentence ?? ""),
      translation: String(pub.translation ?? ""),
      pronunciation: String(pub.pronunciation ?? ""),
      explanation: String(pub.explanation ?? ""),
    });
  }
  return pool;
}

// 낱말 퍼즐(word_puzzle) pool — 1 pool entry = 퍼즐판 1 record(10단어).
// public+secret payload를 서버에서 파싱해 레이아웃 검증을 통과한 퍼즐만 담는다.
// DTO 변환(buildWordPuzzleRelayQuestions)은 할당 단계에서 1판 → 10 word DTO로 확장한다.
function buildWordPuzzleRelayPool(
  records: Record<string, unknown>[]
): Record<string, unknown>[] {
  const pool: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  for (const r of records) {
    const code = String(r.question_code ?? "");
    if (!code || seen.has(code)) continue;
    const parsed = parseWordPuzzlePayload(
      parseJsonPayload(r.public_payload_json),
      parseJsonPayload(r.secret_answer_payload_json)
    );
    if (!parsed) continue;
    seen.add(code);
    pool.push({
      question_code: code,
      revision: Number(r.revision) || 1,
      game_type: "word_puzzle",
      source_batch_code: String(r.source_batch_code ?? ""),
      parsed,
    });
  }
  return pool;
}

function buildPool(
  gameType: string,
  records: Record<string, unknown>[]
): Record<string, unknown>[] {
  switch (gameType) {
    case "typing":
      return buildTypingPool(records);
    case "sentence_order":
      return buildSentenceOrderPool(records);
    case "fill_blank":
    case "tikitaka":
    case "listening":
      return buildFourChoicePool(records, gameType);
    case "listening_dictation":
      return buildDictationPool(records);
    case "verb_typing":
      return buildVerbTypingPool(records);
    case "wrong_sentence":
      return buildWrongSentencePool(records);
    case "word_match":
      // word_match 전용 pool — public payload만 검증(pair_map 조회 없음), shared 격리 util 사용.
      return buildWordMatchRelayPool(records);
    case "word_puzzle":
      // word_puzzle 전용 pool — 1 entry = 퍼즐판 1 record(10단어). secret은 DTO에 노출되지 않는다.
      return buildWordPuzzleRelayPool(records);
    default:
      return [];
  }
}

// ===== 공개 DTO 변환(정답 비노출) =====
// typing: sentence(=화면 표시 프롬프트)는 공개, 별도 정답 필드 없음.
// sentence_order: parts(조각)만 공개, answer/accepted_answers 제거.
// fill_blank/tikitaka/listening: 공개 options 구조 사용, correct_answer/secret 제거(공유 sanitize).
// listening_dictation: prompt(TTS용)만 공개, correct_answer 제거(공유 sanitize).
function toPublicQuestion(gameType: string, q: Record<string, unknown>): Record<string, unknown> {
  switch (gameType) {
    case "typing":
      return {
        question_code: q.question_code,
        revision: q.revision,
        game_type: "typing",
        source_batch_code: q.source_batch_code,
        sentence: q.sentence,
        meaning: q.meaning,
        pronunciation: q.pronunciation,
        pronunciation_symbol: q.pronunciation_symbol,
      };
    case "sentence_order":
      // 단판과 동일하게 클라이언트 판정용 answer/accepted_answers를 공개 DTO에 포함한다.
      // (sentence_order는 서버 판정 함수가 없고 단판과 동일한 judgeSentenceOrder 사용)
      return {
        question_code: q.question_code,
        revision: q.revision,
        game_type: "sentence_order",
        source_batch_code: q.source_batch_code,
        parts: q.parts,
        answer: q.answer,
        accepted_answers: q.accepted_answers,
        meaning: q.meaning,
        hint: q.hint,
        pronunciation: q.pronunciation,
        pronunciation_symbol: q.pronunciation_symbol,
      };
    case "fill_blank":
      return sanitizeFillBlankQuestionForClient(q);
    case "tikitaka":
      return sanitizeTikitakaQuestionForClient(q);
    case "listening":
      return sanitizeListeningQuestionForClient(q);
    case "listening_dictation":
      return sanitizeDictationQuestionForClient(q);
    case "verb_typing":
      // 단판과 동일하게 클라이언트 판정용 correct_answer/accepted_answers를 포함한다.
      return {
        question_code: q.question_code,
        revision: q.revision,
        game_type: "verb_typing",
        source_batch_code: q.source_batch_code,
        verb_prompt: q.verb_prompt,
        prompt_translation: q.prompt_translation,
        verb_base: q.verb_base,
        requested_form: q.requested_form,
        answer_translation: q.answer_translation,
        correct_answer: q.correct_answer,
        accepted_answers: q.accepted_answers,
      };
    case "wrong_sentence":
      // 서버 판정 게임 — correct_answer 미포함. 공개 필드만 전달(단판 DTO와 동일).
      return {
        question_code: q.question_code,
        revision: q.revision,
        game_type: "wrong_sentence",
        source_batch_code: q.source_batch_code,
        instruction: q.instruction,
        question_mode: q.question_mode,
        options: q.options,
        corrected_sentence: q.corrected_sentence,
        translation: q.translation,
        pronunciation: q.pronunciation,
        explanation: q.explanation,
      };
    case "word_match":
      // 서버 판정 게임 — pair_map(secret) 미포함. 공개 카드만 전달(shared 격리 util).
      return wordMatchPublicFromRelayPoolEntry(q);
    default:
      return {};
  }
}

export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
    const base44 = createClientFromRequest(req);

    // 게스트 차단 — 릴레이는 로그인 회원만
    let user;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    // 말문클릭은 한국어 전용
    const language = String(body.language ?? "").toLowerCase();
    if (language !== RELAY_LANGUAGE) return json({ ok: false, error: "korean_only" }, 400);

    const difficulty = String(body.difficulty ?? "").toLowerCase();
    if (!ALLOWED_DIFFICULTIES.has(difficulty)) return json({ ok: false, error: "invalid_difficulty" }, 400);

    const rawGames = body.selected_games;
    if (!Array.isArray(rawGames)) return json({ ok: false, error: "invalid_games" }, 400);

    const allocation = allocateRelayQuestionCounts(rawGames);
    if (!allocation.ok) return json({ ok: false, error: allocation.error }, 400);
    const counts = allocation.counts;

    const games = (rawGames as unknown[])
      .map((g) => String(g ?? "").toLowerCase())
      .filter((g) => g.length > 0);

    // 맞는 문장·틀린 문장 찾기는 중급만 지원(서버 판정 함수 judgeWrongSentenceAnswer가 intermediate 전용).
    // 클라이언트 자동 보정과 별개로 서버에서도 강제 거부.
    if (games.includes("wrong_sentence") && difficulty !== "intermediate") {
      return json({ ok: false, error: "wrong_sentence_intermediate_only" }, 400);
    }

    // 배분 결과로 각 게임별 문제 조회
    const usedCodes = new Set<string>(); // 릴레이 전체 중복 문제 방지(게임 간 question_code 충돌 안전망)
    const allocations: Record<string, unknown>[] = [];
    const shortages: Array<{ game_type: string; requested_count: number; available_count: number }> = [];

    for (let i = 0; i < games.length; i++) {
      const gameType = games[i];
      const requested = counts[i];
      // sentence_order(한국어): 사용자별 무중복 순환 출제(shared util). 단판과 동일 seen 풀 공유.
      // issuanceId가 없으면 아래 기존 buildPool 경로로 fall-through.
      if (gameType === "sentence_order") {
        const soIssuanceId = typeof body.issuanceId === "string" && body.issuanceId
          ? `${body.issuanceId}::sentence_order`
          : "";
        if (soIssuanceId) {
          const soRes = await consumeSentenceOrderQuestions({ base44, user, language: RELAY_LANGUAGE, difficulty, count: requested, issuanceId: soIssuanceId });
          if (soRes.ok && Array.isArray(soRes.questions) && soRes.questions.length === requested) {
            const soQuestions = soRes.questions.map((q: any) => toPublicQuestion("sentence_order", q));
            for (const q of soRes.questions) usedCodes.add(String((q as any).question_code ?? ""));
            allocations.push({ game_type: "sentence_order", question_count: requested, questions: soQuestions });
            continue;
          }
          // seen 실패(CAS 충돌 등) → 릴레이 전체 시작 거부(shortage)
          shortages.push({ game_type: gameType, requested_count: requested, available_count: 0 });
          continue;
        }
      }
      let pool: Record<string, unknown>[];
      // 모든 게임(verb_typing 포함) 동일 경로: 요청 난이도의 active QuestionMaterialBatch +
      // published QuestionBank 에서 조회. 단판(getVerbTypingSampleQuestions)과 동일 SOURCE OF TRUTH.
      // verb_typing beginner-only 하드코딩(VERB_TYPING_SAMPLE_BATCH 고정) 제거.
      {
        // word_match는 beginner / intermediate_advanced 배치만 존재한다(중·고급 통합).
        // word_puzzle은 3단계 분리(beginner/intermediate/advanced)되어 요청 난이도를 그대로 사용한다.
        const fetchDifficulty =
          gameType === "word_match" && difficulty !== "beginner"
            ? "intermediate_advanced"
            : difficulty;
        const { codes: batchCodes } = await fetchActiveBatchCodes(base44, gameType, fetchDifficulty);
        const records = await fetchPublishedRecords(base44, gameType, fetchDifficulty, batchCodes);
        pool = buildPool(gameType, records as Record<string, unknown>[]);
      }
      // typing fallback: 활성 published 문제가 정확히 0개일 때만 intermediate/advanced 하드코딩 10문장 사용.
      // 단판(usePracticeTypingQuestions)과 동일 정책 — 1~9개는 fallback 없이 부족(shortage) 처리.
      if (gameType === "typing" && pool.length === 0 && (difficulty === "intermediate" || difficulty === "advanced")) {
        pool = buildTypingFallbackPool(difficulty);
      }
      // 배치 inactive 제외: active 배치 코드만 사용. retired/draft 문제 제외: status=published 필터.
      // 난이도 불일치 제외: difficulty 필터로 동일 난이도만(모든 게임 동일).

      // word_puzzle — 1 pool entry = 퍼즐판 1개(10단어). 퍼즐판 1개를 선택해
      // 10 word DTO로 확장하면 릴레이 공통 계약(게임당 10문제·최대 100점)과 정확히 일치한다.
      if (gameType === "word_puzzle") {
        pool = pool.filter((q) => !usedCodes.has(String(q.question_code ?? "")));
        if (pool.length < 1) {
          shortages.push({ game_type: gameType, requested_count: requested, available_count: 0 });
          continue;
        }
        const picked = shuffle(pool)[0];
        usedCodes.add(String(picked.question_code ?? ""));
        const wpQuestions = buildWordPuzzleRelayQuestions(
          {
            question_code: String(picked.question_code ?? ""),
            revision: Number(picked.revision) || 1,
            source_batch_code: String(picked.source_batch_code ?? ""),
          },
          (picked as any).parsed
        );
        allocations.push({ game_type: gameType, question_count: wpQuestions.length, questions: wpQuestions });
        continue;
      }

      if (pool.length < requested) {
        shortages.push({ game_type: gameType, requested_count: requested, available_count: pool.length });
        continue;
      }

      // 릴레이 전체 중복 방지 — 이미 사용된 question_code 제외
      pool = pool.filter((q) => !usedCodes.has(String(q.question_code ?? "")));
      if (pool.length < requested) {
        shortages.push({ game_type: gameType, requested_count: requested, available_count: pool.length });
        continue;
      }

      const selected = shuffle(pool).slice(0, requested);
      for (const q of selected) usedCodes.add(String(q.question_code ?? ""));
      const questions = selected.map((q) => toPublicQuestion(gameType, q));
      allocations.push({ game_type: gameType, question_count: requested, questions });
    }

    // 한 게임이라도 부족하면 릴레이 전체 시작 금지 — 다른 게임 남는 문제로 자동 대체 안 함
    if (shortages.length > 0) {
      return json({ ok: false, error: "relay_questions_insufficient", shortages }, 422);
    }

    return json({
      ok: true,
      session_mode: "relay",
      language: RELAY_LANGUAGE,
      difficulty,
      total_questions: games.length * RELAY_PER_GAME_QUESTIONS,
      max_score: games.length * RELAY_PER_GAME_MAX_SCORE,
      selected_games: games,
      allocations,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}