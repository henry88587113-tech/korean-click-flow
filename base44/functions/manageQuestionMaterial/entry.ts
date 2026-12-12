import { createClientFromRequest } from "npm:@base44/sdk";
import { normalizeForJudge } from "../../shared/sentenceOrderUtils.ts";
import {
  normalizeSentenceTransform,
  SENTENCE_TRANSFORM_FORM_KEYS,
} from "../../shared/sentenceTransformUtils.ts";
import { calculateQuestionContentHash, canonicalizeJson } from "../../shared/officialContentUtils.ts";
import { flattenQuestionForAdmin, validateRevisionEdits, buildRevisedPayloads } from "../../shared/questionRevision.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

async function requireAdmin(base44: ReturnType<typeof createClientFromRequest>) {
  try {
    const user = await base44.auth.me();
    return user?.role === "admin" ? user : null;
  } catch {
    return null;
  }
}

function safePublicPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function safeSecretPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizeComparisonKey(value: string): string {
  return String(value ?? "").replace(/\s+/g, "");
}

function validateTikitakaQuestion(params: {
  prompt: string;
  correctAnswer: string;
  wrongChoices: string[];
  batchLanguage: string;
  batchDifficulty: string;
  gameType: string;
}): { status: "정상" | "오류"; reasons: string[] } {
  const reasons: string[] = [];
  const { prompt, correctAnswer, wrongChoices, batchLanguage, batchDifficulty, gameType } = params;

  if (!prompt) {
    reasons.push("question이 비어 있습니다");
  } else {
    const blankCount = (prompt.match(/_{3,}/g) || []).length;
    if (blankCount !== 1) reasons.push("question에 빈칸(___)이 정확히 1개 있어야 합니다");
  }
  if (!correctAnswer) reasons.push("answer가 비어 있습니다");
  if (wrongChoices.length < 3) reasons.push("오답 선택지가 3개 미만입니다");

  if (correctAnswer) {
    const answerKey = normalizeComparisonKey(correctAnswer);
    if (wrongChoices.some((w) => normalizeComparisonKey(w) === answerKey)) {
      reasons.push("오답 선택지가 정답과 같습니다");
    }
  }
  const wrongKeys = new Set<string>();
  for (const wrong of wrongChoices) {
    const key = normalizeComparisonKey(wrong);
    if (key && wrongKeys.has(key)) {
      reasons.push("오답 선택지가 서로 중복됩니다");
      break;
    }
    if (key) wrongKeys.add(key);
  }

  if (batchLanguage !== "korean") reasons.push("티키타카는 한국어 전용입니다");
  if (!["beginner", "intermediate", "advanced"].includes(batchDifficulty)) reasons.push("level이 올바르지 않습니다");
  if (gameType !== "tikitaka") reasons.push("game_type이 tikitaka이 아닙니다");

  return { status: reasons.length === 0 ? "정상" : "오류", reasons };
}

function validateFillBlankQuestion(params: {
  prompt: string;
  correctAnswer: string;
  wrongChoices: string[];
  meaning: string;
  example: string;
  exampleTranslation: string;
  hint: string;
  batchLanguage: string;
  batchDifficulty: string;
  gameType: string;
}): { status: "정상" | "오류"; reasons: string[] } {
  const reasons: string[] = [];
  const { prompt, correctAnswer, wrongChoices, meaning, example, exampleTranslation, hint, batchLanguage, batchDifficulty, gameType } = params;

  if (!/_{3,}|＿{3,}/.test(prompt)) reasons.push("question에 빈칸(___)이 없습니다");
  if (!correctAnswer) reasons.push("answer가 비어 있습니다");
  if (wrongChoices.length < 3) reasons.push("오답 선택지가 3개 미만입니다");

  if (correctAnswer) {
    const answerKey = normalizeComparisonKey(correctAnswer);
    if (wrongChoices.some((w) => normalizeComparisonKey(w) === answerKey)) {
      reasons.push("오답 선택지가 정답과 같습니다");
    }
  }
  const wrongKeys = new Set<string>();
  for (const wrong of wrongChoices) {
    const key = normalizeComparisonKey(wrong);
    if (key && wrongKeys.has(key)) {
      reasons.push("오답 선택지가 서로 중복됩니다");
      break;
    }
    if (key) wrongKeys.add(key);
  }

  if (!["korean", "english"].includes(batchLanguage)) reasons.push("language_type이 올바르지 않습니다");
  if (!["beginner", "intermediate", "advanced"].includes(batchDifficulty)) reasons.push("level이 올바르지 않습니다");
  if (gameType !== "fill_blank") reasons.push("game_type이 fill_blank이 아닙니다");
  if (!meaning) reasons.push("meaning이 비어 있습니다");
  if (!example) reasons.push("example이 비어 있습니다");
  if (!exampleTranslation) reasons.push("example_translation이 비어 있습니다");
  if (!hint) reasons.push("hint이 비어 있습니다");

  return { status: reasons.length === 0 ? "정상" : "오류", reasons };
}

export default async function(req: Request): Promise<Response> {
  try {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const base44 = createClientFromRequest(req);
  const admin = await requireAdmin(base44);
  if (!admin) return json({ ok: false, error: "admin_required" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "invalid_json" }, 400);
  }

  const operation = String(body.operation || "list");

  if (operation === "list") {
    const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.list("-uploaded_at", 500);
    return json({ ok: true, batches });
  }

  const batchCode = String(body.batchCode || "").trim();
  let batch: Record<string, unknown> = {};
  if (operation === "preview" || operation === "activate" || operation === "deactivate") {
    if (!batchCode) return json({ ok: false, error: "batch_code_required" }, 400);
    const matches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter({ batch_code: batchCode }, "-version", 2);
    if (matches.length !== 1) return json({ ok: false, error: "batch_not_found_or_conflict" }, 404);
    batch = matches[0] as Record<string, unknown>;
  }

  if (operation === "preview") {
    const questions = await base44.asServiceRole.entities.QuestionBank.filter(
      { source_batch_code: batchCode },
      "question_code",
      100,
      0,
      ["question_code", "revision", "game_type", "public_payload_json", "secret_answer_payload_json", "status", "source_batch_code"]
    );
    const mapped = (questions as Record<string, unknown>[]).map((question) => {
      const pub = safePublicPayload(question.public_payload_json);
      const sec = safeSecretPayload(question.secret_answer_payload_json);
      const shuffledSegments = Array.isArray(pub?.shuffled_segments)
        ? (pub!.shuffled_segments as unknown[]).map((s) => String(s ?? "")).filter((s) => s.length > 0)
        : [];
      const correctOrder = Array.isArray(sec?.correct_order)
        ? (sec!.correct_order as unknown[]).map((s) => String(s ?? "")).filter((s) => s.length > 0)
        : [];
      const correctAnswer = typeof sec?.correct_answer === "string" ? (sec!.correct_answer as string) : "";
      const acceptedAll = Array.isArray(sec?.accepted_answers) ? (sec!.accepted_answers as unknown[]) : [];
      const correctAnswerKey = normalizeForJudge(correctAnswer);
      const acceptedAnswers = acceptedAll
        .map((a) => String(a ?? ""))
        .filter((a) => a.trim().length > 0 && normalizeForJudge(a) !== correctAnswerKey);
      const meaning = typeof pub?.meaning === "string" ? (pub!.meaning as string) : "";
      const hint = typeof pub?.hint === "string" ? (pub!.hint as string) : "";
      const theme = typeof pub?.theme === "string" ? (pub!.theme as string) : "";
      const pronunciation = typeof pub?.pronunciation === "string" ? (pub!.pronunciation as string) : "";
      const pronunciationSymbol = typeof pub?.pronunciation_symbol === "string"
        ? (pub!.pronunciation_symbol as string)
        : (typeof pub?.pronunciationSymbol === "string" ? (pub!.pronunciationSymbol as string) : "");
      const prompt = typeof pub?.prompt === "string"
        ? (pub!.prompt as string)
        : (typeof pub?.verb_prompt === "string" ? (pub!.verb_prompt as string) : "");
      const gameType = String(question.game_type ?? "");
      // 문장 변신 미리보기: base 문장을 prompt로, current 형태를 정답 대표값으로 표시한다.
      const isSentenceTransform = gameType === "sentence_transform";
      const previewPrompt = isSentenceTransform && typeof pub?.base === "string" ? pub.base : prompt;
      const previewCorrectAnswer = isSentenceTransform && typeof sec?.current === "string" ? sec.current : correctAnswer;
      const wrongChoices = Array.isArray(sec?.wrong_choices)
        ? (sec!.wrong_choices as unknown[]).map((s) => String(s ?? "")).filter((s) => s.length > 0)
        : [];
      const options = Array.isArray(pub?.options)
        ? (pub!.options as unknown[]).map((s) => String(s ?? "")).filter((s) => s.length > 0)
        : [];
      const example = typeof pub?.example === "string" ? (pub!.example as string) : "";
      const exampleTranslation = typeof pub?.example_translation === "string" ? (pub!.example_translation as string) : "";

      const parseError = Boolean(
        (typeof question.public_payload_json === "string" && (question.public_payload_json as string).trim() !== "" && pub === null) ||
        (typeof question.secret_answer_payload_json === "string" && (question.secret_answer_payload_json as string).trim() !== "" && sec === null)
      );

      const orderJoined = correctOrder.join(" ");
      const orderMatch = correctAnswer !== "" && correctOrder.length > 0 && normalizeForJudge(orderJoined) === normalizeForJudge(correctAnswer);
      let validationStatus: string;
      let validationReasons: string[] = [];
      if (parseError) {
        validationStatus = "정답 데이터 파싱 오류";
      } else if (gameType === "fill_blank") {
        const fillBlankValidation = validateFillBlankQuestion({
          prompt,
          correctAnswer,
          wrongChoices,
          meaning,
          example,
          exampleTranslation,
          hint,
          batchLanguage: String(batch.language ?? ""),
          batchDifficulty: String(batch.difficulty ?? ""),
          gameType,
        });
        validationStatus = fillBlankValidation.status;
        validationReasons = fillBlankValidation.reasons;
      } else if (gameType === "tikitaka") {
        const tikitakaValidation = validateTikitakaQuestion({
          prompt,
          correctAnswer,
          wrongChoices,
          batchLanguage: String(batch.language ?? ""),
          batchDifficulty: String(batch.difficulty ?? ""),
          gameType,
        });
        validationStatus = tikitakaValidation.status;
        validationReasons = tikitakaValidation.reasons;
      } else if (shuffledSegments.length >= 2 && correctAnswer !== "" && correctOrder.length > 0 && orderMatch) {
        validationStatus = "정상";
      } else if (gameType === "word_rush") {
        const wordRushReasons: string[] = [];
        if (!theme) wordRushReasons.push("theme이 비어 있습니다");
        if (!correctAnswer) wordRushReasons.push("answer가 비어 있습니다");
        if (!meaning) wordRushReasons.push("meaning이 비어 있습니다");
        if (!hint) wordRushReasons.push("hint이 비어 있습니다");
        validationStatus = wordRushReasons.length === 0 ? "정상" : "데이터 누락";
        validationReasons = wordRushReasons;
      } else if (gameType === "listening_dictation") {
        // 받아쓰기: pronunciation/wrong_choices는 불필요. prompt(question)·correctAnswer·meaning만 확인.
        const dictationReasons: string[] = [];
        if (!prompt) dictationReasons.push("question이 비어 있습니다");
        if (!correctAnswer) dictationReasons.push("answer가 비어 있습니다");
        if (!meaning) dictationReasons.push("meaning이 비어 있습니다");
        validationStatus = dictationReasons.length === 0 ? "정상" : "데이터 누락";
        validationReasons = dictationReasons;
      } else if (gameType === "sentence_transform") {
        // 문장 변신: base + 5개 문장 형태가 secret에 모두 존재하고 서로 달라야 정상.
        const stForms = SENTENCE_TRANSFORM_FORM_KEYS.map((k) =>
          typeof sec?.[k] === "string" ? (sec![k] as string) : ""
        );
        const stReasons: string[] = [];
        if (!previewPrompt) stReasons.push("base가 비어 있습니다");
        if (stForms.some((v) => !v)) stReasons.push("5개 문장 형태(current/past/future/negative_an/negative_mot)가 모두 필요합니다");
        const stNormalized = stForms.map((v) => normalizeSentenceTransform(v));
        for (let i = 0; i < stNormalized.length; i += 1) {
          for (let j = i + 1; j < stNormalized.length; j += 1) {
            if (stNormalized[i] && stNormalized[i] === stNormalized[j]) {
              stReasons.push("정규화 후 동일한 문장 형태가 있습니다 (5지선다 생성 불가)");
            }
          }
        }
        validationStatus = stReasons.length === 0 ? "정상" : "데이터 누락";
        validationReasons = stReasons;
      } else {
        validationStatus = "데이터 누락";
      }

      return {
        questionCode: String(question.question_code ?? ""),
        revision: Number(question.revision) || 0,
        gameType,
        status: String(question.status ?? ""),
        sourceBatchCode: String(question.source_batch_code ?? ""),
        theme,
        shuffledSegments,
        correctAnswer: previewCorrectAnswer,
        correctOrder,
        acceptedAnswers,
        meaning,
        hint,
        pronunciation,
        pronunciationSymbol,
        prompt: previewPrompt,
        wrongChoices,
        options,
        example,
        exampleTranslation,
        parseError,
        validationStatus,
        validationReasons,
      };
    });
    return json({ ok: true, batch, questions: mapped });
  }

  if (operation === "activate") {
    if (batch.status === "failed") return json({ ok: false, error: "failed_batch_cannot_activate" }, 409);

    // Image Word Typing supports small QA batches (1-9 questions).
    // 문장 변신은 1행=1세트이며 1게임에 2세트가 필요하므로 최소 2세트만 허용한다.
    // Other game types keep the existing minimum of 10 questions.
    const minimumRequiredQuestions =
      batch.game_type === "image_word_typing" ? 1 : batch.game_type === "sentence_transform" ? 2 : 10;
    if (Number(batch.valid_rows || 0) < minimumRequiredQuestions) {
      return json({
        ok: false,
        error: minimumRequiredQuestions === 1
          ? "at_least_1_question_required"
          : "at_least_10_questions_required",
        minimum_required_questions: minimumRequiredQuestions,
        valid_rows: Number(batch.valid_rows || 0),
        game_type: batch.game_type,
      }, 409);
    }
    const now = new Date().toISOString();

    const activeVersions = await base44.asServiceRole.entities.QuestionMaterialBatch.filter({
      material_code: batch.material_code,
      status: "active",
    }, "-version", 50);

    for (const active of activeVersions) {
      if (active.batch_code === batchCode) continue;
      await base44.asServiceRole.entities.QuestionMaterialBatch.update(active.id, {
        status: "replaced",
        replaced_by_batch_code: batchCode,
        deactivated_at: now,
      });
      let hasMore = true;
      while (hasMore) {
        const result = await base44.asServiceRole.entities.QuestionBank.updateMany(
          { source_batch_code: active.batch_code, status: "published" },
          { $set: { status: "retired", retired_at: now } }
        );
        hasMore = result.has_more;
      }
    }

    let hasMore = true;
    let updated = 0;
    while (hasMore) {
      const result = await base44.asServiceRole.entities.QuestionBank.updateMany(
        { source_batch_code: batchCode, status: { $in: ["draft", "retired"] } },
        { $set: { status: "published", published_at: now }, $unset: { retired_at: "" } }
      );
      updated += result.updated;
      hasMore = result.has_more;
    }

    await base44.asServiceRole.entities.QuestionMaterialBatch.update(batch.id, {
      status: "active",
      activated_at: now,
    });
    return json({ ok: true, status: "active", updatedQuestions: updated });
  }

  if (operation === "deactivate") {
    const now = new Date().toISOString();
    let hasMore = true;
    let updated = 0;
    while (hasMore) {
      const result = await base44.asServiceRole.entities.QuestionBank.updateMany(
        { source_batch_code: batchCode, status: "published" },
        { $set: { status: "retired", retired_at: now } }
      );
      updated += result.updated;
      hasMore = result.has_more;
    }
    await base44.asServiceRole.entities.QuestionMaterialBatch.update(batch.id, {
      status: "inactive",
      deactivated_at: now,
    });
    return json({ ok: true, status: "inactive", updatedQuestions: updated });
  }

  // ===== 개별 문제 관리 (listQuestions / searchQuestions / getQuestionDetail / reviseQuestion / retireQuestion) =====

  if (operation === "listQuestions" || operation === "searchQuestions") {
    const targetBatchCode = String(body.batchCode || "").trim();
    if (!targetBatchCode) return json({ ok: false, error: "batch_code_required" }, 400);
    const page = Math.max(1, Number(body.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(body.pageSize) || 20));
    const query = String(body.query || "").trim().toLowerCase();
    const qf: Record<string, unknown> = { source_batch_code: targetBatchCode };
    if (body.gameType) qf.game_type = String(body.gameType);
    if (body.language) qf.language = String(body.language);
    if (body.difficulty) qf.difficulty = String(body.difficulty);
    if (body.status) qf.status = String(body.status);
    if (body.questionCode) qf.question_code = String(body.questionCode);

    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      qf,
      "question_code",
      1000,
      0,
      ["question_revision_key", "question_code", "revision", "game_type", "language", "difficulty", "status", "source_batch_code", "public_payload_json", "secret_answer_payload_json"]
    );

    const flatList: Array<Record<string, unknown>> = [];
    for (const r of (records as Record<string, unknown>[])) {
      const flat = flattenQuestionForAdmin(r);
      if (!flat) continue;
      if (query) {
        const hay = `${flat.question}\n${flat.answer}\n${flat.questionCode}\n${flat.sourceBatchCode}\n${flat.meaning}`.toLowerCase();
        if (!hay.includes(query)) continue;
      }
      flatList.push({
        questionRevisionKey: flat.questionRevisionKey,
        questionCode: flat.questionCode,
        revision: flat.revision,
        gameType: flat.gameType,
        language: flat.language,
        difficulty: flat.difficulty,
        status: flat.status,
        sourceBatchCode: flat.sourceBatchCode,
        question: flat.question,
        answer: flat.answer,
        meaning: flat.meaning,
      });
    }
    flatList.sort((a, b) =>
      String(a.questionCode).localeCompare(String(b.questionCode)) || Number(b.revision) - Number(a.revision)
    );
    const total = flatList.length;
    const start = (page - 1) * pageSize;
    const pageItems = flatList.slice(start, start + pageSize);
    return json({ ok: true, items: pageItems, total, page, pageSize });
  }

  if (operation === "getQuestionDetail") {
    const questionRevisionKey = String(body.questionRevisionKey || "").trim();
    if (!questionRevisionKey) return json({ ok: false, error: "question_revision_key_required" }, 400);
    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: questionRevisionKey },
      "-revision",
      5,
      0,
      ["question_revision_key", "question_code", "revision", "game_type", "language", "difficulty", "status", "source_batch_code", "public_payload_json", "secret_answer_payload_json"]
    );
    if (!records || records.length === 0) return json({ ok: false, error: "question_not_found" }, 404);
    const flat = flattenQuestionForAdmin(records[0]);
    if (!flat) return json({ ok: false, error: "parse_error" }, 500);
    return json({ ok: true, question: flat });
  }

  if (operation === "retireQuestion") {
    const questionRevisionKey = String(body.questionRevisionKey || "").trim();
    if (!questionRevisionKey) return json({ ok: false, error: "question_revision_key_required" }, 400);
    const records = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: questionRevisionKey },
      "-revision",
      5,
      0,
      ["id", "question_revision_key", "status", "question_code"]
    );
    if (!records || records.length === 0) return json({ ok: false, error: "question_not_found" }, 404);
    const rec = records[0] as Record<string, unknown>;
    const recId = String(rec.id ?? "");
    if (!recId) return json({ ok: false, error: "question_not_found" }, 404);
    if (String(rec.status) === "retired") return json({ ok: false, error: "already_retired" }, 409);
    const now = new Date().toISOString();
    // 정확한 id 한 건만 retired (question_code 기반 updateMany 사용 금지)
    await base44.asServiceRole.entities.QuestionBank.update(recId, { status: "retired", retired_at: now });
    // retired 재조회 확인
    const retireCheck = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: questionRevisionKey },
      "-revision",
      2,
      0,
      ["id", "status"]
    ) as Record<string, unknown>[];
    if (!retireCheck || retireCheck.length === 0 || String(retireCheck[0].id ?? "") !== recId || String(retireCheck[0].status) !== "retired") {
      return json({ ok: false, error: "retire_failed" }, 500);
    }
    return json({ ok: true, retired: true });
  }

  if (operation === "reviseQuestion") {
    // ===== 보상 처리 기반 안전 수정 =====
    // 원칙: (1) 신규 revision은 항상 draft로 생성 (2) 기존 retired → 신규 published 순으로 전환
    //       (3) 모든 단일 레코드 조작은 id 또는 question_revision_key로 정확히 1건만 지정
    //       (4) 어떤 단계 실패 시에도 다른 문제/다른 배치는 수정하지 않음
    //       (5) 광범위 updateMany($ne 등) 사용 금지
    const questionRevisionKey = String(body.questionRevisionKey || "").trim();
    if (!questionRevisionKey) return json({ ok: false, error: "question_revision_key_required" }, 400);
    const reason = String(body.reason || "").trim();
    if (!reason) return json({ ok: false, error: "reason_required" }, 400);
    if (reason.length > 500) return json({ ok: false, error: "reason_too_long" }, 400);
    const isActive = body.isActive !== false;

    const edits = {
      question: String(body.question ?? ""),
      answer: String(body.answer ?? ""),
      wrong1: String(body.wrong1 ?? ""),
      wrong2: String(body.wrong2 ?? ""),
      wrong3: String(body.wrong3 ?? ""),
      meaning: String(body.meaning ?? ""),
      pronunciation: String(body.pronunciation ?? ""),
      example: String(body.example ?? ""),
      exampleTranslation: String(body.exampleTranslation ?? ""),
      hint: String(body.hint ?? ""),
    };

    // 1) 기존 레코드 로드 (정확한 question_revision_key로 1건)
    const oldRecords = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: questionRevisionKey },
      "-revision",
      5,
      0,
      ["id", "question_revision_key", "question_code", "revision", "game_type", "language", "difficulty", "status", "source_batch_code", "public_payload_json", "secret_answer_payload_json", "scoring_policy_json", "schema_version"]
    );
    if (!oldRecords || oldRecords.length === 0) return json({ ok: false, error: "question_not_found" }, 404);
    const old = oldRecords[0] as Record<string, unknown>;
    const oldId = String(old.id ?? "");
    if (!oldId) return json({ ok: false, error: "question_not_found" }, 404);
    const gameType = String(old.game_type ?? "");
    const oldPublic = safePublicPayload(old.public_payload_json);
    const oldSecret = safeSecretPayload(old.secret_answer_payload_json);
    if (!oldPublic || !oldSecret) return json({ ok: false, error: "parse_error" }, 500);

    // 1) 저장 전 입력값 검증 — 실패 시 기존 레코드 미변경
    const validation = validateRevisionEdits(gameType, edits);
    if (!validation.valid) return json({ ok: false, error: "validation_failed", errors: validation.errors }, 400);

    // 게임별 구조 보존하며 새 페이로드 구성
    const built = buildRevisedPayloads(gameType, oldPublic, oldSecret, edits);
    const oldRevision = Number(old.revision) || 0;
    const newRevision = oldRevision + 1;
    const questionCode = String(old.question_code ?? "");
    const oldSourceBatchCode = String(old.source_batch_code ?? "");
    const oldLanguage = String(old.language ?? "");
    const oldDifficulty = String(old.difficulty ?? "");
    const newKey = `${questionCode}|${newRevision}`;
    const oldStatus = String(old.status ?? "");

    // 새 revision 키 중복 확인
    const dupCheck = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: newKey },
      "-revision",
      2,
      0,
      ["question_revision_key"]
    );
    if (dupCheck && dupCheck.length > 0) return json({ ok: false, error: "revision_key_conflict" }, 409);

    // 2) 동일 논리 범위 published 레코드 사전 확인 (source_batch_code 포함 — 크로스 배치 오염 방지)
    const logicalScopeFilter = {
      source_batch_code: oldSourceBatchCode,
      question_code: questionCode,
      game_type: gameType,
      language: oldLanguage,
      difficulty: oldDifficulty,
      status: "published",
    };
    const scopePublished = await base44.asServiceRole.entities.QuestionBank.filter(
      logicalScopeFilter,
      "-revision",
      10,
      0,
      ["id", "question_revision_key", "status"]
    ) as Record<string, unknown>[];
    const publishedCount = scopePublished ? scopePublished.length : 0;
    const oldIsPublished = oldStatus === "published";
    const oldIsDraft = oldStatus === "draft";
    // retired 문제는 수정 불가
    if (oldStatus === "retired") return json({ ok: false, error: "already_retired" }, 409);
    // 3) 논리 범위 사전 검사 — published 대상이면 정확히 1개(자신), draft 대상이면 0개
    if (oldIsPublished) {
      if (publishedCount === 0) return json({ ok: false, error: "published_revision_missing" }, 409);
      if (publishedCount > 1) return json({ ok: false, error: "published_revision_conflict", publishedCount }, 409);
      if (String(scopePublished[0].question_revision_key ?? "") !== questionRevisionKey) {
        return json({ ok: false, error: "published_revision_conflict" }, 409);
      }
    } else if (oldIsDraft) {
      if (publishedCount > 0) return json({ ok: false, error: "published_revision_conflict", publishedCount }, 409);
    } else {
      return json({ ok: false, error: "unsupported_status" }, 409);
    }

    // 배치 상태 확인 → 최종 published 전환 여부 결정
    const batchMatches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { batch_code: oldSourceBatchCode },
      "-version",
      2,
      0,
      ["id", "status"]
    );
    const batchStatus = String(batchMatches?.[0]?.status ?? "");
    // 신규 revision 최초 상태는 항상 draft (보상 안전성)
    const now = new Date().toISOString();
    const shouldFinalPublish = isActive && batchStatus === "active" && oldIsPublished;

    // content_hash 재계산 (importQuestionMaterial과 동일한 해시 입력 구조)
    const hashRecord = {
      question_code: questionCode,
      revision: newRevision,
      game_type: gameType,
      language: oldLanguage,
      difficulty: oldDifficulty,
      public_payload: built.publicPayload,
      secret_answer_payload: built.secretPayload,
      scoring_policy: built.scoringPolicy,
    };
    const contentHash = await calculateQuestionContentHash(hashRecord);
    const adminNote = `[revised by ${admin.email || "admin"} on ${now}] reason: ${reason}`;

    // 4) 신규 revision을 반드시 status=draft로 생성 (기존 published 보호 — 생성 실패 시 기존 유지)
    let newRecordId = "";
    try {
      const newRecord = await base44.asServiceRole.entities.QuestionBank.create({
        question_revision_key: newKey,
        question_code: questionCode,
        revision: newRevision,
        game_type: gameType,
        language: oldLanguage,
        difficulty: oldDifficulty,
        public_payload_json: canonicalizeJson(built.publicPayload),
        secret_answer_payload_json: canonicalizeJson(built.secretPayload),
        scoring_policy_json: canonicalizeJson({ policy: built.scoringPolicy, max_points: 100 }),
        content_hash: contentHash,
        status: "draft",
        schema_version: Number(old.schema_version) || 1,
        created_at: now,
        source_batch_code: oldSourceBatchCode,
        admin_note: adminNote,
      });
      newRecordId = String(newRecord?.id ?? "");
    } catch {
      // 신규 draft 생성 실패 → 기존 문제를 건드리지 않고 실패 반환
      return json({ ok: false, error: "create_failed" }, 500);
    }
    if (!newRecordId) return json({ ok: false, error: "create_failed" }, 500);

    // 5) 신규 draft 정상 생성 재조회 확인
    const newDraftCheck = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: newKey },
      "-revision",
      2,
      0,
      ["id", "question_revision_key", "status"]
    ) as Record<string, unknown>[];
    if (!newDraftCheck || newDraftCheck.length === 0 || String(newDraftCheck[0].id ?? "") !== newRecordId) {
      // 생성 결과 불일치 — 신규 레코드 정리 후 실패 반환 (기존 미변경)
      try { await base44.asServiceRole.entities.QuestionBank.update(newRecordId, { status: "retired", retired_at: now }); } catch {}
      return json({ ok: false, error: "create_failed" }, 500);
    }

    // draft 배치(기존이 draft)인 경우: 신규 draft 생성 후 기존 draft를 retired, published 전환 없음
    if (!shouldFinalPublish) {
      try {
        await base44.asServiceRole.entities.QuestionBank.update(oldId, { status: "retired", retired_at: now });
      } catch {
        // 기존 retired 실패 → 신규 revision은 draft/retired 유지, 기존 published 보존, 실패 반환
        try { await base44.asServiceRole.entities.QuestionBank.update(newRecordId, { status: "retired", retired_at: now }); } catch {}
        return json({ ok: false, error: "retire_old_failed" }, 500);
      }
      // 기존 retired 재조회 확인
      const oldRetiredCheck = await base44.asServiceRole.entities.QuestionBank.filter(
        { question_revision_key: questionRevisionKey },
        "-revision",
        2,
        0,
        ["id", "status"]
      ) as Record<string, unknown>[];
      if (!oldRetiredCheck || oldRetiredCheck.length === 0 || String(oldRetiredCheck[0].status) !== "retired") {
        try { await base44.asServiceRole.entities.QuestionBank.update(newRecordId, { status: "retired", retired_at: now }); } catch {}
        return json({ ok: false, error: "retire_old_failed" }, 500);
      }
      return json({ ok: true, newQuestionRevisionKey: newKey, newRevision, newStatus: "draft" });
    }

    // 6) 기존 revision을 정확한 id로 retired
    let oldRetiredOk = false;
    try {
      await base44.asServiceRole.entities.QuestionBank.update(oldId, { status: "retired", retired_at: now });
      oldRetiredOk = true;
    } catch {
      // 기존 retired 실패 → 신규 revision은 draft 유지, 기존 published 보존, 실패 반환
      try { await base44.asServiceRole.entities.QuestionBank.update(newRecordId, { status: "retired", retired_at: now }); } catch {}
      return json({ ok: false, error: "retire_old_failed" }, 500);
    }
    // 7) 기존 revision retired 재조회 확인
    const oldRetiredCheck = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: questionRevisionKey },
      "-revision",
      2,
      0,
      ["id", "status"]
    ) as Record<string, unknown>[];
    if (!oldRetiredCheck || oldRetiredCheck.length === 0 || String(oldRetiredCheck[0].id ?? "") !== oldId || String(oldRetiredCheck[0].status) !== "retired") {
      // retired 미확정 → 신규 draft 정리, 기존 복구 시도, 실패 반환
      try { await base44.asServiceRole.entities.QuestionBank.update(newRecordId, { status: "retired", retired_at: now }); } catch {}
      try { await base44.asServiceRole.entities.QuestionBank.update(oldId, { status: "published", published_at: now }); } catch {}
      return json({ ok: false, error: "retire_old_failed" }, 500);
    }

    // 8) 신규 revision을 정확한 id로 published
    let publishOk = false;
    try {
      await base44.asServiceRole.entities.QuestionBank.update(newRecordId, { status: "published", published_at: now });
      publishOk = true;
    } catch {
      publishOk = false;
    }
    // 9) 신규 revision published 재조회 확인
    let newPublishVerified = false;
    if (publishOk) {
      const newPubCheck = await base44.asServiceRole.entities.QuestionBank.filter(
        { question_revision_key: newKey },
        "-revision",
        2,
        0,
        ["id", "question_revision_key", "status"]
      ) as Record<string, unknown>[];
      if (newPubCheck && newPubCheck.length > 0 && String(newPubCheck[0].id ?? "") === newRecordId && String(newPubCheck[0].status) === "published") {
        newPublishVerified = true;
      }
    }

    if (!newPublishVerified) {
      // 신규 publish 실패 → 기존 revision을 정확한 id로 published 복구
      let restoreOk = false;
      try {
        await base44.asServiceRole.entities.QuestionBank.update(oldId, { status: "published", published_at: now });
        const restoreCheck = await base44.asServiceRole.entities.QuestionBank.filter(
          { question_revision_key: questionRevisionKey },
          "-revision",
          2,
          0,
          ["id", "status"]
        ) as Record<string, unknown>[];
        if (restoreCheck && restoreCheck.length > 0 && String(restoreCheck[0].id ?? "") === oldId && String(restoreCheck[0].status) === "published") {
          restoreOk = true;
        }
      } catch {
        restoreOk = false;
      }
      // 신규 revision은 retired 처리 (정확한 id)
      try { await base44.asServiceRole.entities.QuestionBank.update(newRecordId, { status: "retired", retired_at: now }); } catch {}
      if (restoreOk) {
        return json({ ok: false, error: "publish_new_failed" }, 500);
      }
      // 복구도 실패 → 임의 updateMany 금지, 관리자 개입 필요
      console.error(`[reviseQuestion] revision_recovery_required old_revision_key=${questionRevisionKey} new_revision_key=${newKey}`);
      return json({ ok: false, error: "revision_recovery_required", oldRevisionKey: questionRevisionKey, newRevisionKey: newKey }, 500);
    }

    // 10) 논리 범위 내 published가 신규 revision 1개뿐인지 최종 확인
    const finalScopeCheck = await base44.asServiceRole.entities.QuestionBank.filter(
      logicalScopeFilter,
      "-revision",
      10,
      0,
      ["id", "question_revision_key", "status"]
    ) as Record<string, unknown>[];
    const finalPublished = (finalScopeCheck || []).filter((r) => String(r.status) === "published");
    if (finalPublished.length !== 1 || String(finalPublished[0].question_revision_key ?? "") !== newKey) {
      // 범위 내 published가 신규 1개가 아니면 → 신규를 다시 draft/retired, 기존 복구 시도
      try { await base44.asServiceRole.entities.QuestionBank.update(newRecordId, { status: "retired", retired_at: now }); } catch {}
      try { await base44.asServiceRole.entities.QuestionBank.update(oldId, { status: "published", published_at: now }); } catch {}
      console.error(`[reviseQuestion] revision_recovery_required old_revision_key=${questionRevisionKey} new_revision_key=${newKey} final_published=${finalPublished.length}`);
      return json({ ok: false, error: "revision_recovery_required", oldRevisionKey: questionRevisionKey, newRevisionKey: newKey }, 500);
    }

    return json({ ok: true, newQuestionRevisionKey: newKey, newRevision, newStatus: "published" });
  }

  return json({ ok: false, error: "unsupported_operation" }, 400);
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}