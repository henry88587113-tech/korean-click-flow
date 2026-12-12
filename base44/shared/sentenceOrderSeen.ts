/**
 * 한국어 sentence_order 사용자별 무중복 순환 출제 공유 유틸 (shared 단일 원본)
 *
 * 단판(getPracticeTypingQuestions)과 릴레이(createRelayPracticePlan)이 동일한
 * SentenceOrderCycle + QuestionSeen + SentenceOrderIssuance 풀을 공유한다.
 *
 * 핵심 규칙:
 * - language === "korean" && game_type === "sentence_order" 일 때만 적용.
 * - 로그인 사용자만. 게스트는 호출하지 않는다(호출측에서 분기).
 * - 동일 사용자 + 난이도의 풀을 한 cycle 모두 보기 전까지 같은 question_code 재발급 금지.
 * - 문제 발급 시점에 QuestionSeen 기록 → 중간 종료여도 seen 유지.
 * - 동일 issuance_id 재요청 시 동일 세트 반환(멱등성).
 * - CAS(updateMany 조건부 version) + 재조회 검증으로 동시성 보호.
 * - QuestionBank/QuestionMaterialBatch/채점/점수/랭킹은 건드리지 않는다.
 *
 * React, DOM, window, localStorage에 의존하지 않는다.
 */

import { normalizeForJudge, dedupeByAnswer } from "./sentenceOrderUtils.ts";

export interface SentenceOrderPoolQuestion {
  question_code: string;
  revision: number;
  game_type: string;
  source_batch_code: string;
  original_file_name: string;
  parts: string[];
  answer: string;
  accepted_answers: string[];
  meaning: string;
  hint: string;
  pronunciation: string;
  pronunciation_symbol: string;
}

export interface ConsumeResult {
  ok: boolean;
  questions?: SentenceOrderPoolQuestion[];
  cycle_index?: number;
  from_cache?: boolean;
  error?: string;
}

const MAX_CAS_RETRIES = 5;
const RECENT_CODES_CAP = 30; // 최근 3게임 30문항 즉시 반복 방지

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

function parsePublicPayload(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * active QuestionMaterialBatch + published QuestionBank에서 한국어 sentence_order
 * 전체 풀을 구성한다. getPracticeTypingQuestions 단판과 동일 기준·동일 dedupe 정책.
 * QuestionBank/QuestionMaterialBatch 데이터는 수정하지 않고 읽기만 한다.
 */
async function buildSentenceOrderPool(
  base44: any,
  language: string,
  difficulty: string
): Promise<SentenceOrderPoolQuestion[]> {
  const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
    { game_type: "sentence_order", language, difficulty, status: "active" },
    "-activated_at",
    500,
    0,
    ["batch_code", "original_file_name"]
  );
  const batchCodes: string[] = [];
  const fileNameByBatch = new Map<string, string>();
  for (const b of (batches as Record<string, unknown>[])) {
    const code = String(b.batch_code ?? "");
    if (!code) continue;
    batchCodes.push(code);
    fileNameByBatch.set(code, String(b.original_file_name ?? ""));
  }
  if (batchCodes.length === 0) return [];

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
    ["question_code", "revision", "public_payload_json", "secret_answer_payload_json", "source_batch_code"]
  );

  const pool: SentenceOrderPoolQuestion[] = [];
  for (const record of (records as Record<string, unknown>[])) {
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

  return dedupeByAnswer(pool as Array<{ answer: string }>) as SentenceOrderPoolQuestion[];
}

/**
 * 특정 cycle의 seen question_code 집합 조회.
 */
async function readSeenCodes(
  base44: any,
  ownerUserId: string,
  language: string,
  difficulty: string,
  cycleIndex: number
): Promise<Set<string>> {
  const records = await base44.asServiceRole.entities.QuestionSeen.filter(
    { owner_user_id: ownerUserId, game_type: "sentence_order", language, difficulty, cycle_index: cycleIndex },
    "question_code",
    5000,
    0,
    ["question_code"]
  );
  const set = new Set<string>();
  for (const r of (records as Record<string, unknown>[])) {
    const code = String(r.question_code ?? "");
    if (code) set.add(code);
  }
  return set;
}

/**
 * 사이클 상태 조회 또는 최초 생성. 동시 첫 생성 경쟁은 재조회로 처리.
 */
async function getOrCreateCycle(
  base44: any,
  ownerUserId: string,
  language: string,
  difficulty: string
): Promise<any> {
  const existing = await base44.asServiceRole.entities.SentenceOrderCycle.filter(
    { owner_user_id: ownerUserId, game_type: "sentence_order", language, difficulty },
    "-created_date",
    5,
    0
  );
  if (existing && (existing as any[]).length > 0) return (existing as any[])[0];
  try {
    return await base44.asServiceRole.entities.SentenceOrderCycle.create({
      owner_user_id: ownerUserId,
      game_type: "sentence_order",
      language,
      difficulty,
      cycle_index: 0,
      last_game_codes: [],
      version: 0,
      updated_at: new Date().toISOString(),
    });
  } catch {
    const reread = await base44.asServiceRole.entities.SentenceOrderCycle.filter(
      { owner_user_id: ownerUserId, game_type: "sentence_order", language, difficulty },
      "-created_date",
      5,
      0
    );
    return (reread as any[])[0];
  }
}

interface SelectionEntry {
  code: string;
  cycle_index: number;
}

interface SelectionResult {
  entries: SelectionEntry[];
  new_cycle_index: number;
  new_recent_codes: string[];
}

/**
 * unseen 풀에서 count개 선택. rollover(잔여 < count) 시 현재 cycle 잔여 전부 사용 후
 * cycle+1에서 부족분 추가 선택. 새 cycle 선택 시 recent(최근 3게임 30문항)과
 * 방금 사용한 잔여를 우선 제외하여 cycle 경계 즉시 반복을 방지.
 */
function selectCodes(
  poolCodes: string[],
  seenSet: Set<string>,
  recentCodes: string[],
  count: number,
  currentCycleIndex: number
): SelectionResult | null {
  const unseen = poolCodes.filter((c) => !seenSet.has(c));

  if (unseen.length >= count) {
    const selected = shuffle(unseen).slice(0, count);
    return {
      entries: selected.map((c) => ({ code: c, cycle_index: currentCycleIndex })),
      new_cycle_index: currentCycleIndex,
      new_recent_codes: [...recentCodes, ...selected].slice(-RECENT_CODES_CAP),
    };
  }

  // rollover
  const remaining = [...unseen];
  const rolloverCount = count - remaining.length;
  const newCycleIndex = currentCycleIndex + 1;
  const excludeFromNew = new Set<string>([...recentCodes, ...remaining]);
  let newCycleUnseen = poolCodes.filter((c) => !excludeFromNew.has(c));
  // 풀이 매우 작아 제외 후 부족하면, 방금 사용한 잔여만 제외(최소한 같은 게임 내 중복 방지)
  if (newCycleUnseen.length < rolloverCount) {
    const remainingSet = new Set(remaining);
    newCycleUnseen = poolCodes.filter((c) => !remainingSet.has(c));
  }
  const newSelected = shuffle(newCycleUnseen).slice(0, rolloverCount);
  if (remaining.length + newSelected.length < count) return null;
  const entries: SelectionEntry[] = [
    ...remaining.map((c) => ({ code: c, cycle_index: currentCycleIndex })),
    ...newSelected.map((c) => ({ code: c, cycle_index: newCycleIndex })),
  ];
  return {
    entries,
    new_cycle_index: newCycleIndex,
    new_recent_codes: [...recentCodes, ...remaining, ...newSelected].slice(-RECENT_CODES_CAP),
  };
}

/**
 * issuance_id 기존 발급 원장 조회. 있으면 동일 세트 반환(멱등).
 */
async function findExistingIssuance(
  base44: any,
  issuanceId: string,
  ownerUserId: string
): Promise<any | null> {
  const existing = await base44.asServiceRole.entities.SentenceOrderIssuance.filter(
    { issuance_id: issuanceId, owner_user_id: ownerUserId },
    "created_date",
    5,
    0,
    ["id", "issued_question_codes", "issued_questions_json", "cycle_index", "seen_marked"]
  );
  if (!existing || (existing as any[]).length === 0) return null;
  return (existing as any[])[0];
}

function parseIssuanceQuestions(rec: any): SentenceOrderPoolQuestion[] {
  try {
    const parsed = JSON.parse(String(rec.issued_questions_json ?? "[]"));
    return Array.isArray(parsed) ? (parsed as SentenceOrderPoolQuestion[]) : [];
  } catch {
    return [];
  }
}

/**
 * issuance seen_marked=false 자가복구: 저장된 codes로 QuestionSeen 보충 후 seen_marked=true.
 */
async function selfHealSeenMarked(
  base44: any,
  ownerUserId: string,
  language: string,
  difficulty: string,
  cycleIndex: number,
  codes: string[]
): Promise<void> {
  const existing = await base44.asServiceRole.entities.QuestionSeen.filter(
    { owner_user_id: ownerUserId, game_type: "sentence_order", language, difficulty, cycle_index: cycleIndex },
    "question_code",
    5000,
    0,
    ["question_code"]
  );
  const have = new Set<string>();
  for (const r of (existing as Record<string, unknown>[])) {
    const c = String(r.question_code ?? "");
    if (c) have.add(c);
  }
  const toAdd = codes.filter((c) => !have.has(c));
  if (toAdd.length === 0) return;
  const nowIso = new Date().toISOString();
  await base44.asServiceRole.entities.QuestionSeen.bulkCreate(
    toAdd.map((code) => ({
      owner_user_id: ownerUserId,
      game_type: "sentence_order",
      language,
      difficulty,
      cycle_index: cycleIndex,
      question_code: code,
      created_at: nowIso,
    }))
  );
}

/**
 * 한국어 sentence_order 사용자별 무중복 순환 발급.
 *
 * 단판·릴레이 공유 진입점. 호출측에서 language==="korean" && 로그인 사용자임을 보장한다.
 *
 * 흐름:
 * 1. issuance 기존 조회 → 있으면 동일 세트 반환(멱등, seen_marked 자가복구)
 * 2. 풀 구성(active batch + published QuestionBank, dedupeByAnswer)
 * 3. CAS 루프(≤5): Cycle 조회 → seen 조회 → 선택 → CAS version 갱신 → 재조회 검증
 * 4. CAS 성공 → QuestionSeen 기록 → Issuance 기록(seen_marked=true) → DTO 반환
 * 5. 5회 실패 → 안전 오류 반환(임의 문제 반환 금지)
 */
export async function consumeSentenceOrderQuestions(params: {
  base44: any;
  user: { id: string };
  language: string;
  difficulty: string;
  count: number;
  issuanceId: string;
}): Promise<ConsumeResult> {
  const { base44, user, language, difficulty, count, issuanceId } = params;
  if (language !== "korean") return { ok: false, error: "korean_only" };
  if (!user || !user.id) return { ok: false, error: "unauthenticated" };
  if (!issuanceId) return { ok: false, error: "issuance_id_required" };

  // 1. 멱등성: 기존 발급 원장
  const existing = await findExistingIssuance(base44, issuanceId, user.id);
  if (existing) {
    const codes = Array.isArray(existing.issued_question_codes) ? existing.issued_question_codes : [];
    const questions = parseIssuanceQuestions(existing);
    if (!existing.seen_marked && codes.length > 0) {
      await selfHealSeenMarked(base44, user.id, language, difficulty, Number(existing.cycle_index) || 0, codes);
      try {
        await base44.asServiceRole.entities.SentenceOrderIssuance.update(existing.id, { seen_marked: true });
      } catch {
        // 자가복구 갱신 실패는 무시(다음 재요청에서 재시도)
      }
    }
    if (questions.length === count) {
      return { ok: true, questions, cycle_index: Number(existing.cycle_index) || 0, from_cache: true };
    }
    // 기존 issuance가 불완전하면 새로 발급(아래 흐름) — 드문 경우
  }

  // 2. 풀 구성
  const pool = await buildSentenceOrderPool(base44, language, difficulty);
  if (pool.length < count) {
    return { ok: false, error: pool.length === 0 ? "no_active_questions" : "not_enough_active_questions" };
  }
  const poolByCode = new Map<string, SentenceOrderPoolQuestion>();
  for (const q of pool) poolByCode.set(q.question_code, q);
  const poolCodes = pool.map((q) => q.question_code);

  // 3. CAS 루프
  for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt++) {
    const cycle = await getOrCreateCycle(base44, user.id, language, difficulty);
    if (!cycle || !cycle.id) return { ok: false, error: "cycle_unavailable" };
    const V = Number(cycle.version) || 0;
    const currentCycleIndex = Number(cycle.cycle_index) || 0;
    const recentCodes: string[] = Array.isArray(cycle.last_game_codes) ? cycle.last_game_codes : [];
    const seenSet = await readSeenCodes(base44, user.id, language, difficulty, currentCycleIndex);

    const sel = selectCodes(poolCodes, seenSet, recentCodes, count, currentCycleIndex);
    if (!sel || sel.entries.length < count) {
      return { ok: false, error: "selection_failed" };
    }
    const selectedCodes = sel.entries.map((e) => e.code);
    const nowIso = new Date().toISOString();

    // CAS: Cycle version 갱신(조건부 updateMany)
    await base44.asServiceRole.entities.SentenceOrderCycle.updateMany(
      { id: cycle.id, version: V },
      {
        $set: {
          version: V + 1,
          cycle_index: sel.new_cycle_index,
          last_game_codes: sel.new_recent_codes,
          updated_at: nowIso,
        },
      }
    );
    // 재조회 검증
    const after = await base44.asServiceRole.entities.SentenceOrderCycle.get(cycle.id);
    if (!after || Number(after.version) !== V + 1) {
      continue; // CAS 실패 — 처음부터 재계산
    }

    // CAS 성공 — 동일 issuance가 이미 생성되었는지 재확인(동시 same-issuance 방지)
    const recheck = await findExistingIssuance(base44, issuanceId, user.id);
    if (recheck) {
      const reQ = parseIssuanceQuestions(recheck);
      if (reQ.length === count) {
        return { ok: true, questions: reQ, cycle_index: Number(recheck.cycle_index) || 0, from_cache: true };
      }
    }

    // 4. QuestionSeen 기록(발급 시점 seen)
    const byCycle = new Map<number, string[]>();
    for (const e of sel.entries) {
      const arr = byCycle.get(e.cycle_index) ?? [];
      arr.push(e.code);
      byCycle.set(e.cycle_index, arr);
    }
    const seenRecords: any[] = [];
    for (const [cIdx, codes] of byCycle) {
      for (const code of codes) {
        seenRecords.push({
          owner_user_id: user.id,
          game_type: "sentence_order",
          language,
          difficulty,
          cycle_index: cIdx,
          question_code: code,
          created_at: nowIso,
        });
      }
    }
    if (seenRecords.length > 0) {
      await base44.asServiceRole.entities.QuestionSeen.bulkCreate(seenRecords);
    }

    // DTO 준비
    const questions = selectedCodes.map((c) => poolByCode.get(c)).filter(Boolean) as SentenceOrderPoolQuestion[];
    if (questions.length < count) {
      return { ok: false, error: "selection_incomplete" };
    }

    // 5. Issuance 기록(seen_marked=true)
    try {
      await base44.asServiceRole.entities.SentenceOrderIssuance.create({
        issuance_id: issuanceId,
        owner_user_id: user.id,
        game_type: "sentence_order",
        language,
        difficulty,
        cycle_index: sel.new_cycle_index,
        issued_question_codes: selectedCodes,
        issued_questions_json: JSON.stringify(questions),
        seen_marked: true,
        created_at: nowIso,
      });
    } catch {
      // 동시 same-issuance create 경쟁 — 기존 것 반환
      const re2 = await findExistingIssuance(base44, issuanceId, user.id);
      if (re2) {
        const re2Q = parseIssuanceQuestions(re2);
        if (re2Q.length === count) {
          return { ok: true, questions: re2Q, cycle_index: Number(re2.cycle_index) || 0, from_cache: true };
        }
      }
      return { ok: false, error: "issuance_create_failed" };
    }

    return { ok: true, questions, cycle_index: sel.new_cycle_index, from_cache: false };
  }

  // 5회 실패 — 안전 오류(임의 문제 반환 금지)
  return { ok: false, error: "cycle_update_conflict" };
}