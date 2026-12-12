/**
 * 숙제(학습 과제) 모델 — 순수 계산 유틸.
 *
 * 원칙:
 * - 숙제 완료 여부는 "선생님이 숙제를 낸 시각(assigned_at) 이후의 실제 학습 기록"으로만 판정한다.
 *   (숙제를 내기 전에 이미 한 플레이를 숙제 완료로 인정하지 않는다 → 가짜 완료 금지)
 * - 게임 숙제: GameSession(completion_status='completed') 중 game_types에 게임 코드가 있고,
 *   난이도가 지정된 경우 같은 난이도인 세션만 인정한다. 최소 점수(min_score)를 주면 그 점수 이상 필요.
 * - 방탈출 숙제: escape_play_logs(로그인 사용자만 기록) 의 탈출 기록으로 판정한다.
 * - 교재 숙제: TextbookLearningProgress 의 완료/페이지 진도(progress_percent)로 판정한다.
 * - 대상 학생: target_type='all'이면 관리자를 제외한 전체 회원, 'selected'면 지정 학생만.
 *   (회원 목록을 클라이언트가 추측하지 않도록, 서버역할 대신 Firestore 공개 읽기로 조회한 users 를 쓴다.)
 */
import { GAME_START_CONFIG } from '@/lib/gameStartConfig';
import { GAME_CATALOG } from '@/lib/gameCatalog';

export const HOMEWORK_KIND_LABELS = {
  game: '게임 숙제',
  escape: '방탈출 숙제',
  textbook: '교재 숙제',
};

export const HOMEWORK_STATUS_LABELS = {
  completed: '완료',
  in_progress: '진행 중',
  not_started: '미완료',
  overdue: '기한 지남',
};

export function gameDisplayName(code) {
  const cfg = GAME_START_CONFIG[String(code || '')];
  if (cfg?.name) return cfg.name;
  const row = GAME_CATALOG.find((g) => g.code === code);
  return row?.name || code || '게임';
}

export function gameLevelsOf(code) {
  const cfg = GAME_START_CONFIG[String(code || '')];
  return Array.isArray(cfg?.levels) && cfg.levels.length ? cfg.levels : ['beginner', 'intermediate', 'advanced'];
}

/** 숙제 → 학생이 바로 눌러 들어갈 수 있는 내부 경로 */
export function homeworkLink(assignment) {
  if (!assignment) return '';
  const kind = assignment.kind || (assignment.game_code ? 'game' : '');
  if (kind === 'game' && assignment.game_code) {
    const cfg = GAME_START_CONFIG[assignment.game_code];
    const level = assignment.difficulty && assignment.difficulty !== 'any'
      ? assignment.difficulty
      : (cfg?.levels?.[0] || 'beginner');
    const direct = cfg?.singleRoutes?.[level] || cfg?.singleRoutes?.[cfg?.levels?.[0]] || '';
    if (direct) return direct;
    return `/games/start/${assignment.game_code}`;
  }
  if (kind === 'escape') return '/escape';
  if (kind === 'textbook' && assignment.textbook_slug) return `/textbooks/${assignment.textbook_slug}/read`;
  return '/games';
}

export function isDuePast(assignment, nowMs = Date.now()) {
  const due = new Date(assignment?.due_at || '').getTime();
  return Number.isFinite(due) && due > 0 && due < nowMs;
}

export function formatDueLabel(dueAt) {
  if (!dueAt) return '기한 없음';
  const d = new Date(dueAt);
  if (Number.isNaN(d.getTime())) return '기한 없음';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 남은 시간 표시: "3일 남음" / "5시간 남음" / "기한 지남(2일)" */
export function dueRemainingLabel(dueAt, nowMs = Date.now()) {
  const due = new Date(dueAt || '').getTime();
  if (!Number.isFinite(due) || due <= 0) return '';
  const diff = due - nowMs;
  if (diff >= 0) {
    const hours = Math.floor(diff / 3600000);
    if (hours < 1) return `${Math.max(1, Math.floor(diff / 60000))}분 남음`;
    if (hours < 24) return `${hours}시간 남음`;
    return `${Math.floor(hours / 24)}일 남음`;
  }
  const overHours = Math.floor(-diff / 3600000);
  if (overHours < 24) return `기한 지남(${Math.max(1, overHours)}시간)`;
  return `기한 지남(${Math.floor(overHours / 24)}일)`;
}

function sessionTimeMs(session) {
  const t = new Date(session?.started_at || session?.created_date || '').getTime();
  return Number.isFinite(t) ? t : 0;
}

function progressTimeMs(progress) {
  const t = new Date(progress?.completed_at || progress?.last_opened_at || progress?.updated_date || '').getTime();
  return Number.isFinite(t) ? t : 0;
}

/** 한 학생 × 한 숙제의 완료 상태 계산 */
export function evaluateHomeworkForStudent(assignment, ctx) {
  const {
    sessions = [],
    escapePlays = [],
    textbookProgress = [],
    nowMs = Date.now(),
  } = ctx || {};
  const assignedMs = new Date(assignment?.assigned_at || assignment?.created_date || 0).getTime() || 0;
  const dueMs = new Date(assignment?.due_at || '').getTime() || 0;
  const kind = assignment?.kind || 'game';
  let completed = false;
  let evidenceAt = 0;
  let detail = {};

  if (kind === 'game') {
    const code = String(assignment.game_code || '');
    const difficulty = String(assignment.difficulty || 'any');
    const minScore = Number(assignment.min_score) || 0;
    const plays = sessions.filter((s) => {
      if (sessionTimeMs(s) < assignedMs) return false;
      if (s.completion_status && s.completion_status !== 'completed') return false;
      const games = Array.isArray(s.game_types) ? s.game_types : [s.game_type].filter(Boolean);
      if (!games.map(String).includes(code)) return false;
      if (difficulty !== 'any' && String(s.difficulty || '') !== difficulty) return false;
      return true;
    });
    let best = 0;
    for (const p of plays) {
      const score = Number(p.score_percent) || 0;
      if (score > best) best = score;
      const t = sessionTimeMs(p);
      if (t > evidenceAt) evidenceAt = t;
    }
    completed = plays.length > 0 && best >= minScore;
    detail = { plays: plays.length, bestScore: plays.length ? Math.round(best) : null, minScore };
    if (!completed && plays.length > 0) detail.partial = true;
  } else if (kind === 'escape') {
    const course = String(assignment.escape_course || '');
    const logs = escapePlays.filter((p) => {
      const t = new Date(p.played_at || p.created_date || 0).getTime() || 0;
      if (t < assignedMs) return false;
      if (!course || course === 'any') return true;
      return String(p.course || '') === course;
    });
    completed = logs.length > 0;
    detail = { plays: logs.length, course: course || 'any' };
    for (const l of logs) {
      const t = new Date(l.played_at || l.created_date || 0).getTime() || 0;
      if (t > evidenceAt) evidenceAt = t;
    }
  } else if (kind === 'textbook') {
    const target = Number(assignment.textbook_target_percent) || 100;
    const rows = textbookProgress.filter((p) => {
      if (String(p.textbook_id || '') !== String(assignment.textbook_id || '')) return false;
      const t = progressTimeMs(p);
      return t >= assignedMs;
    });
    let bestPercent = 0;
    for (const p of rows) {
      const percent = p.status === 'completed' ? 100 : Number(p.progress_percent) || 0;
      if (percent > bestPercent) bestPercent = percent;
      const t = progressTimeMs(p);
      if (t > evidenceAt) evidenceAt = t;
    }
    completed = rows.length > 0 && bestPercent >= target;
    detail = { progressPercent: rows.length ? Math.round(bestPercent) : null, targetPercent: target, opened: rows.length };
    if (!completed && rows.length > 0) detail.partial = true;
  }

  let status = 'not_started';
  if (completed) status = 'completed';
  else if (detail.partial) status = 'in_progress';
  if (!completed && dueMs > 0 && dueMs < nowMs) status = 'overdue';

  return {
    assignmentId: assignment?.id || '',
    completed,
    status,
    evidenceAt: evidenceAt ? new Date(evidenceAt).toISOString() : '',
    detail,
  };
}

/** 대상 학생 판정 */
export function isStudentTargeted(assignment, userId) {
  if (!assignment || !userId) return false;
  const type = assignment.target_type || 'all';
  if (type === 'all') return true;
  const ids = Array.isArray(assignment.target_user_ids) ? assignment.target_user_ids.map(String) : [];
  return ids.includes(String(userId));
}

/** 활성 숙제(진행 중) 목록 */
export function activeAssignments(assignments, nowMs = Date.now()) {
  return (Array.isArray(assignments) ? assignments : []).filter((a) => {
    if (!a || a.status === 'closed') return false;
    const assigned = new Date(a.assigned_at || a.created_date || 0).getTime() || 0;
    if (assigned > nowMs) return false; // 예약 발행 전 숙제는 아직 알리지 않는다
    return true;
  });
}

/** 학생 1명의 숙제 현황 (숙제별 상태 + 요약) */
export function buildStudentHomework(assignments, ctx, studentId) {
  const list = (Array.isArray(assignments) ? assignments : [])
    .filter((a) => isStudentTargeted(a, studentId))
    .map((a) => ({ assignment: a, status: evaluateHomeworkForStudent(a, ctx) }));
  const completed = list.filter((x) => x.status.completed).length;
  const overdue = list.filter((x) => x.status.status === 'overdue').length;
  return {
    studentId,
    items: list,
    total: list.length,
    completed,
    incomplete: list.length - completed,
    overdue,
    completionRate: list.length ? Math.round((completed / list.length) * 100) : null,
  };
}

/**
 * 학생이 받는 숙제 알림 벨 항목.
 * - 미완료(진행 중 포함) 숙제만 알림으로 만든다.
 * - id는 hw_{assignmentId} 로 고정해 읽음 기록(NotificationRead)이 숙제와 함께 유지된다.
 */
export function buildHomeworkNotifications(assignments, ctx, studentId, nowMs = Date.now()) {
  const out = [];
  for (const item of buildStudentHomework(assignments, ctx, studentId).items) {
    const s = item.status;
    if (s.completed) continue;
    const a = item.assignment;
    const kindLabel = HOMEWORK_KIND_LABELS[a.kind] || '숙제';
    const remaining = dueRemainingLabel(a.due_at, nowMs);
    const overdue = s.status === 'overdue';
    const targetLabel =
      a.kind === 'game'
        ? `${gameDisplayName(a.game_code)}${a.difficulty && a.difficulty !== 'any' ? ` · ${a.difficulty}` : ''}`
        : a.kind === 'escape'
          ? `미로 방탈출${a.escape_course && a.escape_course !== 'any' ? ` · ${a.escape_course} 코스` : ''}`
          : a.textbook_title || '교재 읽기';
    out.push({
      id: `hw_${a.id}`,
      type: 'homework',
      title: overdue ? `[숙제 기한 지남] ${a.title}` : `[숙제] ${a.title}`,
      message: `${targetLabel} · ${remaining}${s.detail?.plays ? ` · ${s.detail.plays}회 했어요` : ''}${overdue ? ' · 선생님이 확인할 수 있어요' : ''}`,
      linkUrl: homeworkLink(a),
      sentAt: a.assigned_at || a.created_date || new Date(nowMs).toISOString(),
      sourceType: 'homework',
      sourceId: a.id,
      homeworkStatus: s.status,
      dueAt: a.due_at || '',
      kindLabel,
    });
  }
  return out;
}

/** 관리자용: 숙제별 완료/미완료 집계 */
export function summarizeAssignment(assignment, students, ctx) {
  const rows = students
    .filter((s) => isStudentTargeted(assignment, s.id))
    .map((s) => ({
      student: s,
      status: evaluateHomeworkForStudent(assignment, {
        ...ctx,
        sessions: (ctx.sessionsByUser || {})[s.id] || [],
        escapePlays: (ctx.escapeByUser || {})[s.id] || [],
        textbookProgress: (ctx.textbookByUser || {})[s.id] || [],
      }),
    }));
  const completed = rows.filter((r) => r.status.completed).length;
  return {
    assignment,
    rows,
    targeted: rows.length,
    completed,
    incomplete: rows.length - completed,
    completionRate: rows.length ? Math.round((completed / rows.length) * 100) : null,
  };
}

/** 전체 학생 인덱스: {sessionsByUser, escapeByUser, textbookByUser} */
export function indexLearningRecords({ sessions = [], escapePlays = [], textbookProgress = [] } = {}) {
  const sessionsByUser = {};
  for (const s of sessions) {
    const uid = String(s.owner_user_id || '');
    if (!uid) continue;
    if (!sessionsByUser[uid]) sessionsByUser[uid] = [];
    sessionsByUser[uid].push(s);
  }
  const escapeByUser = {};
  for (const p of escapePlays) {
    const uid = String(p.owner_user_id || '');
    if (!uid) continue;
    if (!escapeByUser[uid]) escapeByUser[uid] = [];
    escapeByUser[uid].push(p);
  }
  const textbookByUser = {};
  for (const p of textbookProgress) {
    const uid = String(p.owner_user_id || '');
    if (!uid) continue;
    if (!textbookByUser[uid]) textbookByUser[uid] = [];
    textbookByUser[uid].push(p);
  }
  return { sessionsByUser, escapeByUser, textbookByUser };
}

/** 숙제 입력값 검증(관리자 화면 공용) */
export function validateHomeworkDraft(draft) {
  const errors = {};
  const title = String(draft?.title || '').trim();
  if (title.length < 2) errors.title = '숙제 이름을 2자 이상 입력해 주세요.';
  const kind = draft?.kind;
  if (!['game', 'escape', 'textbook'].includes(kind)) errors.kind = '숙제 종류를 선택해 주세요.';
  if (kind === 'game' && !draft?.game_code) errors.game_code = '게임을 선택해 주세요.';
  if (kind === 'textbook' && !draft?.textbook_id) errors.textbook_id = '교재를 선택해 주세요.';
  if (draft?.target_type === 'selected' && (!Array.isArray(draft?.target_user_ids) || draft.target_user_ids.length === 0)) {
    errors.target_user_ids = '대상 학생을 1명 이상 선택해 주세요.';
  }
  const dueMs = draft?.due_at ? new Date(draft.due_at).getTime() : null;
  if (draft?.due_at && !Number.isFinite(dueMs)) errors.due_at = '마감일을 올바르게 입력해 주세요.';
  if (kind === 'textbook') {
    const p = Number(draft?.textbook_target_percent);
    if (draft?.textbook_target_percent !== '' && draft?.textbook_target_percent !== undefined && (!Number.isFinite(p) || p <= 0 || p > 100)) {
      errors.textbook_target_percent = '완료 기준은 1~100% 사이로 입력해 주세요.';
    }
  }
  if (kind === 'game') {
    const m = Number(draft?.min_score);
    if (draft?.min_score !== '' && draft?.min_score !== undefined && (!Number.isFinite(m) || m < 0 || m > 100)) {
      errors.min_score = '최소 점수는 0~100 사이로 입력해 주세요.';
    }
  }
  return { ok: Object.keys(errors).length === 0, errors };
}

/** 숙제 저장용 정규화(스네이크케이스) */
export function normalizeHomeworkDraft(draft, { createdBy = '' } = {}) {
  const kind = draft.kind;
  const now = new Date().toISOString();
  const base = {
    title: String(draft.title || '').trim(),
    kind,
    instructions: String(draft.instructions || '').trim(),
    assigned_at: draft.assigned_at || now,
    due_at: draft.due_at ? new Date(draft.due_at).toISOString() : '',
    target_type: draft.target_type === 'selected' ? 'selected' : 'all',
    target_user_ids: Array.isArray(draft.target_user_ids) ? draft.target_user_ids.map(String) : [],
    status: draft.status === 'closed' ? 'closed' : 'active',
    created_by: createdBy,
  };
  if (kind === 'game') {
    base.game_code = String(draft.game_code || '');
    base.game_name = gameDisplayName(base.game_code);
    base.difficulty = draft.difficulty || 'any';
    base.min_score = Number(draft.min_score) || 0;
  }
  if (kind === 'escape') {
    base.escape_course = draft.escape_course || 'any';
  }
  if (kind === 'textbook') {
    base.textbook_id = String(draft.textbook_id || '');
    base.textbook_slug = String(draft.textbook_slug || '');
    base.textbook_title = String(draft.textbook_title || '');
    base.textbook_target_percent = Number(draft.textbook_target_percent) || 100;
  }
  return base;
}
