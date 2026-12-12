import { createClientFromRequest } from "npm:@base44/sdk";
import {
  calculateQuestionContentHash,
  calculateQuestionSetContentHash,
  canonicalizeJson,
} from "../../shared/officialContentUtils.ts";
import {
  VERB_TYPING_SAMPLE_MATERIAL_CODE,
  validateVerbTypingRows,
  buildVerbTypingQuestionRecords,
  buildVerbTypingQuestionSetRecord,
  computeBatchChecksum,
} from "../../shared/verbTypingSampleImport.ts";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

/**
 * 동사 타이핑(verb_typing) 한국어 초급 샘플 Import (Dry Run + 실제 Import).
 *
 * - dryRun=true: 검증·해시·중복 검사만 수행(Entity 쓰기 없음).
 * - dryRun=false: 관리자만 호출. 같은 material_code 또는 content_hash가 있으면 멱등 skip.
 * - content_hash는 이 서버에서만 계산(officialContentUtils)하여 QuestionBank/QuestionSet에 저장.
 * - 기존 typing 게임·기존 문제 데이터는 수정/삭제하지 않는다.
 */
export default async function (req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);
    let user;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (user?.role !== "admin") return json({ ok: false, error: "admin_required" }, 403);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ ok: false, error: "invalid_json" }, 400);
    }

    const dryRun = Boolean(body.dryRun);
    const fileName = String(body.fileName ?? "verb_typing_korean_sample.csv");
    const language = "korean";
    const difficulty = "beginner";
    const rows = body.rows;

    const validation = validateVerbTypingRows(rows, { language, difficulty });
    if (!validation.valid) {
      return json(
        {
          ok: false,
          error: "validation_failed",
          errors: validation.errors.slice(0, 200),
          errorRows: validation.errorRows,
        },
        400
      );
    }

    const materialCode = VERB_TYPING_SAMPLE_MATERIAL_CODE;
    const normalized = validation.normalized;
    const now = new Date().toISOString();
    const version = 1;

    const questionRecords = buildVerbTypingQuestionRecords(normalized, {
      materialCode,
      version,
    });
    for (const rec of questionRecords) {
      rec.content_hash = await calculateQuestionContentHash(rec.hashRecord);
    }

    const questionSet = buildVerbTypingQuestionSetRecord(questionRecords, {
      materialCode,
      version,
      language,
      difficulty,
    });
    questionSet.content_hash = await calculateQuestionSetContentHash(questionSet.hashRecord);

    const batchChecksum = await computeBatchChecksum(normalized);

    // 중복 검사(읽기 전용)
    const existingByCode = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { material_code: materialCode },
      "-version",
      50
    );
    const existingByChecksum = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { file_checksum: batchChecksum },
      "-version",
      50
    );
    const duplicate = existingByCode.length > 0 || existingByChecksum.length > 0;
    const duplicateReason =
      existingByCode.length > 0
        ? "material_code_exists"
        : existingByChecksum.length > 0
        ? "content_hash_exists"
        : null;

    if (dryRun) {
      return json({
        ok: true,
        dryRun: true,
        materialCode,
        version,
        contentHash: batchChecksum,
        questionSetCode: questionSet.question_set_code,
        counts: {
          questionBank: questionRecords.length,
          questionSet: 1,
          batch: 1,
        },
        totalRows: normalized.length,
        errorRows: validation.errorRows,
        duplicateCount: duplicate ? 1 : 0,
        duplicateReason,
        maxScore: questionSet.max_score,
        scoringPolicy: "text_normalize",
        normalizationPolicy: "text_nfkc_ignore_spaces",
      });
    }

    // 실제 Import
    if (duplicate) {
      return json({
        ok: true,
        skipped: true,
        reason: duplicateReason,
        materialCode,
        contentHash: batchChecksum,
      });
    }

    // question_revision 충돌 사전 검사
    const revisionKeys = questionRecords.map((r) => r.question_revision_key);
    const conflicts = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: { $in: revisionKeys } },
      "-created_date",
      10
    );
    if (conflicts.length > 0) {
      return json({ ok: false, error: "question_revision_conflict" }, 409);
    }

    const batchCode = `${materialCode}__v${version}`;
    const batch = await base44.asServiceRole.entities.QuestionMaterialBatch.create({
      batch_version_key: `${materialCode}|${version}`,
      batch_code: batchCode,
      material_code: materialCode,
      version,
      original_file_name: fileName,
      file_checksum: batchChecksum,
      game_type: "verb_typing",
      language,
      difficulty,
      total_rows: questionRecords.length,
      valid_rows: questionRecords.length,
      error_rows: 0,
      status: "importing",
      uploaded_at: now,
      admin_note: "동사 타이핑 한국어 초급 샘플 시험 등록",
    });

    const report: Record<string, unknown> = {
      batchId: batch.id,
      batchCode,
      questionBankCreated: 0,
      questionSetCreated: 0,
      partial: false,
    };

    try {
      const bankRecords = questionRecords.map((r) => ({
        question_revision_key: r.question_revision_key,
        question_code: r.question_code,
        revision: r.revision,
        game_type: r.game_type,
        language: r.language,
        difficulty: r.difficulty,
        public_payload_json: canonicalizeJson(r.public_payload),
        secret_answer_payload_json: canonicalizeJson(r.secret_answer_payload),
        scoring_policy_json: canonicalizeJson({ policy: r.scoring_policy, max_points: 100 }),
        content_hash: r.content_hash,
        status: "draft",
        schema_version: 1,
        created_at: now,
        source_batch_code: batchCode,
        admin_note: `동사 타이핑 샘플 / ${fileName}`,
      }));
      await base44.asServiceRole.entities.QuestionBank.bulkCreate(bankRecords);
      report.questionBankCreated = bankRecords.length;

      const setRecord = {
        question_set_version_key: `${questionSet.question_set_code}|${version}`,
        question_set_code: questionSet.question_set_code,
        version,
        game_type: "verb_typing",
        language,
        difficulty,
        ordered_question_refs_json: canonicalizeJson(questionSet.ordered_question_refs),
        total_questions: questionSet.total_questions,
        max_score: questionSet.max_score,
        content_hash: questionSet.content_hash,
        status: "draft",
        schema_version: 1,
        created_at: now,
        source_batch_code: batchCode,
        admin_note: "동사 타이핑 샘플 세트",
      };
      await base44.asServiceRole.entities.QuestionSet.create(setRecord);
      report.questionSetCreated = 1;

      await base44.asServiceRole.entities.QuestionMaterialBatch.update(batch.id, { status: "draft" });

      return json({
        ok: true,
        dryRun: false,
        materialCode,
        version,
        contentHash: batchChecksum,
        questionSetCode: questionSet.question_set_code,
        summary: report,
      });
    } catch (error) {
      report.partial = true;
      report.error = error instanceof Error ? error.message : "unknown";
      await base44.asServiceRole.entities.QuestionMaterialBatch
        .update(batch.id, {
          status: "failed",
          admin_note: `동사 타이핑 샘플 가져오기 실패: ${report.error}`,
        })
        .catch(() => {});
      return json({ ok: false, error: "import_failed", partial: report }, 500);
    }
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}