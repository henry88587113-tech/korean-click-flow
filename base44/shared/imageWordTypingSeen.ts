/**
 * image_word_typing 게임 사용자별·난이도별 무중복 순환 출제 공유 유틸.
 *
 * sentence_order의 sentenceOrderSeen.ts 설계 패턴을 참고했으나 완전히 독립된 전용 구현.
 * - game_type === "image_word_typing" 일 때만 적용.
 * - 로그인 사용자만. 게스트는 호출하지 않는다(호출측에서 분기).
 * - 동일 사용자 + 난이도의 공용 이미지 풀(common_image_key)을 한 cycle 모두 보기 전까지
 *   같은 common_image_key 재발급 금지.
 * - 무중복 판정 기준은 question_code가 아닌 common_image_key(같은 이미지가 세 난이도에서
 *   각기 다른 QuestionBank 레코드이므로).
 * - 발급 시점에 ImageWordTypingSeen 기록 → 중간 종료여도 seen 유지.
 * - 동일 issuance_id 재요청 시 동일 세트 반환(멱등성).
 * - CAS(updateMany 조건부 version) + 재조회 검증으로 동시성 보호.
 * - V5 배치(IMAGE_WORD_TYPING_V5_*)만 풀로 사용. V5 미활성 시 ok:false 반환(호출측 기존 무작위 경로로 fall-through).
 * - QuestionBank/QuestionMaterialBatch/채점/점수/랭킹은 건드리지 않는다.
 * - sentence_order의 Entity/코드/데이터에 절대 영향 없음.
 *
 * React, DOM, window, localStorage에 의존하지 않는다.
 */

export interface ImageWordTypingPoolQuestion {
  question_code: string;
  revision: number;
  game_type: string;
  source_batch_code: string;
  common_image_key: string;
  image_url: string;
  // beginner 전용
  target_word_count?: number;
  words?: string[];
  aliases?: Record<string, string[]>;
  time_limit?: number;
  // intermediate/advanced 전용
  required_count?: number;
  display_instruction?: string;
}

export interface ConsumeResult {
  ok: boolean;
  questions?: ImageWordTypingPoolQuestion[];
  cycle_index?: number;
  from_cache?: boolean;
  error?: string;
}

const MAX_CAS_RETRIES = 5;
const RECENT_KEYS_CAP = 48; // 공용 이미지 풀 크기(48) 전체 최근 발급 추적
const V5_BATCH_PREFIX = "IMAGE_WORD_TYPING_V5_";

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
 * V5 활성 QuestionMaterialBatch + published QuestionBank에서 image_word_typing 전용 풀 구성.
 * V5 배치(batch_code가 IMAGE_WORD_TYPING_V5_ 로 시작)가 active 상태일 때만 풀에 포함.
 * V5 미활성 시 빈 풀 반환 → 호출측이 기존 무작위 경로로 fall-through.
 */
async function buildImageWordTypingPool(
  base44: any,
  language: string,
  difficulty: string
): Promise<ImageWordTypingPoolQuestion[]> {
  const batches = await base44.asServiceRole.entities.QuestionMaterialBatch.filter(
    { game_type: "image_word_typing", language, difficulty, status: "active" },
    "-activated_at",
    500,
    0,
    ["batch_code"]
  );
  const batchCodes: string[] = [];
  for (const b of (batches as Record<string, unknown>[])) {
    const code = String(b.batch_code ?? "");
    if (!code) continue;
    // V5 배치만 풀에 포함(기존 구형 배치는 cycle 대상에서 제외 — 기존 동작 보존)
    if (!code.startsWith(V5_BATCH_PREFIX)) continue;
    batchCodes.push(code);
  }
  if (batchCodes.length === 0) return [];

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

  const pool: ImageWordTypingPoolQuestion[] = [];
  const seenCodes = new Set<string>();
  for (const record of (records as Record<string, unknown>[])) {
    const pub = parsePublicPayload(record.public_payload_json);
    if (!pub) continue;
    const code = String(record.question_code ?? "");
    if (!code || seenCodes.has(code)) continue;
    const commonImageKey = String(pub.common_image_key ?? "").trim();
    const imageUrl = String(pub.image_url ?? "").trim();
    if (!commonImageKey || !imageUrl) continue;
    seenCodes.add(code);
    const entry: ImageWordTypingPoolQuestion = {
      question_code: code,
      revision: Number(record.revision) || 0,
      game_type: "image_word_typing",
      source_batch_code: String(record.source_batch_code ?? ""),
      common_image_key: commonImageKey,
      image_url: imageUrl,
      time_limit: Number(pub.time_limit ?? 60) || 60,
      display_instruction: String(pub.display_instruction ?? "").trim(),
    };
    if (difficulty === "beginner") {
      const twc = Number(pub.target_word_count ?? 0) || 0;
      const words = Array.isArray(pub.words)
        ? (pub.words as unknown[]).map((w) => String(w ?? "").trim()).filter((w: string) => w.length > 0)
        : [];
      const aliasesRaw = (pub.aliases && typeof pub.aliases === "object" && !Array.isArray(pub.aliases))
        ? (pub.aliases as Record<string, unknown>)
        : {};
      const aliases: Record<string, string[]> = {};
      for (const k of Object.keys(aliasesRaw)) {
        aliases[String(k)] = Array.isArray(aliasesRaw[k])
          ? (aliasesRaw[k] as unknown[]).map((a) => String(a ?? "").trim()).filter((a: string) => a.length > 0)
          : [];
      }
      entry.target_word_count = twc;
      entry.words = words;
      entry.aliases = aliases;
    } else {
      entry.required_count = Number(pub.required_count ?? 3) || 3;
    }
    pool.push(entry);
  }
  return pool;
}

/**
 * 특정 cycle의 seen common_image_key 집합 조회.
 */
async function readSeenKeys(
  base44: any,
  ownerUserId: string,
  language: string,
  difficulty: string,
  cycleIndex: number
): Promise<Set<string>> {
  const records = await base44.asServiceRole.entities.ImageWordTypingSeen.filter(
    { owner_user_id: ownerUserId, language, difficulty, cycle_index: cycleIndex },
    "common_image_key",
    5000,
    0,
    ["common_image_key"]
  );
  const set = new Set<string>();
  for (const r of (records as Record<string, unknown>[])) {
    const k = String(r.common_image_key ?? "");
    if (k) set.add(k);
  }
  return set;
}

/**
 * 사이클 상태 조회 또는 최초 생성.
 */
async function getOrCreateCycle(
  base44: any,
  ownerUserId: string,
  language: string,
  difficulty: string
): Promise<any> {
  const existing = await base44.asServiceRole.entities.ImageWordTypingCycle.filter(
    { owner_user_id: ownerUserId, language, difficulty },
    "-created_date",
    5,
    0
  );
  if (existing && (existing as any[]).length > 0) return (existing as any[])[0];
  try {
    return await base44.asServiceRole.entities.ImageWordTypingCycle.create({
      owner_user_id: ownerUserId,
      language,
      difficulty,
      cycle_index: 0,
      last_game_keys: [],
      version: 0,
      updated_at: new Date().toISOString(),
    });
  } catch {
    const reread = await base44.asServiceRole.entities.ImageWordTypingCycle.filter(
      { owner_user_id: ownerUserId, language, difficulty },
      "-created_date",
      5,
      0
    );
    return (reread as any[])[0];
  }
}

interface SelectionEntry {
  key: string;
  cycle_index: number;
}

interface SelectionResult {
  entries: SelectionEntry[];
  new_cycle_index: number;
  new_recent_keys: string[];
}

/**
 * unseen 풀에서 count개 선택. rollover(잔여 < count) 시 현재 cycle 잔여 전부 사용 후
 * cycle+1에서 부족분 추가 선택. 새 cycle 선택 시 recent와 방금 사용한 잔여를 우선 제외.
 */
function selectKeys(
  poolKeys: string[],
  seenSet: Set<string>,
  recentKeys: string[],
  count: number,
  currentCycleIndex: number
): SelectionResult | null {
  const unseen = poolKeys.filter((c) => !seenSet.has(c));
  if (unseen.length >= count) {
    const selected = shuffle(unseen).slice(0, count);
    return {
      entries: selected.map((c) => ({ key: c, cycle_index: currentCycleIndex })),
      new_cycle_index: currentCycleIndex,
      new_recent_keys: [...recentKeys, ...selected].slice(-RECENT_KEYS_CAP),
    };
  }
  const remaining = [...unseen];
  const rolloverCount = count - remaining.length;
  const newCycleIndex = currentCycleIndex + 1;
  const excludeFromNew = new Set<string>([...recentKeys, ...remaining]);
  let newCycleUnseen = poolKeys.filter((c) => !excludeFromNew.has(c));
  if (newCycleUnseen.length < rolloverCount) {
    const remainingSet = new Set(remaining);
    newCycleUnseen = poolKeys.filter((c) => !remainingSet.has(c));
  }
  const newSelected = shuffle(newCycleUnseen).slice(0, rolloverCount);
  if (remaining.length + newSelected.length < count) return null;
  const entries: SelectionEntry[] = [
    ...remaining.map((c) => ({ key: c, cycle_index: currentCycleIndex })),
    ...newSelected.map((c) => ({ key: c, cycle_index: newCycleIndex })),
  ];
  return {
    entries,
    new_cycle_index: newCycleIndex,
    new_recent_keys: [...recentKeys, ...remaining, ...newSelected].slice(-RECENT_KEYS_CAP),
  };
}

/**
 * issuance_id 기존 발급 원장 조회.
 */
async function findExistingIssuance(
  base44: any,
  issuanceId: string,
  ownerUserId: string
): Promise<any | null> {
  const existing = await base44.asServiceRole.entities.ImageWordTypingIssuance.filter(
    { issuance_id: issuanceId, owner_user_id: ownerUserId },
    "created_date",
    5,
    0,
    ["id", "issued_keys", "issued_questions_json", "cycle_index", "seen_marked"]
  );
  if (!existing || (existing as any[]).length === 0) return null;
  return (existing as any[])[0];
}

function parseIssuanceQuestions(rec: any): ImageWordTypingPoolQuestion[] {
  try {
    const parsed = JSON.parse(String(rec.issued_questions_json ?? "[]"));
    return Array.isArray(parsed) ? (parsed as ImageWordTypingPoolQuestion[]) : [];
  } catch {
    return [];
  }
}

/**
 * issuance seen_marked=false 자가복구: 저장된 keys로 ImageWordTypingSeen 보충 후 seen_marked=true.
 */
async function selfHealSeenMarked(
  base44: any,
  ownerUserId: string,
  language: string,
  difficulty: string,
  cycleIndex: number,
  keys: string[]
): Promise<void> {
  const existing = await base44.asServiceRole.entities.ImageWordTypingSeen.filter(
    { owner_user_id: ownerUserId, language, difficulty, cycle_index: cycleIndex },
    "common_image_key",
    5000,
    0,
    ["common_image_key"]
  );
  const have = new Set<string>();
  for (const r of (existing as Record<string, unknown>[])) {
    const k = String(r.common_image_key ?? "");
    if (k) have.add(k);
  }
  const toAdd = keys.filter((c) => !have.has(c));
  if (toAdd.length === 0) return;
  const nowIso = new Date().toISOString();
  await base44.asServiceRole.entities.ImageWordTypingSeen.bulkCreate(
    toAdd.map((key) => ({
      owner_user_id: ownerUserId,
      language,
      difficulty,
      cycle_index: cycleIndex,
      common_image_key: key,
      created_at: nowIso,
    }))
  );
}

/**
 * image_word_typing 사용자별 무중복 순환 발급.
 *
 * 호출측에서 language==="korean" && 로그인 사용자임을 보장한다.
 *
 * 흐름:
 * 1. issuance 기존 조회 → 있으면 동일 세트 반환(멱등, seen_marked 자가복구)
 * 2. V5 풀 구성(V5 active batch + published QuestionBank). 빈 풀 → ok:false(no_active) 반환
 * 3. CAS 루프(≤5): Cycle 조회 → seen 조회 → 선택 → CAS version 갱신 → 재조회 검증
 * 4. CAS 성공 → ImageWordTypingSeen 기록 → Issuance 기록(seen_marked=true) → DTO 반환
 * 5. 5회 실패 → 안전 오류 반환(임의 문제 반환 금지)
 */
export async function consumeImageWordTypingQuestions(params: {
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
    const keys = Array.isArray(existing.issued_keys) ? existing.issued_keys : [];
    const questions = parseIssuanceQuestions(existing);
    if (!existing.seen_marked && keys.length > 0) {
      await selfHealSeenMarked(base44, user.id, language, difficulty, Number(existing.cycle_index) || 0, keys);
      try {
        await base44.asServiceRole.entities.ImageWordTypingIssuance.update(existing.id, { seen_marked: true });
      } catch {
        // 자가복구 갱신 실패는 무시
      }
    }
    if (questions.length === count) {
      return { ok: true, questions, cycle_index: Number(existing.cycle_index) || 0, from_cache: true };
    }
  }

  // 2. V5 풀 구성
  const pool = await buildImageWordTypingPool(base44, language, difficulty);
  if (pool.length < count) {
    return { ok: false, error: pool.length === 0 ? "no_active_questions" : "not_enough_active_questions" };
  }
  const poolByKey = new Map<string, ImageWordTypingPoolQuestion>();
  for (const q of pool) poolByKey.set(q.common_image_key, q);
  const poolKeys = pool.map((q) => q.common_image_key);

  // 3. CAS 루프
  for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt++) {
    const cycle = await getOrCreateCycle(base44, user.id, language, difficulty);
    if (!cycle || !cycle.id) return { ok: false, error: "cycle_unavailable" };
    const V = Number(cycle.version) || 0;
    const currentCycleIndex = Number(cycle.cycle_index) || 0;
    const recentKeys: string[] = Array.isArray(cycle.last_game_keys) ? cycle.last_game_keys : [];
    const seenSet = await readSeenKeys(base44, user.id, language, difficulty, currentCycleIndex);

    const sel = selectKeys(poolKeys, seenSet, recentKeys, count, currentCycleIndex);
    if (!sel || sel.entries.length < count) {
      return { ok: false, error: "selection_failed" };
    }
    const selectedKeys = sel.entries.map((e) => e.key);
    const nowIso = new Date().toISOString();

    // CAS: Cycle version 갱신(조건부 updateMany)
    await base44.asServiceRole.entities.ImageWordTypingCycle.updateMany(
      { id: cycle.id, version: V },
      {
        $set: {
          version: V + 1,
          cycle_index: sel.new_cycle_index,
          last_game_keys: sel.new_recent_keys,
          updated_at: nowIso,
        },
      }
    );
    // 재조회 검증
    const after = await base44.asServiceRole.entities.ImageWordTypingCycle.get(cycle.id);
    if (!after || Number(after.version) !== V + 1) {
      continue; // CAS 실패
    }

    // 동일 issuance가 이미 생성되었는지 재확인(동시 same-issuance 방지)
    const recheck = await findExistingIssuance(base44, issuanceId, user.id);
    if (recheck) {
      const reQ = parseIssuanceQuestions(recheck);
      if (reQ.length === count) {
        return { ok: true, questions: reQ, cycle_index: Number(recheck.cycle_index) || 0, from_cache: true };
      }
    }

    // 4. ImageWordTypingSeen 기록(발급 시점 seen)
    const byCycle = new Map<number, string[]>();
    for (const e of sel.entries) {
      const arr = byCycle.get(e.cycle_index) ?? [];
      arr.push(e.key);
      byCycle.set(e.cycle_index, arr);
    }
    const seenRecords: any[] = [];
    for (const [cIdx, keys] of byCycle) {
      for (const key of keys) {
        seenRecords.push({
          owner_user_id: user.id,
          language,
          difficulty,
          cycle_index: cIdx,
          common_image_key: key,
          created_at: nowIso,
        });
      }
    }
    if (seenRecords.length > 0) {
      await base44.asServiceRole.entities.ImageWordTypingSeen.bulkCreate(seenRecords);
    }

    // DTO 준비
    const questions = selectedKeys.map((k) => poolByKey.get(k)).filter(Boolean) as ImageWordTypingPoolQuestion[];
    if (questions.length < count) {
      return { ok: false, error: "selection_incomplete" };
    }

    // 5. Issuance 기록(seen_marked=true)
    try {
      await base44.asServiceRole.entities.ImageWordTypingIssuance.create({
        issuance_id: issuanceId,
        owner_user_id: user.id,
        language,
        difficulty,
        cycle_index: sel.new_cycle_index,
        issued_keys: selectedKeys,
        issued_questions_json: JSON.stringify(questions),
        seen_marked: true,
        created_at: nowIso,
      });
    } catch {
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

  return { ok: false, error: "cycle_update_conflict" };
}