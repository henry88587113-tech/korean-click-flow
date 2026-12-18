/**
 * escapeRanking.js — 🔑 방탈랭킹(방탈출 전용 랭킹) 집계 순수 함수
 *
 * · 방탈출 완주 기록은 escape_play_logs(EscapePlayLog)에만 쌓는다.
 *   일반 게임 누적 랭킹(GameSession — overall/single/relay/korean/country)과는 완전히 분리한다.
 * · 혹시라도 GameSession 에 방탈출 타입(escape_room 등) 기록이 섞여 들어와도
 *   일반 랭킹 합산에서 걸러 내기 위해 isEscapeGameSession 을 둔다.
 *
 * 화면 단위 테스트(tests/escape-ranking-check.mjs)와 API(getPublicRanking)가 이 파일을 같이 쓴다.
 */

/** 방탈출 코스(난이도) — escape_play_logs.course 에 저장되는 값과 같은 단일 목록 */
export const ESCAPE_RANKING_COURSES = ['입문', '초급', '중급', 'TOPIK'];

/** 일반 게임 랭킹에 섞이면 안 되는 방탈출 game_type 들 */
export const ESCAPE_GAME_TYPES = ['escape', 'escape_room', 'escape_maze', 'escape_ranking'];

const ESCAPE_GAME_TYPE_SET = new Set(ESCAPE_GAME_TYPES);

/** GameSession 한 건이 방탈출 기록인가 */
export function isEscapeGameSession(s) {
  if (!s) return false;
  const types = Array.isArray(s.game_types) && s.game_types.length ? s.game_types : [s.game_type].filter(Boolean);
  return types.some((t) => ESCAPE_GAME_TYPE_SET.has(String(t || '').trim().toLowerCase()));
}

/**
 * 방탈출 완주 기록 집계 — 사용자별 최단 탈출 시간 · 점수 · 탈출 횟수
 *  · 완주(escaped !== false) 기록만 센다.
 *  · course 가 ESCAPE_RANKING_COURSES 값이면 그 코스 기록만, 그 밖('all' 등)이면 전체 코스.
 *  · 정렬: 최단 탈출 시간이 빠른 순 → 점수 높은 순 → 탈출 횟수 많은 순.
 */
export function escapeRankingEntries(logs, { course = 'all', ownerOf } = {}) {
  const courseFilter = ESCAPE_RANKING_COURSES.includes(String(course || '')) ? String(course) : 'all';
  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const byUser = new Map();
  for (const log of logs || []) {
    if (!log || log.escaped === false) continue;
    const uid = (typeof ownerOf === 'function' ? ownerOf(log) : '') || log.owner_user_id || log.user_id;
    if (!uid) continue;
    const logCourse = String(log.course || '').trim();
    if (courseFilter !== 'all' && logCourse !== courseFilter) continue;
    const ms = num(log.duration_ms);
    const score = num(log.score);
    const at = log.played_at || log.created_date || '';
    // 프로필 계정이 없는 외부(배틀링고 대결방 등) 기록은 로그에 남은 표시 이름을 쓴다.
    const playerName = String(log.player_name || log.playerName || log.nickname || '').trim();
    const acc = byUser.get(uid) || {
      user_id: uid,
      playerName: '',
      fastestMs: 0,
      fastestCourse: '',
      fastestAt: '',
      bestScore: 0,
      escapeCount: 0,
      lastAt: '',
    };
    acc.escapeCount += 1;
    acc.bestScore = Math.max(acc.bestScore, score);
    const isNewFastest = ms > 0 && (!acc.fastestMs || ms < acc.fastestMs);
    if (isNewFastest) {
      acc.fastestMs = ms;
      acc.fastestCourse = logCourse;
      acc.fastestAt = at;
    }
    if (playerName && (!acc.playerName || isNewFastest)) acc.playerName = playerName;
    if (String(at) > String(acc.lastAt)) acc.lastAt = at;
    byUser.set(uid, acc);
  }
  return [...byUser.values()].sort((a, b) => {
    const am = a.fastestMs || Number.MAX_SAFE_INTEGER;
    const bm = b.fastestMs || Number.MAX_SAFE_INTEGER;
    if (am !== bm) return am - bm;
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    if (b.escapeCount !== a.escapeCount) return b.escapeCount - a.escapeCount;
    return String(a.lastAt).localeCompare(String(b.lastAt));
  });
}

/** 코스별 완주 기록 수 — 필터 칩 옆에 보여 줄 참고값 */
export function escapeCourseCounts(logs) {
  const counts = { all: 0 };
  for (const c of ESCAPE_RANKING_COURSES) counts[c] = 0;
  for (const log of logs || []) {
    if (!log || log.escaped === false) continue;
    counts.all += 1;
    const c = String(log.course || '').trim();
    if (ESCAPE_RANKING_COURSES.includes(c)) counts[c] += 1;
  }
  return counts;
}
