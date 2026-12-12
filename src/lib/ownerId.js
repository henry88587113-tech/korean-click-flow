/**
 * 게임 기록 소유자 식별 공통 헬퍼 (frontend 미러)
 *
 * base44/shared/ownerId.ts의 effectiveOwnerId와 동일 계약.
 * 대상 Entity: LearningSession / GameSession / GameAnswer
 * - legacy: { created_by_id: user } → created_by_id
 * - new:    { created_by_id: "service_*", owner_user_id: user } → owner_user_id
 * 소유자 판정 전용 — 점수/랭킹/게임 계산 로직 미포함.
 */

export function effectiveOwnerId(record) {
  if (!record || typeof record !== "object") return null;
  const owner = record.owner_user_id;
  if (typeof owner === "string" && owner.trim().length > 0) return owner;
  const created = record.created_by_id;
  if (typeof created === "string" && created.trim().length > 0) return created;
  return null;
}

export function isServiceCreated(record) {
  if (!record || typeof record !== "object") return false;
  const created = record.created_by_id;
  return typeof created === "string" && created.startsWith("service_");
}