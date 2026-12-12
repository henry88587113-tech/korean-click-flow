import { createClientFromRequest } from "npm:@base44/sdk";
import {
  calculateQuestionContentHash,
  canonicalizeJson,
} from "../../shared/officialContentUtils.ts";
import {
  validateVerbTypingRows,
  buildVerbTypingQuestionRecords,
  computeBatchChecksum,
} from "../../shared/verbTypingSampleImport.ts";

/**
 * Verb Typing 한국어 신규 800문항 Full Import (Dry-run 우선).
 *
 * 정책(VERB_TYPING_KOREAN_FULL_IMPORT_V1):
 * - dry_run 기본값 true. dry_run=true에서는 Entity 쓰기 없이 예상값만 반환.
 * - difficulty: beginner/intermediate/advanced 만 허용(intermediate_advanced 신규 경로 사용 금지).
 * - 7개 CSV → 7개 독립 QuestionMaterialBatch(material_code = verb_typing_korean_{difficulty}_{tense}).
 * - 매핑/해시는 기존 verbTypingSampleImport(buildVerbTypingQuestionRecords, computeBatchChecksum)를
 *   source of truth로 재사용. 중복 구현 금지.
 * - draft-first: QuestionBank status=draft, Batch status=draft 로 생성. activate/publish는 별도 단계.
 * - 중복 방지: file_checksum / material_code / batch_code / question_revision_key.
 * - 기존 importQuestionMaterial(verb_typing)·sample importer·draft 10문항은 수정/삭제하지 않는다.
 */

const ALLOWED_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);
const ALLOWED_TENSES = new Set(["base", "present", "past", "future"]);
const MAX_ROWS = 1000;
const CONFIRMATION_TEXT = "IMPORT_VERB_TYPING_FULL";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function normText(value: unknown): string {
  return String(value ?? "").trim();
}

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

    // dry_run 기본값 true (안전 기본). 명시적으로 false일 때만 실제 쓰기.
    const dryRun =
      body.dry_run === false || body.dryRun === false ? false : true;

    const fileName = normText(body.file_name || body.fileName);
    const gameType = normText(body.game_type || body.gameType).toLowerCase();
    const language = normText(body.language).toLowerCase();
    const difficulty = normText(body.difficulty).toLowerCase();
    const tense = normText(body.tense).toLowerCase();
    const providedMaterialCode = normText(body.material_code || body.materialCode);
    const confirmationText = normText(body.confirmation_text || body.confirmationText);
    const rows = body.rows;

    if (gameType && gameType !== "verb_typing") {
      return json({ ok: false, error: "invalid_game_type", message: "game_type은 verb_typing이어야 합니다." }, 400);
    }
    if (language !== "korean") {
      return json({ ok: false, error: "invalid_language", message: "language는 korean만 지원합니다." }, 400);
    }
    if (!ALLOWED_DIFFICULTIES.has(difficulty)) {
      return json({ ok: false, error: "invalid_difficulty", message: "difficulty는 beginner/intermediate/advanced만 허용합니다(intermediate_advanced 사용 불가)." }, 400);
    }
    if (!ALLOWED_TENSES.has(tense)) {
      return json({ ok: false, error: "invalid_tense", message: "tense는 base/present/past/future만 허용합니다." }, 400);
    }
    if (!fileName) {
      return json({ ok: false, error: "file_name_required" }, 400);
    }

    const materialCode = `verb_typing_korean_${difficulty}_${tense}`;
    if (providedMaterialCode && providedMaterialCode !== materialCode) {
      return json({ ok: false, error: "material_code_mismatch", expected: materialCode, provided: providedMaterialCode }, 400);
    }

    // 검증(재사용: validateVerbTypingRows, maxRows 1000)
    const validation = validateVerbTypingRows(rows, { language, difficulty }, { maxRows: MAX_ROWS });
    if (!validation.valid) {
      return json({ ok: false, error: "validation_failed", errors: validation.errors.slice(0, 200), errorRows: validation.errorRows }, 400);
    }

    // 단일 파일 = 단일 tense 일관성
    const tenseInconsistent = validation.normalized.some((r) => r.tense !== tense);
    if (tenseInconsistent) {
      return json({ ok: false, error: "tense_inconsistent", message: `파일 내 tense가 ${tense}가 아닌 행이 있습니다.` }, 400);
    }

    const normalized = validation.normalized;
    const now = new Date().toISOString();

    // 버전 계산(읽기 전용): 동일 material_code 최대 version + 1
    const previousBatches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { material_code: materialCode },
      "-version",
      50
    );
    const version = previousBatches.length > 0 ? Number(previousBatches[0].version || 0) + 1 : 1;
    const batchCode = `${materialCode}__v${version}`;

    // 매핑(재사용: buildVerbTypingQuestionRecords)
    const questionRecords = buildVerbTypingQuestionRecords(normalized, { materialCode, version });
    for (const rec of questionRecords) {
      rec.content_hash = await calculateQuestionContentHash(rec.hashRecord);
    }
    const batchChecksum = await computeBatchChecksum(normalized);

    // 중복 검사(읽기 전용)
    const existingByChecksum = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
      { file_checksum: batchChecksum },
      "-version",
      50
    );
    const sameFile = existingByChecksum.length > 0;
    const sameMaterialCodeExisting = previousBatches.length > 0;
    const duplicateRisk = sameFile;
    let duplicateReason: string | null = null;
    if (sameFile) duplicateReason = "same_file_already_uploaded";
    else if (sameMaterialCodeExisting) duplicateReason = "material_code_version_exists";

    // question_revision 충돌 검사(읽기 전용)
    const revisionKeys = questionRecords.map((r) => r.question_revision_key);
    const revisionConflicts = await base44.asServiceRole.entities.QuestionBank.filter(
      { question_revision_key: { $in: revisionKeys } },
      "-created_date",
      10
    );
    const revisionConflict = revisionConflicts.length > 0;

    if (dryRun) {
      // dry_run=true: Entity 쓰기 없이 예상값만 반환
      return json({
        ok: true,
        dry_run: true,
        material_code: materialCode,
        difficulty,
        tense,
        version,
        expected_batch_code: batchCode,
        expected_question_count: questionRecords.length,
        expected_question_codes: questionRecords.map((r) => r.question_code),
        file_checksum: batchChecksum,
        accepted_answers_mapping_sample: {
          row: 1,
          answer: normalized[0].answer,
          accepted_answers: questionRecords[0].secret_answer_payload.accepted_answers,
        },
        duplicate_risk: duplicateRisk,
        duplicate_reason: duplicateReason,
        revision_conflict: revisionConflict,
        validation_errors: [],
        status_policy: { question_bank: "draft", batch: "draft", activate_separated: true },
        counts: { question_bank: questionRecords.length, batch: 1 },
      });
    }

    // === 실제 Import (dry_run=false) — 이번 단계에서는 실행 금지 ===
    if (duplicateRisk) {
      return json({ ok: false, error: "same_file_already_uploaded", file_checksum: batchChecksum }, 409);
    }
    if (revisionConflict) {
      return json({ ok: false, error: "question_revision_conflict" }, 409);
    }
    if (confirmationText !== CONFIRMATION_TEXT) {
      return json({ ok: false, error: "confirmation_text_required", expected: CONFIRMATION_TEXT }, 400);
    }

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
      admin_note: `Verb Typing Full Import / ${difficulty} / ${tense}`,
    });

    const report: Record<string, unknown> = {
      batchId: batch.id,
      batchCode,
      questionBankCreated: 0,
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
        admin_note: `Verb Typing Full / ${fileName}`,
      }));
      await base44.asServiceRole.entities.QuestionBank.bulkCreate(bankRecords);
      report.questionBankCreated = bankRecords.length;
      await base44.asServiceRole.entities.QuestionMaterialBatch.update(batch.id, { status: "draft" });
      return json({
        ok: true,
        dry_run: false,
        material_code: materialCode,
        version,
        batch_code: batchCode,
        summary: report,
      });
    } catch (error) {
      report.partial = true;
      report.error = error instanceof Error ? error.message : "unknown";
      await base44.asServiceRole.entities.QuestionMaterialBatch
        .update(batch.id, { status: "failed", admin_note: `Import 실패: ${report.error}` })
        .catch(() => {});
      return json({ ok: false, error: "import_failed", partial: report }, 500);
    }
  } catch (error) {
    return json({ ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" }, 500);
  }
}