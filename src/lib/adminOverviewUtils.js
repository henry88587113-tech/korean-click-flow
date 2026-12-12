/**
 * 관리자 전체 현황 대시보드 순수 계산 유틸.
 * 기존 Entity(User, UserProfile, LearningSession, VisitorPresence) 읽기 결과만 사용.
 * React 상태/Entity 호출은 하지 않는다.
 */
import { GAME_TYPE_LABELS } from "@/lib/learningStatsUtils";
import { effectiveOwnerId } from "@/lib/ownerId";

function toSeoulDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return new Date(d.getTime() + 9 * 60 * 60 * 1000);
}

export function getTodaySeoulStr() {
  const d = toSeoulDate(new Date().toISOString());
  return d ? d.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
}

export function getDateSeoulStr(dateStr) {
  const d = toSeoulDate(dateStr);
  return d ? d.toISOString().slice(0, 10) : null;
}

export function getSeoulHour(dateStr) {
  const d = toSeoulDate(dateStr);
  return d ? d.getUTCHours() : null;
}

export function getLast7DayLabels() {
  const labels = [];
  const today = new Date(getTodaySeoulStr() + "T00:00:00Z");
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    labels.push(d.toISOString().slice(0, 10));
  }
  return labels;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function formatDayLabel(yyyymmdd) {
  const d = new Date(yyyymmdd + "T00:00:00Z");
  if (isNaN(d.getTime())) return yyyymmdd;
  return `${yyyymmdd.slice(5, 7)}-${yyyymmdd.slice(8, 10)} (${WEEKDAYS[d.getUTCDay()]})`;
}

export function formatHourLabel(h) {
  return `${h}시`;
}

export function maskEmail(email) {
  if (!email || typeof email !== "string") return "—";
  const at = email.indexOf("@");
  if (at < 2) return email;
  return `${email.slice(0, 2)}***${email.slice(at)}`;
}

export function maskEmailOrName(member) {
  if (!member) return "—";
  return member.profile?.nickname || member.user?.full_name || maskEmail(member.user?.email);
}

export function computeSignupTrend(users) {
  const labels = getLast7DayLabels();
  const counts = Object.fromEntries(labels.map((l) => [l, 0]));
  for (const u of users || []) {
    const day = getDateSeoulStr(u.created_date);
    if (day && day in counts) counts[day] += 1;
  }
  const total = labels.reduce((s, l) => s + counts[l], 0);
  return { rows: labels.map((l) => ({ date: l, label: formatDayLabel(l), count: counts[l] })), total };
}

export function computeLearningActivity(sessions) {
  const labels = getLast7DayLabels();
  const completedByDay = Object.fromEntries(labels.map((l) => [l, 0]));
  const learnerSets = Object.fromEntries(labels.map((l) => [l, new Set()]));
  const seenGlobal = new Set();
  for (const s of sessions || []) {
    if (s.completion_status !== "completed") continue;
    const cid = s.client_learning_session_id || s.id;
    if (cid && seenGlobal.has(cid)) continue;
    if (cid) seenGlobal.add(cid);
    const day = getDateSeoulStr(s.ended_at || s.created_date);
    if (!(day in completedByDay)) continue;
    completedByDay[day] += 1;
    const dayOwner = effectiveOwnerId(s);
    if (dayOwner) learnerSets[day].add(dayOwner);
  }
  const totalSessions = labels.reduce((s, l) => s + completedByDay[l], 0);
  const totalLearnerSet = new Set();
  labels.forEach((l) => learnerSets[l].forEach((u) => totalLearnerSet.add(u)));
  return {
    rows: labels.map((l) => ({
      date: l,
      label: formatDayLabel(l),
      learners: learnerSets[l].size,
      sessions: completedByDay[l],
    })),
    totalSessions,
    totalLearners: totalLearnerSet.size,
  };
}

export function computeMemberComposition(members) {
  const countryCounts = {};
  const levelCounts = { beginner: 0, intermediate: 0, advanced: 0, unknown: 0 };
  let profileMissing = 0;
  for (const m of members || []) {
    const country = m.profile?.country_code || "미설정";
    countryCounts[country] = (countryCounts[country] || 0) + 1;
    const level = m.status?.current_level;
    if (level && level in levelCounts) levelCounts[level] += 1;
    else levelCounts.unknown += 1;
    if (!m.profile) profileMissing += 1;
  }
  const countryTop5 = Object.entries(countryCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([country, count]) => ({ country, count }));
  return {
    countryTop5,
    levelRows: [
      { level: "초급", key: "beginner", count: levelCounts.beginner },
      { level: "중급", key: "intermediate", count: levelCounts.intermediate },
      { level: "고급", key: "advanced", count: levelCounts.advanced },
      { level: "미설정", key: "unknown", count: levelCounts.unknown },
    ],
    profileMissing,
    total: (members || []).length,
  };
}

export function computeTodayHourly(sessions) {
  const today = getTodaySeoulStr();
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, count: 0 }));
  const seen = new Set();
  for (const s of sessions || []) {
    if (s.completion_status !== "completed") continue;
    if (getDateSeoulStr(s.ended_at || s.created_date) !== today) continue;
    const cid = s.client_learning_session_id || s.id;
    if (cid && seen.has(cid)) continue;
    if (cid) seen.add(cid);
    const h = getSeoulHour(s.ended_at || s.created_date);
    if (h != null) hours[h].count += 1;
  }
  const peak = hours.reduce((best, cur) => (cur.count > best.count ? cur : best), hours[0]);
  return { rows: hours, peakHour: peak.count > 0 ? peak.hour : null, total: hours.reduce((s, h) => s + h.count, 0) };
}

export function computeLiveVisitors(presence, members) {
  const cutoff = Date.now() - 120000;
  const byKey = new Map();
  const profileByUserId = new Map();
  for (const m of members || []) {
    if (m.user?.id) profileByUserId.set(m.user.id, m);
  }
  for (const p of presence || []) {
    const t = new Date(p.last_seen_at).getTime();
    if (!t || t < cutoff) continue;
    const key = p.user_id ? `u:${p.user_id}` : `v:${p.visitor_key}`;
    const existing = byKey.get(key);
    if (!existing || t > new Date(existing.last_seen_at).getTime()) byKey.set(key, p);
  }
  const list = [...byKey.values()].map((p) => {
    const t = new Date(p.last_seen_at).getTime();
    const member = p.user_id ? profileByUserId.get(p.user_id) : null;
    const nickname = member?.profile?.nickname || (p.user_id ? "회원" : "게스트");
    const key = p.user_id ? `u:${p.user_id}` : `v:${p.visitor_key}`;
    return {
      key,
      user_id: p.user_id || "",
      is_authenticated: !!p.user_id,
      nickname,
      current_path: p.current_path || "—",
      device_type: p.device_type || "unknown",
      last_seen_at: p.last_seen_at,
      secondsAgo: Math.max(0, Math.floor((Date.now() - t) / 1000)),
      member,
    };
  });
  list.sort((a, b) => new Date(b.last_seen_at) - new Date(a.last_seen_at));
  return list;
}

export function computeTodayLearners(sessions, members) {
  const today = getTodaySeoulStr();
  const byUser = new Map();
  const profileByUserId = new Map();
  for (const m of members || []) if (m.user?.id) profileByUserId.set(m.user.id, m);
  const seen = new Set();
  for (const s of sessions || []) {
    if (s.completion_status !== "completed") continue;
    if (getDateSeoulStr(s.ended_at || s.created_date) !== today) continue;
    const cid = s.client_learning_session_id || s.id;
    if (cid && seen.has(cid)) continue;
    if (cid) seen.add(cid);
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    if (!byUser.has(uid)) {
      byUser.set(uid, {
        user_id: uid,
        sessionCount: 0,
        questionCount: 0,
        learningSeconds: 0,
        accuracySum: 0,
        accuracyCount: 0,
        singleCount: 0,
        relayCount: 0,
        recentAt: 0,
        gameCounts: {},
      });
    }
    const agg = byUser.get(uid);
    agg.sessionCount += 1;
    agg.questionCount += Number(s.total_questions) || 0;
    agg.learningSeconds += Number(s.active_duration_seconds) || 0;
    if (typeof s.accuracy_percent === "number" && !isNaN(s.accuracy_percent)) {
      agg.accuracySum += s.accuracy_percent;
      agg.accuracyCount += 1;
    }
    if (s.session_mode === "relay") agg.relayCount += 1;
    else agg.singleCount += 1;
    const ended = s.ended_at ? new Date(s.ended_at).getTime() : 0;
    if (ended > agg.recentAt) agg.recentAt = ended;
    const games = Array.isArray(s.game_types) ? s.game_types : s.game_type ? [s.game_type] : [];
    for (const g of games) if (g) agg.gameCounts[g] = (agg.gameCounts[g] || 0) + 1;
  }
  const list = [...byUser.values()].map((agg) => {
    const member = profileByUserId.get(agg.user_id);
    const nickname = member?.profile?.nickname || member?.user?.full_name || "회원";
    const topGame = Object.entries(agg.gameCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return {
      user_id: agg.user_id,
      nickname,
      maskedEmail: maskEmail(member?.user?.email),
      sessionCount: agg.sessionCount,
      questionCount: agg.questionCount,
      learningSeconds: agg.learningSeconds,
      avgAccuracy: agg.accuracyCount > 0 ? Math.round(agg.accuracySum / agg.accuracyCount) : null,
      singleCount: agg.singleCount,
      relayCount: agg.relayCount,
      recentAt: agg.recentAt ? new Date(agg.recentAt).toISOString() : null,
      topGame,
      topGameLabel: topGame ? GAME_TYPE_LABELS[topGame] || topGame : "—",
      member,
    };
  });
  list.sort((a, b) => b.sessionCount - a.sessionCount);
  return list;
}

export function computeMemberSessionStats(sessions) {
  const byUser = new Map();
  const seen = new Set();
  for (const s of sessions || []) {
    if (s.completion_status !== "completed") continue;
    const cid = s.client_learning_session_id || s.id;
    if (cid && seen.has(cid)) continue;
    if (cid) seen.add(cid);
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    if (!byUser.has(uid)) byUser.set(uid, { totalSessions: 0, relayCount: 0, accuracySum: 0, accuracyCount: 0, recentLearningAt: 0 });
    const agg = byUser.get(uid);
    agg.totalSessions += 1;
    if (s.session_mode === "relay") agg.relayCount += 1;
    if (typeof s.accuracy_percent === "number" && !isNaN(s.accuracy_percent)) {
      agg.accuracySum += s.accuracy_percent;
      agg.accuracyCount += 1;
    }
    const ended = s.ended_at ? new Date(s.ended_at).getTime() : 0;
    if (ended > agg.recentLearningAt) agg.recentLearningAt = ended;
  }
  const map = {};
  for (const [uid, agg] of byUser) {
    map[uid] = {
      totalSessions: agg.totalSessions,
      relayCount: agg.relayCount,
      avgAccuracy: agg.accuracyCount > 0 ? Math.round(agg.accuracySum / agg.accuracyCount) : null,
      recentLearningAt: agg.recentLearningAt ? new Date(agg.recentLearningAt).toISOString() : null,
    };
  }
  return map;
}

export function computeTodayActiveUserIds(presence) {
  const today = getTodaySeoulStr();
  const set = new Set();
  for (const p of presence || []) {
    if (!p.user_id) continue;
    if (getDateSeoulStr(p.last_seen_at) === today) set.add(p.user_id);
  }
  return set;
}

export function computeLastSeenByUser(presence) {
  const map = {};
  for (const p of presence || []) {
    if (!p.user_id) continue;
    const t = new Date(p.last_seen_at).getTime();
    if (!t) continue;
    if (!map[p.user_id] || t > new Date(map[p.user_id]).getTime()) map[p.user_id] = p.last_seen_at;
  }
  return map;
}

export function isWithin7Days(dateStr) {
  if (!dateStr) return false;
  const t = new Date(dateStr).getTime();
  if (!t) return false;
  return t >= Date.now() - 7 * 86400000;
}