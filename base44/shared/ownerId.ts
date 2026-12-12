/**
 * 게임 기록 소유자 식별 공통 헬퍼 (backend 단일 원본)
 *
 * 대상 Entity: LearningSession / GameSession / GameAnswer
 *
 * - legacy record: { created_by_id: user, owner_user_id: null }
 *   → created_by_id가 소유자.
 * - new record (service-role 저장): { created_by_id: "service_*", owner_user_id: user }
 *   → owner_user_id가 소유자.
 *
 * 이 헬퍼는 "이 기록의 소유자가 누구인가" 판정과 소유자 스코프 dual-filter 조회만 담당한다.
 * 점수/랭킹/게임 계산 로직을 포함하지 않는다.
 */

export function effectiveOwnerId(record: unknown): string | null {
  if (!record || typeof record !== "object") return null;
  const r = record as Record<string, unknown>;
  const owner = r.owner_user_id;
  if (typeof owner === "string" && owner.trim().length > 0) return owner;
  const created = r.created_by_id;
  if (typeof created === "string" && created.trim().length > 0) return created;
  return null;
}

export function isServiceCreated(record: unknown): boolean {
  if (!record || typeof record !== "object") return false;
  const created = (record as Record<string, unknown>).created_by_id;
  return typeof created === "string" && created.startsWith("service_");
}

/**
 * 소유자 스코프 dual-filter 조회.
 * legacy(created_by_id) + modern(owner_user_id) 두 쿼리를 병렬 실행하고
 * id 기준으로 dedupe한 배열을 반환한다. 인자는 backend SDK filter와 동일 순서.
 * (인덱스 친화적 exact-match 필터이며, atomic cutover 동안
 *  legacy/new 두 세트를 모두 정확하게 조회한다.)
 */
export async function filterByOwner(
  entity: any,
  userId: string,
  query: Record<string, unknown> = {},
  sort?: string,
  limit?: number,
  skip?: number,
  fields?: string[]
): Promise<any[]> {
  const [byCreated, byOwner] = await Promise.all([
    entity.filter({ ...query, created_by_id: userId }, sort, limit, skip, fields),
    entity.filter({ ...query, owner_user_id: userId }, sort, limit, skip, fields),
  ]);
  const seen = new Set<string>();
  const out: any[] = [];
  for (const arr of [byCreated, byOwner]) {
    for (const r of Array.isArray(arr) ? arr : []) {
      if (!r || typeof r !== "object" || !r.id || seen.has(r.id)) continue;
      seen.add(r.id);
      out.push(r);
    }
  }
  return out;
}