/**
 * functions.js — Base44 서버 함수(base44/functions/*, 157개)를 브라우저에서 대체한다.
 *
 * Firebase Spark(무료)는 Cloud Functions 를 배포할 수 없으므로, 원본과 같은 응답 계약을
 * 유지하면서 Firestore(읽기/쓰기)와 정적 문제 뱅크로 같은 일을 한다.
 * 채점·출제는 questions.js 가 맡고, 사용자 데이터(학습 기록·랭킹·교재·모의고사·공지·관리자 CRUD)는
 * Firestore 문서로 저장된다.
 */
import { auth } from '@/lib/firebase';
import { createEntityApi, fetchEntityRows, invalidate } from './db';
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
  BANK,
} from './questions';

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
  let questions = [];
  try {
    questions = builder(level, count);
  } catch (e) {
    return { ok: false, error: 'question_build_failed' };
  }
  if (gameType === 'sentence_transform') {
    return { ok: true, sets: questions, availableCount: questions.length };
  }
  if (!questions.length) return { ok: true, questions: [], availableCount: 0, error: 'no_active_questions' };
  if (gameType === 'image_word_typing') {
    return { ok: true, questions, availableCount: questions.length };
  }
  if (questions.length < count) {
    return { ok: true, questions: [], availableCount: questions.length, error: 'not_enough_active_questions' };
  }
  return { ok: true, questions, availableCount: questions.length };
}

async function getVerbTypingSampleQuestions(payload = {}) {
  const level = String(payload.difficulty || payload.level || 'beginner').toLowerCase();
  const questions = buildVerbTypingQuestions(level, 10).map((q) => ({
    question_code: q.question_code,
    verb_prompt: q.verb_prompt,
    correct_answer: q.correct_answer,
    accepted_answers: q.accepted_answers,
    level,
  }));
  return { ok: true, questions, availableCount: questions.length };
}

async function getSentenceTransformSetsFn(payload = {}) {
  const sets = buildSentenceTransformSets(String(payload.difficulty || 'beginner'));
  return { ok: true, sets, availableCount: sets.length };
}

async function getV6ChoiceQuestions(payload = {}) {
  const level = String(payload.difficulty || 'intermediate');
  const questions = buildV6ChoiceQuestions(level === 'advanced' ? 'advanced' : 'intermediate', 10);
  return { ok: true, questions, availableCount: questions.length };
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

async function markTextbookComplete(payload = {}) {
  const user = requireUser();
  const progress = createEntityApi('TextbookLearningProgress');
  const rows = await fetchEntityRows('TextbookLearningProgress');
  const hit = rows.find((r) => r.owner_user_id === user.uid && r.textbook_id === payload.textbook_id);
  if (hit) {
    await progress.update(hit.id, { completed: true, completed_at: nowIso() });
    return { ok: true };
  }
  await progress.create({ owner_user_id: user.uid, textbook_id: payload.textbook_id, completed: true, completed_at: nowIso() });
  return { ok: true };
}

async function getMyTextbooks() {
  const user = currentUser();
  if (!user) return { ok: true, books: [] };
  const rows = await fetchEntityRows('TextbookLearningProgress');
  return { ok: true, books: rows.filter((r) => r.owner_user_id === user.uid) };
}

async function getMyTextbookLearningState() {
  const user = currentUser();
  if (!user) return { ok: true, state: {} };
  const rows = await fetchEntityRows('TextbookLearningProgress');
  const state = {};
  rows
    .filter((r) => r.owner_user_id === user.uid)
    .forEach((r) => {
      state[r.textbook_id] = { completed: !!r.completed, progress_percent: num(r.progress_percent), completed_at: r.completed_at || '' };
    });
  return { ok: true, state };
}

/* ─────────────────────────── 학습 기록 / 랭킹 ─────────────────────────── */

async function saveGameResult(payload = {}) {
  const user = currentUser();
  if (!user) return { ok: false, error: 'auth_required' };
  const sessions = createEntityApi('GameSession');
  const answers = createEntityApi('GameAnswer');
  const learning = createEntityApi('LearningSession');
  const gameTypes = Array.isArray(payload.game_types) ? payload.game_types : [payload.gameType || payload.game_type || 'typing'];
  const session = await sessions.create({
    owner_user_id: user.uid,
    owner_email: user.email,
    game_types: gameTypes,
    game_type: gameTypes[0],
    difficulty: payload.difficulty || 'beginner',
    total_questions: num(payload.totalQuestions || payload.total_questions),
    correct_count: num(payload.correctCount || payload.correct_count),
    wrong_count: num(payload.wrongCount || payload.wrong_count),
    raw_score: num(payload.score || payload.raw_score),
    max_score: num(payload.maxScore || payload.max_score) || 100,
    score_percent: num(payload.scorePercent || payload.score_percent),
    accuracy_percent: num(payload.accuracyPercent || payload.accuracy_percent),
    started_at: payload.startedAt || nowIso(),
    ended_at: payload.endedAt || nowIso(),
    completion_status: 'completed',
    session_mode: 'single',
    client_session_id: payload.clientSessionId || payload.client_session_id || '',
  });
  const records = Array.isArray(payload.answerRecords) ? payload.answerRecords : [];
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
  await learning.create({
    owner_user_id: user.uid,
    source: 'game',
    game_type: gameTypes[0],
    game_types: gameTypes,
    difficulty: payload.difficulty || 'beginner',
    score: num(payload.score || payload.raw_score),
    accuracy_percent: num(payload.accuracyPercent || payload.accuracy_percent),
    total_questions: num(payload.totalQuestions || payload.total_questions),
    correct_count: num(payload.correctCount || payload.correct_count),
    played_at: payload.endedAt || nowIso(),
    session_id: session.id,
  });
  return { ok: true, session_id: session.id, ranking_eligible: true };
}

function aggregateRanking(sessions) {
  const byUser = new Map();
  for (const s of sessions) {
    const uid = s.owner_user_id;
    if (!uid) continue;
    const acc = byUser.get(uid) || { user_id: uid, points: 0, games: 0, best: 0, lastAt: '' };
    acc.points += num(s.raw_score || s.score);
    acc.games += 1;
    acc.best = Math.max(acc.best, num(s.raw_score || s.score));
    const at = s.ended_at || s.created_date || '';
    if (String(at) > String(acc.lastAt)) acc.lastAt = at;
    byUser.set(uid, acc);
  }
  return [...byUser.values()].sort((a, b) => b.points - a.points);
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
  const sessions = await fetchEntityRows('GameSession');
  const tab = payload.tab || 'overall';
  const country = String(payload.country || '');
  const rows = aggregateRanking(sessions).slice(0, 100);

  const entries = await Promise.all(
    rows.map(async (r) => {
      const profile = await profileOf(r.user_id);
      const lastAt = r.lastAt || '';
      return {
        rank: 0,
        user_id: r.user_id,
        nickname: profile?.display_name || profile?.nickname || (await displayNameOf(r.user_id)),
        profile_image_url: profile?.profile_image_url || '',
        country_code: profile?.country_code || '',
        country: profile?.country_code || '',
        level: profile?.level || '',
        score: r.points,
        points: r.points,
        games: r.games,
        play_count: r.games,
        best_score: r.best,
        achieved_at: lastAt,
        updated_at: lastAt,
      };
    })
  );

  let list = entries;
  if (tab === 'country') {
    list = country ? entries.filter((e) => e.country_code === country) : entries;
  } else if (tab === 'single') {
    list = entries;
  }
  list = list.map((e, i) => ({ ...e, rank: i + 1 }));

  const countryCount = new Map();
  entries.forEach((e) => {
    if (!e.country_code) return;
    countryCount.set(e.country_code, (countryCount.get(e.country_code) || 0) + 1);
  });

  const mine = user ? list.find((e) => e.user_id === user.uid) : null;
  const myProfile = user ? await profileOf(user.uid) : null;
  const totalPlayers = list.length;
  const myRank = mine
    ? {
        rank: mine.rank,
        score: mine.score,
        totalPlayers,
        topPercent: totalPlayers ? Math.max(1, Math.round((mine.rank / totalPlayers) * 100)) : null,
        nextScoreDiff: mine.rank > 1 ? list[mine.rank - 2].score - mine.score + 1 : null,
        playCount: mine.play_count,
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
    awaitingCountry: tab === 'country' && !country,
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
  const rows = createEntityApi('LevelAssessment');
  await rows.create({ owner_user_id: user.uid, answers: payload.answers || [], assessed_at: nowIso() });
  return { ok: true };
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
  const questions = buildWordMatchQuestions(level, 10);
  return { ok: true, questions, availableCount: questions.length };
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
  const puzzle = buildWordPuzzle(level);
  return { ok: true, puzzle, availableCount: 10 };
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
  const book = books.find((b) => b.id === payload.book_id || b.slug === payload.book_id) || books[0];
  if (!book) return { ok: false, error: 'book_not_found' };
  const steps = (await fetchEntityRows('ListenRepeatStep'))
    .filter((s) => s.book_id === book.id)
    .sort((a, b) => num(a.step_no) - num(b.step_no));
  if (payload.step_id) {
    const step = steps.find((s) => s.id === payload.step_id);
    if (!step) return { ok: false, error: 'step_not_found' };
    return { ok: true, allowed: true, book, step };
  }
  const pages = steps.map((s) => ({
    id: s.id,
    step_number: num(s.step_no),
    stepNumber: num(s.step_no),
    label: `PAGE ${num(s.step_no)}`,
    sentences: [String(s.korean_text || '').trim()].filter(Boolean),
    translations: [String(s.translation || '').trim()].filter(Boolean),
    korean_text: s.korean_text || '',
    translation: s.translation || '',
  }));
  return { ok: true, allowed: true, book, page_count: pages.length, pages, steps: pages };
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

async function getExams() {
  const rows = await fetchEntityRows('Exam');
  return rows;
}

async function startExamAttempt(payload = {}) {
  const user = requireUser();
  const exams = await getExams();
  const exam = exams.find((e) => e.id === payload.exam_id);
  if (!exam) return { ok: false, error: 'exam_not_found' };
  const attempts = createEntityApi('ExamAttempt');
  const existing = (await fetchEntityRows('ExamAttempt')).find(
    (a) => a.exam_id === exam.id && a.owner_user_id === user.uid && a.status === 'in_progress'
  );
  if (existing) {
    return { ok: true, attempt: existing, exam, answers: existing.answers || [], resumed: true };
  }
  const attempt = await attempts.create({
    exam_id: exam.id,
    owner_user_id: user.uid,
    status: 'in_progress',
    started_at: nowIso(),
    answers: [],
    is_level_test: !!exam.is_level_test,
  });
  return { ok: true, attempt, exam, resumed: false };
}

async function saveExamAttemptAnswer(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('ExamAttempt');
  const attempt = rows.find((a) => a.id === payload.attempt_id && a.owner_user_id === user.uid);
  if (!attempt) return { ok: false, error: 'attempt_not_found' };
  const answers = (attempt.answers || []).filter((a) => num(a.question_number) !== num(payload.question_number));
  answers.push({ question_number: num(payload.question_number), selected_choice: payload.selected_choice });
  await createEntityApi('ExamAttempt').update(attempt.id, { answers });
  return { ok: true };
}

async function submitExamAttempt(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('ExamAttempt');
  const attempt = rows.find((a) => a.id === payload.attempt_id && a.owner_user_id === user.uid);
  if (!attempt) return { ok: false, error: 'attempt_not_found' };
  const exams = await getExams();
  const exam = exams.find((e) => e.id === attempt.exam_id);
  const questions = (await fetchEntityRows('ExamQuestion'))
    .filter((q) => q.exam_id === attempt.exam_id)
    .sort((a, b) => num(a.question_number) - num(b.question_number));
  const answerMap = new Map(questions.map((q) => [num(q.question_number), q]));
  const saved = attempt.answers || [];
  let correct = 0;
  for (const a of saved) {
    const q = answerMap.get(num(a.question_number));
    if (q && String(q.correct_choice) === String(a.selected_choice)) correct += 1;
  }
  const total = questions.length || num(exam?.question_count) || 20;
  const per = total ? num(exam?.total_score) / total : 5;
  const score = Math.round(correct * (per || 5));
  await createEntityApi('ExamAttempt').update(attempt.id, {
    status: 'graded',
    submitted_at: nowIso(),
    graded_at: nowIso(),
    correct_count: correct,
    question_count: total,
    score,
    answers: saved,
  });
  return { ok: true, attempt_id: attempt.id, correct_count: correct, question_count: total, score, total_score: num(exam?.total_score) || 100 };
}

async function getExamAttemptResult(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('ExamAttempt');
  const attempt = rows.find((a) => a.id === payload.attempt_id && (a.owner_user_id === user.uid || isAdmin()));
  if (!attempt) return { ok: false, error: 'attempt_not_found' };
  const exams = await getExams();
  const exam = exams.find((e) => e.id === attempt.exam_id);
  const questions = (await fetchEntityRows('ExamQuestion'))
    .filter((q) => q.exam_id === attempt.exam_id)
    .sort((a, b) => num(a.question_number) - num(b.question_number));
  const result = buildExamResult({
    exam,
    questions,
    selections: attempt.answers || [],
    startedAt: attempt.started_at,
    submittedAt: attempt.submitted_at || attempt.graded_at,
  });
  return { ok: true, attempt, exam, result: { ...result, attempt: { ...result.attempt, id: attempt.id } } };
}

function buildExamResult({ exam, questions, selections, startedAt, submittedAt }) {
  const byNo = new Map(questions.map((q) => [num(q.question_number), q]));
  const selMap = new Map();
  for (const sel of selections || []) {
    const no = num(sel.question_number ?? sel.questionNumber);
    selMap.set(no, String(sel.selected_choice ?? sel.selectedChoice ?? ''));
  }
  const rows = [];
  let correct = 0;
  let answered = 0;
  for (const q of questions) {
    const no = num(q.question_number);
    const selected = selMap.get(no) || '';
    const isCorrect = selected !== '' && String(q.correct_choice) === selected;
    if (selected !== '') answered += 1;
    if (isCorrect) correct += 1;
    rows.push({
      question_number: no,
      prompt: q.prompt || '',
      options: q.options || [],
      selected_choice: selected,
      correct_choice: String(q.correct_choice || ''),
      is_correct: isCorrect,
      answered: selected !== '',
    });
  }
  const total = questions.length || num(exam?.question_count) || 20;
  const maxScore = num(exam?.total_score) || 100;
  const score = total ? Math.round((correct / total) * maxScore) : 0;
  const summary = {
    question_count: total,
    correct_count: correct,
    wrong_count: answered - correct,
    unanswered_count: total - answered,
    score,
    max_score: maxScore,
    score_percent: total ? Math.round((score / maxScore) * 100) : 0,
    accuracy_percent: total ? Math.round((correct / total) * 100) : 0,
  };
  return {
    attempt: {
      id: `${exam?.id || 'exam'}-trial`,
      exam_id: exam?.id,
      exam_title: exam?.title || '',
      exam_version: num(exam?.current_version) || 1,
      is_test_attempt: false,
      total_score: score,
      max_score: maxScore,
      score_percent: summary.score_percent,
      started_at: startedAt || nowIso(),
      submitted_at: submittedAt || nowIso(),
      graded_at: submittedAt || nowIso(),
    },
    exam: { id: exam?.id, title: exam?.title, round_label: exam?.round_label || '', duration_minutes: num(exam?.duration_minutes) },
    summary,
    rows,
    reveal_answers: exam?.reveal_answers !== false,
    area_stats: {},
  };
}

async function examTrial(payload = {}) {
  const action = String(payload.action || 'status');
  const exams = await getExams();
  let examId = payload.exam_id || payload.examId || '';
  if (!examId && payload.session_id) {
    const sessions = await fetchEntityRows('ExamTrialSession');
    examId = sessions.find((s) => s.id === payload.session_id)?.exam_id || '';
  }
  const exam = exams.find((e) => e.id === examId);
  if (!exam) return { ok: false, code: 'exam_not_found', error: '시험을 찾을 수 없습니다.' };
  const questions = (await fetchEntityRows('ExamQuestion'))
    .filter((q) => q.exam_id === exam.id)
    .sort((a, b) => num(a.question_number) - num(b.question_number));

  if (action === 'status') {
    return {
      ok: true,
      active: true,
      exam_id: exam.id,
      title: exam.title,
      question_count: questions.length || num(exam.question_count),
      duration_minutes: num(exam.duration_minutes) || 40,
      time_limit: { minutes: num(exam.duration_minutes) || 40, remaining_seconds: (num(exam.duration_minutes) || 40) * 60, expires_at: new Date(Date.now() + (num(exam.duration_minutes) || 40) * 60000).toISOString() },
      intro_text: exam.trial_intro_text || '회원가입 없이 실제 문제지로 1회 응시할 수 있습니다.',
    };
  }
  if (action === 'start') {
    const sessions = createEntityApi('ExamTrialSession');
    const saved = await sessions.create({
      exam_id: exam.id,
      visitor_key: payload.visitor_key || '',
      status: 'in_progress',
      started_at: nowIso(),
      answers: [],
    });
    return {
      ok: true,
      session_id: saved.id,
      exam: { id: exam.id, title: exam.title, duration_minutes: num(exam.duration_minutes) || 40 },
      paper_url: exam.pdf_file_uri || exam.webzine_url || '',
      paper: { pdf_url: exam.pdf_file_uri || '', webzine_url: exam.webzine_url || '' },
      question_count: questions.length || num(exam.question_count),
      duration_minutes: num(exam.duration_minutes) || 40,
      time_limit: { minutes: num(exam.duration_minutes) || 40, remaining_seconds: (num(exam.duration_minutes) || 40) * 60, expires_at: new Date(Date.now() + (num(exam.duration_minutes) || 40) * 60000).toISOString() },
    };
  }
  if (action === 'paper') {
    return {
      ok: true,
      paper_url: exam.pdf_file_uri || exam.webzine_url || '',
      paper: { pdf_url: exam.pdf_file_uri || '', webzine_url: exam.webzine_url || '' },
      question_count: questions.length || num(exam.question_count),
      duration_minutes: num(exam.duration_minutes) || 40,
      time_limit: { minutes: num(exam.duration_minutes) || 40, remaining_seconds: (num(exam.duration_minutes) || 40) * 60, expires_at: new Date(Date.now() + (num(exam.duration_minutes) || 40) * 60000).toISOString() },
    };
  }
  if (action === 'submit') {
    const raw = payload.selections || [];
    const selections = raw.map((sel, i) =>
      typeof sel === 'number' ? { question_number: i + 1, selected_choice: sel } : sel
    );
    const startedAt = (await fetchEntityRows('ExamTrialSession')).find((x) => x.id === payload.session_id)?.started_at || nowIso();
    const result = buildExamResult({ exam, questions, selections, startedAt, submittedAt: nowIso() });
    try {
      await createEntityApi('ExamTrialSession').update(payload.session_id, {
        status: 'completed',
        completed_at: nowIso(),
        correct_count: result.summary.correct_count,
        score: result.summary.score,
        answers: selections,
      });
    } catch (e) {
      /* 저장 실패해도 결과는 돌려준다 */
    }
    return { ok: true, result };
  }
  if (action === 'mark_signup') {
    await createEntityApi('ExamTrialSession').create({ exam_id: exam.id, visitor_key: payload.visitor_key || '', status: 'signup_clicked', created_at: nowIso() });
    return { ok: true };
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
      youtube_video_id: v.youtube_video_id || youtubeIdOf(v.youtube_url),
      thumbnail_url: v.thumbnail_url || '',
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
  const shaped = { ...hit, youtube_video_id: hit.youtube_video_id || youtubeIdOf(hit.youtube_url) };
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

async function getMyNotifications() {
  const user = currentUser();
  if (!user) return { ok: true, notifications: [], unread: 0 };
  const rows = (await fetchEntityRows('Notification')).filter((n) => !n.target_user_id || n.target_user_id === user.uid);
  const reads = (await fetchEntityRows('NotificationRead')).filter((r) => r.owner_user_id === user.uid).map((r) => r.notification_id);
  const list = rows
    .sort((a, b) => String(b.sent_at || b.created_date || '').localeCompare(String(a.sent_at || a.created_date || '')))
    .map((n) => ({
      id: n.id,
      type: n.type || 'notice',
      title: n.title,
      message: n.message || '',
      isRead: reads.includes(n.id),
      sentAt: n.sent_at || n.created_date,
      linkUrl: n.link_url || '',
      imageUrl: n.image_url || '',
      sourceType: n.source_type || '',
      sourceId: n.source_id || '',
      youtubeUrl: n.youtube_url || '',
    }));
  return { ok: true, notifications: list, unread: list.filter((n) => !n.isRead).length };
}

async function markNotificationRead(payload = {}) {
  const user = requireUser();
  const rows = await fetchEntityRows('NotificationRead');
  if (!rows.some((r) => r.owner_user_id === user.uid && r.notification_id === payload.notification_id)) {
    await createEntityApi('NotificationRead').create({ owner_user_id: user.uid, notification_id: payload.notification_id, read_at: nowIso() });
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

async function getAdminTextbookLearningStats() {
  return { ok: true, stats: {} };
}

async function getAdminGrowthAnalytics() {
  return { ok: true, series: [], summary: {} };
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

async function initialConsonantAIStart() {
  return { ok: false, error: 'ai_not_available' };
}

async function initialConsonantAIJudge() {
  return { ok: false, error: 'ai_not_available' };
}

async function sentenceChainAIAsk() {
  return { ok: false, error: 'ai_not_available' };
}

async function getSentenceChainScenarios() {
  return { ok: true, scenarios: [] };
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
