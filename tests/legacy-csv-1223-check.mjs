#!/usr/bin/env node
/**
 * legacy-csv-1223-check.mjs — 2026-12-23 구버전(Base44) CSV 3종 이식분 + 채점/초성 로직 순수 검증.
 * 브라우저·네트워크 없이 node 로 바로 돈다(vitest 대신).
 *
 *   node tests/legacy-csv-1223-check.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  gradeExamAttempt, buildExamResultPayload, toSafeExam, resolveTimeLimit, buildTimeLimitFields,
} from '../src/lib/examGrading.js';
import {
  extractInitials, filterPool, buildSessionQuestions, judgeWithBank, buildAskReply, isAskingForReveal,
} from '../src/api/initialConsonant.js';

const readJson = (p) => JSON.parse(fs.readFileSync(new URL(p, import.meta.url), 'utf8'));
const examsBundle = readJson('../public/content/kcf-bank/legacy_exams.json');
const trialSet = readJson('../public/content/kcf-bank/exam_trial_set.json');
const ic = readJson('../public/content/kcf-bank/initial_consonant.json');

let pass = 0;
const ok = (name, fn) => { fn(); pass += 1; console.log(`  ✓ ${name}`); };

/* ━━━━━━━ 1) 모의고사 23탄 ━━━━━━━ */
console.log('legacy_exams.json — 모의고사 23탄 × 20문항');
ok('시험 23개 · 문항 460개', () => {
  assert.equal(examsBundle.exams.length, 23);
  assert.equal(examsBundle.questions.length, 460);
});
ok('id 중복 없음 · 1탄~23탄 순서', () => {
  const ids = examsBundle.exams.map((e) => e.id);
  assert.equal(new Set(ids).size, 23);
  const rounds = examsBundle.exams.map((e) => Number(String(e.round_label).replace(/[^0-9]/g, '')));
  assert.deepEqual(rounds, Array.from({ length: 23 }, (_, i) => i + 1));
  assert.deepEqual(examsBundle.exams.map((e) => e.id), Array.from({ length: 23 }, (_, i) => `kcf-mock-${String(i + 1).padStart(2, '0')}`));
});
ok('시험마다 20문항(1~20 연속) · 정답 1~4 · 배점 합 100 · 해설 있음', () => {
  for (const ex of examsBundle.exams) {
    const qs = examsBundle.questions.filter((q) => q.exam_id === ex.id).sort((a, b) => a.question_number - b.question_number);
    assert.equal(qs.length, 20, `${ex.id} 문항 수`);
    assert.deepEqual(qs.map((q) => q.question_number), Array.from({ length: 20 }, (_, i) => i + 1));
    for (const q of qs) {
      assert.ok(Number.isInteger(q.correct_choice) && q.correct_choice >= 1 && q.correct_choice <= 4, `${ex.id} q${q.question_number} 정답 범위`);
      assert.ok(q.points > 0);
      assert.ok(String(q.explanation || '').trim().length > 0, `${ex.id} q${q.question_number} 해설`);
    }
    assert.equal(qs.reduce((s, q) => s + q.points, 0), 100);
    assert.ok(ex.webzine_url.startsWith('https://heyzine.com/flip-book/'), `${ex.id} 웹진 문제지`);
    assert.ok(String(ex.cover_image_url).startsWith('https://'), `${ex.id} 표지`);
    assert.equal(ex.status, 'published');
    assert.equal(ex.question_count, 20);
    assert.equal(ex.total_score, 100);
    assert.equal(ex.sort_order, Number(String(ex.round_label).replace(/[^0-9]/g, '')));
  }
});
ok('정답 분포 1~4 모두 존재 · 6탄만 해설 비공개(원본 그대로) · 체험 허용은 1탄만', () => {
  const dist = new Set(examsBundle.questions.map((q) => q.correct_choice));
  assert.deepEqual([...dist].sort(), [1, 2, 3, 4]);
  assert.deepEqual(examsBundle.exams.filter((e) => e.reveal_answers !== true).map((e) => e.round_label), ['6탄']);
  assert.deepEqual(examsBundle.exams.filter((e) => e.trial_active === true).map((e) => e.id), ['kcf-mock-01']);
  for (const ex of examsBundle.exams) assert.equal(ex.reveal_answers, ex.round_label !== '6탄');
});

/* ━━━━━━━ 2) 체험 세트 5문항 ━━━━━━━ */
console.log('exam_trial_set.json — 무료 체험 세트 5문항');
ok('1탄(kcf-mock-01) · active · 5문항 · 보기 4개 · 정답 1~4', () => {
  assert.equal(trialSet.exam_id, 'kcf-mock-01');
  assert.equal(trialSet.active, true);
  assert.equal(trialSet.questions.length, 5);
  for (const q of trialSet.questions) {
    assert.ok(String(q.prompt).trim().length > 0);
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options).size, 4);
    assert.ok(q.correct_choice >= 1 && q.correct_choice <= 4);
  }
});

/* ━━━━━━━ 3) 초성 단어 DB ━━━━━━━ */
console.log('initial_consonant.json — 초성 스무고개 단어 DB 1,700개 · 테마 11종');
ok('1,700개 · 활성 1,661개 · 테마 11종 · 난이도 2종', () => {
  assert.equal(ic.words.length, 1700);
  assert.equal(ic.total, 1700);
  assert.equal(ic.active_total, 1661);
  assert.equal(ic.words.filter((w) => w.is_active).length, 1661);
  assert.equal(ic.themes.length, 11);
  assert.deepEqual(ic.levels, ['ADVANCED_COMBINED', 'BEGINNER']);
  assert.equal(ic.words.filter((w) => w.level === 'BEGINNER').length, 700);
  assert.equal(ic.words.filter((w) => w.level === 'ADVANCED_COMBINED').length, 1000);
});
ok('코드·단어 중복 없음 · 초성 일치 · 글자 수 일치', () => {
  assert.equal(new Set(ic.words.map((w) => w.question_code)).size, 1700);
  assert.equal(new Set(ic.words.map((w) => w.normalized_word)).size, 1700);
  for (const w of ic.words) {
    assert.equal(w.initials, extractInitials(w.normalized_word), `${w.word} 초성`);
    assert.equal(w.word_length, [...w.word].length, `${w.word} 글자 수`);
    assert.ok(w.hint1 && w.hint2 && w.hint3, `${w.word} 힌트`);
    assert.ok(ic.themes.some((t) => t.name === w.theme), `${w.word} 테마`);
  }
});
ok('모든 테마에 초보자·중·고급자 활성 단어가 있다', () => {
  for (const t of ic.themes) {
    const b = filterPool(ic.words, { level: 'BEGINNER', theme: t.name });
    const a = filterPool(ic.words, { level: 'ADVANCED_COMBINED', theme: t.name });
    assert.ok(b.length > 0, `${t.name} BEGINNER`);
    assert.ok(a.length > 0, `${t.name} ADVANCED_COMBINED`);
  }
});

/* ━━━━━━━ 4) 출제·판정·힌트 로직 ━━━━━━━ */
console.log('initialConsonant.js — 출제·판정·힌트');
ok('초성 그룹 기준 10문제 · 문제마다 초성 중복 0 · 난이도 일치', () => {
  const pool = filterPool(ic.words, { level: 'BEGINNER' });
  const qs = buildSessionQuestions(pool, 10);
  assert.equal(qs.length, 10);
  assert.equal(new Set(qs.map((q) => q.initial_consonants)).size, 10);
  for (const q of qs) {
    assert.equal(q.difficulty, 'BEGINNER');
    assert.ok(q.question_code && q.initial_consonants && q.theme && q.hint1);
  }
});
ok('주제 선택 시 그 테마에서만 출제', () => {
  const pool = filterPool(ic.words, { level: 'ADVANCED_COMBINED', theme: '음식과 요리' });
  assert.ok(pool.length > 0);
  for (const w of pool) assert.equal(w.theme, '음식과 요리');
  const qs = buildSessionQuestions(pool, 10);
  for (const q of qs) assert.equal(q.theme, '음식과 요리');
});
ok('정답 판정: 대표 단어 정답 · 같은 초성 다른 단어도 정답 · 다른 초성 오답 · 사전 밖 오답 · 숫자/자모 오답', () => {
  const pool = filterPool(ic.words, { level: 'BEGINNER' });
  const rep = pool.find((w) => pool.filter((x) => x.initials === w.initials).length >= 2);
  assert.ok(rep, '같은 초성 그룹 2개 이상인 단어');
  const group = pool.filter((x) => x.initials === rep.initials);
  const other = group.find((x) => x.word !== rep.word);
  const wrongInit = pool.find((x) => x.initials !== rep.initials);

  assert.deepEqual(judgeWithBank(ic.words, rep.question_code, ` ${rep.word} `), { ok: true, is_correct: true, reason: 'correct' });
  assert.deepEqual(judgeWithBank(ic.words, rep.question_code, other.word), { ok: true, is_correct: true, reason: 'correct' });
  assert.equal(judgeWithBank(ic.words, rep.question_code, wrongInit.word).is_correct, false);
  assert.equal(judgeWithBank(ic.words, rep.question_code, '사과아아').reason, 'not_in_dictionary');
  assert.equal(judgeWithBank(ic.words, rep.question_code, `${rep.word}1`).reason, 'invalid_chars');
  assert.equal(judgeWithBank(ic.words, rep.question_code, '   ').reason, 'empty');
  assert.deepEqual(judgeWithBank(ic.words, 'NOPE', rep.word), { ok: false, error: 'question_not_found' });
});
ok('정답 누출 차단 — 정답/초성/첫글자 요구는 DENIED(카운트 미소진), 힌트 답변에도 정답 단어 없음', () => {
  const w = filterPool(ic.words, { level: 'BEGINNER' })[0];
  assert.equal(isAskingForReveal('정답 알려주세요'), true);
  assert.equal(isAskingForReveal('첫글자 뭐예요?'), true);
  assert.equal(isAskingForReveal('힌트 주세요'), false);
  const denied = buildAskReply(ic.words, w.question_code, '정답이 뭐예요?', 0);
  assert.equal(denied.verdict, 'DENIED');
  assert.equal(denied.countable, false);
  const hint = buildAskReply(ic.words, w.question_code, '힌트 주세요', 0);
  assert.equal(hint.ok, true);
  assert.equal(hint.countable, true);
  assert.ok(!String(hint.reply).includes(w.word), '답변에 정답 단어가 들어가면 안 된다');
  const len = buildAskReply(ic.words, w.question_code, '몇 글자예요?', 0);
  assert.ok(len.reply.includes(`${w.word_length}글자`));
  const theme = buildAskReply(ic.words, w.question_code, '어떤 주제예요?', 0);
  assert.ok(theme.reply.includes(w.theme));
  const rotated = [0, 1, 2].map((n) => buildAskReply(ic.words, w.question_code, '힌트 주세요', n).reply);
  assert.equal(new Set(rotated).size >= 2, true, '힌트 회전');
});

/* ━━━━━━━ 5) 모의고사 채점·결과 ━━━━━━━ */
console.log('examGrading.js — 채점·결과 payload');
const ex1 = examsBundle.exams.find((e) => e.id === 'kcf-mock-01');
const q1 = examsBundle.questions.filter((q) => q.exam_id === ex1.id).sort((a, b) => a.question_number - b.question_number);
ok('채점: 2문항 정답 + 1문항 오답 + 나머지 미응답 → 10점/100점, 정답률 10%', () => {
  const answers = [
    { question_number: 1, selected_choice: q1[0].correct_choice },
    { question_number: 2, selected_choice: q1[1].correct_choice },
    { question_number: 3, selected_choice: (q1[2].correct_choice % 4) + 1 },
  ];
  const g = gradeExamAttempt(q1, answers);
  assert.equal(g.summary.question_count, 20);
  assert.equal(g.summary.answered_count, 3);
  assert.equal(g.summary.correct_count, 2);
  assert.equal(g.summary.wrong_count, 1);
  assert.equal(g.summary.unanswered_count, 17);
  assert.equal(g.summary.total_score, 10);
  assert.equal(g.summary.max_score, 100);
  assert.equal(g.summary.score_percent, 10);
  assert.equal(g.summary.accuracy_percent, 10);
});
ok('결과 payload: 회원(reveal=true)은 정답·해설 포함, 비회원 체험(reveal=false)은 정답·해설 미포함', () => {
  const answers = [{ question_number: 1, selected_choice: q1[0].correct_choice }];
  const attempt = { id: 'a1', exam_id: ex1.id, exam_version: 1, status: 'graded', started_at: '2026-12-23T00:00:00Z', submitted_at: '2026-12-23T00:10:00Z' };
  const full = buildExamResultPayload({ attempt, exam: ex1, questions: q1, answers, reveal: true });
  assert.equal(full.reveal_answers, true);
  assert.equal(full.rows[0].correct_choice, q1[0].correct_choice);
  assert.equal(full.rows[0].explanation, q1[0].explanation);
  assert.equal(full.exam.title, ex1.title);
  assert.equal(full.exam.id, 'kcf-mock-01');

  const guest = buildExamResultPayload({ attempt, exam: ex1, questions: q1, answers, reveal: false });
  assert.equal(guest.reveal_answers, false);
  assert.equal(guest.rows[0].correct_choice, undefined);
  assert.equal(guest.rows[0].explanation, undefined);
  assert.equal(guest.rows[0].is_correct, true);
  assert.equal(guest.rows[0].points_earned, 5);
  assert.equal(guest.rows[0].max_points, 5);
});
ok('toSafeExam 은 문제지 원본 URI(pdf_file_uri)를 내보내지 않는다', () => {
  const safe = toSafeExam({ ...ex1, pdf_file_uri: 'secret/path.pdf' });
  assert.equal(safe.pdf_file_uri, undefined);
  assert.equal(safe.has_webzine, true);
});
ok('제한시간: 30분 스냅샷 → 남은 초 계산, 0분이면 무제한', () => {
  const t = buildTimeLimitFields(new Date().toISOString(), 30);
  assert.equal(t.time_limit_minutes, 30);
  const lim = resolveTimeLimit({ ...t }, ex1);
  assert.ok(lim.remaining_seconds > 1700 && lim.remaining_seconds <= 1800);
  assert.equal(lim.expired, false);
  const none = resolveTimeLimit({}, { duration_minutes: 0 });
  assert.equal(none.remaining_seconds, null);
});

console.log(`\n✅ ${pass} checks PASS`);
