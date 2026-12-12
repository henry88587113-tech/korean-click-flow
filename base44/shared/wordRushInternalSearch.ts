// 단어 폭주 내부 승인 단어 검색(공용 서버 유틸).
// 난이도와 관계없이 같은 테마의 모든 활성 배치를 검사한다.
import { normalizeWordRushWord } from "./wordRushUtils.ts";

type FilterFn = (
  q: Record<string, unknown>,
  sort?: string,
  limit?: number,
  skip?: number,
  fields?: string[]
) => Promise<unknown[]>;

type ServiceRoleClient = {
  asServiceRole: {
    entities: {
      QuestionMaterialBatch: { filter: FilterFn };
      QuestionBank: { filter: FilterFn };
    };
  };
};

const MAX_ACTIVE_BATCHES = 200;
const BATCH_CODE_CHUNK_SIZE = 25;
const QUESTION_PAGE_SIZE = 500;
const MAX_QUESTION_PAGES_PER_CHUNK = 20;

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function parseObject(raw: unknown): Record<string, unknown> {
  try {
    const parsed = JSON.parse(String(raw ?? "{}"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function acceptedAnswers(secret: Record<string, unknown>): unknown[] {
  const values = Array.isArray(secret.accepted_answers)
    ? secret.accepted_answers
    : [secret.correct_answer];
  return values.filter((value) => value !== null && value !== undefined && String(value).trim() !== "");
}

export async function searchInternalApprovedWord(
  base44: ServiceRoleClient,
  theme: string,
  normalizedWord: string
): Promise<boolean> {
  const target = normalizeWordRushWord(normalizedWord);
  const normalizedTheme = String(theme || "").trim();
  if (!target || !normalizedTheme) return false;

  const activeBatches = (await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
    { game_type: "word_rush", language: "korean", status: "active" },
    "-activated_at",
    MAX_ACTIVE_BATCHES,
    0,
    ["batch_code"]
  )) as Array<Record<string, unknown>>;

  const batchCodes = [...new Set((activeBatches || []).map((b) => String(b.batch_code || "")).filter(Boolean))];
  if (batchCodes.length === 0) return false;

  for (const codeChunk of chunks(batchCodes, BATCH_CODE_CHUNK_SIZE)) {
    for (let page = 0; page < MAX_QUESTION_PAGES_PER_CHUNK; page += 1) {
      const candidates = (await base44.asServiceRole.entities.QuestionBank.filter(
        {
          game_type: "word_rush",
          language: "korean",
          status: "published",
          source_batch_code: { $in: codeChunk },
        },
        "-created_date",
        QUESTION_PAGE_SIZE,
        page * QUESTION_PAGE_SIZE,
        ["public_payload_json", "secret_answer_payload_json"]
      )) as Array<Record<string, unknown>>;

      for (const question of candidates || []) {
        const pub = parseObject(question.public_payload_json);
        const pubTheme = String(pub.theme ?? "").trim();
        if (!pubTheme || pubTheme !== normalizedTheme) continue;

        const secret = parseObject(question.secret_answer_payload_json);
        if (acceptedAnswers(secret).some((answer) => normalizeWordRushWord(answer) === target)) {
          return true;
        }
      }

      if (!candidates || candidates.length < QUESTION_PAGE_SIZE) break;
    }
  }

  return false;
}
