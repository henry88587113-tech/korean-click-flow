/**
 * functions.js — Base44 서버 함수(base44/functions/*, 157개)를 브라우저에서 대체한다.
 *
 * Firebase Spark(무료)는 Cloud Functions 를 배포할 수 없으므로, 원본과 같은 응답 계약을
 * 유지하면서 Firestore(읽기/쓰기)와 정적 문제 뱅크로 같은 일을 한다.
 * 채점·출제는 questions.js 가 맡고, 사용자 데이터(학습 기록·랭킹·교재·모의고사·공지·관리자 CRUD)는
 * Firestore 문서로 저장된다.
 */
import { auth, db } from '@/lib/firebase';
import { doc, getDoc, setDoc, collection, getDocs, query, where } from 'firebase/firestore';
import { createEntityApi, fetchEntityRows, invalidate } from './db';
import { effectiveOwnerId } from '@/lib/ownerId';
import {
  ESCAPE_RANKING_COURSES,
  isEscapeGameSession,
  escapeRankingEntries,
  escapeCourseCounts,
} from '@/lib/escapeRanking';
import { buildGameSessionPayload, buildLearningSessionPayload, determineRankingEligible, isWordMatchGameType } from '@/lib/gameResultPayloadUtils';
import {
  computeUserGrowth,
  buildTimeline,
  computePeriodSummaries,
  computeCohortOverview,
  buildWeeklySeries,
  buildPlayBinStats,
  isValidGrowthSession,
} from '@/lib/learningGrowthV2';
import {
  buildProgressKey,
  buildProgressDto,
  buildSessionUniqueKey,
  isValidSessionKey,
  computeHeartbeatDeltaSeconds,
  computeCompletionRate,
  maskEmail,
} from '@/lib/textbookLearningCore';
import {
  buildHomeworkNotifications,
  activeAssignments,
  indexLearningRecords,
  summarizeAssignment,
  normalizeHomeworkDraft,
  validateHomeworkDraft,
  isStudentTargeted,
  evaluateHomeworkForStudent,
  gameDisplayName,
  homeworkLink,
} from '@/lib/homework';
import {
  buildTypingQuestions,
  buildDictationQuestions,
  buildFillBlankQuestions,
  buildListeningQuestions,
  buildSentenceOrderQuestions,
  buildTikitakaQuestions,
  buildVerbTypingQuestions,
  buildWrongSentenceQuestions,
  buildImageWordQuestions,
  buildSceneQuestions,
  buildV6ChoiceQuestions,
  buildWordMatchQuestions,
  judgeWordMatchPairInLocal,
  wordMatchAnswerKey,
  buildWordPuzzle,
  judgePuzzleWord,
  puzzleAnswerKey,
  buildSentenceTransformSets,
  judgeFillBlank,
  judgeListening,
  judgeTikitaka,
  judgeDictation,
  judgeWrongSentence,
  judgeSceneAnswer,
  judgeImageChoice,
  normalizeKo,
  gamePoolSize,
  BANK,
} from './questions';
import { ensureMigratedBank, ensureBankKey } from './migratedBank';
import {
  listLegacyExams,
  listLegacyExamQuestions,
  getLegacyTrialSetForExam,
  mergeExamRows,
  mergeExamQuestionRows,
  loadInitialConsonantBank,
} from './legacyContent';
import {
  buildExamResultPayload,
  gradeExamAttempt,
  resolveTimeLimit,
  buildTimeLimitFields,
  toSafeAttempt,
  toSafeExam,
  round2,
} from '@/lib/examGrading';
import {
  buildSessionQuestions as buildInitialConsonantSession,
  filterPool as filterInitialConsonantPool,
  judgeWithBank as judgeInitialConsonant,
  buildAskReply as buildInitialConsonantAskReply,
  CSV_JUDGE_VERSION as INITIAL_CONSONANT_JUDGE_VERSION,
  INITIAL_CONSONANT_LEVELS,
} from './initialConsonant';
import { buildPreAssessment, isPreAnswersComplete } from '@/lib/levelTestPreAssessment';
import {
  isSentenceChainPilotEnabled,
  getScenariosByDifficulty,
  toPublicScenarioDTO,
} from '@/features/sentenceChainAI/sentenceChainPilotData';

const nowIso = () => new Date().toISOString();

function currentUser() {
  return auth.currentUser;
}

function requireUser() {
  const user = currentUser();
  if (!user) {
    const err = new Error('로그인이 필요합니다.');
    err.status = 401;
    throw err;
  }
  return user;
}

async function profileOf(userId) {
  try {
    const rows = await fetchEntityRows('UserProfile');
    return rows.find((r) => r.user_id === userId || r.owner_user_id === userId || r.id === userId) || null;
  } catch (e) {
    return null;
  }
}

async function displayNameOf(userId) {
  if (!userId) return '학습자';
  const profile = await profileOf(userId);
  if (profile?.display_name || profile?.nickname) return profile.display_name || profile.nickname;
  try {
    const users = await fetchEntityRows('User');
    const hit = users.find((u) => u.id === userId);
    if (hit?.full_name) return hit.full_name;
  } catch (e) {
    /* noop */
  }
  return '학습자';
}

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const isAdmin = () => {
  const user = currentUser();
  return !!user && ['henry88587113@gmail.com', 'admin@malmunclick.com'].includes(String(user.email || '').toLowerCase());
};

/* ─────────────────────────── 게임 출제/채점 ─────────────────────────── */

const GAME_BUILDERS = {
  typing: (level, count) => buildTypingQuestions(level, count),
  fill_blank: (level, count) => buildFillBlankQuestions(level, count),
  sentence_order: (level, count) => buildSentenceOrderQuestions(level, count),
  tikitaka: (level, count) => buildTikitakaQuestions(level, count),
  listening: (level, count) => buildListeningQuestions(level, count),
  listening_dictation: (level, count) => buildDictationQuestions(level, count),
  verb_typing: (level, count) => buildVerbTypingQuestions(level, count),
  wrong_sentence: (level, count) => buildWrongSentenceQuestions(level, count),
  image_word_typing: (level, count) =>
    level === 'intermediate' || level === 'advanced'
      ? buildV6ChoiceQuestions(level, count)
      : level === 'intermediate_advanced'
        ? buildSceneQuestions('intermediate', count)
        : buildImageWordQuestions(level, count),
  sentence_transform: (level, count) => buildSentenceTransformSets(level).slice(0, count),
};

async function getPracticeTypingQuestions(payload = {}) {
  const gameType = String(payload.gameType || payload.game_type || 'typing').toLowerCase();
  const difficulty = String(payload.difficulty || 'beginner').toLowerCase();
  const count = num(payload.count) || 10;
  const level = ['beginner', 'intermediate', 'advanced', 'intermediate_advanced'].includes(difficulty)
    ? difficulty
    : 'beginner';
  const builder = GAME_BUILDERS[gameType] || GAME_BUILDERS.typing;
  // 구버전 이식 문제 풀이 있으면 먼저 받아 등록한다(없으면 기존 banks.json 시드로 동작).
  await ensureMigratedBank(gameType, level);
  let questions = [];
  try {
    questions = builder(level, count);
  } catch (e) {
    return { ok: false, error: 'question_build_failed' };
  }
  // 안내 문구용 — 뽑힌 문항 수(questions.length)가 아니라 실제 문제 풀 전체 크기를 돌려준다.
  const availableCount = gamePoolSize(gameType, level);
  if (gameType === 'sentence_transform') {
    return { ok: true, sets: questions, availableCount };
  }
  if (!questions.length) return { ok: true, questions: [], availableCount, error: 'no_active_questions' };
  if (gameType === 'image_word_typing') {
    return { ok: true, questions, availableCount };
  }
  if (questions.length < count) {
    return { ok: true, questions: [], availableCount, error: 'not_enough_active_questions' };
  }
  return { ok: true, questions, availableCount };
}

async function getVerbTypingSampleQuestions(payload = {}) {
  const level = String(payload.difficulty || payload.level || 'beginner').toLowerCase();
  await ensureMigratedBank('verb_typing', level);
  const questions = buildVerbTypingQuestions(level, 10).map((q) => ({
    question_code: q.question_code,
    verb_prompt: q.verb_prompt,
    correct_answer: q.correct_answer,
    accepted_answers: q.accepted_answers,
    level,
  }));
  return { ok: true, questions, availableCount: gamePoolSize('verb_typing', level) };
}

async function getSentenceTransformSetsFn(payload = {}) {
  const level = String(payload.difficulty || 'beginner');
  await ensureMigratedBank('sentence_transform', level);
  const sets = buildSentenceTransformSets(level);
  return { ok: true, sets, availableCount: gamePoolSize('sentence_transform', level) };
}

async function getV6ChoiceQuestions(payload = {}) {
  const level = String(payload.difficulty || 'intermediate');
  const lv = level === 'advanced' ? 'advanced' : 'intermediate';
  await ensureBankKey('v6_choice');
  const questions = buildV6ChoiceQuestions(lv, 10);
  return { ok: true, questions, availableCount: gamePoolSize('image_word_typing', lv) };
}

/* ─────────────────────────── 교재 ─────────────────────────── */

async function getTextbookCatalog(payload = {}) {
  const books = await fetchEntityRows('Textbook');
  let items = books.filter((b) => b.status === 'published' || b.is_published === true || !b.status);
  const subject = String(payload.subject || '').trim();
  const level = String(payload.level || '').trim();
  const bookType = String(payload.book_type || '').trim();
  const search = String(payload.search || '').trim().toLowerCase();
  if (subject) items = items.filter((b) => b.subject === subject);
  if (level) items = items.filter((b) => b.level === level);
  if (bookType) items = items.filter((b) => b.book_type === bookType);
  if (search) items = items.filter((b) => `${b.title} ${b.subtitle || ''}`.toLowerCase().includes(search));
  const sorted = items.sort((a, b) => String(b.published_at || b.created_date || '').localeCompare(String(a.published_at || a.created_date || '')));
  return {
    ok: true,
    items: sorted.map((b) => ({
      id: b.id,
      slug: b.slug,
      title: b.title,
      subtitle: b.subtitle || '',
      subject: b.subject || '',
      level: b.level || 'beginner',
      level_label: b.level_label || '',
      book_type: b.book_type || 'webzine',
      cover_image_url: b.cover_image_url || '',
      access_type: b.access_type || 'free',
      listen_repeat_available: !!b.listen_repeat_book_id,
      view_count: num(b.view_count),
      published_at: b.published_at || b.created_date || '',
      created_date: b.created_date || '',
    })),
  };
}

async function getTextbookReaderAccess(payload = {}) {
  const slug = String(payload.slug || '');
  const books = await fetchEntityRows('Textbook');
  const book = books.find((b) => b.slug === slug || b.id === slug);
  if (!book) return { ok: false, reason: 'NOT_FOUND' };
  if (book.status && book.status !== 'published') return { ok: true, allowed: false, reason: 'NOT_PUBLISHED' };
  try {
    const textbooks = createEntityApi('Textbook');
    await textbooks.update(book.id, { view_count: num(book.view_count) + 1 });
  } catch (e) {
    /* 조회수 증가 실패는 치명적이지 않다 */
  }
  return {
    ok: true,
    allowed: true,
    reader_url: book.reader_url || book.viewer_url || '',
    textbook: {
      id: book.id,
      slug: book.slug,
      title: book.title,
      level: book.level,
      level_label: book.level_label,
      viewer_type: book.viewer_type || 'heyzine',
      listen_repeat_book_id: book.listen_repeat_book_id || '',
      view_count: num(book.view_count) + 1,
    },
  };
}

async function getTextbookEngagement(payload = {}) {
  const slug = String(payload.slug || '');
  const books = await fetchEntityRows('Textbook');
  const book = books.find((b) => b.slug === slug || b.id === slug);
  if (!book) return { ok: false, error: 'not_found' };
  const likes = (await fetchEntityRows('TextbookLike')).filter((l) => l.textbook_id === book.id);
  const comments = (await fetchEntityRows('TextbookComment')).filter((c) => c.textbook_id === book.id && !c.deleted);
  const myLike = likes.find((l) => l.owner_user_id === currentUser()?.uid);
  return {
    ok: true,
    textbook_id: book.id,
    like_count: likes.length,
    comment_count: comments.length,
    liked_by_me: !!myLike,
    related: books
      .filter((b) => b.id !== book.id && b.subject === book.subject)
      .slice(0, 4)
      .map((b) => ({ id: b.id, slug: b.slug, title: b.title, cover_image_url: b.cover_image_url || '', level: b.level })),
  };
}

async function toggleTextbookLike(payload = {}) {
  const user = requireUser();
  const textbooks = createEntityApi('TextbookLike');
  const rows = (await fetchEntityRows('TextbookLike')).filter((l) => l.textbook_id === payload.textbook_id);
  const mine = rows.find((l) => l.owner_user_id === user.uid);
  if (mine) {
    await textbooks.delete(mine.id);
    return { ok: true, liked: false, like_count: rows.length - 1 };
  }
  await textbooks.create({ textbook_id: payload.textbook_id, owner_user_id: user.uid, user_email: user.email });
  return { ok: true, liked: true, like_count: rows.length + 1 };
}

async function getTextbookComments(payload = {}) {
  const rows = (await fetchEntityRows('TextbookComment')).filter((c) => c.textbook_id === payload.textbook_id && !c.deleted);
  const comments = await Promise.all(
    rows
      .sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)))
      .map(async (c) => ({
        id: c.id,
        content: c.content,
        author_name: c.author_name || (await displayNameOf(c.owner_user_id)),
        created_date: c.created_date,
        is_mine: c.owner_user_id === currentUser()?.uid,
      }))
  );
  return { ok: true, comments, next_cursor: null };
}

async function createTextbookComment(payload = {}) {
  const user = requireUser();
  const content = String(payload.content || '').trim();
  if (!content) return { ok: false, error: 'empty' };
  const comments = createEntityApi('TextbookComment');
  const saved = await comments.create({
    textbook_id: payload.textbook_id,
    content,
    owner_user_id: user.uid,
    author_name: (await displayNameOf(user.uid)) || user.email,
  });
  return { ok: true, comment: { id: saved.id, content, author_name: saved.author_name, created_date: saved.created_date, is_mine: true } };
}

async function updateTextbookComment(payload = {}) {
  const user = requireUser();
  const comments = createEntityApi('TextbookComment');
  const rows = await fetchEntityRows('TextbookComment');
  const hit = rows.find((c) => c.id === payload.comment_id);
  if (!hit || hit.owner_user_id !== user.uid) return { ok: false, error: 'forbidden' };
  await comments.update(hit.id, { content: payload.content });
  return { ok: true };
}

async function deleteTextbookComment(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('TextbookComment');
  const hit = rows.find((c) => c.id === payload.comment_id);
  if (!hit || (hit.owner_user_id !== user.uid && !isAdmin())) return { ok: false, error: 'forbidden' };
  await createEntityApi('TextbookComment').update(hit.id, { deleted: true });
  return { ok: true };
}

/* ── 교재 학습관리 공통 헬퍼 ────────────────────────────────────────
 * Firestore 문서 ID를 owner|textbook / owner|textbook|session_key 로 고정해
 * "학생+교재당 progress 1개"와 heartbeat 멱등성을 보장한다(중복 레코드 방지).
 */

function isPublishedTextbook(book) {
  return !!book && (book.is_published === true || book.status === 'published' || !book.status);
}

async function findTextbook({ slug = '', textbookId = '' } = {}) {
  const books = await fetchEntityRows('Textbook');
  if (textbookId) return books.find((b) => b.id === textbookId) || null;
  if (slug) return books.find((b) => b.slug === slug || b.id === slug) || null;
  return null;
}

function publicTextbookDto(book) {
  if (!book) return null;
  return {
    id: book.id,
    slug: book.slug || '',
    title: book.title || '',
    subtitle: book.subtitle || '',
    subject: book.subject || '',
    level: book.level || 'beginner',
    level_label: book.level_label || '',
    book_type: book.book_type || 'webzine',
    cover_image_url: book.cover_image_url || '',
    access_type: book.access_type || 'public',
    page_count: book.page_count === undefined || book.page_count === null ? null : Number(book.page_count),
    listen_repeat_available: !!book.listen_repeat_book_id,
    listen_repeat_book_id: book.listen_repeat_book_id || '',
    listen_repeat_page_count: Number(book.listen_repeat_page_count || 0) || 0,
    published_at: book.published_at || book.created_date || '',
    view_count: num(book.view_count),
  };
}

/** progress DTO + 읽은 페이지 배열(교재 이력 화면용). 공통 DTO 규칙은 그대로 사용한다. */
function progressDto(p) {
  const base = buildProgressDto(p);
  if (!base) return null;
  return {
    ...base,
    pages_read: Array.isArray(p.pages_read) ? p.pages_read.map(Number).filter((n) => n > 0) : [],
    page_read_count: num(p.page_read_count) || (Array.isArray(p.pages_read) ? p.pages_read.length : 0),
  };
}

async function progressSnap(ownerUserId, textbookId) {
  const id = buildProgressKey(ownerUserId, textbookId);
  const snap = await getDoc(doc(db, 'textbook_learning_progress', id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

async function sessionSnap(ownerUserId, sessionKey) {
  // 세션 문서 ID는 교재와 무관하게 owner+session_key 로 고정한다.
  // (heartbeat/end 는 교재 ID를 신뢰하지 않고 이 키로만 찾는다)
  const id = `s_${ownerUserId}_${sessionKey}`;
  const snap = await getDoc(doc(db, 'textbook_study_sessions', id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/** 교재 접근 판정(로컬): public·free 는 누구나, member 는 로그인, premium 은 프리미엄/관리자 */
async function canOpenTextbook(book, user) {
  if (!isPublishedTextbook(book)) return { allowed: false, reason: 'NOT_FOUND' };
  const access = String(book.access_type || 'public');
  if (access === 'public' || access === 'free' || access === '') return { allowed: true, reason: null };
  if (!user) return { allowed: false, reason: 'LOGIN_REQUIRED' };
  if (isAdmin()) return { allowed: true, reason: null };
  if (access === 'member') return { allowed: true, reason: null };
  if (access === 'premium') {
    try {
      const rows = (await fetchEntityRows('UserAccountStatus')).filter((s) => s.owner_user_id === user.uid);
      const st = rows[0] || null;
      if (st && st.premium_status === 'premium') {
        const exp = st.premium_expires_at ? new Date(st.premium_expires_at).getTime() : 0;
        if (!exp || !Number.isFinite(exp) || exp > Date.now()) return { allowed: true, reason: null };
      }
    } catch (e) {
      /* 상태 조회 실패 시 아래에서 거부 */
    }
    return { allowed: false, reason: 'PREMIUM_REQUIRED' };
  }
  return { allowed: true, reason: null };
}

/**
 * 듣기 교재(연결된 ListenRepeatBook) 학습 요약 — 교재 단위로 합산한다.
 * - 듣기 학습은 별도 Entity(ListenRepeat*)에 이미 기록되므로 새 컬렉션을 만들지 않는다.
 * - 페이지 수 = 활성 STEP 수(1 STEP = 1 PAGE), 완료 페이지 = progress.completed_pages 수.
 */
async function listenSummaryByTextbook(ownerUserId, books) {
  const map = new Map();
  const linked = (books || []).filter((b) => b && b.listen_repeat_book_id);
  if (!linked.length) return map;
  try {
    const bookIds = linked.map((b) => String(b.listen_repeat_book_id));
    const bookToTextbook = new Map(linked.map((b) => [String(b.listen_repeat_book_id), String(b.id)]));
    const [sessions, progresses, steps] = await Promise.all([
      fetchEntityRows('ListenRepeatLearningSession'),
      fetchEntityRows('ListenRepeatProgress'),
      fetchEntityRows('ListenRepeatStep'),
    ]);
    const pagesByBook = new Map();
    for (const st of steps) {
      if (st.active === false || !bookIds.includes(String(st.book_id))) continue;
      const k = String(st.book_id);
      pagesByBook.set(k, (pagesByBook.get(k) || 0) + 1);
    }
    const agg = new Map(); // textbookId -> summary
    const ensure = (textbookId, bookId) => {
      if (!agg.has(textbookId)) {
        agg.set(textbookId, {
          listen_repeat_book_id: bookId,
          session_count: 0,
          listened_seconds: 0,
          sentence_play_count: 0,
          completed_page_count: 0,
          page_count: pagesByBook.get(bookId) || 0,
          last_studied_at: '',
        });
      }
      return agg.get(textbookId);
    };
    for (const s of sessions) {
      if (String(s.owner_user_id || '') !== String(ownerUserId)) continue;
      const bookId = String(s.book_id || '');
      const tid = bookToTextbook.get(bookId);
      if (!tid) continue;
      const row = ensure(tid, bookId);
      row.session_count += 1;
      row.listened_seconds += num(s.listened_seconds);
      row.sentence_play_count += num(s.sentence_play_count);
      const at = s.started_at || s.created_date || '';
      if (at && (!row.last_studied_at || new Date(at) > new Date(row.last_studied_at))) row.last_studied_at = at;
    }
    for (const p of progresses) {
      if (String(p.owner_user_id || '') !== String(ownerUserId)) continue;
      const bookId = String(p.book_id || '');
      const tid = bookToTextbook.get(bookId);
      if (!tid) continue;
      const row = ensure(tid, bookId);
      row.completed_page_count += Array.isArray(p.completed_pages) ? p.completed_pages.length : 0;
      const at = p.last_studied_at || p.updated_date || p.created_date || '';
      if (at && (!row.last_studied_at || new Date(at) > new Date(row.last_studied_at))) row.last_studied_at = at;
    }
    for (const [tid, row] of agg.entries()) {
      if (row.page_count > 0) row.completed_page_count = Math.min(row.completed_page_count, row.page_count);
      map.set(tid, row);
    }
  } catch (e) {
    return map;
  }
  return map;
}

/* ── 교재 학습관리 함수(브라우저 실행) ───────────────────────────── */

async function toggleTextbookBookmark(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: false, error: 'unauthorized', reason: 'login_required' };
  const textbookId = String(payload.textbook_id || '');
  if (!textbookId) return { ok: false, error: 'textbook_id_required' };
  const book = await findTextbook({ textbookId });
  if (!isPublishedTextbook(book)) return { ok: false, error: 'not_found' };
  const rows = (await fetchEntityRows('TextbookBookmark')).filter(
    (b) => b.owner_user_id === user.uid && b.textbook_id === textbookId
  );
  const api = createEntityApi('TextbookBookmark');
  if (rows.length > 0) {
    await api.delete(rows[0].id);
    return { ok: true, bookmarked: false };
  }
  await setDoc(doc(db, 'textbook_bookmarks', buildProgressKey(user.uid, textbookId)), {
    textbook_id: textbookId,
    owner_user_id: user.uid,
    bookmark_key: buildProgressKey(user.uid, textbookId),
    created_at: nowIso(),
  });
  invalidate('TextbookBookmark');
  return { ok: true, bookmarked: true };
}

async function getMyTextbookLearningState(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: true, authenticated: false, states: {} };
  let ids = [];
  let single = null;
  if (payload.slug) {
    single = await findTextbook({ slug: String(payload.slug) });
    if (!isPublishedTextbook(single)) return { ok: false, error: 'not_found' };
    ids = [String(single.id)];
  } else {
    ids = (Array.isArray(payload.textbook_ids) ? payload.textbook_ids : []).map(String).filter(Boolean).slice(0, 50);
    if (!ids.length) return { ok: false, error: 'textbook_ids_required' };
  }
  const bookmarks = (await fetchEntityRows('TextbookBookmark')).filter(
    (b) => b.owner_user_id === user.uid && ids.includes(String(b.textbook_id))
  );
  const progresses = (await fetchEntityRows('TextbookLearningProgress')).filter(
    (p) => p.owner_user_id === user.uid && ids.includes(String(p.textbook_id))
  );
  const bookmarkedIds = new Set(bookmarks.map((b) => String(b.textbook_id)));
  const progressByBook = new Map();
  for (const p of progresses) {
    const k = String(p.textbook_id);
    if (!progressByBook.has(k)) progressByBook.set(k, p);
  }
  if (single) {
    const id = String(single.id);
    return {
      ok: true,
      authenticated: true,
      textbook_id: id,
      state: { bookmarked: bookmarkedIds.has(id), progress: progressDto(progressByBook.get(id) || null) },
    };
  }
  const states = {};
  for (const id of ids) {
    states[id] = { bookmarked: bookmarkedIds.has(id), progress: progressDto(progressByBook.get(id) || null) };
  }
  return { ok: true, authenticated: true, states };
}

async function startTextbookStudySession(payload = {}) {
  const user = requireUser();
  const sessionKey = String(payload.session_key || '').trim();
  if (!isValidSessionKey(sessionKey)) return { ok: false, error: 'session_key_required' };
  const slug = String(payload.slug || '').trim();
  const book = await findTextbook({ slug, textbookId: String(payload.textbook_id || '') });
  if (!book) return { ok: false, error: 'not_found' };
  const gate = await canOpenTextbook(book, user);
  if (!gate.allowed) return { ok: false, error: 'access_denied', reason: gate.reason };

  const textbookId = String(book.id);
  const now = nowIso();
  const sessionId = `s_${user.uid}_${sessionKey}`;
  const existing = await sessionSnap(user.uid, sessionKey);
  if (!existing) {
    await setDoc(doc(db, 'textbook_study_sessions', sessionId), {
      textbook_id: textbookId,
      textbook_slug: book.slug || '',
      owner_user_id: user.uid,
      session_key: sessionKey,
      session_unique_key: buildSessionUniqueKey(user.uid, textbookId, sessionKey),
      started_at: now,
      last_heartbeat_at: now,
      active_seconds: 0,
    });
  }

  const progressId = buildProgressKey(user.uid, textbookId);
  const existingProgress = await progressSnap(user.uid, textbookId);
  let progress = existingProgress;
  if (!existingProgress) {
    const docData = {
      textbook_id: textbookId,
      textbook_slug: book.slug || '',
      owner_user_id: user.uid,
      progress_key: progressId,
      status: 'in_progress',
      first_opened_at: now,
      last_opened_at: now,
      open_count: 1,
      total_active_seconds: 0,
      progress_source: 'unavailable',
      created_date: now,
    };
    await setDoc(doc(db, 'textbook_learning_progress', progressId), docData);
    progress = { id: progressId, ...docData };
  } else if (!existing) {
    // 새 세션일 때만 열람 횟수 +1 (같은 session_key 재요청은 멱등)
    const patch = { last_opened_at: now, open_count: num(existingProgress.open_count) + 1 };
    await setDoc(doc(db, 'textbook_learning_progress', progressId), patch, { merge: true });
    progress = { ...existingProgress, ...patch };
  }
  invalidate('TextbookLearningProgress');
  invalidate('TextbookStudySession');
  return {
    ok: true,
    session: {
      session_key: sessionKey,
      started_at: (existing && existing.started_at) || now,
      active_seconds: num(existing && existing.active_seconds),
    },
    progress: progressDto(progress),
    textbook: {
      id: textbookId,
      slug: book.slug || '',
      title: book.title || '',
      page_count: book.page_count === undefined || book.page_count === null ? null : Number(book.page_count),
    },
  };
}

async function heartbeatTextbookStudySession(payload = {}) {
  const user = requireUser();
  const sessionKey = String(payload.session_key || '').trim();
  if (!sessionKey) return { ok: false, error: 'session_key_required' };
  const resume = payload.resume === true;
  const session = await sessionSnap(user.uid, sessionKey);
  if (!session) return { ok: false, error: 'session_not_found' };
  if (session.ended_at) return { ok: true, ended: true, active_seconds: num(session.active_seconds), added_seconds: 0 };

  const now = nowIso();
  if (resume) {
    await setDoc(doc(db, 'textbook_study_sessions', session.id), { last_heartbeat_at: now }, { merge: true });
    return { ok: true, ended: false, added_seconds: 0, active_seconds: num(session.active_seconds) };
  }
  const delta = computeHeartbeatDeltaSeconds(session.last_heartbeat_at, now);
  const nextActive = num(session.active_seconds) + delta;
  await setDoc(
    doc(db, 'textbook_study_sessions', session.id),
    { last_heartbeat_at: now, active_seconds: nextActive },
    { merge: true }
  );
  if (delta > 0) {
    const progressId = buildProgressKey(user.uid, String(session.textbook_id || ''));
    const progress = await progressSnap(user.uid, String(session.textbook_id || ''));
    if (progress) {
      await setDoc(
        doc(db, 'textbook_learning_progress', progressId),
        {
          total_active_seconds: num(progress.total_active_seconds) + delta,
          last_opened_at: now,
        },
        { merge: true }
      );
      invalidate('TextbookLearningProgress');
    }
  }
  return { ok: true, ended: false, added_seconds: delta, active_seconds: nextActive };
}

async function endTextbookStudySession(payload = {}) {
  const user = requireUser();
  const sessionKey = String(payload.session_key || '').trim();
  if (!sessionKey) return { ok: false, error: 'session_key_required' };
  const session = await sessionSnap(user.uid, sessionKey);
  if (!session) return { ok: true, ended: true, session_not_found: true };
  if (session.ended_at) return { ok: true, ended: true };
  const now = nowIso();
  const delta = computeHeartbeatDeltaSeconds(session.last_heartbeat_at, now);
  const nextActive = num(session.active_seconds) + delta;
  await setDoc(
    doc(db, 'textbook_study_sessions', session.id),
    { last_heartbeat_at: now, active_seconds: nextActive, ended_at: now },
    { merge: true }
  );
  if (delta > 0) {
    const progressId = buildProgressKey(user.uid, String(session.textbook_id || ''));
    const progress = await progressSnap(user.uid, String(session.textbook_id || ''));
    if (progress) {
      await setDoc(
        doc(db, 'textbook_learning_progress', progressId),
        { total_active_seconds: num(progress.total_active_seconds) + delta, last_opened_at: now },
        { merge: true }
      );
      invalidate('TextbookLearningProgress');
    }
  }
  return { ok: true, ended: true, added_seconds: delta };
}

async function markTextbookComplete(payload = {}) {
  const user = requireUser();
  const book = await findTextbook({ slug: String(payload.slug || ''), textbookId: String(payload.textbook_id || '') });
  if (!book) return { ok: false, error: 'not_found' };
  const gate = await canOpenTextbook(book, user);
  if (!gate.allowed) return { ok: false, error: 'access_denied', reason: gate.reason };
  const textbookId = String(book.id);
  const progressId = buildProgressKey(user.uid, textbookId);
  const now = nowIso();
  const existing = await progressSnap(user.uid, textbookId);
  if (existing && existing.status === 'completed') {
    return { ok: true, progress: progressDto(existing), already_completed: true };
  }
  if (!existing) {
    const docData = {
      textbook_id: textbookId,
      textbook_slug: book.slug || '',
      owner_user_id: user.uid,
      progress_key: progressId,
      status: 'completed',
      first_opened_at: now,
      last_opened_at: now,
      open_count: 1,
      total_active_seconds: 0,
      completed_at: now,
      progress_percent: 100,
      progress_source: 'manual_completion',
      created_date: now,
    };
    await setDoc(doc(db, 'textbook_learning_progress', progressId), docData);
    invalidate('TextbookLearningProgress');
    return { ok: true, progress: progressDto({ id: progressId, ...docData }) };
  }
  await setDoc(
    doc(db, 'textbook_learning_progress', progressId),
    {
      status: 'completed',
      completed_at: now,
      last_opened_at: now,
      progress_percent: 100,
      progress_source: 'manual_completion',
    },
    { merge: true }
  );
  invalidate('TextbookLearningProgress');
  return {
    ok: true,
    progress: progressDto({
      ...existing,
      status: 'completed',
      completed_at: now,
      last_opened_at: now,
      progress_percent: 100,
      progress_source: 'manual_completion',
    }),
  };
}

/**
 * 읽은 페이지 자동 기록 — 같은 출처(same-origin) 교재 뷰어에서 확인된 페이지만 저장한다.
 * - pages_read: 실제 화면에 보인 페이지 번호 집합(중복 없음)
 * - progress_percent = 읽은 페이지 수 / 전체 페이지 수 (page_count 없으면 null 유지 → 가짜 진행률 금지)
 */
async function recordTextbookPage(payload = {}) {
  const user = requireUser();
  const book = await findTextbook({ slug: String(payload.slug || ''), textbookId: String(payload.textbook_id || '') });
  if (!book) return { ok: false, error: 'not_found' };
  const textbookId = String(book.id);
  const progressId = buildProgressKey(user.uid, textbookId);
  const now = nowIso();
  const existing = await progressSnap(user.uid, textbookId);
  const incoming = Array.isArray(payload.pages_read)
    ? payload.pages_read
    : (Array.isArray(payload.pagesRead) ? payload.pagesRead : []);
  const page = num(payload.page);
  // page_count 는 한 번 확인되면 유지한다(늦게 도착한 요청이 null 로 덮어쓰지 않도록).
  const pageCount =
    num(payload.page_count) || num(payload.pageCount) || num(book.page_count) || num(existing && existing.page_count) || 0;
  const set = new Set((existing && Array.isArray(existing.pages_read) ? existing.pages_read : []).map(Number));
  incoming.forEach((p) => {
    const n = num(p);
    if (n > 0) set.add(n);
  });
  if (page > 0) set.add(page);
  const pages = [...set].sort((a, b) => a - b);
  const progressPercent = pageCount > 0
    ? Math.min(100, Math.round((pages.length / pageCount) * 100))
    : (existing && existing.progress_percent !== undefined ? existing.progress_percent : null);
  const patch = {
    pages_read: pages,
    page_read_count: pages.length,
    last_page: Math.max(num(existing && existing.last_page), page, pages.length ? pages[pages.length - 1] : 0) || null,
    page_count: pageCount > 0 ? pageCount : (existing && existing.page_count) || null,
    progress_percent: progressPercent,
    progress_source: pageCount > 0 ? 'internal' : (existing && existing.progress_source) || 'unavailable',
    last_opened_at: now,
  };
  if (!existing) {
    await setDoc(doc(db, 'textbook_learning_progress', progressId), {
      textbook_id: textbookId,
      textbook_slug: book.slug || '',
      owner_user_id: user.uid,
      progress_key: progressId,
      status: 'in_progress',
      first_opened_at: now,
      open_count: 1,
      total_active_seconds: 0,
      created_date: now,
      ...patch,
    });
  } else {
    await setDoc(doc(db, 'textbook_learning_progress', progressId), patch, { merge: true });
  }
  invalidate('TextbookLearningProgress');
  const merged = { ...(existing || { status: 'in_progress', open_count: 1 }), ...patch };
  return { ok: true, progress: progressDto(merged), page_count: pageCount, pages_read: pages.length };
}

async function getMyTextbooks() {
  const user = currentUser();
  if (!user) return { ok: false, error: 'unauthorized' };
  const [bookmarks, likes, progresses, books] = await Promise.all([
    fetchEntityRows('TextbookBookmark'),
    fetchEntityRows('TextbookLike'),
    fetchEntityRows('TextbookLearningProgress'),
    fetchEntityRows('Textbook'),
  ]);
  const myBookmarks = bookmarks.filter((b) => b.owner_user_id === user.uid);
  const myLikes = likes.filter((l) => l.owner_user_id === user.uid);
  const myProgress = progresses.filter((p) => p.owner_user_id === user.uid);
  const idSet = new Set([
    ...myBookmarks.map((b) => String(b.textbook_id)),
    ...myLikes.map((l) => String(l.textbook_id)),
    ...myProgress.map((p) => String(p.textbook_id)),
  ]);
  const textbookMap = new Map(books.filter((b) => idSet.has(String(b.id)) && isPublishedTextbook(b)).map((b) => [String(b.id), b]));
  const progressByBook = new Map();
  for (const p of myProgress) {
    const k = String(p.textbook_id);
    if (!progressByBook.has(k)) progressByBook.set(k, p);
  }
  const listenMap = await listenSummaryByTextbook(user.uid, [...textbookMap.values()]);
  const buildItem = (textbookId) => {
    const tb = textbookMap.get(String(textbookId));
    if (!tb) return null;
    return {
      textbook: publicTextbookDto(tb),
      progress: progressDto(progressByBook.get(String(textbookId)) || null),
      listen: listenMap.get(String(textbookId)) || null,
    };
  };
  const sortedProgress = [...myProgress].sort(
    (a, b) => new Date(b.last_opened_at || 0).getTime() - new Date(a.last_opened_at || 0).getTime()
  );
  const recent = sortedProgress.map((p) => buildItem(p.textbook_id)).filter(Boolean);
  const bookmarked = [...myBookmarks]
    .sort((a, b) => new Date(b.created_at || b.created_date || 0).getTime() - new Date(a.created_at || a.created_date || 0).getTime())
    .map((b) => buildItem(b.textbook_id))
    .filter(Boolean);
  const liked = [...myLikes]
    .sort((a, b) => new Date(b.created_date || 0).getTime() - new Date(a.created_date || 0).getTime())
    .map((l) => buildItem(l.textbook_id))
    .filter(Boolean);
  const completed = sortedProgress
    .filter((p) => p.status === 'completed')
    .sort((a, b) => new Date(b.completed_at || 0).getTime() - new Date(a.completed_at || 0).getTime())
    .map((p) => buildItem(p.textbook_id))
    .filter(Boolean);
  return { ok: true, recent, bookmarked, liked, completed };
}

/** 관리자용 교재 학습 이력 — 학생 요약(페이지네이션) / 학생별 상세 */
async function getAdminTextbookLearningStats(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const [progresses, books, users, profiles] = await Promise.all([
    fetchEntityRows('TextbookLearningProgress'),
    fetchEntityRows('Textbook'),
    fetchEntityRows('User'),
    fetchEntityRows('UserProfile'),
  ]);
  const textbookMap = new Map(books.filter((b) => isPublishedTextbook(b)).map((b) => [String(b.id), b]));
  const nameByUser = new Map();
  for (const p of profiles) {
    const uid = String(p.owner_user_id || p.user_id || '');
    const name = p.nickname || p.display_name || '';
    if (uid && name && !name.includes('@')) nameByUser.set(uid, name);
  }
  for (const u of users) {
    const uid = String(u.id || '');
    if (!uid) continue;
    if (!nameByUser.has(uid)) nameByUser.set(uid, u.full_name || (u.email ? maskEmail(u.email) : '알 수 없음'));
  }
  const displayName = (uid) => nameByUser.get(String(uid)) || String(uid).slice(0, 8);

  const studentId = String(payload.student_id || '').trim();
  if (studentId) {
    const rows = progresses.filter((p) => String(p.owner_user_id) === studentId);
    const listBooks = rows.map((p) => textbookMap.get(String(p.textbook_id))).filter(Boolean);
    const listenMap = await listenSummaryByTextbook(studentId, listBooks);
    const items = rows
      .filter((p) => textbookMap.get(String(p.textbook_id)))
      .map((p) => ({
        textbook: publicTextbookDto(textbookMap.get(String(p.textbook_id))),
        progress: progressDto(p),
        listen: listenMap.get(String(p.textbook_id)) || null,
      }));
    const completedCount = items.filter((i) => i.progress && i.progress.status === 'completed').length;
    return {
      ok: true,
      mode: 'student_detail',
      student: { id: studentId, display_name: displayName(studentId), nickname: nameByUser.get(studentId) || '' },
      items,
      summary: {
        started_count: items.length,
        completed_count: completedCount,
        completion_rate: computeCompletionRate(completedCount, items.length),
      },
    };
  }

  const page = Math.max(1, Number(payload.page || 1));
  const pageSize = Math.min(50, Math.max(1, Number(payload.page_size || 20)));
  const byUser = new Map();
  for (const p of progresses) {
    const uid = String(p.owner_user_id || '');
    if (!uid) continue;
    if (!byUser.has(uid)) {
      byUser.set(uid, { started_count: 0, completed_count: 0, total_open_count: 0, total_active_seconds: 0, last_study_at: '', pages_read: 0, books: [] });
    }
    const row = byUser.get(uid);
    row.started_count += 1;
    if (p.status === 'completed') row.completed_count += 1;
    row.total_open_count += num(p.open_count);
    row.total_active_seconds += num(p.total_active_seconds);
    row.pages_read += Array.isArray(p.pages_read) ? p.pages_read.length : 0;
    if (p.textbook_id && textbookMap.get(String(p.textbook_id))) {
      row.books.push({ textbook_id: p.textbook_id, slug: p.textbook_slug || textbookMap.get(String(p.textbook_id)).slug || '', title: textbookMap.get(String(p.textbook_id)).title || '' });
    }
    const at = p.last_opened_at || p.updated_date || p.created_date || '';
    if (at && (!row.last_study_at || new Date(at) > new Date(row.last_study_at))) row.last_study_at = at;
  }
  const allRows = [...byUser.entries()].map(([uid, row]) => ({
    owner_user_id: uid,
    started_count: row.started_count,
    completed_count: row.completed_count,
    completion_rate: computeCompletionRate(row.completed_count, row.started_count),
    total_open_count: row.total_open_count,
    total_active_seconds: row.total_active_seconds,
    total_pages_read: row.pages_read,
    last_study_at: row.last_study_at || null,
    display_name: displayName(uid),
  }));
  allRows.sort((a, b) => new Date(b.last_study_at || 0).getTime() - new Date(a.last_study_at || 0).getTime());
  const total = allRows.length;
  const start = (page - 1) * pageSize;
  return {
    ok: true,
    mode: 'summary',
    page,
    page_size: pageSize,
    total,
    rows: allRows.slice(start, start + pageSize),
  };
}

/* ─────────────────────────── 학습 기록 / 랭킹 ─────────────────────────── */

async function saveGameResult(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: false, error: 'auth_required' };
  const sessions = createEntityApi('GameSession');
  const answers = createEntityApi('GameAnswer');
  const learning = createEntityApi('LearningSession');
  const gameTypes = Array.isArray(payload.game_types) ? payload.game_types : [payload.gameType || payload.game_type || 'typing'];
  const clientSessionId = String(payload.clientSessionId || payload.client_session_id || '');

  // 같은 브라우저 세션의 중복 저장(새로고침·재전송)은 기존 기록을 그대로 돌려준다.
  if (clientSessionId) {
    const dup = (await fetchEntityRows('GameSession')).find(
      (s) => s.owner_user_id === user.uid && String(s.client_session_id || '') === clientSessionId
    );
    if (dup) return { ok: true, session_id: dup.id, duplicate: true, ranking_eligible: !!dup.ranking_eligible };
  }

  // 점수%·정답률·활성 시간 계산은 공통 모듈(gameResultPayload)이 단일 소스다.
  // (이전 구현은 score_percent/accuracy_percent 를 저장하지 않아 성장 분석이 0점으로 보였다.)
  const built = buildGameSessionPayload({ ...payload, gameType: gameTypes[0] });
  const session = await sessions.create({
    ...built,
    game_types: gameTypes,
    game_type: gameTypes[0],
    owner_user_id: user.uid,
    owner_email: user.email,
    created_by_id: user.uid,
    raw_score: num(payload.score || payload.raw_score),
    max_score: num(payload.maxScore || payload.max_score) || built.max_score || 100,
    score_percent: num(built.score_percent),
    accuracy_percent: num(built.accuracy_percent),
    total_questions: num(payload.totalQuestions || payload.total_questions),
    correct_count: num(payload.correctCount || payload.correct_count),
    wrong_count: num(payload.wrongCount || payload.wrong_count),
    answered_count: num(built.answered_count),
    started_at: payload.startedAt || payload.started_at || built.started_at || nowIso(),
    ended_at: payload.endedAt || payload.ended_at || nowIso(),
    active_duration_seconds: num(built.active_duration_seconds),
    elapsed_duration_seconds: num(built.elapsed_duration_seconds),
    completion_status: 'completed',
    session_mode: 'single',
    client_session_id: clientSessionId,
  });
  const records = Array.isArray(payload.answerRecords) ? payload.answerRecords : [];
  const totalQuestionsNum = num(payload.totalQuestions || payload.total_questions);
  const correctCountNum = num(payload.correctCount || payload.correct_count);
  const wrongCountNum = num(payload.wrongCount || payload.wrong_count);
  // ranking_eligible 판정은 원본 서버 함수(saveGameResult)와 같은 공통 규칙을 쓴다.
  const rankingEligible = determineRankingEligible({
    userRole: isAdmin() ? 'admin' : 'user',
    completionStatus: 'completed',
    totalQuestions: totalQuestionsNum,
    correctCount: correctCountNum,
    wrongCount: wrongCountNum,
    answeredCount: isWordMatchGameType(gameTypes[0]) ? totalQuestionsNum : records.length,
  });
  for (let i = 0; i < records.length; i += 1) {
    const r = records[i] || {};
    await answers.create({
      session_id: session.id,
      owner_user_id: user.uid,
      question_index: i + 1,
      question_code: r.questionCode || r.question_code || '',
      prompt: r.prompt || '',
      user_answer: r.userAnswer || r.user_answer || '',
      correct_answer: r.correctAnswer || r.correct_answer || '',
      is_correct: !!r.isCorrect,
      points: num(r.points),
      time_spent_seconds: num(r.timeSpentSeconds),
      error_type: r.errorType || '',
    });
  }
  // LearningSession 은 원본 서버 함수와 같은 공통 페이로드(buildLearningSessionPayload)로 만든다.
  // (예전에는 필드를 손으로 몇 개만 넣어 completion_status·wrong_count·ranking_points·
  //  elapsed_duration_seconds 등이 빠졌고, 마이페이지 이력이 '미완료 · 점수 0 · 오답 0 · 0초'로 보였다.)
  const learningPayload = buildLearningSessionPayload({ ...payload, gameType: gameTypes[0] }, rankingEligible);
  await learning.create({
    ...learningPayload,
    owner_user_id: user.uid,
    owner_email: user.email,
    created_by_id: user.uid,
    game_type: gameTypes[0],
    game_types: gameTypes,
    difficulty: payload.difficulty || 'beginner',
    score: num(payload.score || payload.raw_score),
    played_at: learningPayload.ended_at,
    session_id: session.id,
  });
  return { ok: true, session_id: session.id, learning_session_id: (await fetchEntityRows('LearningSession')).find((l) => l.session_id === session.id)?.id || null, ranking_eligible: rankingEligible };
}

function aggregateRanking(sessions) {
  const byUser = new Map();
  for (const s of sessions) {
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    const acc = byUser.get(uid) || { user_id: uid, points: 0, games: 0, best: 0, lastAt: '', accSum: 0 };
    const score = num(s.raw_score || s.score);
    acc.points += score;
    acc.games += 1;
    acc.accSum += num(s.accuracy_percent);
    acc.best = Math.max(acc.best, score);
    const at = s.ended_at || s.created_date || '';
    if (String(at) > String(acc.lastAt)) acc.lastAt = at;
    byUser.set(uid, acc);
  }
  return [...byUser.values()]
    .map((r) => ({ ...r, accuracy: Math.round(r.accSum / Math.max(1, r.games)) }))
    .sort((a, b) => b.points - a.points);
}

async function getGameRanking() {
  const sessions = await fetchEntityRows('GameSession');
  const rows = aggregateRanking(sessions).slice(0, 50);
  const ranking = await Promise.all(
    rows.map(async (r, i) => ({
      rank: i + 1,
      user_id: r.user_id,
      nickname: await displayNameOf(r.user_id),
      score: r.points,
      points: r.points,
      games: r.games,
      best_score: r.best,
    }))
  );
  return { ok: true, ranking, updated_at: nowIso() };
}

async function getPublicRanking(payload = {}) {
  const user = currentUser();
  const tab = payload.tab || 'overall';
  // 🔑 방탈랭킹 — 방탈출 전용 기록(escape_play_logs)만 집계한다. GameSession 누적 랭킹과 완전히 분리.
  if (tab === 'escape') return getEscapeRanking(user, { course: payload.course });
  const allSessions = await fetchEntityRows('GameSession');
  const country = String(payload.country || '');

  // 완료된 판만 + 같은 판 중복 제거 (이어하기·재전송으로 점수가 두 번 쌓이지 않게)
  const sessions = completedRankingSessions(allSessions);

  // 탭별 모집단 — 종합은 누적 전체, 단판은 한 판(단판) 기록만, 릴레이는 릴레이 기록만.
  const scoped = sessionsForRankingTab(sessions, tab);
  const rows = aggregateRankingForTab(scoped, tab).slice(0, 100);

  // 프로필은 한 번만 읽어 map 으로 쓴다(사용자 수만큼 반복 조회하던 것을 1회로).
  const profileRows = await fetchEntityRows('UserProfile');
  const nameRows = await fetchEntityRows('User').catch(() => []);
  const profileById = new Map();
  for (const p of profileRows || []) {
    const key = p?.user_id || p?.owner_user_id || p?.id;
    if (key && !profileById.has(key)) profileById.set(key, p);
  }
  const nameById = new Map();
  for (const u of nameRows || []) {
    if (u?.id) nameById.set(u.id, u.full_name || u.email || '');
  }

  const entries = rows.map((r) => {
    const profile = profileById.get(r.user_id) || null;
    const nickname = profile?.display_name || profile?.nickname || nameById.get(r.user_id) || '학습자';
    const countryCode = profile?.country_code || '';
    const level = profile?.level || '';
    const lastAt = r.lastAt || '';
    // UI(RankingsPage)가 읽는 camelCase 필드와, 다른 화면이 읽는 snake_case 필드를 함께 내려준다.
    // (예전에는 snake_case 만 내려서 표의 '플레이 0회'·'갱신일 -'·'국가 -'가 비어 보였다)
    return {
      rank: 0,
      user_id: r.user_id,
      userId: r.user_id,
      nickname,
      profile_image_url: profile?.profile_image_url || '',
      profileImageUrl: profile?.profile_image_url || '',
      country_code: countryCode,
      countryCode,
      country: countryCode,
      level,
      score: r.points,
      points: r.points,
      games: r.games,
      gameCount: r.games,
      play_count: r.games,
      playCount: r.games,
      accuracyPercent: r.accuracy || 0,
      best_score: r.best,
      achieved_at: lastAt,
      achievedAt: lastAt,
      updated_at: lastAt,
      isCurrentUser: !!user && r.user_id === user.uid,
    };
  });

  entries.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.accuracyPercent !== a.accuracyPercent) return b.accuracyPercent - a.accuracyPercent;
    return String(a.achievedAt || '').localeCompare(String(b.achievedAt || ''));
  });
  entries.forEach((e, i) => { e.rank = i + 1; });

  let list = entries;
  if (tab === 'country') {
    list = country ? entries.filter((e) => e.country_code === country) : entries;
  }
  // 국가 필터 뒤 순위는 그 국가 안에서 다시 매긴다.
  if (tab === 'country' && country) list = list.map((e, i) => ({ ...e, rank: i + 1 }));

  const countryCount = new Map();
  entries.forEach((e) => {
    if (!e.country_code) return;
    countryCount.set(e.country_code, (countryCount.get(e.country_code) || 0) + 1);
  });

  const mine = user ? list.find((e) => e.user_id === user.uid) : null;
  const myProfile = user ? (profileById.get(user.uid) || null) : null;
  const totalPlayers = list.length;
  const myRank = mine
    ? {
        rank: mine.rank,
        score: mine.score,
        accuracyPercent: mine.accuracyPercent,
        totalPlayers,
        topPercent: totalPlayers ? Math.max(1, Math.round((mine.rank / totalPlayers) * 100)) : null,
        nextScoreDiff: mine.rank > 1 ? list[mine.rank - 2].score - mine.score + 1 : null,
        playCount: mine.play_count,
        gameCount: mine.gameCount,
        achievedAt: mine.achieved_at,
      }
    : null;

  return {
    ok: true,
    tab,
    country,
    rankingList: list,
    countries: [...countryCount.entries()].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count),
    myRank,
    myVisibility: myProfile?.ranking_visibility === 'private' ? 'private' : 'public',
    totalPlayers,
    total_players: totalPlayers,
    emptyReason: list.length === 0 ? 'no_records' : null,
    awaitingCountry: tab === 'country' && !country,
  };
}

/** 랭킹에 넣을 판 — 완료된 기록만, 같은 학습 세션은 1건만 */
function completedRankingSessions(sessions) {
  const seen = new Set();
  const out = [];
  for (const s of sessions || []) {
    if (!s) continue;
    if (s.completion_status && s.completion_status !== 'completed') continue;
    // 🔑 방탈출 기록은 방탈랭킹 탭에서만 집계한다 — 일반 랭킹(종합/단판/릴레이/한국어/국가별)에 섞지 않는다.
    if (isEscapeGameSession(s)) continue;
    const key = s.client_learning_session_id || s.id;
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(s);
  }
  return out;
}

/** 탭별 모집단 — 종합·한국어·국가별은 누적 전체, 단판·릴레이는 세션 모드로 나눈다 */
function sessionsForRankingTab(sessions, tab) {
  if (tab === 'single') return sessions.filter((s) => s.session_mode !== 'relay');
  if (tab === 'relay') return sessions.filter((s) => s.session_mode === 'relay');
  return sessions;
}

/**
 * 탭별 집계
 *  · 종합·한국어·국가별·릴레이: 플레이한 모든 판 점수 합(누적)
 *  · 단판: 개인 최고점(한 판 최고 점수) — 누적 '종합'과 다른 기준·다른 목록이 된다
 */
function aggregateRankingForTab(sessions, tab) {
  if (tab !== 'single') return aggregateRanking(sessions);
  const byUser = new Map();
  for (const s of sessions) {
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    const score = num(s.raw_score || s.score);
    const acc = num(s.accuracy_percent);
    const at = s.ended_at || s.created_date || '';
    const prev = byUser.get(uid);
    if (!prev) {
      byUser.set(uid, { user_id: uid, points: score, best: score, games: 1, accSum: acc, lastAt: at });
      continue;
    }
    prev.games += 1;
    prev.accSum += acc;
    prev.best = Math.max(prev.best, score);
    if (String(at) > String(prev.lastAt)) prev.lastAt = at;
  }
  return [...byUser.values()]
    .map((r) => ({ ...r, points: r.best, accuracy: Math.round(r.accSum / Math.max(1, r.games)) }))
    .sort((a, b) => b.points - a.points);
}

/* ─────────────── 🔑 방탈랭킹 (방탈출 전용 랭킹 · GameSession 과 분리) ─────────────── */
// 집계 규칙(최단 탈출 시간·점수·탈출 횟수, 방탈출 세션 제외)은 @/lib/escapeRanking 순수 모듈에 있다.

async function getEscapeRanking(user, { course = 'all' } = {}) {
  const requested = String(course || 'all');
  const courseFilter = ESCAPE_RANKING_COURSES.includes(requested) ? requested : 'all';
  // 방탈출 전용 기록(escape_play_logs)만 읽는다 — GameSession 은 건드리지 않는다.
  const logs = await fetchEntityRows('EscapePlayLog').catch(() => []);
  const rows = escapeRankingEntries(logs, { course: courseFilter, ownerOf: effectiveOwnerId }).slice(0, 100);

  const profileRows = await fetchEntityRows('UserProfile').catch(() => []);
  const nameRows = await fetchEntityRows('User').catch(() => []);
  const profileById = new Map();
  for (const p of profileRows || []) {
    const key = p?.user_id || p?.owner_user_id || p?.id;
    if (key && !profileById.has(key)) profileById.set(key, p);
  }
  const nameById = new Map();
  for (const u of nameRows || []) {
    if (u?.id) nameById.set(u.id, u.full_name || u.email || '');
  }

  const entries = rows.map((r, i) => {
    const profile = profileById.get(r.user_id) || null;
    // 프로필이 없는 외부(배틀링고 방 등) 기록은 로그의 player_name 으로 표시한다.
    const nickname =
      profile?.display_name || profile?.nickname || nameById.get(r.user_id) || r.playerName || '학습자';
    const countryCode = profile?.country_code || '';
    return {
      rank: i + 1,
      user_id: r.user_id,
      userId: r.user_id,
      nickname,
      profile_image_url: profile?.profile_image_url || '',
      profileImageUrl: profile?.profile_image_url || '',
      country_code: countryCode,
      countryCode,
      level: profile?.level || '',
      fastestMs: r.fastestMs || 0,
      fastest_ms: r.fastestMs || 0,
      fastestCourse: r.fastestCourse || '',
      fastest_course: r.fastestCourse || '',
      bestScore: r.bestScore || 0,
      best_score: r.bestScore || 0,
      score: r.bestScore || 0,
      escapeCount: r.escapeCount || 0,
      escape_count: r.escapeCount || 0,
      playCount: r.escapeCount || 0,
      play_count: r.escapeCount || 0,
      achieved_at: r.lastAt || '',
      achievedAt: r.lastAt || '',
      updated_at: r.lastAt || '',
      isCurrentUser: !!user && r.user_id === user.uid,
    };
  });

  const list = entries;
  const mine = user ? list.find((e) => e.user_id === user.uid) : null;
  const myProfile = user ? (profileById.get(user.uid) || null) : null;
  const totalPlayers = list.length;
  const nextEntry = mine && mine.rank > 1 ? list[mine.rank - 2] : null;
  const myRank = mine
    ? {
        rank: mine.rank,
        fastestMs: mine.fastestMs,
        fastestCourse: mine.fastestCourse,
        bestScore: mine.bestScore,
        escapeCount: mine.escapeCount,
        score: mine.bestScore,
        totalPlayers,
        topPercent: totalPlayers ? Math.max(1, Math.round((mine.rank / totalPlayers) * 100)) : null,
        nextDiffMs: nextEntry && nextEntry.fastestMs && mine.fastestMs
          ? Math.max(0, mine.fastestMs - nextEntry.fastestMs)
          : null,
        playCount: mine.escapeCount,
        achievedAt: mine.achievedAt,
      }
    : null;

  // 코스별 완주 기록 수 — 필터 칩 옆에 보여 줄 참고값
  const courseCounts = escapeCourseCounts(logs);

  return {
    ok: true,
    tab: 'escape',
    course: courseFilter,
    rankingList: list,
    countries: [],
    courseCounts,
    myRank,
    myVisibility: myProfile?.ranking_visibility === 'private' ? 'private' : 'public',
    totalPlayers,
    total_players: totalPlayers,
    emptyReason: list.length === 0 ? 'no_records' : null,
    awaitingCountry: false,
  };
}

async function getLearningJourney() {
  const user = currentUser();
  if (!user) return { ok: true, sessions: [], summary: {} };
  const rows = (await fetchEntityRows('LearningSession')).filter((r) => r.owner_user_id === user.uid);
  const totalScore = rows.reduce((sum, r) => sum + num(r.score), 0);
  return {
    ok: true,
    sessions: rows.sort((a, b) => String(b.played_at).localeCompare(String(a.played_at))).slice(0, 50),
    summary: { count: rows.length, total_score: totalScore, average_accuracy: rows.length ? Math.round(rows.reduce((s, r) => s + num(r.accuracy_percent), 0) / rows.length) : 0 },
  };
}

async function saveLevelTestPreAssessment(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: false, error: 'auth_required' };
  const answers = payload.answers || {};
  if (!isPreAnswersComplete(answers)) return { ok: false, error: 'invalid_answers' };
  const clean = {
    hangul: String(answers.hangul),
    reading: String(answers.reading),
    vocabulary: String(answers.vocabulary),
    study: String(answers.study),
  };
  // 저장 위치는 새 엔티티가 아니라 기존 UserProfile(사용자 정보) 필드다(원본 서버 함수와 동일).
  // 최초 응답(level_test_pre_first_json)은 최초 1회만 기록하고, 이후에는 최근 응답만 갱신한다.
  const answeredAt = nowIso();
  const latest = { ...clean, answeredAt };
  const profiles = createEntityApi('UserProfile');
  const rows = await fetchEntityRows('UserProfile');
  const before =
    rows.find(
      (p) =>
        String(p.created_by_id || '') === String(user.uid) ||
        p.owner_user_id === user.uid ||
        p.user_id === user.uid
    ) || null;
  const patch = {
    level_test_pre_answers_json: JSON.stringify(latest),
    level_test_pre_answered_at: answeredAt,
  };
  if (!before?.level_test_pre_first_json) patch.level_test_pre_first_json = JSON.stringify(latest);
  let saved;
  if (before) {
    const updated = await profiles.update(before.id, patch);
    saved = { ...before, ...updated };
  } else {
    // 프로필이 아직 없는 회원: 사전 확인 값만 담은 최소 프로필을 생성한다.
    saved = await profiles.create({
      nickname: '',
      ui_language: 'ko',
      ranking_visibility: 'public',
      profile_completed: false,
      schema_version: 1,
      owner_user_id: user.uid,
      user_id: user.uid,
      ...patch,
    });
  }
  return {
    ok: true,
    preAssessment: buildPreAssessment({
      latestJson: saved?.level_test_pre_answers_json,
      firstJson: saved?.level_test_pre_first_json,
      answeredAt: saved?.level_test_pre_answered_at,
    }),
    profile: saved,
  };
}

async function getLevelTestRecommendation() {
  const user = currentUser();
  const sessions = user ? (await fetchEntityRows('GameSession')).filter((s) => s.owner_user_id === user.uid) : [];
  const avg = sessions.length ? sessions.reduce((sum, s) => sum + num(s.accuracy_percent), 0) / sessions.length : 0;
  const level = avg >= 85 ? 'advanced' : avg >= 60 ? 'intermediate' : 'beginner';
  return { ok: true, recommended_level: level, accuracy: Math.round(avg), sample_size: sessions.length };
}

async function checkGameAccess(payload = {}) {
  const user = currentUser();
  if (!user) {
    return { ok: true, allowed: true, is_guest: true, requires_login: false, profile_complete: true, game_code: payload.game_code || payload.gameType || '' };
  }
  const profile = await profileOf(user.uid);
  const complete =
    !!profile &&
    !!String(profile.profile_image_url || '').trim() &&
    !!String(profile.english_name || profile.nickname || '').trim() &&
    !!String(profile.country_code || '').trim();
  return {
    ok: true,
    allowed: complete,
    is_guest: false,
    requires_login: false,
    profile_complete: complete,
    membership: profile?.role === 'admin' ? 'admin' : 'free',
    game_code: payload.game_code || payload.gameType || '',
  };
}

/* ─────────────────────────── 단어 매칭 / 퍼즐 ─────────────────────────── */

async function getWordMatchQuestions(payload = {}) {
  const level = String(payload.difficulty || 'beginner');
  await ensureMigratedBank('word_match', level);
  const questions = buildWordMatchQuestions(level, 10);
  return { ok: true, questions, availableCount: gamePoolSize('word_match', level) };
}

async function judgeWordMatchPair(payload = {}) {
  const result = judgeWordMatchPairInLocal(payload.question_code, payload.left_id, payload.right_id);
  if (result === null) return { ok: false, error: 'question_not_found' };
  return { ok: true, is_correct: result };
}

async function getWordMatchAnswerKey(payload = {}) {
  return { ok: true, answers: wordMatchAnswerKey(payload.question_codes || []) };
}

async function getWordPuzzle(payload = {}) {
  const level = String(payload.level || payload.difficulty || 'beginner');
  await ensureMigratedBank('word_puzzle', level);
  const puzzle = buildWordPuzzle(level);
  return { ok: true, puzzle, availableCount: gamePoolSize('word_puzzle', level) };
}

async function judgeWordPuzzleAnswer(payload = {}) {
  const result = judgePuzzleWord(payload.question_code, payload.word_no, payload.reveal ? '\u0000' : payload.user_answer);
  if (!result) return { ok: false, error: 'question_not_found' };
  if (payload.reveal) return { ok: true, answer: result.answer };
  return { ok: true, is_correct: result.isCorrect };
}

async function getWordPuzzleAnswerKey(payload = {}) {
  return { ok: true, answers: puzzleAnswerKey(payload.question_codes || []) };
}

/* ─────────────────────────── 단어 폭주 ─────────────────────────── */

async function startWordRushSession(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: false, error: 'auth_required' };
  const sessions = createEntityApi('WordRushSession');
  const saved = await sessions.create({
    owner_user_id: user.uid,
    theme: payload.theme || '음식과 요리',
    difficulty: payload.difficulty || 'beginner',
    duration_seconds: 90,
    started_at: nowIso(),
    client_start_id: payload.client_start_id || '',
    status: 'active',
    used_words: [],
    accepted_count: 0,
  });
  return {
    ok: true,
    session_id: saved.id,
    theme: saved.theme,
    difficulty: saved.difficulty,
    duration_seconds: 90,
    started_at: saved.started_at,
    ends_at: new Date(Date.now() + 90 * 1000).toISOString(),
  };
}

async function submitWordRushWord(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('WordRushSession');
  const session = rows.find((s) => s.id === payload.session_id);
  if (!session) return { ok: false, error: 'session_not_found' };
  const word = String(payload.user_word || '').trim();
  const used = new Set(session.used_words || []);
  const sessions = createEntityApi('WordRushSession');
  const entries = createEntityApi('WordRushEntry');
  let verdict = 'rejected';
  if (used.has(word)) verdict = 'duplicate_word';
  else if (BANK.rushWords.includes(word)) verdict = 'theme_accepted';
  else if (/^[가-힣]{2,10}$/.test(word)) verdict = 'theme_uncertain';
  else verdict = 'rejected';
  const accepted = verdict === 'theme_accepted' || verdict === 'theme_uncertain';
  if (accepted) {
    await sessions.update(session.id, {
      used_words: [...(session.used_words || []), word],
      accepted_count: num(session.accepted_count) + (verdict === 'theme_accepted' ? 1 : 0),
    });
  }
  const entry = await entries.create({
    session_id: session.id,
    owner_user_id: user.uid,
    word,
    verdict,
    response_time_ms: num(payload.response_time_ms),
    submission_id: payload.submission_id || '',
  });
  return { ok: true, verdict, entry_id: entry.id, status: 'resolved' };
}

async function resolveWordRushEntry(payload = {}) {
  const rows = await fetchEntityRows('WordRushEntry');
  const entry = rows.find((e) => e.id === payload.entry_id);
  if (!entry) return { ok: false, error: 'entry_not_found' };
  const verdict = BANK.rushWords.includes(entry.word) ? 'theme_accepted' : 'theme_rejected';
  return { ok: true, verdict, word: entry.word };
}

async function finishWordRushSession(payload = {}) {
  const rows = await fetchEntityRows('WordRushSession');
  const session = rows.find((s) => s.id === payload.session_id);
  if (!session) return { ok: false, error: 'session_not_found' };
  const entries = (await fetchEntityRows('WordRushEntry')).filter((e) => e.session_id === session.id);
  const accepted = entries.filter((e) => e.verdict === 'theme_accepted');
  const duplicates = entries.filter((e) => e.verdict === 'duplicate_word');
  return {
    ok: true,
    session_id: session.id,
    theme: session.theme,
    total_submissions: entries.length,
    accepted_count: accepted.length,
    duplicate_count: duplicates.length,
    score: accepted.length,
    words: accepted.map((e) => e.word),
  };
}

/* ─────────────────────────── 교재: 듣기따라하기 ─────────────────────────── */

async function getListenRepeatOfficialContent(payload = {}) {
  const books = await fetchEntityRows('ListenRepeatBook');
  const allSteps = await fetchEntityRows('ListenRepeatStep');

  // 단계(stepId)로 바로 들어오는 경우: 그 단계의 book_id 로 교재를 먼저 찾는다.
  // (이전에는 books[0] 으로 순서가 틀어져 '단계를 찾을 수 없다'가 났다)
  let stepHit = null;
  if (payload.step_id) {
    stepHit = allSteps.find((s) => s.id === payload.step_id) || null;
    if (!stepHit) return { ok: false, error: 'step_not_found' };
  }

  const bookId = (stepHit && stepHit.book_id) || payload.book_id;
  const book = books.find((b) => b.id === bookId || b.slug === bookId) || (stepHit ? null : books[0]);
  if (!book) return { ok: false, error: 'book_not_found' };

  const steps = allSteps
    .filter((s) => s.book_id === book.id)
    .sort((a, b) => num(a.step_no) - num(b.step_no));
  // 단계(stepId) 진입도 화면이 기대하는 pages 배열 형태로 돌려준다.
  const target = stepHit ? [stepHit] : steps;
  const pages = target.map((s) => {
    // 구버전과 동일하게 한 페이지(단계)에 여러 문장이 들어갈 수 있다.
    // · sentences / sentence_translations 배열을 그대로 전달하고,
    // · 배열이 없는 단계는 기존처럼 korean_text 1문장으로 처리한다.
    const sentences = Array.isArray(s.sentences)
      ? s.sentences.map((x) => String(x || '').trim()).filter(Boolean)
      : [String(s.korean_text || '').trim()].filter(Boolean);
    const sentenceTranslations = Array.isArray(s.sentence_translations)
      ? s.sentence_translations.map((x) => String(x || '').trim())
      : Array.isArray(s.translations)
        ? s.translations.map((x) => String(x || '').trim())
        : [String(s.translation || '').trim()];
    return {
      id: s.id,
      step_number: num(s.step_no),
      stepNumber: num(s.step_no),
      label: `PAGE ${num(s.step_no)}`,
      title: s.title || '',
      sentences,
      sentence_translations: sentenceTranslations,
      translations: sentenceTranslations,
      korean_text: sentences[0] || '',
      translation: sentenceTranslations[0] || '',
      language: s.language || 'ko',
    };
  });
  return {
    ok: true,
    allowed: true,
    book,
    page_count: pages.length,
    pages,
    steps: pages,
    ...(stepHit ? { step: pages[0] } : {}),
  };
}

async function getListenRepeatBookCovers() {
  const books = await fetchEntityRows('ListenRepeatBook');
  return { ok: true, covers: books.map((b) => ({ id: b.id, title: b.title, cover_image_url: b.cover_image_url || '' })) };
}

async function getMyListenRepeatStats() {
  const user = currentUser();
  if (!user) return { ok: true, stats: { sessions: 0, total_steps: 0 } };
  const rows = (await fetchEntityRows('ListenRepeatLearningSession')).filter((r) => r.owner_user_id === user.uid);
  return { ok: true, stats: { sessions: rows.length, total_steps: rows.reduce((s, r) => s + num(r.completed_steps), 0) } };
}

async function saveListenRepeatSession(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: false, error: 'auth_required' };
  await createEntityApi('ListenRepeatLearningSession').create({
    owner_user_id: user.uid,
    book_id: payload.book_id || '',
    step_no: num(payload.step_no),
    completed_steps: num(payload.completed_steps),
    recorded_at: nowIso(),
  });
  return { ok: true };
}

/* ─────────────────────────── 모의고사 ─────────────────────────── */
// 2026-12-23: 구버전(Base44) 모의고사 23탄(1탄~23탄, 460문항·정답·해설·웹진 문제지)을
// 정적 콘텐츠(public/content/kcf-bank/legacy_exams.json)로 이식해 Firestore 시험과 병합한다.
// - 기존 Firestore 문서(exams·exam_questions)는 덮어쓰지 않는다(같은 id 면 Firestore 우선).
// - 체험 세트 5문항(exam_trial_set.json)은 모의고사 1탄(kcf-mock-01)의 무료 체험으로 연결한다.
// - 채점·결과 payload 는 구버전 shared/examGrading.ts 와 같은 규칙(src/lib/examGrading.js).

async function getExams() {
  const [rows, legacy] = await Promise.all([
    fetchEntityRows('Exam').catch(() => []),
    listLegacyExams(),
  ]);
  return mergeExamRows(rows, legacy);
}

/** 시험의 정답·해설 문항(이식 460문항 + Firestore ExamQuestion 병합, 번호 오름차순). */
async function getExamQuestions(examId, examVersion) {
  const [rows, legacy] = await Promise.all([
    fetchEntityRows('ExamQuestion').catch(() => []),
    listLegacyExamQuestions(examId || ''),
  ]);
  let list = mergeExamQuestionRows(rows, legacy);
  if (examId) list = list.filter((q) => q.exam_id === examId);
  if (examVersion !== undefined && examVersion !== null && Number.isFinite(Number(examVersion))) {
    const ver = Number(examVersion) || 1;
    list = list.filter((q) => (Number(q.exam_version) || 1) === ver);
  }
  return list.sort((a, b) => num(a.question_number) - num(b.question_number));
}

/** 문제지 표시용 경로(웹진 우선, 없으면 등록 PDF). */
function examPaperOf(exam) {
  return { pdf_url: exam?.pdf_file_uri || '', webzine_url: exam?.webzine_url || '' };
}

async function startExamAttempt(payload = {}) {
  const user = requireUser();
  const examId = String(payload.exam_id || '').trim();
  if (!examId) return { ok: false, error: 'exam_id is required' };
  const testMode = payload.test_mode === true;
  if (testMode && !isAdmin()) return { ok: false, error: '테스트 응시는 관리자만 사용할 수 있습니다.' };

  const exam = (await getExams()).find((e) => e.id === examId);
  if (!exam) return { ok: false, error: 'exam_not_found' };

  const attemptRows = await fetchEntityRows('ExamAttempt').catch(() => []);
  const inProgress = attemptRows.find(
    (a) => a.exam_id === examId
      && a.owner_user_id === user.uid
      && a.status === 'in_progress'
      && (testMode ? a.is_test_attempt === true : a.is_test_attempt !== true)
  );
  let attempt = inProgress || null;

  const version = attempt ? (num(attempt.exam_version) || 1) : (num(exam.current_version) || 1);
  const questions = await getExamQuestions(examId, version);
  if (!questions.length) return { ok: false, error: '이 시험에는 아직 응시할 수 있는 문항 데이터가 없습니다.' };

  if (!attempt) {
    if (!testMode && exam.status !== 'published') {
      return { ok: false, error: '현재 응시할 수 없는 시험입니다.' };
    }
    if (!testMode && exam.allow_retake === false) {
      const done = attemptRows.filter(
        (a) => a.owner_user_id === user.uid && a.exam_id === examId && ['submitted', 'graded'].includes(a.status)
      ).length;
      if (done > 0) return { ok: false, error: '이 시험은 재응시가 허용되지 않습니다.' };
    }
    const startedAt = nowIso();
    const maxScore = questions.reduce((sum, q) => sum + (num(q.points) || 0), 0);
    attempt = await createEntityApi('ExamAttempt').create({
      exam_id: examId,
      exam_version: version,
      exam_title: exam.title,
      is_level_test: exam.is_level_test === true,
      owner_user_id: user.uid,
      status: 'in_progress',
      is_test_attempt: testMode,
      started_at: startedAt,
      ...buildTimeLimitFields(startedAt, exam.duration_minutes),
      question_count: questions.length,
      answered_count: 0,
      correct_count: 0,
      wrong_count: 0,
      unanswered_count: questions.length,
      total_score: 0,
      max_score: round2(maxScore),
      score_percent: 0,
      reveal_answers: false,
      answers: [],
      schema_version: 3,
    });
  }

  // 제한시간이 이미 끝난 응시 → 저장된 답안으로 채점·마감하고 결과 화면으로 보낸다.
  const limit = resolveTimeLimit(attempt, exam);
  if (limit.expired) {
    const now = nowIso();
    const reveal = exam.reveal_answers === true;
    const graded = gradeExamAttempt(questions, attempt.answers || []);
    const patch = {
      status: 'graded',
      submitted_at: now,
      graded_at: now,
      ...graded.summary,
      reveal_answers: reveal,
    };
    try {
      attempt = { ...attempt, ...(await createEntityApi('ExamAttempt').update(attempt.id, patch)) };
    } catch {
      attempt = { ...attempt, ...patch };
    }
    return {
      ok: true,
      expired: true,
      resumed: Boolean(inProgress),
      attempt: toSafeAttempt(attempt),
      exam: toSafeExam(exam),
      time_limit: limit,
      server_now: now,
    };
  }

  return {
    ok: true,
    resumed: Boolean(inProgress),
    attempt: toSafeAttempt(attempt),
    exam: toSafeExam(exam),
    questions: questions.map((q) => ({ question_number: num(q.question_number) })),
    answers: (attempt.answers || []).map((a) => ({
      question_number: num(a.question_number),
      selected_choice: num(a.selected_choice),
    })),
    paper: examPaperOf(exam),
    time_limit: limit,
    server_now: nowIso(),
  };
}

async function saveExamAttemptAnswer(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('ExamAttempt');
  const attempt = rows.find((a) => a.id === payload.attempt_id && a.owner_user_id === user.uid);
  if (!attempt) return { ok: false, error: 'attempt_not_found' };
  const answers = (attempt.answers || []).filter((a) => num(a.question_number) !== num(payload.question_number));
  answers.push({ question_number: num(payload.question_number), selected_choice: num(payload.selected_choice) });
  await createEntityApi('ExamAttempt').update(attempt.id, { answers });
  return { ok: true };
}

async function submitExamAttempt(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('ExamAttempt');
  const attempt = rows.find((a) => a.id === payload.attempt_id && a.owner_user_id === user.uid);
  if (!attempt) return { ok: false, error: 'attempt_not_found' };

  const exam = (await getExams()).find((e) => e.id === attempt.exam_id) || null;
  const questions = await getExamQuestions(attempt.exam_id, num(attempt.exam_version) || 1);
  if (!questions.length) {
    return { ok: false, error: '이 응시 버전의 문항 데이터를 찾을 수 없어 채점할 수 없습니다.' };
  }
  const reveal = exam ? exam.reveal_answers === true : attempt.reveal_answers === true;
  const answers = attempt.answers || [];

  // 이미 제출한 응시는 다시 채점하지 않고 저장된 답안 기준 결과를 그대로 돌려준다.
  if (attempt.status !== 'in_progress') {
    const existing = buildExamResultPayload({ attempt, exam, questions, answers, reveal });
    return { ok: true, already_submitted: true, result: existing };
  }

  const graded = gradeExamAttempt(questions, answers);
  const now = nowIso();
  const patch = {
    status: 'graded',
    submitted_at: now,
    graded_at: now,
    question_count: graded.summary.question_count,
    answered_count: graded.summary.answered_count,
    correct_count: graded.summary.correct_count,
    wrong_count: graded.summary.wrong_count,
    unanswered_count: graded.summary.unanswered_count,
    total_score: graded.summary.total_score,
    max_score: graded.summary.max_score,
    score_percent: graded.summary.score_percent,
    reveal_answers: reveal,
  };
  let updated;
  try {
    updated = await createEntityApi('ExamAttempt').update(attempt.id, patch);
  } catch {
    updated = patch;
  }
  const merged = { ...attempt, ...updated };
  const result = buildExamResultPayload({ attempt: merged, exam, questions, answers, reveal });
  return { ok: true, already_submitted: false, result };
}

async function getExamAttemptResult(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('ExamAttempt');
  const attempt = rows.find((a) => a.id === payload.attempt_id && (a.owner_user_id === user.uid || isAdmin()));
  if (!attempt) return { ok: false, error: 'attempt_not_found' };
  if (attempt.status === 'in_progress') {
    return { ok: true, in_progress: true, attempt: toSafeAttempt(attempt) };
  }
  const exam = (await getExams()).find((e) => e.id === attempt.exam_id) || null;
  const questions = await getExamQuestions(attempt.exam_id, num(attempt.exam_version) || 1);
  const reveal = exam ? exam.reveal_answers === true : attempt.reveal_answers === true;
  const result = buildExamResultPayload({
    attempt,
    exam,
    questions,
    answers: attempt.answers || [],
    reveal,
  });
  return { ok: true, attempt: toSafeAttempt(attempt), exam: toSafeExam(exam), result };
}

/* ── 비회원 무료 체험(examTrial) ──
 * 두 가지 모드를 지원한다.
 *  1) trial_mode='set'   : 시험에 공개 세트(구버전 ExamTrialSet, 5문항 문제·보기)가 있으면 그 5문항을 그대로 응시.
 *                           (모의고사 1탄 kcf-mock-01 — 회원가입 없이 5문항 체험)
 *  2) trial_mode='paper' : 문제지(웹진/PDF) + 답안 패널로 그 시험의 전체 문항을 1회 응시(체험 허용 시험).
 * 공통: 정답 번호·해설은 응답에 넣지 않는다(reveal false). 정식 ExamAttempt 에는 아무것도 쓰지 않는다.
 * 같은 방문자(visitor_key)는 같은 시험을 1회만: 완료된 세션이 있으면 결과만 돌려준다. */
const GUEST_DAILY_SESSION_LIMIT = 10;

function normalizeVisitorKey(value) {
  const key = typeof value === 'string' ? value.trim() : '';
  if (key.length < 8 || key.length > 80) return '';
  return /^[A-Za-z0-9._-]+$/.test(key) ? key : '';
}

function normalizeGuestSelections(input, questionCount) {
  const rows = Array.isArray(input) ? input : [];
  const total = Math.max(0, Number(questionCount) || 0);
  return Array.from({ length: total }, (_, i) => {
    const n = Number(rows[i]);
    return Number.isInteger(n) && n >= 1 && n <= 4 ? n : 0;
  });
}

function kstDayKey(date = new Date()) {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function sanitizeTrialSetQuestions(set) {
  return (set?.questions || []).map((q, i) => ({
    index: i + 1,
    question_number: i + 1,
    prompt: q.prompt || '',
    options: Array.isArray(q.options) ? q.options : [],
  }));
}

/** 체험 세트(5문항) 채점 결과 — 정식 결과 화면(ExamResultView)과 같은 모양, reveal=false. */
function buildTrialSetResult({ session, exam, set, selections }) {
  const list = set?.questions || [];
  const per = list.length ? round2(100 / list.length) : 20;
  const questions = list.map((q, i) => ({
    question_number: i + 1,
    question_id: `TS-Q${i + 1}`,
    correct_choice: Number(q.correct_choice),
    points: per,
    explanation: q.explanation || '',
    area: '',
  }));
  const answers = selections.map((sel, i) => ({ question_number: i + 1, selected_choice: Number(sel) || 0 }));
  const graded = gradeExamAttempt(questions, answers);
  const now = nowIso();
  const attempt = {
    id: session.id,
    exam_id: exam.id,
    exam_title: `${exam.title} 무료 체험`,
    exam_version: 1,
    status: 'graded',
    is_test_attempt: false,
    is_level_test: false,
    started_at: session.started_at || now,
    submitted_at: session.completed_at || now,
    graded_at: session.completed_at || now,
    ...graded.summary,
  };
  return buildExamResultPayload({
    attempt,
    exam: { ...exam, title: `${exam.title} 무료 체험`, reveal_answers: false },
    questions,
    answers,
    reveal: false,
  });
}

async function examTrial(payload = {}) {
  const action = String(payload.action || 'status');
  const exams = await getExams();
  let examId = payload.exam_id || payload.examId || '';
  let sessions = [];
  try {
    sessions = await fetchEntityRows('ExamTrialSession');
  } catch {
    sessions = [];
  }
  if (!examId && payload.session_id) {
    examId = sessions.find((s) => s.id === payload.session_id)?.exam_id || '';
  }
  const exam = exams.find((e) => e.id === examId);
  if (!exam) return { ok: false, code: 'exam_not_found', error: '시험을 찾을 수 없습니다.' };

  const trialSet = await getLegacyTrialSetForExam(exam.id);
  const questions = await getExamQuestions(exam.id, num(exam.current_version) || 1);
  const eligible = exam.status === 'published' && exam.is_level_test !== true;
  const hasPaper = Boolean(exam.webzine_url || exam.pdf_file_uri);

  let mode = '';
  let reason = null;
  if (!eligible) reason = 'not_eligible';
  else if (trialSet && (trialSet.questions || []).length) mode = 'set';
  else if (exam.trial_active === true) {
    if (!hasPaper) reason = 'no_paper';
    else if (!questions.length) reason = 'no_questions';
    else mode = 'paper';
  } else reason = 'trial_not_ready';

  const available = Boolean(mode);
  const trialCount = mode === 'set' ? (trialSet.questions || []).length : questions.length;
  const trialTotalScore = mode === 'set' ? 100 : questions.reduce((s, q) => s + (num(q.points) || 0), 0);
  const safeExamBrief = {
    id: exam.id,
    title: exam.title,
    round_label: exam.round_label || '',
    exam_type: exam.exam_type || 'mock',
    duration_minutes: num(exam.duration_minutes) || 0,
    has_webzine: Boolean(exam.webzine_url),
    has_pdf: Boolean(exam.pdf_file_uri),
  };

  if (action === 'status') {
    return {
      ok: true,
      available,
      reason,
      mode,
      exam: safeExamBrief,
      trial: {
        question_count: trialCount,
        total_score: trialTotalScore,
        intro_text: trialSet?.intro_text || exam.trial_intro_text || '',
      },
    };
  }

  if (action === 'paper') {
    return {
      ok: true,
      paper: examPaperOf(exam),
      question_count: questions.length || num(exam.question_count),
      duration_minutes: num(exam.duration_minutes) || 0,
    };
  }

  if (action === 'start') {
    const visitorKey = normalizeVisitorKey(payload.visitor_key);
    if (!available) {
      return { ok: false, code: reason || 'trial_not_ready', error: '이 시험은 아직 무료 체험 준비 중입니다.' };
    }

    // 같은 방문자의 기존 체험(시험당 1회) — 완료된 세션은 결과만 다시 보여 준다.
    let mine = visitorKey
      ? sessions.filter((s) => s.exam_id === exam.id && s.visitor_key === visitorKey && s.status !== 'signup_clicked')
      : [];
    mine = mine.sort((a, b) => String(b.created_date || b.started_at || '').localeCompare(String(a.created_date || a.started_at || '')));
    let session = mine[0] || null;

    if (session && session.status === 'completed') {
      const stored = Array.isArray(session.answers) ? session.answers : [];
      const selections = mode === 'set'
        ? normalizeGuestSelections(stored, trialCount)
        : normalizeGuestSelections(stored.map((a) => (typeof a === 'number' ? a : a?.selected_choice)), questions.length);
      const result = mode === 'set'
        ? buildTrialSetResult({ session, exam, set: trialSet, selections })
        : buildExamResultPayload({
            attempt: {
              id: session.id,
              exam_id: exam.id,
              exam_title: exam.title,
              exam_version: num(session.exam_version) || 1,
              status: 'graded',
              is_test_attempt: false,
              is_level_test: false,
              started_at: session.started_at,
              submitted_at: session.completed_at || session.completed_at,
              graded_at: session.completed_at,
              ...gradeExamAttempt(questions, selections.map((sel, i) => ({ question_number: i + 1, selected_choice: sel }))).summary,
            },
            exam,
            questions,
            answers: selections.map((sel, i) => ({ question_number: i + 1, selected_choice: sel })),
            reveal: false,
          });
      return {
        ok: true,
        trial_mode: mode,
        session_id: session.id,
        completed: true,
        exam_version: num(session.exam_version) || 1,
        result,
        exam: safeExamBrief,
      };
    }

    if (!session) {
      const day = kstDayKey();
      const todayCount = visitorKey
        ? sessions.filter((s) => s.visitor_key === visitorKey && s.dedupe_day === day && s.status !== 'signup_clicked').length
        : 0;
      if (todayCount >= GUEST_DAILY_SESSION_LIMIT) {
        return { ok: false, code: 'rate_limited', error: '오늘은 무료 체험을 모두 사용했습니다.' };
      }
      const user = currentUser();
      const created = await createEntityApi('ExamTrialSession').create({
        exam_id: exam.id,
        exam_version: num(exam.current_version) || 1,
        visitor_key: visitorKey,
        owner_user_id: user?.uid || '',
        status: 'in_progress',
        question_count: mode === 'set' ? trialCount : questions.length,
        answers: [],
        started_at: nowIso(),
        dedupe_day: day,
        trial_mode: mode,
        schema_version: 2,
      });
      session = created;
    }

    const startedAt = session.started_at || nowIso();
    if (mode === 'set') {
      return {
        ok: true,
        trial_mode: 'set',
        session_id: session.id,
        completed: false,
        exam_version: 1,
        session_answers: session.answers || [],
        exam: safeExamBrief,
        questions: sanitizeTrialSetQuestions(trialSet),
        question_count: trialCount,
        total_score: 100,
        time_limit: null,
        intro_text: trialSet?.intro_text || '',
        started_at: startedAt,
      };
    }

    const minutes = num(exam.duration_minutes) || 0;
    const deadlineMs = minutes > 0 ? Date.parse(startedAt) + minutes * 60000 : null;
    const remaining = deadlineMs ? Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)) : null;
    return {
      ok: true,
      trial_mode: 'paper',
      session_id: session.id,
      completed: false,
      exam_version: num(session.exam_version) || 1,
      exam: safeExamBrief,
      paper: examPaperOf(exam),
      question_count: questions.length || num(exam.question_count),
      duration_minutes: minutes,
      time_limit: minutes > 0 ? { minutes, remaining_seconds: remaining } : null,
      intro_text: trialSet?.intro_text || exam.trial_intro_text || '',
      started_at: startedAt,
    };
  }

  if (action === 'submit') {
    const visitorKey = normalizeVisitorKey(payload.visitor_key);
    const session = sessions.find((s) => s.id === payload.session_id);
    if (!session) return { ok: false, code: 'not_found', error: '체험 세션을 찾을 수 없습니다.' };
    if (session.visitor_key && visitorKey && session.visitor_key !== visitorKey) {
      return { ok: false, code: 'forbidden', error: 'Forbidden' };
    }
    const raw = payload.selections || [];
    const flat = raw.map((sel) => {
      if (typeof sel === 'number') return sel;
      if (sel && typeof sel === 'object') return Number(sel.selected_choice ?? sel.selectedChoice ?? 0);
      return Number(sel) || 0;
    });
    const sessionMode = session.trial_mode || mode || 'paper';
    const useSet = sessionMode === 'set' && trialSet;
    const totalCount = useSet ? (trialSet.questions || []).length : questions.length;
    const selections = normalizeGuestSelections(flat, totalCount);

    if (session.status === 'completed') {
      const stored = normalizeGuestSelections(
        (Array.isArray(session.answers) ? session.answers : []).map((a) => (typeof a === 'number' ? a : a?.selected_choice)),
        totalCount
      );
      const result = useSet
        ? buildTrialSetResult({ session, exam, set: trialSet, selections: stored })
        : buildExamResultPayload({
            attempt: {
              id: session.id,
              exam_id: exam.id,
              exam_title: exam.title,
              exam_version: num(session.exam_version) || 1,
              status: 'graded',
              is_test_attempt: false,
              is_level_test: false,
              started_at: session.started_at,
              submitted_at: session.completed_at,
              graded_at: session.completed_at,
              ...gradeExamAttempt(questions, stored.map((sel, i) => ({ question_number: i + 1, selected_choice: sel }))).summary,
            },
            exam,
            questions,
            answers: stored.map((sel, i) => ({ question_number: i + 1, selected_choice: sel })),
            reveal: false,
          });
      return { ok: true, already_submitted: true, result };
    }

    const completedAt = nowIso();
    const gradedSession = { ...session, completed_at: completedAt };
    const result = useSet
      ? buildTrialSetResult({ session: gradedSession, exam, set: trialSet, selections })
      : buildExamResultPayload({
          attempt: {
            id: session.id,
            exam_id: exam.id,
            exam_title: exam.title,
            exam_version: num(session.exam_version) || 1,
            status: 'graded',
            is_test_attempt: false,
            is_level_test: false,
            started_at: session.started_at,
            submitted_at: completedAt,
            graded_at: completedAt,
            ...gradeExamAttempt(questions, selections.map((sel, i) => ({ question_number: i + 1, selected_choice: sel }))).summary,
          },
          exam,
          questions,
          answers: selections.map((sel, i) => ({ question_number: i + 1, selected_choice: sel })),
          reveal: false,
        });

    try {
      await createEntityApi('ExamTrialSession').update(session.id, {
        status: 'completed',
        completed_at: completedAt,
        answers: selections,
        correct_count: result.summary.correct_count,
        score: result.summary.total_score,
        score_percent: result.summary.score_percent,
      });
    } catch {
      /* 저장 실패해도 결과는 돌려준다 */
    }
    return { ok: true, already_submitted: false, result };
  }

  if (action === 'mark_signup') {
    const user = currentUser();
    if (!user) return { ok: false, error: 'Unauthorized' };
    const visitorKey = normalizeVisitorKey(payload.visitor_key);
    const targets = sessions.filter(
      (s) => s.visitor_key === visitorKey && s.status === 'completed' && s.signup_converted !== true
        && (!payload.exam_id || s.exam_id === payload.exam_id)
    );
    for (const s of targets) {
      try {
        await createEntityApi('ExamTrialSession').update(s.id, {
          signup_converted: true,
          signup_user_id: user.uid,
          signup_converted_at: nowIso(),
        });
      } catch {
        /* noop */
      }
    }
    return { ok: true, converted: targets.length };
  }

  return { ok: true };
}

async function getExamCovers(payload = {}) {
  const exams = await getExams();
  const covers = {};
  for (const id of payload.exam_ids || []) {
    const exam = exams.find((e) => e.id === id);
    if (!exam) continue;
    covers[id] = exam.cover_image_url ? { kind: 'image', url: exam.cover_image_url } : { kind: 'none', url: '' };
  }
  return { ok: true, covers };
}

async function getExamPaperUrl(payload = {}) {
  const exams = await getExams();
  const exam = exams.find((e) => e.id === payload.exam_id);
  if (!exam) return { ok: false, error: 'exam_not_found' };
  return { ok: true, url: exam.pdf_file_uri || exam.webzine_url || '' };
}

async function getExamShareConfig(payload = {}) {
  const exams = await getExams();
  const exam = exams.find((e) => e.id === payload.exam_id);
  return {
    ok: true,
    config: {
      title: exam?.title || '말문클릭 한국어 모의고사',
      description: exam?.description || '실제 문제지로 실력을 확인해 보세요.',
      image_url: exam?.cover_image_url || '',
    },
  };
}

async function manageTextbook(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const books = createEntityApi('Textbook');
  const action = payload.action;
  const data = payload.data || payload.textbook || {};
  if (action === 'list') {
    return { ok: true, textbooks: await fetchEntityRows('Textbook'), items: await fetchEntityRows('Textbook') };
  }
  if (action === 'create') {
    const saved = await books.create({
      ...data,
      slug: data.slug || `textbook-${Date.now()}`,
      status: data.status || 'draft',
      view_count: 0,
    });
    return { ok: true, textbook: saved, textbook_id: saved.id };
  }
  if (action === 'update') {
    await books.update(payload.textbook_id, data);
    return { ok: true };
  }
  if (action === 'set_published') {
    await books.update(payload.textbook_id, {
      status: payload.is_published ? 'published' : 'draft',
      is_published: !!payload.is_published,
    });
    return { ok: true };
  }
  if (action === 'delete') {
    await books.delete(payload.textbook_id);
    return { ok: true };
  }
  if (action === 'refresh_cover') {
    return { ok: true, cover_image_url: '' };
  }
  return { ok: true };
}

async function manageNotice(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const notices = createEntityApi('Notice');
  const data = payload.data || payload.notice || {};
  if (payload.action === 'list') return { ok: true, notices: await fetchEntityRows('Notice') };
  if (payload.action === 'create') {
    const saved = await notices.create({ ...data, status: data.status || 'published', view_count: 0 });
    return { ok: true, notice: saved, notice_id: saved.id };
  }
  if (payload.action === 'update') {
    await notices.update(payload.notice_id, data);
    return { ok: true };
  }
  if (payload.action === 'delete') {
    await notices.delete(payload.notice_id);
    return { ok: true };
  }
  return { ok: true };
}

async function manageExam(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const exams = createEntityApi('Exam');
  const action = payload.action;
  if (action === 'save') {
    const data = payload.exam || payload;
    const doc = {
      title: data.title,
      description: data.description || '',
      status: data.status || 'draft',
      sort_order: num(data.sort_order),
      duration_minutes: num(data.duration_minutes) || 40,
      question_count: num(data.question_count),
      total_score: num(data.total_score) || 100,
      round_label: data.round_label || '',
      exam_type: data.exam_type || 'mock',
      is_level_test: !!data.is_level_test,
      pdf_file_uri: data.pdf_file_uri || '',
      webzine_url: data.webzine_url || '',
      cover_image_url: data.cover_image_url || '',
    };
    if (data.id) {
      await exams.update(data.id, doc);
      return { ok: true, exam_id: data.id };
    }
    const saved = await exams.create(doc);
    return { ok: true, exam_id: saved.id };
  }
  if (action === 'set_status') {
    await exams.update(payload.exam_id, { status: payload.status });
    return { ok: true };
  }
  if (action === 'stats') {
    const attempts = await fetchEntityRows('ExamAttempt');
    return { ok: true, stats: { attempts: attempts.length, graded: attempts.filter((a) => a.status === 'graded').length } };
  }
  if (action === 'attempts') {
    const attempts = (await fetchEntityRows('ExamAttempt')).filter((a) => a.exam_id === payload.exam_id);
    return { ok: true, attempts };
  }
  return { ok: true };
}

async function manageExamTrial(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const action = payload.action;
  if (action === 'get') {
    const exams = await getExams();
    const exam = exams.find((e) => e.id === payload.exam_id);
    return { ok: true, set: { exam_id: payload.exam_id, active: exam?.trial_active !== false, intro_text: exam?.trial_intro_text || '' } };
  }
  if (action === 'save') {
    await createEntityApi('Exam').update(payload.exam_id, { trial_active: !!payload.active, trial_intro_text: payload.intro_text || '' });
    return { ok: true };
  }
  if (action === 'stats') {
    const sessions = await fetchEntityRows('ExamTrialSession');
    return { ok: true, stats: { trials: sessions.filter((s) => s.status === 'completed').length } };
  }
  return { ok: true };
}

/* ─────────────────────────── 공지 · TV · 알림 ─────────────────────────── */

async function getPublicNotices(payload = {}) {
  const rows = await fetchEntityRows('Notice');
  const items = rows
    .filter((n) => n.status !== 'draft' && n.is_published !== false)
    .sort((a, b) => {
      const pin = (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0);
      if (pin) return pin;
      return String(b.published_at || b.created_date || '').localeCompare(String(a.published_at || a.created_date || ''));
    })
    .slice(0, num(payload.limit) || 50)
    .map((n) => ({
      id: n.id,
      title: n.title,
      content: n.content || '',
      summary: n.summary || String(n.content || '').slice(0, 80),
      is_pinned: !!n.is_pinned,
      pinned: !!n.is_pinned,
      view_count: num(n.view_count),
      viewCount: num(n.view_count),
      image_urls: n.image_urls || [],
      embed_url: n.embed_url || '',
      link_url: n.link_url || '',
      created_date: n.created_date,
      published_at: n.published_at || n.created_date,
    }));
  return { ok: true, notices: items, items };
}

async function getPublicNotice(payload = {}) {
  const rows = await fetchEntityRows('Notice');
  const hit = rows.find((n) => n.id === payload.id || String(n.notice_no) === String(payload.id));
  if (!hit) return { ok: false, error: 'notice_not_found' };
  return { ok: true, notice: hit };
}

async function incrementNoticeView(payload = {}) {
  try {
    const rows = await fetchEntityRows('Notice');
    const hit = rows.find((n) => n.id === payload.notice_id || n.id === payload.id);
    if (hit) await createEntityApi('Notice').update(hit.id, { view_count: num(hit.view_count) + 1 });
  } catch (e) {
    /* noop */
  }
  return { ok: true };
}

function youtubeIdOf(url) {
  const str = String(url || '');
  const m = str.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : '';
}

async function getPublicVideos() {
  const rows = await fetchEntityRows('VideoPost');
  const videos = rows
    .filter((v) => v.is_published !== false && v.status !== 'draft')
    .sort((a, b) => String(b.published_at || b.created_date || '').localeCompare(String(a.published_at || a.created_date || '')))
    .map((v) => ({
      id: v.id,
      slug: v.slug,
      title: v.title,
      description: v.description || '',
      youtube_url: v.youtube_url,
      youtube_video_id: youtubeIdOf(v.youtube_url) || v.youtube_video_id || '',
      thumbnail_url: v.thumbnail_url || '',
      custom_thumbnail_url: v.custom_thumbnail_url || '',
      category: v.category || '',
      duration_seconds: num(v.duration_seconds),
      view_count: num(v.view_count),
      published_at: v.published_at || v.created_date,
    }));
  return { ok: true, videos };
}

async function getPublicVideo(payload = {}) {
  const rows = await fetchEntityRows('VideoPost');
  const hit = rows.find((v) => v.slug === payload.slug || v.id === payload.slug);
  if (!hit || hit.is_published === false) return { ok: true, video: null, related: [] };
  const related = rows
    .filter((v) => v.id !== hit.id && v.is_published !== false)
    .slice(0, 4)
    .map((v) => ({ id: v.id, slug: v.slug, title: v.title, thumbnail_url: v.thumbnail_url || '', youtube_url: v.youtube_url }));
  const shaped = { ...hit, youtube_video_id: youtubeIdOf(hit.youtube_url) || hit.youtube_video_id || '' };
  return { ok: true, video: shaped, related };
}

async function manageVideoPost(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const videos = createEntityApi('VideoPost');
  const action = payload.action;
  if (action === 'list') {
    return { ok: true, videos: await fetchEntityRows('VideoPost') };
  }
  if (action === 'create') {
    const saved = await videos.create(payload.data || {});
    return { ok: true, id: saved.id };
  }
  if (action === 'update') {
    await videos.update(payload.id, payload.data || {});
    return { ok: true };
  }
  if (action === 'delete') {
    await videos.delete(payload.id);
    return { ok: true };
  }
  if (action === 'set_published') {
    await videos.update(payload.id, { is_published: !!payload.published });
    return { ok: true };
  }
  return { ok: true };
}

/** 로그인 사용자 1명의 학습 기록만 Firestore 쿼리(where owner_user_id)로 읽는다 — 전체 컬렉션 읽기 최소화 */
async function fetchUserRecords(uid) {
  const [sessions, escapePlays, progress] = await Promise.all([
    getDocs(query(collection(db, 'game_sessions'), where('owner_user_id', '==', uid))).catch(() => null),
    getDocs(query(collection(db, 'escape_play_logs'), where('owner_user_id', '==', uid))).catch(() => null),
    getDocs(query(collection(db, 'textbook_learning_progress'), where('owner_user_id', '==', uid))).catch(() => null),
  ]);
  const rowsOf = (snap) => (snap ? snap.docs.map((d) => ({ id: d.id, ...d.data() })) : []);
  return { sessions: rowsOf(sessions), escapePlays: rowsOf(escapePlays), textbookProgress: rowsOf(progress) };
}

/** 사용자에게 보이는 일반 알림 판정(대상·기간) */
function isNotificationVisibleTo(n, user, userLevel) {
  if (!n) return false;
  if (n.status && n.status !== 'sent') return false;
  const now = Date.now();
  const starts = n.starts_at ? new Date(n.starts_at).getTime() : 0;
  if (Number.isFinite(starts) && starts > now) return false;
  const expires = n.expires_at ? new Date(n.expires_at).getTime() : 0;
  if (Number.isFinite(expires) && expires > 0 && expires < now) return false;
  const type = String(n.target_type || 'all');
  if (type === 'individual') {
    const ids = Array.isArray(n.target_user_ids) ? n.target_user_ids.map(String) : [];
    if (n.target_user_id && String(n.target_user_id) === user.uid) return true;
    return ids.includes(String(user.uid));
  }
  if (type === 'levels') {
    const levels = Array.isArray(n.target_levels) ? n.target_levels.map(String) : [];
    return !!userLevel && levels.includes(String(userLevel));
  }
  return true;
}

async function getMyNotifications(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: true, notifications: [], unreadCount: 0, unread: 0 };
  if (isAdmin()) return { ok: true, notifications: [], unreadCount: 0, unread: 0, isAdmin: true };

  let userLevel = '';
  try {
    const st = (await fetchEntityRows('UserAccountStatus')).find((s) => s.owner_user_id === user.uid);
    userLevel = (st && st.current_level) || '';
  } catch (e) {
    userLevel = '';
  }
  const rows = (await fetchEntityRows('Notification')).filter((n) => isNotificationVisibleTo(n, user, userLevel));
  const reads = (await fetchEntityRows('NotificationRead'))
    .filter((r) => r.owner_user_id === user.uid)
    .map((r) => String(r.notification_id || ''));

  const regular = rows.map((n) => ({
    id: n.id,
    type: n.type || 'general',
    title: n.title,
    message: n.message || '',
    isRead: reads.includes(String(n.id)),
    sentAt: n.sent_at || n.created_date,
    linkUrl: n.link_url || '',
    imageUrl: n.image_url || '',
    sourceType: n.source_type || '',
    sourceId: n.source_id || '',
    youtubeUrl: n.youtube_url || '',
  }));

  // 숙제 알림 — 미완료 숙제를 항상 최신 상태로 계산(별도 크론 없음, 읽음만 저장)
  let homework = [];
  try {
    const [assignments, records] = await Promise.all([fetchEntityRows('HomeworkAssignment'), fetchUserRecords(user.uid)]);
    homework = buildHomeworkNotifications(assignments, { ...records, nowMs: Date.now() }, user.uid).map((n) => ({
      ...n,
      isRead: reads.includes(String(n.id)),
    }));
  } catch (e) {
    homework = [];
  }

  let list = [...homework, ...regular].sort(
    (a, b) => new Date(b.sentAt || 0).getTime() - new Date(a.sentAt || 0).getTime()
  );
  const filter = String(payload.filter || 'all');
  if (filter === 'unread') list = list.filter((n) => !n.isRead);
  else if (filter === 'event') list = list.filter((n) => n.type === 'event');
  else if (filter === 'general') list = list.filter((n) => n.type === 'general');
  else if (filter === 'homework') list = list.filter((n) => n.type === 'homework');

  const unreadCount = list.filter((n) => !n.isRead).length;
  return { ok: true, notifications: list, unreadCount, unread: unreadCount };
}

async function markNotificationRead(payload = {}) {
  const user = requireUser();
  const id = String(payload.notification_id || payload.notificationId || '');
  if (!id) return { ok: false, error: 'notification_id_required' };
  const rows = await fetchEntityRows('NotificationRead');
  if (!rows.some((r) => r.owner_user_id === user.uid && r.notification_id === id)) {
    await createEntityApi('NotificationRead').create({ owner_user_id: user.uid, notification_id: id, read_at: nowIso() });
  }
  return { ok: true };
}

async function markAllNotificationsRead(payload = {}) {
  const user = requireUser();
  const all = await getMyNotifications();
  for (const n of all.notifications || []) {
    await markNotificationRead({ notification_id: n.id });
  }
  return { ok: true };
}

async function markNewsNotificationsRead(payload = {}) {
  return markAllNotificationsRead(payload);
}

/* ─────────────────────────── 리뷰 ─────────────────────────── */

async function getPublicReviews(payload = {}) {
  const rows = (await fetchEntityRows('Review')).filter((r) => r.status !== 'hidden');
  let list = rows;
  if (payload.review_scope) list = list.filter((r) => r.review_scope === payload.review_scope);
  if (payload.game_type) list = list.filter((r) => r.game_type === payload.game_type);
  if (payload.rating) list = list.filter((r) => num(r.rating) === num(payload.rating));
  if (payload.search) {
    const q = String(payload.search).toLowerCase();
    list = list.filter((r) => `${r.title} ${r.content}`.toLowerCase().includes(q));
  }
  const sorted = list.sort((a, b) => {
    if (payload.sort === 'rating') return num(b.rating) - num(a.rating);
    return String(b.created_date).localeCompare(String(a.created_date));
  });
  const limit = num(payload.limit) || 20;
  const page = num(payload.page) || 1;
  const slice = sorted.slice((page - 1) * limit, page * limit);
  return {
    ok: true,
    reviews: slice.map((r) => ({
      id: r.id,
      rating: num(r.rating),
      title: r.title || '',
      content: r.content || '',
      author_name: r.author_name || '학습자',
      created_date: r.created_date,
      helpful_count: num(r.helpful_count),
      review_scope: r.review_scope || 'site',
      game_type: r.game_type || '',
    })),
    total: sorted.length,
    has_more: page * limit < sorted.length,
  };
}

async function getReviewSummary() {
  const rows = (await fetchEntityRows('Review')).filter((r) => r.status !== 'hidden');
  const avg = rows.length ? rows.reduce((s, r) => s + num(r.rating), 0) / rows.length : 0;
  return { ok: true, summary: { count: rows.length, average: Math.round(avg * 10) / 10, distribution: {} } };
}

async function submitReview(payload = {}) {
  const user = requireUser();
  const rating = num(payload.rating);
  if (rating < 1 || rating > 5) return { ok: false, error: 'invalid_rating' };
  const saved = await createEntityApi('Review').create({
    rating,
    title: String(payload.title || '').slice(0, 80),
    content: String(payload.content || '').slice(0, 1000),
    review_scope: payload.review_scope || 'site',
    game_type: payload.game_type || '',
    owner_user_id: user.uid,
    author_name: (await displayNameOf(user.uid)) || user.email,
    status: 'published',
  });
  return { ok: true, review_id: saved.id };
}

async function submitReviewReport(payload = {}) {
  const user = requireUser();
  await createEntityApi('ReviewReport').create({
    review_id: payload.review_id,
    reason_type: payload.reason_type || 'etc',
    description: payload.description || '',
    owner_user_id: user.uid,
    status: 'pending',
  });
  return { ok: true };
}

async function manageReview(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const rows = await fetchEntityRows('Review');
  const hit = rows.find((r) => r.id === payload.review_id);
  if (!hit) return { ok: false, error: 'not_found' };
  await createEntityApi('Review').update(hit.id, { status: payload.action === 'hide' ? 'hidden' : 'published', moderation_note: payload.moderation_note || '' });
  return { ok: true };
}

async function manageReviewReport(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  await createEntityApi('ReviewReport').update(payload.report_id, { status: payload.action || 'resolved', admin_note: payload.admin_note || '' });
  return { ok: true };
}

async function reportExamReview(payload = {}) {
  return submitReviewReport(payload);
}

async function manageExamReview() {
  return { ok: true };
}

async function getExamReviews() {
  return { ok: true, reviews: [] };
}

async function submitExamReview() {
  return { ok: true };
}

/* ─────────────────────────── 프로필 · 동의 · 방문 ─────────────────────────── */

async function saveUserProfile(payload = {}) {
  const user = requireUser();
  const profiles = createEntityApi('UserProfile');
  const rows = await fetchEntityRows('UserProfile');
  const hit = rows.find(
    (r) => r.owner_user_id === user.uid || r.user_id === user.uid || r.created_by_id === user.uid || r.id === user.uid
  );
  const incoming = payload.profileData || payload.profile || payload;
  const data = {
    ...(incoming || {}),
    user_id: user.uid,
    owner_user_id: user.uid,
    created_by_id: hit?.created_by_id || user.uid,
    display_name: incoming?.nickname || incoming?.display_name || hit?.display_name || user.displayName || user.email,
  };
  if (hit) {
    await profiles.update(hit.id, data);
    return { ok: true, profile: { id: hit.id, ...data } };
  }
  const saved = await profiles.create(data);
  return { ok: true, profile: { id: saved.id, ...data } };
}

async function recordUserConsent(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: true };
  await createEntityApi('UserConsent').create({
    owner_user_id: user.uid,
    consent_source: payload.consent_source || 'email_signup',
    terms_agreed: payload.terms_agreed !== false,
    privacy_agreed: payload.privacy_agreed !== false,
    agreed_at: nowIso(),
  });
  return { ok: true };
}

async function trackVisitorSession(payload = {}) {
  try {
    await createEntityApi('VisitorSession').create({ ...payload, visited_at: nowIso(), path: payload.path || window.location.hash });
  } catch (e) {
    /* noop */
  }
  return { ok: true };
}

async function trackVisitorPresence(payload = {}) {
  return { ok: true };
}

async function trackAttributionEvent() {
  return { ok: true };
}

async function saveSignupAttribution(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: true };
  try {
    await createEntityApi('UserSignupAttribution').create({ ...payload, owner_user_id: user.uid, created_at: nowIso() });
  } catch (e) {
    /* noop */
  }
  return { ok: true };
}

/* ─────────────────────────── 고객지원 · 설문 ─────────────────────────── */

async function submitSupportInquiry(payload = {}) {
  const user = currentUser();
  const saved = await createEntityApi('SupportInquiry').create({
    ...payload,
    owner_user_id: user?.uid || '',
    owner_email: user?.email || payload.email || '',
    status: 'open',
    created_at: nowIso(),
  });
  return { ok: true, inquiry_id: saved.id };
}

async function getMyInquiries() {
  const user = currentUser();
  if (!user) return { ok: true, inquiries: [] };
  const rows = (await fetchEntityRows('SupportInquiry')).filter((r) => r.owner_user_id === user.uid);
  return { ok: true, inquiries: rows };
}

async function submitBugReport(payload = {}) {
  const user = currentUser();
  const saved = await createEntityApi('BugReport').create({ ...payload, owner_user_id: user?.uid || '', status: 'open', created_at: nowIso() });
  return { ok: true, report_id: saved.id };
}

async function listSurveys() {
  const rows = await fetchEntityRows('Survey');
  return { ok: true, surveys: rows };
}

async function getSurveyState(payload = {}) {
  const rows = await fetchEntityRows('Survey');
  return { ok: true, survey: rows.find((s) => s.slug === payload.slug) || null };
}

async function submitSurveyResponse(payload = {}) {
  const user = currentUser();
  await createEntityApi('SurveyResponse').create({ ...payload, owner_user_id: user?.uid || '', created_at: nowIso() });
  return { ok: true };
}

async function getPricingData() {
  const tiers = await fetchEntityRows('PricingTier');
  return {
    ok: true,
    tiers: tiers.length
      ? tiers
      : [
          { id: 'free', name: '무료', price_krw: 0, features: ['모든 게임 무료 이용', '학습 기록 저장'] },
          { id: 'premium', name: '프리미엄', price_krw: 9900, features: ['광고 없음', '모의고사 전체 열람'] },
        ],
  };
}

async function createPaymentOrder() {
  return { ok: false, error: 'payment_not_configured' };
}

async function searchFaqKnowledge(payload = {}) {
  const rows = await fetchEntityRows('FaqKnowledge');
  const q = String(payload.query || '').toLowerCase();
  const hits = rows.filter((r) => `${r.question} ${r.answer}`.toLowerCase().includes(q)).slice(0, 5);
  return { ok: true, results: hits };
}

async function getQnaStats() {
  return { ok: true, stats: { total: (await fetchEntityRows('SupportInquiry')).length } };
}

/* ─────────────────────────── 레벨테스트/학습 ─────────────────────────── */

/* ─────────────────────────── 학습 성장 분석 (V2) ─────────────────────────── */

const GROWTH_AUDIENCES = new Set(['learner', 'all', 'internal']);

async function loadGrowthSources() {
  const [sessions, users, profiles, statuses, tags] = await Promise.all([
    fetchEntityRows('GameSession'),
    fetchEntityRows('User'),
    fetchEntityRows('UserProfile'),
    fetchEntityRows('UserAccountStatus'),
    fetchEntityRows('AnalyticsUserTag'),
  ]);
  return { sessions, users, profiles, statuses, tags };
}

function classifyGrowthUser(user, tag) {
  if (tag && tag.user_type === 'internal') return { userType: 'internal', source: 'tag' };
  if (tag && tag.user_type === 'learner') return { userType: 'learner', source: 'tag' };
  if (user && user.role === 'admin') return { userType: 'internal', source: 'role' };
  return { userType: 'learner', source: 'default' };
}

/** 회차(차시)별 전체 평균 — 1회차…10회차+(11회 이상 통합) */
function buildOrdinalSeries(validByUser) {
  const buckets = new Map();
  for (const uid of Object.keys(validByUser || {})) {
    const arr = [...(validByUser[uid] || [])].sort((a, b) => {
      const at = new Date(a.started_at || a.created_date || 0).getTime();
      const bt = new Date(b.started_at || b.created_date || 0).getTime();
      return at - bt;
    });
    arr.forEach((s, i) => {
      const ord = i + 1 > 10 ? 10 : i + 1;
      if (!buckets.has(ord)) buckets.set(ord, { scores: [], accs: [], students: new Set(), sessions: 0 });
      const b = buckets.get(ord);
      b.scores.push(Number(s.score_percent));
      b.accs.push(Number(s.accuracy_percent));
      b.students.add(uid);
      b.sessions += 1;
    });
  }
  const avg = (list) => {
    const vals = list.filter((v) => Number.isFinite(v));
    return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
  };
  return [...buckets.keys()]
    .sort((a, b) => a - b)
    .map((ord) => {
      const b = buckets.get(ord);
      return {
        ordinal: ord,
        label: ord >= 10 ? '10회차+' : `${ord}회차`,
        avgScore: avg(b.scores),
        avgAcc: avg(b.accs),
        students: b.students.size,
        sessions: b.sessions,
      };
    });
}

async function getAdminGrowthAnalytics(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const audience = GROWTH_AUDIENCES.has(String(payload.audience)) ? String(payload.audience) : 'learner';
  const { sessions, users, profiles, statuses, tags } = await loadGrowthSources();

  const userMap = {};
  for (const u of users) userMap[String(u.id)] = u;
  const profileMap = {};
  for (const p of profiles) {
    const uid = String(p.owner_user_id || p.created_by_id || p.user_id || '');
    if (uid && !profileMap[uid]) profileMap[uid] = p;
  }
  const statusMap = {};
  for (const s of statuses) statusMap[String(s.owner_user_id)] = s;
  const tagMap = {};
  for (const t of tags) tagMap[String(t.owner_user_id)] = t;

  const sessionsByUser = {};
  for (const s of sessions) {
    if (s.completion_status && s.completion_status !== 'completed') continue;
    const uid = String(effectiveOwnerId(s) || '');
    if (!uid) continue;
    if (!sessionsByUser[uid]) sessionsByUser[uid] = [];
    sessionsByUser[uid].push(s);
  }

  const classified = {};
  const audienceCounts = { learner: 0, internal: 0 };
  for (const uid of Object.keys(sessionsByUser)) {
    const c = classifyGrowthUser(userMap[uid] || {}, tagMap[uid] || null);
    classified[uid] = c;
    if (c.userType === 'internal') audienceCounts.internal += 1;
    else audienceCounts.learner += 1;
  }
  const included = (uid) => {
    if (audience === 'all') return true;
    const t = classified[uid] && classified[uid].userType;
    return audience === 'learner' ? t === 'learner' : t === 'internal';
  };

  const rows = [];
  const growths = [];
  const validByUser = {};
  for (const uid of Object.keys(sessionsByUser)) {
    if (!included(uid)) continue;
    const arr = sessionsByUser[uid];
    const g = computeUserGrowth(arr);
    growths.push(g);
    validByUser[uid] = arr.filter(isValidGrowthSession);

    const u = userMap[uid] || {};
    const p = profileMap[uid] || {};
    const st = statusMap[uid] || {};
    const c = classified[uid] || { userType: 'learner', source: 'default' };
    const games = new Set();
    const difficulties = new Set();
    for (const s of arr) {
      const list = Array.isArray(s.game_types) ? s.game_types : [s.game_type].filter(Boolean);
      list.forEach((gm) => games.add(String(gm)));
      if (s.difficulty) difficulties.add(String(s.difficulty));
    }
    rows.push({
      userId: uid,
      name: p.nickname || u.full_name || p.display_name || (u.email ? maskEmail(u.email) : '학습자'),
      email: u.email || '',
      country: p.country_code || u.country_code || '',
      level: st.current_level || p.level || '',
      userType: c.userType,
      userTypeSource: c.source,
      games: [...games],
      difficulties: [...difficulties],
      totalPlays: g.totalPlays,
      learningDays: g.learningDays,
      firstDate: g.firstDate,
      lastDate: g.lastDate,
      periodDays: g.periodDays,
      baselineScore: g.baseline.avgScore,
      currentScore: g.current.avgScore,
      scoreChange: g.scoreChange,
      baselineAcc: g.baseline.avgAcc,
      currentAcc: g.current.avgAcc,
      accChange: g.accChange,
      baselineSecPerQ: g.baseline.avgSecPerQ,
      currentSecPerQ: g.current.avgSecPerQ,
      secChange: g.secChange,
      status: g.status,
      ceiling: g.ceiling,
      comparableGroups: g.comparableGroups,
      confidence: g.confidence,
    });
  }
  rows.sort((a, b) => String(b.lastDate || '').localeCompare(String(a.lastDate || '')));

  return {
    ok: true,
    audience,
    audienceCounts,
    overview: computeCohortOverview(growths),
    weeklySeries: buildWeeklySeries(validByUser),
    ordinalSeries: buildOrdinalSeries(validByUser),
    playBins: buildPlayBinStats(growths),
    rows,
    totalMembers: users.length,
    generatedAt: nowIso(),
  };
}

async function getGrowthReport(payload = {}) {
  const me = requireUser();
  let targetId = String(payload.userId || me.uid);
  let targetName = me.full_name || me.email || '학습자';
  if (targetId !== String(me.uid)) {
    if (!isAdmin()) return { ok: false, error: 'forbidden' };
    const [users, profiles] = await Promise.all([fetchEntityRows('User'), fetchEntityRows('UserProfile')]);
    const u = users.find((x) => String(x.id) === targetId) || null;
    const p = profiles.find((x) => String(x.owner_user_id || x.user_id || '') === targetId) || null;
    targetName = (p && (p.nickname || p.display_name)) || (u && (u.full_name || u.email)) || '학습자';
  }
  const all = await fetchEntityRows('GameSession');
  const sessions = all.filter(
    (s) => String(effectiveOwnerId(s) || '') === targetId && (!s.completion_status || s.completion_status === 'completed')
  );
  const growth = computeUserGrowth(sessions);
  return {
    ok: true,
    name: targetName,
    growth,
    timeline: buildTimeline(sessions),
    periods: computePeriodSummaries(growth, sessions),
  };
}

async function manageAnalyticsUserTag(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const targetId = String(payload.target_user_id || '');
  if (!targetId) return { ok: false, error: 'target_required' };
  const api = createEntityApi('AnalyticsUserTag');
  const rows = (await fetchEntityRows('AnalyticsUserTag')).filter((t) => t.owner_user_id === targetId);
  if (payload.action === 'clear') {
    for (const r of rows) await api.delete(r.id);
    invalidate('AnalyticsUserTag');
    return { ok: true, cleared: true };
  }
  const userType = payload.user_type === 'internal' ? 'internal' : 'learner';
  if (rows.length) {
    await api.update(rows[0].id, { user_type: userType, updated_at: nowIso() });
  } else {
    await api.create({ owner_user_id: targetId, user_type: userType, created_at: nowIso() });
  }
  invalidate('AnalyticsUserTag');
  return { ok: true, user_type: userType };
}

/* ─────────────────────────── 숙제(학습 과제) ─────────────────────────── */

async function loadHomeworkSources() {
  const [assignments, sessions, escapePlays, progress, users, profiles] = await Promise.all([
    fetchEntityRows('HomeworkAssignment'),
    fetchEntityRows('GameSession'),
    fetchEntityRows('EscapePlayLog'),
    fetchEntityRows('TextbookLearningProgress'),
    fetchEntityRows('User'),
    fetchEntityRows('UserProfile'),
  ]);
  return { assignments, sessions, escapePlays, progress, users, profiles };
}

function homeworkStudents(users, profiles) {
  const nameByUser = new Map();
  for (const p of profiles) {
    const uid = String(p.owner_user_id || p.user_id || '');
    const name = p.nickname || (p.display_name && !String(p.display_name).includes('@') ? p.display_name : '');
    if (uid && name) nameByUser.set(uid, name);
  }
  return users
    .filter((u) => u && u.role !== 'admin' && !isAdminAccountEmail(u.email))
    .map((u) => {
      const uid = String(u.id);
      return { id: uid, name: nameByUser.get(uid) || u.full_name || (u.email ? maskEmail(u.email) : '학습자'), email: u.email || '' };
    });
}

function isAdminAccountEmail(email) {
  return ['henry88587113@gmail.com', 'admin@malmunclick.com'].includes(String(email || '').toLowerCase());
}

async function manageHomework(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const action = String(payload.action || 'create');
  const api = createEntityApi('HomeworkAssignment');
  if (action === 'delete') {
    const id = String(payload.id || '');
    if (!id) return { ok: false, error: 'id_required' };
    await api.delete(id);
    invalidate('HomeworkAssignment');
    return { ok: true, deleted: true };
  }
  if (action === 'close' || action === 'reopen') {
    const id = String(payload.id || '');
    if (!id) return { ok: false, error: 'id_required' };
    await api.update(id, { status: action === 'close' ? 'closed' : 'active' });
    invalidate('HomeworkAssignment');
    return { ok: true };
  }
  const draft = payload.assignment || payload;
  const check = validateHomeworkDraft(draft);
  if (!check.ok) return { ok: false, error: 'validation_error', errors: check.errors };
  const me = currentUser();
  const normalized = normalizeHomeworkDraft(draft, { createdBy: me ? me.uid : '' });
  if (action === 'update') {
    const id = String(payload.id || '');
    if (!id) return { ok: false, error: 'id_required' };
    await api.update(id, normalized);
    invalidate('HomeworkAssignment');
    return { ok: true, homework_id: id };
  }
  const saved = await api.create({ ...normalized, created_date: nowIso() });
  invalidate('HomeworkAssignment');
  return { ok: true, homework_id: saved.id, assignment: saved };
}

async function getAdminHomeworkDashboard() {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const { assignments, sessions, escapePlays, progress, users, profiles } = await loadHomeworkSources();
  const students = homeworkStudents(users, profiles);
  const index = indexLearningRecords({ sessions, escapePlays, textbookProgress: progress });
  const ctx = { ...index, nowMs: Date.now() };
  const list = (assignments || [])
    .slice()
    .sort((a, b) => String(b.assigned_at || b.created_date || '').localeCompare(String(a.assigned_at || a.created_date || '')));
  const summaries = list.map((a) => summarizeAssignment(a, students, ctx));

  // 학생별 미완료 현황(미완료 숙제가 있는 학생만)
  const byStudent = new Map();
  for (const sum of summaries) {
    for (const row of sum.rows) {
      if (row.status.completed) continue;
      if (!byStudent.has(row.student.id)) {
        byStudent.set(row.student.id, { student: row.student, items: [] });
      }
      byStudent.get(row.student.id).items.push({ assignment: sum.assignment, status: row.status });
    }
  }
  const incompleteRows = [...byStudent.values()]
    .map((r) => ({
      student: r.student,
      items: r.items.map((it) => ({
        assignment_id: it.assignment.id,
        title: it.assignment.title,
        kind: it.assignment.kind || 'game',
        game_code: it.assignment.game_code || '',
        game_name: it.assignment.game_code ? gameDisplayName(it.assignment.game_code) : '',
        difficulty: it.assignment.difficulty || '',
        due_at: it.assignment.due_at || '',
        status: it.status.status,
        plays: it.status.detail?.plays || 0,
        bestScore: it.status.detail?.bestScore ?? null,
      })),
      count: r.items.length,
      overdue: r.items.filter((it) => it.status.status === 'overdue').length,
    }))
    .sort((a, b) => b.count - a.count || b.overdue - a.overdue);

  return {
    ok: true,
    students,
    assignments: list,
    summaries,
    incompleteRows,
    activeCount: list.filter((a) => a.status !== 'closed').length,
    generatedAt: nowIso(),
  };
}

async function getMyHomework() {
  const user = currentUser();
  if (!user) return { ok: true, items: [], summary: { total: 0, completed: 0, incomplete: 0, completionRate: null } };
  const [assignments, records] = await Promise.all([fetchEntityRows('HomeworkAssignment'), fetchUserRecords(user.uid)]);
  const ctx = { ...records, nowMs: Date.now() };
  const list = (assignments || []).filter((a) => a.status !== 'closed' && isStudentTargeted(a, user.uid));
  const items = list.map((a) => ({ assignment: a, status: evaluateHomeworkForStudent(a, ctx) }));
  const completed = items.filter((i) => i.status.completed).length;
  return {
    ok: true,
    items,
    summary: {
      total: items.length,
      completed,
      incomplete: items.length - completed,
      overdue: items.filter((i) => i.status.status === 'overdue').length,
      completionRate: items.length ? Math.round((completed / items.length) * 100) : null,
    },
  };
}

/**
 * 숙제 독촉 알림 — 관리자가 선택한 학생에게 앱 알림(Notification)을 보낸다.
 * - 서버 함수가 없으므로 관리자 권한을 먼저 확인한 뒤 notifications 컬렉션에 저장한다.
 * - 링크는 해당 숙제의 게임/교재로 바로 이동한다.
 */
async function sendHomeworkReminder(payload = {}) {
  if (!isAdmin()) return { ok: false, error: 'forbidden' };
  const userIds = Array.from(new Set((Array.isArray(payload.user_ids) ? payload.user_ids : []).map(String).filter(Boolean)));
  const assignmentIds = Array.from(new Set((Array.isArray(payload.assignment_ids) ? payload.assignment_ids : []).map(String).filter(Boolean)));
  if (!userIds.length) return { ok: false, error: 'recipients_required' };
  const assignments = await fetchEntityRows('HomeworkAssignment');
  const picked = assignments.filter((a) => assignmentIds.includes(String(a.id)));
  const target = picked.length ? picked : assignments.filter((a) => a.status !== 'closed');
  if (!target.length) return { ok: false, error: 'homework_not_found' };
  const title = String(payload.title || '').trim() || (target.length === 1 ? `[숙제 안내] ${target[0].title}` : `[숙제 안내] ${target.length}개 숙제`);
  const message =
    String(payload.message || '').trim() ||
    target
      .slice(0, 4)
      .map((a) => `· ${a.title}${a.due_at ? ` (마감 ${new Date(a.due_at).toLocaleDateString('ko-KR')})` : ''}`)
      .join('\n') +
      '\n아직 완료하지 않았다면 지금 바로 해 주세요.';
  const linkUrl = target.length === 1 ? homeworkLink(target[0]) : '/my-learning';
  const api = createEntityApi('Notification');
  let sent = 0;
  for (const uid of userIds) {
    await api.create({
      type: 'homework',
      title,
      message,
      target_type: 'individual',
      target_user_ids: [uid],
      link_url: linkUrl,
      status: 'sent',
      sent_at: nowIso(),
      source_type: 'homework_reminder',
      source_id: target.length === 1 ? String(target[0].id) : '',
      created_by: currentUser()?.uid || '',
    });
    sent += 1;
  }
  invalidate('Notification');
  return { ok: true, sent_count: sent, title };
}

async function recordEscapePlay(payload = {}) {
  const user = requireUser();
  await createEntityApi('EscapePlayLog').create({
    owner_user_id: user.uid,
    player_name: String(payload.player_name || ''),
    course: String(payload.course || ''),
    mode: String(payload.mode || 'solo'),
    escaped: payload.escaped !== false,
    score: num(payload.score),
    doors_opened: num(payload.doors_opened),
    duration_ms: num(payload.duration_ms),
    room_code: String(payload.room_code || ''),
    players_count: num(payload.players_count) || 1,
    played_at: payload.played_at || nowIso(),
  });
  invalidate('EscapePlayLog');
  return { ok: true };
}

async function getAdminListenRepeatAnalytics() {
  return { ok: true, stats: {} };
}

async function getAdminMemberLearningHistory() {
  return { ok: true, members: [] };
}

async function getAdminPartnerData() {
  return { ok: true, partners: [] };
}

async function submitPartnerApplication(payload = {}) {
  const user = currentUser();
  await createEntityApi('PartnerApplication').create({ ...payload, owner_user_id: user?.uid || '', status: 'pending', created_at: nowIso() });
  return { ok: true };
}

async function getPartnerDashboard() {
  return { ok: true, referrals: [], stats: {} };
}

async function claimPartnerReferral() {
  return { ok: true };
}

async function trackPartnerClick() {
  return { ok: true };
}

async function getMyStudentCardStatus() {
  return { ok: true, status: 'none', card: null };
}

async function getMyCertificates() {
  return { ok: true, certificates: [] };
}

async function issueMyCertificate() {
  return { ok: false, error: 'certificate_requires_admin_issue' };
}

async function verifyCertificate(payload = {}) {
  return { ok: false, code: payload.code || '', valid: false, error: 'not_found' };
}

async function analyzeImageForWords() {
  return { ok: false, error: 'ai_not_available' };
}

async function initialConsonantAIStart(payload = {}) {
  // 구버전(Base44) initialConsonantAIStart 이식 — 이식 단어 DB 1,700개(활성 1,661개)·테마 11종에서
  // 난이도(초보자/중·고급자)와 주제(선택)로 10문제를 뽑는다. 초성(unique) 그룹 기준, 정답 미포함.
  const user = currentUser();
  if (!user) return { ok: false, error: 'unauthenticated' };
  const difficulty = String(payload.difficulty || '').trim() || 'BEGINNER';
  if (!INITIAL_CONSONANT_LEVELS.includes(difficulty)) {
    return { ok: false, error: 'invalid_difficulty' };
  }
  const theme = String(payload.theme || '').trim();
  const bank = await loadInitialConsonantBank();
  if (!bank) return { ok: false, error: 'no_active_words' };
  const pool = filterInitialConsonantPool(bank.words, { level: difficulty, theme });
  if (!pool.length) return { ok: false, error: 'no_active_words' };
  const questions = buildInitialConsonantSession(pool, 10);
  if (!questions.length) return { ok: false, error: 'no_active_words' };
  return {
    ok: true,
    enabled: true,
    difficulty,
    theme: theme || 'all',
    total: questions.length,
    questions,
  };
}

async function initialConsonantAIJudge(payload = {}) {
  // 외부 사전·LLM 없이 이식 단어 DB 만으로 판정한다(정답 단어 미노출).
  const user = currentUser();
  if (!user) return { ok: false, error: 'unauthenticated' };
  const code = String(payload.question_code || '').trim();
  const answer = String(payload.answer || '').trim().slice(0, 40);
  if (!code) return { ok: false, error: 'missing_question_code' };
  if (!answer) return { ok: false, error: 'missing_answer' };
  const bank = await loadInitialConsonantBank();
  if (!bank) return { ok: false, error: 'judge_error', judge_version: INITIAL_CONSONANT_JUDGE_VERSION };
  const result = judgeInitialConsonant(bank.words, code, answer);
  if (result.ok === false) {
    return { ok: false, error: result.error, judge_version: INITIAL_CONSONANT_JUDGE_VERSION };
  }
  return {
    ok: true,
    is_correct: result.is_correct,
    judge_version: INITIAL_CONSONANT_JUDGE_VERSION,
    judge_reason: result.reason,
  };
}

async function initialConsonantAIAsk(payload = {}) {
  // 구버전의 LLM 힌트 호출 대신 규칙 기반 힌트(힌트1~3 회전·주제·글자 수) — 유료 API 호출 0.
  // 정답/철자/초성/첫글자 직접 요구는 즉시 차단(DENIED, countable=false).
  const user = currentUser();
  if (!user) return { ok: false, error: 'unauthenticated' };
  const code = String(payload.question_code || '').trim();
  const question = String(payload.question || '').trim();
  if (!code) return { ok: false, error: 'missing_question_code' };
  if (!question) return { ok: false, error: 'missing_question' };
  const bank = await loadInitialConsonantBank();
  if (!bank) return { ok: false, error: 'question_not_found' };
  return buildInitialConsonantAskReply(bank.words, code, question, Number(payload.ask_number) || 0);
}

async function sentenceChainAIAsk() {
  return { ok: false, error: 'ai_not_available' };
}

async function getSentenceChainScenarios(payload = {}) {
  // 구버전(Base44) 함수와 같은 데이터(shared/sentenceChainPilotData 20개 시나리오)를 그대로 쓴다.
  if (!isSentenceChainPilotEnabled()) return { ok: false, error: 'pilot_disabled' };
  if (!currentUser()) return { ok: false, error: 'unauthenticated' };
  const difficulty = String(payload?.difficulty || '').trim().toLowerCase();
  if (difficulty !== 'intermediate' && difficulty !== 'advanced') {
    return { ok: false, error: 'invalid_difficulty' };
  }
  const scenarios = getScenariosByDifficulty(difficulty);
  if (!scenarios.length) return { ok: false, error: 'no_scenarios' };
  const shuffled = [...scenarios];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return {
    ok: true,
    enabled: true,
    difficulty,
    total: shuffled.length,
    scenarios: shuffled.map(toPublicScenarioDTO),
  };
}

/* ─────────────────────────── 디스패처 ─────────────────────────── */

const HANDLERS = {
  getPracticeTypingQuestions,
  getVerbTypingSampleQuestions,
  getSentenceTransformSets: getSentenceTransformSetsFn,
  getV6ChoiceQuestions,
  judgeFillBlankAnswer: (p) => judgeFillBlank(p.question_code, p.selected_answer),
  judgeListeningAnswer: (p) => judgeListening(p.question_code, p.selected_answer),
  judgeTikitakaAnswer: (p) => judgeTikitaka(p.question_code, p.selected_answer),
  judgeDictationAnswer: (p) => judgeDictation(p.question_code, p.user_answer),
  judgeWrongSentenceAnswer: (p) => judgeWrongSentence(p.question_code, p.selected_answer || p.selected_option || p.user_answer),
  judgeImageSceneAnswer: (p) => judgeSceneAnswer(p.question_code, p.user_answer || p.selected_sentence || ''),
  judgeImageChoiceAnswer: (p) => judgeImageChoice(p.question_code, p.selected_option_id),
  getWordMatchQuestions,
  judgeWordMatchPair,
  getWordMatchAnswerKey,
  getWordPuzzle,
  judgeWordPuzzleAnswer,
  getWordPuzzleAnswerKey,
  startWordRushSession,
  submitWordRushWord,
  resolveWordRushEntry,
  finishWordRushSession,
  saveGameResult,
  getGameRanking,
  getPublicRanking,
  getLearningJourney,
  saveLevelTestPreAssessment,
  getLevelTestRecommendation,
  checkGameAccess,
  getTextbookCatalog,
  getTextbookReaderAccess,
  getTextbookEngagement,
  toggleTextbookLike,
  getTextbookComments,
  createTextbookComment,
  updateTextbookComment,
  deleteTextbookComment,
  markTextbookComplete,
  toggleTextbookBookmark,
  startTextbookStudySession,
  heartbeatTextbookStudySession,
  endTextbookStudySession,
  recordTextbookPage,
  getMyTextbooks,
  getMyTextbookLearningState,
  getListenRepeatOfficialContent,
  getListenRepeatBookCovers,
  getMyListenRepeatStats,
  saveListenRepeatSession,
  startExamAttempt,
  saveExamAttemptAnswer,
  submitExamAttempt,
  getExamAttemptResult,
  examTrial,
  getExamCovers,
  getExamPaperUrl,
  getExamShareConfig,
  manageExam,
  manageTextbook,
  manageNotice,
  manageExamTrial,
  getPublicNotices,
  getPublicNotice,
  incrementNoticeView,
  getPublicVideos,
  getPublicVideo,
  manageVideoPost,
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  markNewsNotificationsRead,
  getPublicReviews,
  getReviewSummary,
  submitReview,
  submitReviewReport,
  manageReview,
  manageReviewReport,
  reportExamReview,
  manageExamReview,
  getExamReviews,
  submitExamReview,
  saveUserProfile,
  recordUserConsent,
  trackVisitorSession,
  trackVisitorPresence,
  trackAttributionEvent,
  saveSignupAttribution,
  submitSupportInquiry,
  getMyInquiries,
  submitBugReport,
  listSurveys,
  getSurveyState,
  submitSurveyResponse,
  getPricingData,
  createPaymentOrder,
  searchFaqKnowledge,
  getQnaStats,
  getAdminTextbookLearningStats,
  getAdminGrowthAnalytics,
  getGrowthReport,
  manageAnalyticsUserTag,
  manageHomework,
  getAdminHomeworkDashboard,
  getMyHomework,
  sendHomeworkReminder,
  recordEscapePlay,
  getAdminListenRepeatAnalytics,
  getAdminMemberLearningHistory,
  getAdminPartnerData,
  submitPartnerApplication,
  getPartnerDashboard,
  claimPartnerReferral,
  trackPartnerClick,
  getMyStudentCardStatus,
  getMyCertificates,
  issueMyCertificate,
  verifyCertificate,
  analyzeImageForWords,
  initialConsonantAIStart,
  initialConsonantAIAsk,
  initialConsonantAIJudge,
  sentenceChainAIAsk,
  getSentenceChainScenarios,
};

/** 미구현 함수는 화면이 깨지지 않도록 안전한 기본값을 돌려준다. */
const FALLBACK = { ok: true, items: [], list: [], data: [], total: 0 };

export async function invokeLocalFunction(name, payload = {}) {
  const handler = HANDLERS[name];
  if (!handler) {
    if (import.meta.env.DEV) console.warn(`[local-functions] 미구현 함수: ${name}`);
    return { ...FALLBACK, function: name };
  }
  try {
    return await handler(payload || {});
  } catch (error) {
    console.error(`[local-functions] ${name} 실패`, error);
    const status = error?.status || 500;
    const err = new Error(error?.message || 'function_failed');
    err.status = status;
    throw err;
  }
}

export { invalidate, createEntityApi, nowIso, normalizeKo };
