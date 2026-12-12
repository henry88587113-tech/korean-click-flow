import { createClientFromRequest } from "npm:@base44/sdk";
import { buildBeginnerTypingPool } from "../../shared/beginnerTypingPool.ts";
import { normalizeForJudge, dedupeByAnswer } from "../../shared/sentenceOrderUtils.ts";
import { sanitizeFillBlankQuestionForClient } from "../../shared/fillBlankJudge.ts";
import { sanitizeTikitakaQuestionForClient } from "../../shared/tikitakaJudge.ts";
import { sanitizeListeningQuestionForClient } from "../../shared/listeningJudge.ts";
import { sanitizeDictationQuestionForClient } from "../../shared/dictationJudge.ts";
import { consumeSentenceOrderQuestions } from "../../shared/sentenceOrderSeen.ts";
import { consumeImageWordTypingQuestions } from "../../shared/imageWordTypingSeen.ts";

const ALLOWED_GAMES = new Set(["typing", "verb_typing", "sentence_order", "fill_blank", "tikitaka", "listening", "listening_dictation", "image_word_typing", "wrong_sentence"]);
const ALLOWED_LANGUAGES = new Set(["korean", "english"]);
const ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced", "intermediate_advanced"]);
const DEFAULT_COUNT = 10;

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    const swapIndex = random[0] % (index + 1);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function parsePublicPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

interface PoolQuestionInput {
  question_code: string;
  revision: number;
  game_type: string;
  source_batch_code?: string;
  sentence: string;
  meaning?: string;
  pronunciation?: string;
  pronunciation_symbol?: string;
}

async function fetchActiveBatchCodes(
  base44: any,
  gameType: string,
  language: string,
  difficulty: string
): Promise<string[]> {
  const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
    { game_type: gameType, language, difficulty, status: "active" },
    "-activated_at",
    500,
    0,
    ["batch_code", "material_code", "version"]
  );
  return (batches as Record<string, unknown>[])
    .map((batch) => batch.batch_code)
    .filter((code): code is string => Boolean(code));
}

async function fetchPublishedQuestions(
  base44: any,
  gameType: string,
  language: string,
  difficulty: string,
  batchCodes: string[]
): Promise<PoolQuestionInput[]> {
  if (batchCodes.length === 0) return [];
  const records = await base44.asServiceRole.entities.QuestionBank.filter(
    {
      game_type: gameType,
      language,
      difficulty,
      status: "published",
      source_batch_code: { $in: batchCodes },
    },
    "-created_at",
    5000,
    0,
    ["question_code", "revision", "game_type", "public_payload_json", "source_batch_code"]
  );

  const questions: PoolQuestionInput[] = [];
  for (const record of records as Record<string, unknown>[]) {
    const payload = parsePublicPayload(record.public_payload_json);
    if (!payload) continue;
    // verb_typing public_payload는 verb_prompt(영어 뜻)와 verb_base(한국어 기본형)를 분리 저장한다.
    // 타이핑 학습 대상(sentence)은 한국어여야 하므로 verb_base(한국어)를 우선하고,
    // 영어 verb_prompt는 meaning(뜻)로만 사용한다. 일반 typing은 prompt(한국어)가 그대로 사용된다.
    const sentence = String(payload.prompt || payload.verb_base || payload.verb_prompt || "").normalize("NFKC").trim();
    if (!sentence) continue;
    questions.push({
      question_code: String(record.question_code ?? ""),
      revision: Number(record.revision) || 0,
      game_type: String(record.game_type ?? gameType),
      source_batch_code: (record.source_batch_code as string) || undefined,
      sentence,
      meaning: (typeof payload.meaning === "string" && payload.meaning) ? payload.meaning : (typeof payload.verb_prompt === "string" ? payload.verb_prompt : ""),
      pronunciation: typeof payload.pronunciation === "string" ? payload.pronunciation : "",
      pronunciation_symbol: typeof payload.pronunciation_symbol === "string" ? payload.pronunciation_symbol : "",
    });
  }
  return questions;
}

function toResponseQuestion(question: {
  question_code: string;
  revision: number;
  game_type: string;
  source_batch_code?: string;
  sentence: string;
  meaning?: string;
  pronunciation?: string;
  pronunciation_symbol?: string;
  question_category?: string;
}) {
  const payload: Record<string, unknown> = {
    question_code: question.question_code,
    revision: question.revision,
    game_type: "typing",
    source_batch_code: question.source_batch_code,
    sentence: question.sentence,
    meaning: question.meaning || "",
    pronunciation: question.pronunciation || "",
    pronunciation_symbol: question.pronunciation_symbol || "",
  };
  if (question.question_category) payload.question_category = question.question_category;
  return payload;
}

export default async function(req: Request): Promise<Response> {
  try {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const base44 = createClientFromRequest(req);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const gameType = String(body.gameType || "typing").toLowerCase();
  const language = String(body.language || "korean").toLowerCase();
  const difficulty = String(body.difficulty || "beginner").toLowerCase();
  // 말문클릭 타이핑 계열은 모든 연습을 정확히 10문제로 고정합니다.
  const count = DEFAULT_COUNT;

  if (!ALLOWED_GAMES.has(gameType) || !ALLOWED_LANGUAGES.has(language) || !ALLOWED_DIFFICULTIES.has(difficulty)) {
    return json({ ok: false, error: "invalid_metadata" }, 400);
  }

  // 초급 타이핑 게임은 일반 단어 문제와 동사 문제를 하나의 통합 풀로 출제한다.
  // 동사 타이핑은 별도 게임이 아니며, 모두 game_type="typing"으로 정규화하여 전달한다.
  const isBeginnerTypingMerge = gameType === "typing" && difficulty === "beginner";

  if (isBeginnerTypingMerge) {
    const typingCodes = await fetchActiveBatchCodes(base44, "typing", language, difficulty);
    const verbCodes = await fetchActiveBatchCodes(base44, "verb_typing", language, difficulty);
    const typingRecords = await fetchPublishedQuestions(base44, "typing", language, difficulty, typingCodes);
    const verbRecords = await fetchPublishedQuestions(base44, "verb_typing", language, difficulty, verbCodes);

    const pool = buildBeginnerTypingPool(typingRecords, verbRecords);

    if (pool.length < count) {
      return json({
        ok: true,
        questions: [],
        availableCount: pool.length,
        merged: true,
        error: pool.length === 0 ? "no_active_questions" : "not_enough_active_questions",
      });
    }

    const selected = shuffle(pool).slice(0, count);
    const questions = selected.map((q) => toResponseQuestion({ ...q, game_type: "typing" }));
    return json({ ok: true, questions, availableCount: pool.length, merged: true });
  }

  // 문장 나열 게임: 승인·활성화된 한국어 sentence_order 문제만 출제.
  // 여러 CSV 배치를 하나의 활성 풀로 합치고, 정규화된 answer 기준 중복 제거 후 무작위 10문제.
  // Draft, 오류, 비활성 문제는 제외된다(status=published, batch=active 조건으로 조회).
  if (gameType === "sentence_order") {
    // 한국어 + 로그인 사용자: 사용자별 무중복 순환 출제(shared util).
    // 영어·게스트·issuanceId 없음은 기존 무작위 경로(아래)로 fall-through.
    if (language === "korean") {
      let seenUser = null;
      try { seenUser = await base44.auth.me(); } catch { seenUser = null; }
      const seenIssuanceId = typeof body.issuanceId === "string" && body.issuanceId ? String(body.issuanceId) : "";
      if (seenUser && seenUser.id && seenIssuanceId) {
        const seenRes = await consumeSentenceOrderQuestions({ base44, user: seenUser, language, difficulty, count, issuanceId: seenIssuanceId });
        if (seenRes.ok && Array.isArray(seenRes.questions) && seenRes.questions.length === count) {
          return json({ ok: true, questions: seenRes.questions, availableCount: seenRes.questions.length, seenCycleIndex: seenRes.cycle_index, fromCache: !!seenRes.from_cache });
        }
        // CAS 5회 실패 등 안전 오류 — 임의 문제 반환 금지
        return json({ ok: true, questions: [], availableCount: 0, error: seenRes.error || "seen_cycle_error" });
      }
    }
    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "sentence_order", language, difficulty, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code", "original_file_name"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => (b.batch_code as string) || "")
      .filter((code): code is string => Boolean(code));
    if (batchCodes.length === 0) {
      return json({ ok: true, questions: [], availableCount: 0, error: "no_active_questions" });
    }
    const fileNameByBatch = new Map<string, string>();
    for (const b of batches as Record<string, unknown>[]) {
      if (b.batch_code) fileNameByBatch.set(String(b.batch_code), String(b.original_file_name ?? ""));
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        game_type: "sentence_order",
        language,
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
        "public_payload_json",
        "secret_answer_payload_json",
        "source_batch_code",
      ]
    );

    const pool: Array<Record<string, unknown>> = [];
    for (const record of records as Record<string, unknown>[]) {
      const pub = parsePublicPayload(record.public_payload_json);
      const sec = parsePublicPayload(record.secret_answer_payload_json);
      if (!pub || !sec) continue;
      const segments = Array.isArray(pub.shuffled_segments) ? pub.shuffled_segments : [];
      const parts = segments.map((s: unknown) => String(s ?? "")).filter((s: string) => s.length > 0);
      const answer = String(sec.correct_answer ?? "");
      if (parts.length < 2 || !answer) continue;
      const acceptedAll = Array.isArray(sec.accepted_answers) ? (sec.accepted_answers as unknown[]) : [];
      const answerKey = normalizeForJudge(answer);
      const accepted_answers = acceptedAll
        .map((a) => String(a ?? ""))
        .filter((a) => a.trim().length > 0 && normalizeForJudge(a) !== answerKey);
      pool.push({
        question_code: String(record.question_code ?? ""),
        revision: Number(record.revision) || 0,
        game_type: "sentence_order",
        source_batch_code: String(record.source_batch_code ?? ""),
        original_file_name: fileNameByBatch.get(String(record.source_batch_code ?? "")) || "",
        parts,
        answer,
        accepted_answers,
        meaning: String(pub.meaning ?? ""),
        hint: String(pub.hint ?? ""),
        pronunciation: String(pub.pronunciation ?? ""),
        pronunciation_symbol: String(pub.pronunciation_symbol ?? ""),
      });
    }

    const deduped = dedupeByAnswer(pool as Array<{ answer: string }>);

    if (deduped.length < count) {
      return json({
        ok: true,
        questions: [],
        availableCount: deduped.length,
        error: deduped.length === 0 ? "no_active_questions" : "not_enough_active_questions",
      });
    }

    const selected = shuffle(deduped).slice(0, count);
    return json({ ok: true, questions: selected, availableCount: deduped.length });
  }

  // 빈칸 채우기(fill_blank): 승인·활성화된 한국어 문제만 출제.
  // public_payload.options(정답1 + 오답3)를 그대로 전달하고, 판정용 correct_answer만 함께 반환한다.
  // secret_answer_payload_json 전체·wrong_choices는 클라이언트에 노출하지 않는다.
  if (gameType === "fill_blank") {
    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "fill_blank", language, difficulty, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code", "original_file_name"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => (b.batch_code as string) || "")
      .filter((code): code is string => Boolean(code));
    if (batchCodes.length === 0) {
      return json({ ok: true, questions: [], availableCount: 0, error: "no_active_questions" });
    }
    const fileNameByBatch = new Map<string, string>();
    for (const b of batches as Record<string, unknown>[]) {
      if (b.batch_code) fileNameByBatch.set(String(b.batch_code), String(b.original_file_name ?? ""));
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        game_type: "fill_blank",
        language,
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
        "public_payload_json",
        "secret_answer_payload_json",
        "source_batch_code",
      ]
    );

    const pool: Array<Record<string, unknown>> = [];
    const seenCodes = new Set<string>();
    for (const record of records as Record<string, unknown>[]) {
      const pub = parsePublicPayload(record.public_payload_json);
      const sec = parsePublicPayload(record.secret_answer_payload_json);
      if (!pub || !sec) continue;
      const prompt = String(pub.prompt ?? "").trim();
      const optionsRaw = Array.isArray(pub.options) ? pub.options : [];
      const options = optionsRaw.map((o: unknown) => String(o ?? "")).filter((o: string) => o.length > 0);
      const correctAnswer = String(sec.correct_answer ?? "").trim();
      const code = String(record.question_code ?? "");
      if (!prompt || !code || !correctAnswer || options.length !== 4) continue;
      // 중복 선택지 금지 + 정답 포함 확인
      const optKeys = new Set<string>();
      let hasDup = false;
      for (const o of options) {
        const k = o.replace(/\s+/g, "");
        if (!k || optKeys.has(k)) { hasDup = true; break; }
        optKeys.add(k);
      }
      if (hasDup) continue;
      if (!optKeys.has(correctAnswer.replace(/\s+/g, ""))) continue;
      // 동일 문제 중복 출제 금지 (question_code 기준)
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      pool.push({
        question_code: code,
        revision: Number(record.revision) || 0,
        game_type: "fill_blank",
        source_batch_code: String(record.source_batch_code ?? ""),
        original_file_name: fileNameByBatch.get(String(record.source_batch_code ?? "")) || "",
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

    if (pool.length < count) {
      return json({
        ok: true,
        questions: [],
        availableCount: pool.length,
        error: pool.length === 0 ? "no_active_questions" : "not_enough_active_questions",
      });
    }

    // 학생 응답에는 공개 필드만 전달 — correct_answer/secret/wrong_choices 제거 (sanitizeFillBlankQuestionForClient)
    const selected = shuffle(pool)
      .slice(0, count)
      .map((q: Record<string, unknown>) => sanitizeFillBlankQuestionForClient(q));
    return json({ ok: true, questions: selected, availableCount: pool.length });
  }

  // 티키타카(tikitaka): 한국어 전용. 승인·활성화된 한국어 tikitaka 문제만 출제.
  // public_payload.prompt(가: ... / 나: ___)와 options(정답1 + 오답3)를 전달하고 판정용 correct_answer는 함께 반환하지 않는다.
  // secret_answer_payload_json 전체·wrong_choices는 클라이언트에 노출하지 않는다.
  if (gameType === "tikitaka") {
    if (language !== "korean") {
      return json({ ok: true, questions: [], availableCount: 0, error: "tikitaka_korean_only" });
    }
    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "tikitaka", language, difficulty, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code", "original_file_name"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => (b.batch_code as string) || "")
      .filter((code): code is string => Boolean(code));
    if (batchCodes.length === 0) {
      return json({ ok: true, questions: [], availableCount: 0, error: "no_active_questions" });
    }
    const fileNameByBatch = new Map<string, string>();
    for (const b of batches as Record<string, unknown>[]) {
      if (b.batch_code) fileNameByBatch.set(String(b.batch_code), String(b.original_file_name ?? ""));
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        game_type: "tikitaka",
        language,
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
        "public_payload_json",
        "secret_answer_payload_json",
        "source_batch_code",
      ]
    );

    const pool: Array<Record<string, unknown>> = [];
    const seenCodes = new Set<string>();
    for (const record of records as Record<string, unknown>[]) {
      const pub = parsePublicPayload(record.public_payload_json);
      const sec = parsePublicPayload(record.secret_answer_payload_json);
      if (!pub || !sec) continue;
      const prompt = String(pub.prompt ?? "").trim();
      const optionsRaw = Array.isArray(pub.options) ? pub.options : [];
      const options = optionsRaw.map((o: unknown) => String(o ?? "")).filter((o: string) => o.length > 0);
      const correctAnswer = String(sec.correct_answer ?? "").trim();
      const code = String(record.question_code ?? "");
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
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      pool.push({
        question_code: code,
        revision: Number(record.revision) || 0,
        game_type: "tikitaka",
        source_batch_code: String(record.source_batch_code ?? ""),
        original_file_name: fileNameByBatch.get(String(record.source_batch_code ?? "")) || "",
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

    if (pool.length < count) {
      return json({
        ok: true,
        questions: [],
        availableCount: pool.length,
        error: pool.length === 0 ? "no_active_questions" : "not_enough_active_questions",
      });
    }

    // 학생 응답에는 공개 필드만 전달 — correct_answer/secret/wrong_choices 제거 (sanitizeTikitakaQuestionForClient)
    const selected = shuffle(pool)
      .slice(0, count)
      .map((q: Record<string, unknown>) => sanitizeTikitakaQuestionForClient(q));
    return json({ ok: true, questions: selected, availableCount: pool.length });
  }

  // 듣기(listening): 승인·활성화된 한국어 문제만 출제.
  // public_payload.prompt(음성 재생용 문장)와 options(정답1 + 오답3)를 전달하고 판정용 correct_answer는 함께 반환하지 않는다.
  // secret_answer_payload_json 전체·wrong_choices는 클라이언트에 노출하지 않는다.
  // prompt는 클라이언트에 전달되지만 화면에 렌더하지 않고 TTS 입력으로만 사용한다.
  if (gameType === "listening") {
    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "listening", language, difficulty, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code", "original_file_name"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => (b.batch_code as string) || "")
      .filter((code): code is string => Boolean(code));
    if (batchCodes.length === 0) {
      return json({ ok: true, questions: [], availableCount: 0, error: "no_active_questions" });
    }
    const fileNameByBatch = new Map<string, string>();
    for (const b of batches as Record<string, unknown>[]) {
      if (b.batch_code) fileNameByBatch.set(String(b.batch_code), String(b.original_file_name ?? ""));
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        game_type: "listening",
        language,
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
        "public_payload_json",
        "secret_answer_payload_json",
        "source_batch_code",
      ]
    );

    const pool: Array<Record<string, unknown>> = [];
    const seenCodes = new Set<string>();
    for (const record of records as Record<string, unknown>[]) {
      const pub = parsePublicPayload(record.public_payload_json);
      const sec = parsePublicPayload(record.secret_answer_payload_json);
      if (!pub || !sec) continue;
      const prompt = String(pub.prompt ?? "").trim();
      const optionsRaw = Array.isArray(pub.options) ? pub.options : [];
      const options = optionsRaw.map((o: unknown) => String(o ?? "")).filter((o: string) => o.length > 0);
      const correctAnswer = String(sec.correct_answer ?? "").trim();
      const code = String(record.question_code ?? "");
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
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      pool.push({
        question_code: code,
        revision: Number(record.revision) || 0,
        game_type: "listening",
        source_batch_code: String(record.source_batch_code ?? ""),
        original_file_name: fileNameByBatch.get(String(record.source_batch_code ?? "")) || "",
        prompt,
        options,
        correct_answer: correctAnswer,
        meaning: String(pub.meaning ?? ""),
        hint: String(pub.hint ?? ""),
        pronunciation: String(pub.pronunciation ?? ""),
        pronunciation_symbol: String(pub.pronunciation_symbol ?? ""),
      });
    }

    if (pool.length < count) {
      return json({
        ok: true,
        questions: [],
        availableCount: pool.length,
        error: pool.length === 0 ? "no_active_questions" : "not_enough_active_questions",
      });
    }

    // 학생 응답에는 공개 필드만 전달 — correct_answer/secret/wrong_choices 제거 (sanitizeListeningQuestionForClient)
    const selected = shuffle(pool)
      .slice(0, count)
      .map((q: Record<string, unknown>) => sanitizeListeningQuestionForClient(q));
    return json({ ok: true, questions: selected, availableCount: pool.length });
  }

  // 듣기 받아쓰기(listening_dictation): 승인·활성화된 한국어 문제만 출제.
  // public_payload.prompt(음성 재생용 문장)를 전달하고 판정용 correct_answer는 함께 반환하지 않는다.
  // secret_answer_payload_json 전체는 클라이언트에 노출하지 않는다.
  // prompt는 클라이언트에 전달되지만 화면에 렌더하지 않고 TTS 입력으로만 사용한다. 선택지 없음(텍스트 직접 입력형).
  if (gameType === "listening_dictation") {
    if (language !== "korean") {
      return json({ ok: true, questions: [], availableCount: 0, error: "dictation_korean_only" });
    }
    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "listening_dictation", language, difficulty, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code", "original_file_name"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => (b.batch_code as string) || "")
      .filter((code): code is string => Boolean(code));
    if (batchCodes.length === 0) {
      return json({ ok: true, questions: [], availableCount: 0, error: "no_active_questions" });
    }
    const fileNameByBatch = new Map<string, string>();
    for (const b of batches as Record<string, unknown>[]) {
      if (b.batch_code) fileNameByBatch.set(String(b.batch_code), String(b.original_file_name ?? ""));
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        game_type: "listening_dictation",
        language,
        difficulty,
        status: "published",
        source_batch_code: { $in: batchCodes },
      },
      "-created_at",
      5000,
      0,
      ["question_code", "revision", "public_payload_json", "secret_answer_payload_json", "source_batch_code"]
    );

    const pool: Array<Record<string, unknown>> = [];
    const seenCodes = new Set<string>();
    for (const record of records as Record<string, unknown>[]) {
      const pub = parsePublicPayload(record.public_payload_json);
      const sec = parsePublicPayload(record.secret_answer_payload_json);
      if (!pub || !sec) continue;
      const prompt = String(pub.prompt ?? "").trim();
      const correctAnswer = String(sec.correct_answer ?? "").trim();
      const code = String(record.question_code ?? "");
      if (!prompt || !code || !correctAnswer) continue;
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      pool.push({
        question_code: code,
        revision: Number(record.revision) || 0,
        game_type: "listening_dictation",
        source_batch_code: String(record.source_batch_code ?? ""),
        original_file_name: fileNameByBatch.get(String(record.source_batch_code ?? "")) || "",
        prompt,
        correct_answer: correctAnswer,
        meaning: String(pub.meaning ?? ""),
        hint: String(pub.hint ?? ""),
        pronunciation: String(pub.pronunciation ?? ""),
        pronunciation_symbol: String(pub.pronunciation_symbol ?? ""),
      });
    }

    if (pool.length < count) {
      return json({
        ok: true,
        questions: [],
        availableCount: pool.length,
        error: pool.length === 0 ? "no_active_questions" : "not_enough_active_questions",
      });
    }

    // 학생 응답에는 공개 필드만 전달 — correct_answer/secret 제거 (sanitizeDictationQuestionForClient)
    const selected = shuffle(pool)
      .slice(0, count)
      .map((q: Record<string, unknown>) => sanitizeDictationQuestionForClient(q));
    return json({ ok: true, questions: selected, availableCount: pool.length });
  }

  if (gameType === "wrong_sentence") {
    // BEGINNER/ADVANCED 단판 지원 추가. 릴레이는 여전히 intermediate 고정(별도 경로에서 전달).
    if (difficulty !== "intermediate" && difficulty !== "beginner" && difficulty !== "advanced") {
      return json({ ok: true, questions: [], availableCount: 0, error: "difficulty_not_supported" });
    }
    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "wrong_sentence", language, difficulty, status: "active" },
      "-activated_at", 500, 0, ["batch_code"]
    );
    const batchCodes = (batches as Record<string, unknown>[]).map((b) => String(b.batch_code || "")).filter(Boolean);
    if (!batchCodes.length) return json({ ok: true, questions: [], availableCount: 0, error: "no_active_questions" });

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { game_type: "wrong_sentence", language, difficulty, status: "published", source_batch_code: { $in: batchCodes } },
      "-created_at", 5000, 0,
      ["question_code","revision","public_payload_json","source_batch_code"]
    );
    const pool: Array<Record<string, unknown>> = [];
    const seen = new Set<string>();
    for (const record of records as Record<string, unknown>[]) {
      const pub = parsePublicPayload(record.public_payload_json);
      if (!pub) continue;
      const code = String(record.question_code || "");
      const options = Array.isArray(pub.options) ? pub.options.map((v) => String(v || "").trim()).filter(Boolean) : [];
      if (!code || options.length !== 4 || seen.has(code)) continue;
      seen.add(code);
      pool.push({
        question_code: code,
        revision: Number(record.revision) || 1,
        game_type: "wrong_sentence",
        source_batch_code: String(record.source_batch_code || ""),
        instruction: String(pub.instruction || pub.display_instruction || ""),
        question_mode: String(pub.question_mode || "find_wrong"),
        options,
        corrected_sentence: String(pub.corrected_sentence || ""),
        translation: String(pub.translation || ""),
        pronunciation: String(pub.pronunciation || ""),
        explanation: String(pub.explanation || ""),
        topic: String(pub.topic || ""),
      });
    }
    if (pool.length < count) {
      return json({ ok: true, questions: [], availableCount: pool.length, error: pool.length ? "not_enough_active_questions" : "no_active_questions" });
    }
    return json({ ok: true, questions: shuffle(pool).slice(0, count), availableCount: pool.length });
  }

  // 이미지 단어 찾기(image_word_typing): 승인·활성화된 문제의 public_payload(image_url, target_word_count, words, aliases, time_limit)를 전달.
  // 정답 단어가 public_payload에 포함되므로 별도의 secret/sanitize 없이 공개 필드만 반환한다(판정은 클라이언트에서 Dictionary·Alias·normalizeTextAnswer 기반 수행).
  if (gameType === "image_word_typing") {
    // V5 사용자별·난이도별 무중복 순환 출제(image_word_typing 전용, sentence_order와 완전 독립).
    // 로그인 사용자 + issuanceId + V5 활성 배치가 있을 때만 동작. 미활성/오류 시 기존 무작위 경로로 fall-through(기존 동작 보존).
    if (language === "korean") {
      let v5User = null;
      try { v5User = await base44.auth.me(); } catch { v5User = null; }
      const v5IssuanceId = typeof body.issuanceId === "string" && body.issuanceId ? String(body.issuanceId) : "";
      if (v5User && v5User.id && v5IssuanceId) {
        try {
          const v5Res = await consumeImageWordTypingQuestions({ base44, user: v5User, language, difficulty, count, issuanceId: v5IssuanceId });
          if (v5Res.ok && Array.isArray(v5Res.questions) && v5Res.questions.length > 0) {
            return json({ ok: true, questions: v5Res.questions, availableCount: v5Res.questions.length, seenCycleIndex: v5Res.cycle_index, fromCache: !!v5Res.from_cache });
          }
          // v5Res.ok === false → 기존 무작위 경로로 fall-through(no_active_questions 등)
        } catch {
          // cycle 오류 — 기존 무작위 경로로 fall-through
        }
      }
    }
    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { game_type: "image_word_typing", language, difficulty, status: "active" },
      "-activated_at",
      500,
      0,
      ["batch_code"]
    );
    const batchCodes = (batches as Record<string, unknown>[])
      .map((b) => (b.batch_code as string) || "")
      .filter((code): code is string => Boolean(code));
    if (batchCodes.length === 0) {
      return json({ ok: true, questions: [], availableCount: 0, error: "no_active_questions" });
    }

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      {
        game_type: "image_word_typing",
        language,
        difficulty,
        status: "published",
        source_batch_code: { $in: batchCodes },
      },
      "-created_at",
      5000,
      0,
      ["question_code", "revision", "public_payload_json", "source_batch_code"]
    );

    // intermediate/advanced는 장면 문장 입력 모드: words/target_word_count 대신
    // required_count + display_instruction을 전달. secret_answer_payload_json은
    // 클라이언트에 절대 노출하지 않는다(판정은 judgeImageSceneAnswer Backend에서만).
    const isSceneMode = difficulty === "intermediate" || difficulty === "advanced";

    const pool: Array<Record<string, unknown>> = [];
    const seenCodes = new Set<string>();
    for (const record of records as Record<string, unknown>[]) {
      const pub = parsePublicPayload(record.public_payload_json);
      if (!pub) continue;
      const code = String(record.question_code ?? "");
      if (!code) continue;

      if (isSceneMode) {
        const imageUrl = String(pub.image_url ?? "").trim();
        if (!imageUrl) continue;
        if (seenCodes.has(code)) continue;
        seenCodes.add(code);
        pool.push({
          question_code: code,
          revision: Number(record.revision) || 0,
          game_type: "image_word_typing",
          source_batch_code: String(record.source_batch_code ?? ""),
          image_url: imageUrl,
          time_limit: Number(pub.time_limit ?? 60) || 60,
          required_count: Number(pub.required_count ?? 3) || 3,
          display_instruction: String(pub.display_instruction ?? "").trim(),
        });
        continue;
      }

      // 기존 beginner 경로 — 한 글자도 의미 변경 없음
      const imageUrl = String(pub.image_url ?? "").trim();
      const commonImageKey = String(pub.common_image_key ?? "").trim();
      const targetWordCount = Number(pub.target_word_count ?? 0) || 0;
      const words = Array.isArray(pub.words)
        ? (pub.words as unknown[]).map((w) => String(w ?? "").trim()).filter((w: string) => w.length > 0)
        : [];
      const aliases = (pub.aliases && typeof pub.aliases === "object" && !Array.isArray(pub.aliases))
        ? (pub.aliases as Record<string, unknown>)
        : {};
      const timeLimit = Number(pub.time_limit ?? 60) || 60;
      if (!imageUrl || targetWordCount === 0 || words.length === 0) continue;
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      pool.push({
        question_code: code,
        revision: Number(record.revision) || 0,
        game_type: "image_word_typing",
        source_batch_code: String(record.source_batch_code ?? ""),
        common_image_key: commonImageKey,
        image_url: imageUrl,
        target_word_count: targetWordCount,
        words,
        aliases,
        time_limit: timeLimit,
      });
    }

    if (pool.length === 0) {
      return json({
        ok: true,
        questions: [],
        availableCount: 0,
        error: "no_active_questions",
      });
    }

    // 이미지 단어 찾기는 샘플 1~9문항으로도 실제 플레이 QA가 가능해야 한다.
    // 요청 count보다 적더라도 현재 활성 문제를 모두 반환한다.
    const selected = shuffle(pool).slice(0, Math.min(count, pool.length));
    return json({ ok: true, questions: selected, availableCount: pool.length });
  }

  // 비-초급 타이핑 및 동사 타이핸 개별 요청은 기존 단일 gameType 출제 경로를 유지한다.
  const activeCodes = await fetchActiveBatchCodes(base44, gameType, language, difficulty);
  if (activeCodes.length === 0) return json({ ok: true, questions: [], availableCount: 0 });

  const records = await fetchPublishedQuestions(base44, gameType, language, difficulty, activeCodes);

  const uniqueQuestions = new Map<string, PoolQuestionInput>();
  for (const record of records) {
    const sentence = record.sentence;
    const duplicateKey = sentence
      .normalize("NFKC")
      .replace(/\s+/g, "")
      .replace(/[\p{P}\p{S}]/gu, "");
    if (!duplicateKey || uniqueQuestions.has(duplicateKey)) continue;
    uniqueQuestions.set(duplicateKey, record);
  }
  const safeQuestions = [...uniqueQuestions.values()];

  if (safeQuestions.length < count) {
    return json({ ok: true, questions: [], availableCount: safeQuestions.length, error: "not_enough_active_questions" });
  }

  const selected = shuffle(safeQuestions).slice(0, count);
  const questions = selected.map((q) => toResponseQuestion(q));
  return json({ ok: true, questions, availableCount: safeQuestions.length });
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}