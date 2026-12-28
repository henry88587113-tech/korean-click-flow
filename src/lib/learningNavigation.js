/**
 * learningNavigation.js — 🧭 2027 학생 마이페이지 '학습 내비게이션' 순수 로직 (₩0 · Firestore 기존 문서 그대로)
 *
 *  ① 상단 '밀린 숙제 배너'      — 지나간 학습 요일에 아직 못 한 15분 코스가 있을 때만
 *  ② 5칸 상태 바               — Day 1 → Day 2 → Day 3 → 목 Zoom → 3D 시험 (완료 / 진행중 / 예정 / 잠김)
 *  ③ 오늘의 15분 3단계         — 오늘 코스(1→2→3) 완료 칸과 '이어서 할 단계'
 *  ④ 주간 필수 미션            — 하나 쌤 5분 · 읽기클릭 · 말문 월드 3D
 *  ⑤ 내 오답 노트 → 웹진 직행   — 기기 오답노트(localStorage)의 게임 유형 → 실제 공개 교재 slug
 *  ⑥ 권한 분리                 — K1~K6·TOPIK 무료 / 직인 학생증·1년 수료증은 APPROVED_2027 전용
 *
 * 화면과 분리한 순수 함수만 둔다(시험·감사 용이). 새 컬렉션·유료 API 0건 —
 * 기존 study_schedules · learning_logs · classroom_progress · study_stamps · student_history 만 읽는다.
 */
import {
  COURSE_STEPS,
  aggregateLog,
  computeWeekStatus,
  kstDay,
  kstDow,
  kstWeekDates,
  todayCourseStatus,
} from "./autoStudy.js";
import {
  buildMalmunWorldUrl,
  getActiveWeek,
  getClassDef,
  getWeekDef,
  getWeekSteps,
  latestStampFor,
  textbookReadUrl,
} from "./classroom.js";

/** 5칸 상태 바 — key/labelKey 순서 */
export const NAV_STEPS = ["day1", "day2", "day3", "zoom", "exam3d"];

/** 오답 게임 유형 → 웹진(교재) 주제 + 실제 공개 교재 slug (CLASSROOM_CLASSES 와 같은 라이브 카탈로그) */
export const WRONG_TOPIC_RULES = [
  { id: "grammar", games: ["fill_blank", "sentence_order", "wrong_sentence"], slug: "beginner-korean-3-basic-sentence-practice", labelKey: "p25.learningNav.topicGrammar" },
  { id: "tense", games: ["sentence_transform", "verb_typing"], slug: "beginner-korean-4-past-tense-speaking-practice", labelKey: "p25.learningNav.topicTense" },
  { id: "verb", games: ["typing", "image_word_typing", "initial_consonant_ai", "sentence_chain_ai"], slug: "beginner-korean-5-everyday-verb-practice", labelKey: "p25.learningNav.topicVerb" },
  { id: "listen", games: ["listening", "listening_dictation", "dictation", "tikitaka"], slug: "korean-beginner-1-listen-repeat", labelKey: "p25.learningNav.topicListen" },
  { id: "topik", games: ["topik_exam", "topik_mock"], slug: "korean-topik-listening", labelKey: "p25.learningNav.topicTopik" },
  { id: "vocab", games: ["word_match", "word_puzzle", "word_rush", "spelling", "vocab_match"], slug: "korean-basics-1", labelKey: "p25.learningNav.topicVocab" },
];

const WRONG_FALLBACK_SLUG = "korean-basics-1";

const pad2 = (n) => (n < 10 ? "0" : "") + n;
function dowOfKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
  if (!m) return -1;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
}
function daysBetweenKeys(a, b) {
  const ma = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(a || ""));
  const mb = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b || ""));
  if (!ma || !mb) return 0;
  const ta = Date.UTC(Number(ma[1]), Number(ma[2]) - 1, Number(ma[3]));
  const tb = Date.UTC(Number(mb[1]), Number(mb[2]) - 1, Number(mb[3]));
  return Math.round((tb - ta) / 86400000);
}
function dayHasActivity(d) {
  return !!(d && (d.total > 0 || d.courseCompleted || d.count > 0));
}

function stepOf(progress, cls, week, step) {
  const map =
    progress && progress.progress && typeof progress.progress === "object" && !progress.beginner && !progress.intermediate
      ? progress.progress
      : progress || {};
  const node = map && map[cls] && map[cls][`w${week}`] && map[cls][`w${week}`][`s${step}`];
  return node && typeof node === "object" ? node : null;
}

/** 오답 1건 → 웹진(교재) 주제 규칙. 모르는 게임이면 이번 주 교재(기본 slug) */
export function wrongTopicOf(item, fallbackSlug = WRONG_FALLBACK_SLUG) {
  const game = String(item?.gameType || "").toLowerCase();
  const hit = WRONG_TOPIC_RULES.find((r) => r.games.includes(game));
  if (hit) return hit;
  return { id: "book", games: [], slug: fallbackSlug || WRONG_FALLBACK_SLUG, labelKey: "p25.learningNav.topicBook" };
}

/** 오답 목록 → 웹진 직행 묶음(같은 주제끼리 합쳐 오답 많은 순으로 최대 limit 개) */
export function buildWrongWebzineLinks(wrongItems = [], { fallbackSlug = WRONG_FALLBACK_SLUG, limit = 3 } = {}) {
  const groups = new Map();
  (Array.isArray(wrongItems) ? wrongItems : []).forEach((item) => {
    if (!item || !item.prompt) return;
    const topic = wrongTopicOf(item, fallbackSlug);
    const cur = groups.get(topic.slug) || { id: topic.id, labelKey: topic.labelKey, slug: topic.slug, href: textbookReadUrl(topic.slug), count: 0, sample: "", lastAt: "" };
    cur.count += 1;
    if (!cur.sample) cur.sample = String(item.prompt || "").slice(0, 48);
    const at = String(item.savedAt || "");
    if (at > cur.lastAt) cur.lastAt = at;
    groups.set(topic.slug, cur);
  });
  return [...groups.values()].sort((a, b) => b.count - a.count || String(b.lastAt).localeCompare(String(a.lastAt))).slice(0, limit);
}

/**
 * 학습 내비게이션 전체 상태 계산.
 * @param {object} p
 * @param {object|null} p.schedule   study_schedules/{uid} (normalizeSchedule 결과)
 * @param {object|null} p.log        learning_logs (aggregateLog 결과 또는 {entries})
 * @param {object|null} p.classroom  loadMyClassroom 결과 { sid, progress, stamps, completedSlugs }
 * @param {object|null} p.approval   loadMyApproval2027 결과 { approved, class_id, ... }
 * @param {object|null} p.tutorHistory loadTutorHistory() 결과 { turns, lastAt }
 * @param {Array} p.wrongItems       loadWrongNotebook()
 * @param {Array} p.unifiedSessions  student_history.sessions (normalizeSession 된 sess 또는 원본)
 * @param {number} p.nowMs
 */
export function buildLearningNavigation({
  schedule = null,
  log = null,
  classroom = null,
  approval = null,
  tutorHistory = null,
  wrongItems = [],
  unifiedSessions = [],
  nowMs = Date.now(),
} = {}) {
  const today = kstDay(nowMs);
  const todayDow = kstDow(nowMs);
  const weekDates = kstWeekDates(nowMs);
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];
  const sched = schedule && schedule.valid !== false && Array.isArray(schedule.days) && schedule.days.length ? schedule : null;
  const agg = log && log.days ? log : aggregateLog(log && log.entries ? log.entries : [], (sched && sched.start_date) || "");
  const days = agg.days || {};
  const weekStatus = computeWeekStatus({ schedule: sched, log: agg, nowMs });

  // ── 반·주차·교실 진도 ──
  const progress = classroom && classroom.progress ? classroom.progress : null;
  const stamps = Array.isArray(classroom && classroom.stamps) ? classroom.stamps : [];
  const clsId = (progress && progress.class_id) || (approval && approval.class_id) || (sched && sched.level === "intermediate" ? "intermediate" : sched ? "beginner" : "");
  const clsDef = clsId ? getClassDef(clsId) : null;
  const week = progress && clsId ? getActiveWeek(progress, clsId) : 1;
  const weekDef = clsId ? getWeekDef(clsId, week) : null;
  const steps = progress && clsId ? getWeekSteps(progress, clsId, week) : [];
  const stepDone = (n) => {
    if (progress && clsId) {
      const node = stepOf(progress, clsId, week, n);
      if (node && node.done) return true;
    }
    return false;
  };
  const weekStamp = clsId ? latestStampFor(stamps, clsId, week) : null;
  const weekStampHit = !!(weekStamp && (!weekStamp.at || String(weekStamp.at) >= weekStart));

  // ── ① Day 1·2·3 (이번 주 선택 요일 3개) ──
  const dayCells = [];
  if (sched) {
    const scheduledDates = weekDates.filter((k) => sched.days.includes(dowOfKey(k)));
    scheduledDates.slice(0, 3).forEach((dateKey, i) => {
      const done = dayHasActivity(days[dateKey]);
      const overdue = !done && dateKey < today;
      let state = "todo";
      if (done) state = "done";
      else if (dateKey === today || overdue) state = "active";
      dayCells.push({ key: `day${i + 1}`, index: i + 1, labelKey: "p25.learningNav.dayLabel", labelVars: { n: i + 1 }, dateKey, state, overdue, done, href: `/auto-course?step=1` });
    });
  }
  while (dayCells.length < 3) {
    dayCells.push({ key: `day${dayCells.length + 1}`, index: dayCells.length + 1, labelKey: "p25.learningNav.dayLabel", labelVars: { n: dayCells.length + 1 }, dateKey: "", state: "locked", overdue: false, done: false, href: "/auto-course?step=1" });
  }

  // ── 목 Zoom (④) · 3D 시험 ──
  const zoomDone = stepDone(4);
  let zoomState = "todo";
  if (zoomDone) zoomState = "done";
  else if (todayDow === 4 || todayDow === 5 || todayDow === 6 || todayDow === 0) zoomState = "active"; // 목요일 또는 그 뒤(미완료면 지금 해야 함)
  else zoomState = "todo";

  const examDone = stepDone(2) || weekStampHit;
  let examState = "todo";
  if (examDone) examState = "done";
  else if (zoomDone || todayDow === 5 || todayDow === 6 || todayDow === 0) examState = "active";
  else examState = "locked";

  const navCells = [
    ...dayCells.map((d) => ({ key: d.key, labelKey: d.labelKey, labelVars: d.labelVars, state: d.state, overdue: d.overdue, dateKey: d.dateKey })),
    { key: "zoom", labelKey: "p25.learningNav.zoom", labelVars: null, state: zoomState, overdue: false, dateKey: weekDates[3] },
    { key: "exam3d", labelKey: "p25.learningNav.exam3d", labelVars: null, state: examState, overdue: false, dateKey: weekDates[4] },
  ];

  // ── 상단 '밀린 숙제 배너' — 지나간 학습 요일 미이행만 ──
  const missedDays = dayCells.filter((d) => d.overdue);
  const overdue = {
    count: missedDays.length,
    has: missedDays.length > 0,
    first: missedDays[0] || null,
    href: "/auto-course?step=1",
    dates: missedDays.map((d) => d.dateKey),
  };

  // ── ③ 오늘의 15분 3단계 ──
  const todayStatus = todayCourseStatus(agg, sched, nowMs);
  const todayCourse = {
    doneSteps: todayStatus.doneSteps || [],
    doneCount: todayStatus.doneCount || 0,
    activeStep: todayStatus.activeStep || 1,
    completed: !!todayStatus.courseCompleted,
    startStep: (todayStatus.activeStep || 1) > 3 ? 1 : todayStatus.activeStep || 1,
    steps: COURSE_STEPS.map((s) => ({ step: s.step, emoji: s.emoji, minutes: s.minutes, titleKey: s.titleKey, descKey: s.descKey, done: (todayStatus.doneSteps || []).includes(s.step) })),
    hasSchedule: !!sched,
    href: `/auto-course?step=${(todayStatus.activeStep || 1) > 3 ? 1 : todayStatus.activeStep || 1}`,
  };

  // ── ④ 주간 필수 미션 ──
  const weekDayKeys = weekDates.filter((k) => k >= weekStart && k <= weekEnd);
  // 하나 쌤 5분 — 이번 주 AI 아바타 대화(튜터 기록 lastAt) 또는 이번 주 '말하기' 영역 학습 기록
  let hanaDone = false;
  if (tutorHistory && tutorHistory.lastAt) {
    const day = kstDay(Date.parse(tutorHistory.lastAt) || 0);
    if (day >= weekStart && day <= weekEnd && (Number(tutorHistory.turns) || 0) >= 5) hanaDone = true;
  }
  if (!hanaDone) {
    hanaDone = weekDayKeys.some((k) => {
      const d = days[k];
      return !!(d && d.areas && d.areas.speaking && d.areas.speaking.total > 0);
    });
  }
  // 읽기클릭 — 통합 이력(student_history)의 이번 주 readclick 세션
  const readCount = (Array.isArray(unifiedSessions) ? unifiedSessions : []).filter((s) => {
    if (!s) return false;
    const site = String(s.site || "");
    if (site !== "readclick") return false;
    const d = s.d || kstDay(Date.parse(s.at || "") || 0);
    return d >= weekStart && d <= weekEnd;
  }).length;
  // 말문 월드 3D — 이번 주 3D 시험(교실 ②) 또는 이번 주 스탬프
  const worldDone = examDone;

  const missions = [
    { id: "hana", emoji: "🎙️", titleKey: "p25.learningNav.missionHana", descKey: "p25.learningNav.missionHanaDesc", done: hanaDone, href: "/ai-tutor", ctaKey: "p25.learningNav.missionGo", external: false },
    { id: "readclick", emoji: "📖", titleKey: "p25.learningNav.missionRead", descKey: "p25.learningNav.missionReadDesc", done: readCount > 0, href: "https://henry88587113-tech.github.io/read-click/", ctaKey: "p25.learningNav.missionGo", external: true },
    { id: "world3d", emoji: "🏆", titleKey: "p25.learningNav.missionWorld", descKey: "p25.learningNav.missionWorldDesc", done: worldDone, href: clsId && classroom ? buildMalmunWorldUrl({ sid: classroom.sid, cls: clsId, week, theme: weekDef ? weekDef.theme : "" }) : "https://henry88587113-tech.github.io/malmun-3d-town/", ctaKey: "p25.learningNav.missionEnter", external: true },
  ];

  // ── ⑤ 오답 노트 → 웹진 직행 ──
  const fallbackSlug = (weekDef && weekDef.bookSlug) || WRONG_FALLBACK_SLUG;
  const wrongLinks = buildWrongWebzineLinks(wrongItems, { fallbackSlug, limit: 3 });
  const wrongTotal = Array.isArray(wrongItems) ? wrongItems.length : 0;

  // ── ⑥ 권한 분리 ──
  const approved = !!(approval && approval.approved === true);

  return {
    today,
    weekStart,
    weekEnd,
    weekDates,
    hasSchedule: !!sched,
    level: sched ? sched.level : clsId || "beginner",
    days: sched ? sched.days : [],
    clsId,
    clsDef,
    week,
    weekDef,
    weekStampHit,
    weekStatus,
    dayCells,
    navCells,
    overdue,
    todayCourse,
    missions,
    wrongLinks,
    wrongTotal,
    approval: { approved, classId: (approval && approval.class_id) || clsId || "" },
    canCertificate: approved,
    classroomSteps: steps,
  };
}
