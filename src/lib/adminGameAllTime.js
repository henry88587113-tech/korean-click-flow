/**
 * 관리자 게임 누적 학습 집계 병합(순수 함수).
 *
 * 배경: LearningSession에는 owner_user_id가 비어 있는 레거시 기록이 존재한다.
 * 이 기록은 created_by_id로만 소유자를 알 수 있으므로, 소유자별 집계(owner_user_id)와
 * 레거시 집계(created_by_id)를 각각 서버에서 받아 여기서 병합한다.
 * 소유자를 알 수 없는 기록(null/빈 값)은 다른 회원에게 임의 귀속하지 않고 제외한다.
 */
export function mergeGameAllTimeRows(ownerRows = [], legacyRows = []) {
  const map = {};
  const add = (userId, seconds, sessions, lastAt) => {
    if (!userId) return;
    const key = String(userId);
    if (!map[key]) map[key] = { seconds: 0, sessions: 0, lastAt: "" };
    map[key].seconds += Number(seconds) || 0;
    map[key].sessions += Number(sessions) || 0;
    if (lastAt && (!map[key].lastAt || lastAt > map[key].lastAt)) map[key].lastAt = lastAt;
  };

  for (const row of ownerRows || []) {
    if (!row?.owner_user_id) continue;
    add(row.owner_user_id, row.sum_active_duration_seconds, row.count, row.max_ended_at);
  }
  for (const row of legacyRows || []) {
    if (!row?.created_by_id) continue;
    add(row.created_by_id, row.sum_active_duration_seconds, row.count, row.max_ended_at);
  }
  return map;
}