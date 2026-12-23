#!/usr/bin/env node
/**
 * import_legacy_csv_1223.mjs — 구버전(Base44) 말문클릭 학습 콘텐츠 CSV 3종을
 * 신버전 정적 콘텐츠(public/content/kcf-bank/*.json)로 이식한다.
 *
 * 입력(2026-12-23 주은 님 측 전달, 읽기 전용 export):
 *   0-ExamQuestion_export.csv        460행 (모의고사 23탄 × 20문항 = 정답·해설)
 *   1-ExamTrialSet_export.csv        1행  (무료 체험 세트 5문항)
 *   2-InitialConsonantWord_export.csv 1,700행 (초성 스무고개 단어 DB, 테마 11종)
 *
 * 추가로 구버전(Base44) 공개 엔티티 API(읽기 전용)에서 모의고사 23탄의 메타데이터
 * (제목·회차·난이도·설명·웹진 문제지 URL)와 웹진 표지(og:image)를 가져와 함께 저장한다.
 * (정답 CSV 에는 문제지·회차 메타가 없기 때문. 2026-12-23 감사 때와 같은 공개 읽기 경로.)
 *
 * 실행:
 *   node scripts/import_legacy_csv_1223.mjs [csvDir] [reportPath]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const OUT_DIR = path.join(REPO, 'public/content/kcf-bank');

const DEFAULT_CSV_DIR = '/workspace/memory/clones/5029378b-jueun56/pickle/2026-12-23-1707/received';
const CSV_DIR = process.argv[2] || DEFAULT_CSV_DIR;
const REPORT_PATH = process.argv[3] || '';

const LEGACY_APP = 'https://korean-click-flow.base44.app/api/apps/6a60dab16fd069c5fec8c6b7';
const LEGACY_ENTITY_URL = `${LEGACY_APP}/entities/Exam`;

/* ─────────────── CSV 파서(따옴표·줄바꿈 지원) ─────────────── */
function parseCsv(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cur += '"'; i += 1; }
        else quoted = false;
      } else cur += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\r') { /* skip; \n handles row end */ }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur.length > 0 || row.length > 0) { row.push(cur); rows.push(row); }
  const nonEmpty = rows.filter((r) => r.some((c) => String(c).trim() !== ''));
  const header = (nonEmpty.shift() || []).map((h) => String(h).trim());
  const records = nonEmpty.map((cells) => {
    const obj = {};
    header.forEach((h, i) => { obj[h] = cells[i] ?? ''; });
    return obj;
  });
  return { header, records };
}

/* ─────────────── 초성 검증 ─────────────── */
const CHOSUNG = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
function extractInitials(word) {
  let out = '';
  for (const ch of String(word || '').normalize('NFKC').replace(/\s+/g, '')) {
    const code = ch.codePointAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      out += CHOSUNG[Math.floor((code - 0xac00) / (21 * 28))];
    } else {
      out += '?';
    }
  }
  return out;
}

function hasBrokenEncoding(s) {
  return String(s).includes('\uFFFD');
}

async function main() {
  const report = { generated_at: new Date().toISOString(), csv_dir: CSV_DIR, errors: [], warnings: [], stats: {} };

  /* ━━━━━━━━━━ 1) ExamQuestion CSV ━━━━━━━━━━ */
  const examCsv = parseCsv(await fs.readFile(path.join(CSV_DIR, '0-ExamQuestion_export.csv'), 'utf8'));
  const examRows = examCsv.records;
  report.stats.exam_question_rows = examRows.length;
  report.stats.exam_question_header = examCsv.header;

  const seenQid = new Set();
  const seenExamNo = new Set();
  const byExam = new Map();
  const choiceCounts = {};
  for (const [i, r] of examRows.entries()) {
    const line = i + 2;
    const examId = String(r.exam_id || '').trim();
    const no = Number(r.question_number);
    const qid = String(r.question_id || '').trim();
    const choice = Number(r.correct_choice);
    const points = Number(r.points);
    if (!examId) report.errors.push({ file: 'ExamQuestion', line, field: 'exam_id', message: 'exam_id 비어 있음' });
    if (!qid) report.errors.push({ file: 'ExamQuestion', line, field: 'question_id', message: 'question_id 비어 있음' });
    if (!Number.isInteger(no) || no < 1) report.errors.push({ file: 'ExamQuestion', line, field: 'question_number', message: `question_number 이상: ${r.question_number}` });
    if (!Number.isInteger(choice) || choice < 1 || choice > 4) report.errors.push({ file: 'ExamQuestion', line, field: 'correct_choice', message: `정답 번호 범위(1~4) 밖: ${r.correct_choice}` });
    if (!Number.isFinite(points) || points <= 0) report.errors.push({ file: 'ExamQuestion', line, field: 'points', message: `배점 이상: ${r.points}` });
    if (!String(r.explanation || '').trim()) report.warnings.push({ file: 'ExamQuestion', line, field: 'explanation', message: '해설 비어 있음' });
    for (const col of examCsv.header) {
      if (hasBrokenEncoding(r[col])) report.errors.push({ file: 'ExamQuestion', line, field: col, message: 'U+FFFD(깨진 인코딩) 발견' });
    }
    const qkey = r.id ? `id:${r.id}` : `${examId}:${qid}`;
    if (seenQid.has(qkey)) report.errors.push({ file: 'ExamQuestion', line, field: 'id', message: `중복 ID: ${qkey}` });
    seenQid.add(qkey);
    const ek = `${examId}#${no}`;
    if (seenExamNo.has(ek)) report.errors.push({ file: 'ExamQuestion', line, field: 'question_number', message: `중복 문항번호: ${ek}` });
    seenExamNo.add(ek);
    choiceCounts[choice] = (choiceCounts[choice] || 0) + 1;
    if (!byExam.has(examId)) byExam.set(examId, []);
    byExam.get(examId).push(r);
  }
  report.stats.exam_count = byExam.size;
  report.stats.choice_distribution = choiceCounts;

  const examsCsvValid = [];
  for (const [examId, rows] of byExam.entries()) {
    const sorted = [...rows].sort((a, b) => Number(a.question_number) - Number(b.question_number));
    const nums = sorted.map((r) => Number(r.question_number));
    const complete = nums.length === 20 && nums.every((n, i) => n === i + 1);
    if (!complete) report.errors.push({ file: 'ExamQuestion', field: 'question_number', message: `시험 ${examId}: 문항 번호가 1~20 연속이 아님 (${nums.length}개)` });
    const total = sorted.reduce((s, r) => s + Number(r.points || 0), 0);
    if (total !== 100) report.warnings.push({ file: 'ExamQuestion', field: 'points', message: `시험 ${examId}: 배점 합계 ${total}` });
    const versions = new Set(sorted.map((r) => String(r.exam_version)));
    if (versions.size !== 1) report.warnings.push({ file: 'ExamQuestion', field: 'exam_version', message: `시험 ${examId}: exam_version 혼재 ${[...versions].join(',')}` });
    examsCsvValid.push({ legacy_exam_id: examId, rows: sorted, total_points: total });
  }

  /* ━━━━━━━━━━ 2) ExamTrialSet CSV ━━━━━━━━━━ */
  const trialCsv = parseCsv(await fs.readFile(path.join(CSV_DIR, '1-ExamTrialSet_export.csv'), 'utf8'));
  const trialRows = trialCsv.records;
  report.stats.exam_trial_set_rows = trialRows.length;
  if (trialRows.length !== 1) report.errors.push({ file: 'ExamTrialSet', message: `행 수 ${trialRows.length} (기대 1)` });
  const trialRow = trialRows[0] || {};
  let trialQuestions = [];
  try {
    trialQuestions = JSON.parse(trialRow.questions || '[]');
  } catch (e) {
    report.errors.push({ file: 'ExamTrialSet', field: 'questions', message: `JSON 파싱 실패: ${e.message}` });
  }
  if (!Array.isArray(trialQuestions) || trialQuestions.length !== 5) {
    report.errors.push({ file: 'ExamTrialSet', field: 'questions', message: `문항 수 ${Array.isArray(trialQuestions) ? trialQuestions.length : '?'} (기대 5)` });
  } else {
    trialQuestions.forEach((q, i) => {
      const n = i + 1;
      if (!String(q.prompt || '').trim()) report.errors.push({ file: 'ExamTrialSet', field: `questions[${i}].prompt`, message: `문항 ${n} 문제문 비어 있음` });
      if (!Array.isArray(q.options) || q.options.length !== 4) report.errors.push({ file: 'ExamTrialSet', field: `questions[${i}].options`, message: `문항 ${n} 보기 4개 아님` });
      if (new Set((q.options || []).map((o) => String(o).trim())).size !== 4) report.errors.push({ file: 'ExamTrialSet', field: `questions[${i}].options`, message: `문항 ${n} 보기 중복` });
      if (!Number.isInteger(Number(q.correct_choice)) || Number(q.correct_choice) < 1 || Number(q.correct_choice) > 4) report.errors.push({ file: 'ExamTrialSet', field: `questions[${i}].correct_choice`, message: `문항 ${n} 정답 범위 밖: ${q.correct_choice}` });
      if (hasBrokenEncoding(q.prompt) || (q.options || []).some(hasBrokenEncoding)) report.errors.push({ file: 'ExamTrialSet', field: `questions[${i}]`, message: `문항 ${n} 깨진 인코딩` });
    });
  }
  const trialExamLegacyId = String(trialRow.exam_id || '').trim();
  if (!byExam.has(trialExamLegacyId)) report.errors.push({ file: 'ExamTrialSet', field: 'exam_id', message: `exam_id ${trialExamLegacyId} 가 ExamQuestion 안에 없음` });
  if (Number(trialRow.question_count) !== trialQuestions.length) report.warnings.push({ file: 'ExamTrialSet', field: 'question_count', message: `question_count ${trialRow.question_count} ≠ questions ${trialQuestions.length}` });
  report.stats.trial = { exam_id: trialExamLegacyId, active: String(trialRow.active), question_count: trialQuestions.length, intro_text: trialRow.intro_text || '' };

  /* ━━━━━━━━━━ 3) InitialConsonantWord CSV ━━━━━━━━━━ */
  const icCsv = parseCsv(await fs.readFile(path.join(CSV_DIR, '2-InitialConsonantWord_export.csv'), 'utf8'));
  const icRows = icCsv.records;
  report.stats.initial_consonant_rows = icRows.length;
  report.stats.initial_consonant_header = icCsv.header;
  const icCodes = new Set();
  const icIds = new Set();
  const icWords = new Set();
  const levels = {};
  const themes = {};
  const activeByLevel = {};
  let initialsMismatch = 0;
  let lenMismatch = 0;
  const icOut = [];
  for (const [i, r] of icRows.entries()) {
    const line = i + 2;
    const code = String(r.question_code || '').trim();
    const id = String(r.id || '').trim();
    const word = String(r.word || '').trim();
    const norm = String(r.normalized_word || '').trim();
    const initials = String(r.initials || '').trim();
    const level = String(r.level || '').trim();
    const theme = String(r.theme || '').trim();
    if (!code) report.errors.push({ file: 'InitialConsonantWord', line, field: 'question_code', message: '코드 비어 있음' });
    if (icCodes.has(code)) report.errors.push({ file: 'InitialConsonantWord', line, field: 'question_code', message: `중복 코드 ${code}` });
    icCodes.add(code);
    if (id && icIds.has(id)) report.errors.push({ file: 'InitialConsonantWord', line, field: 'id', message: `중복 id ${id}` });
    icIds.add(id);
    if (icWords.has(norm)) report.errors.push({ file: 'InitialConsonantWord', line, field: 'word', message: `중복 단어 ${norm}` });
    icWords.add(norm);
    if (!['BEGINNER', 'ADVANCED_COMBINED'].includes(level)) report.errors.push({ file: 'InitialConsonantWord', line, field: 'level', message: `level 이상: ${level}` });
    if (!theme) report.errors.push({ file: 'InitialConsonantWord', line, field: 'theme', message: 'theme 비어 있음' });
    if (!['hint1', 'hint2', 'hint3'].every((k) => String(r[k] || '').trim())) report.errors.push({ file: 'InitialConsonantWord', line, field: 'hint', message: '힌트 비어 있음' });
    const computed = extractInitials(norm || word);
    if (computed !== initials) { initialsMismatch += 1; report.errors.push({ file: 'InitialConsonantWord', line, field: 'initials', message: `${word}: initials ${initials} ≠ 계산 ${computed}` }); }
    if (Number(r.word_length) !== [...word].length) { lenMismatch += 1; report.warnings.push({ file: 'InitialConsonantWord', line, field: 'word_length', message: `${word}: word_length ${r.word_length} ≠ ${[...word].length}` }); }
    if (r.is_sample === 'true') report.warnings.push({ file: 'InitialConsonantWord', line, field: 'is_sample', message: `샘플 행: ${word}` });
    for (const col of icCsv.header) if (hasBrokenEncoding(r[col])) report.errors.push({ file: 'InitialConsonantWord', line, field: col, message: 'U+FFFD(깨진 인코딩) 발견' });
    const isActive = String(r.is_active).toLowerCase() === 'true';
    levels[level] = (levels[level] || 0) + 1;
    themes[theme] = (themes[theme] || 0) + 1;
    if (isActive) activeByLevel[level] = (activeByLevel[level] || 0) + 1;
    icOut.push({
      question_code: code,
      level,
      source_level: String(r.source_level || ''),
      word,
      normalized_word: norm || word,
      initials,
      english_meaning: String(r.english_meaning || ''),
      pronunciation: String(r.pronunciation || ''),
      hint1: String(r.hint1 || ''),
      hint2: String(r.hint2 || ''),
      hint3: String(r.hint3 || ''),
      theme,
      word_length: Number(r.word_length) || [...word].length,
      is_active: isActive,
      source_batch_code: String(r.source_batch_code || ''),
    });
  }
  report.stats.initial_consonant_initials_mismatch = initialsMismatch;
  report.stats.initial_consonant_word_length_mismatch = lenMismatch;
  report.stats.initial_consonant_levels = levels;
  report.stats.initial_consonant_active_by_level = activeByLevel;
  report.stats.initial_consonant_themes = themes;
  report.stats.initial_consonant_unique_codes = icCodes.size;
  report.stats.initial_consonant_unique_words = icWords.size;

  /* ━━━━━━━━━━ 4) 구버전 Exam 메타(공개 읽기) ━━━━━━━━━━ */
  let legacyExams = [];
  try {
    const res = await fetch(LEGACY_ENTITY_URL, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    legacyExams = await res.json();
  } catch (e) {
    report.errors.push({ file: 'legacy-exam-api', message: `구버전 Exam 메타 조회 실패: ${e.message}` });
  }
  report.stats.legacy_exam_meta_count = legacyExams.length;
  const metaById = new Map(legacyExams.map((e) => [e.id, e]));

  const missingMeta = examsCsvValid.filter((x) => !metaById.has(x.legacy_exam_id));
  if (missingMeta.length) report.errors.push({ file: 'legacy-exam-api', message: `CSV exam_id 중 구버전 Exam 메타 없음: ${missingMeta.map((x) => x.legacy_exam_id).join(', ')}` });

  // 회차 번호(round_label "N탄") 기준 정렬 → 1탄..23탄
  const roundNoOf = (meta) => {
    const m = /(\d+)/.exec(String(meta?.round_label || ''));
    return m ? Number(m[1]) : 999;
  };
  const ordered = examsCsvValid
    .map((x) => ({ ...x, meta: metaById.get(x.legacy_exam_id) || null }))
    .filter((x) => x.meta)
    .sort((a, b) => roundNoOf(a.meta) - roundNoOf(b.meta));

  const roundNos = ordered.map((x) => roundNoOf(x.meta));
  if (new Set(roundNos).size !== roundNos.length) report.errors.push({ file: 'legacy-exam-api', message: `회차 번호 중복: ${roundNos.join(',')}` });

  // 웹진 표지(og:image) 수집
  const coverByUrl = new Map();
  for (const x of ordered) {
    const url = String(x.meta.webzine_url || '').trim();
    if (!url || coverByUrl.has(url)) continue;
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      const html = await res.text();
      const m = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i.exec(html)
        || /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i.exec(html);
      coverByUrl.set(url, m ? m[1] : '');
    } catch {
      coverByUrl.set(url, '');
    }
  }

  const legacyExamsOut = [];
  const legacyQuestionsOut = [];
  const roundNoToId = new Map();
  for (const x of ordered) {
    const meta = x.meta;
    const n = roundNoOf(meta);
    const newId = `kcf-mock-${String(n).padStart(2, '0')}`;
    roundNoToId.set(n, newId);
    const roundLabel = String(meta.round_label || `${n}탄`).trim();
    const legacyTitle = String(meta.title || '말문클릭 한국어 시험').trim();
    // 카드 목록에서 회차를 한눈에 구분할 수 있도록 제목에 회차를 붙인다(원본: "말문클릭 한국어 시험" + round_label "N탄").
    const title = legacyTitle.endsWith(roundLabel) ? legacyTitle : `${legacyTitle} ${roundLabel}`;
    legacyExamsOut.push({
      id: newId,
      legacy_exam_id: meta.id,
      title,
      round_label: roundLabel,
      exam_type: meta.exam_type || 'mock',
      is_level_test: false,
      difficulty_level: meta.difficulty_level || '',
      difficulty_detail: meta.difficulty_detail || '',
      description: String(meta.description || '').trim(),
      question_count: x.rows.length,
      total_score: x.total_points,
      duration_minutes: Number(meta.duration_minutes) || 30,
      status: 'published',
      allow_retake: meta.allow_retake !== false,
      reveal_answers: meta.reveal_answers === true,
      pdf_file_uri: '',
      webzine_url: String(meta.webzine_url || ''),
      cover_image_url: coverByUrl.get(String(meta.webzine_url || '')) || '',
      current_version: Number(meta.current_version) || 1,
      sort_order: n,
      legacy_sort_order: Number(meta.sort_order) || n,
      trial_active: newId === 'kcf-mock-01',
      trial_intro_text: newId === 'kcf-mock-01'
        ? '회원가입 없이 5문항 체험 세트로 먼저 풀어 보세요.'
        : '',
    });
    for (const r of x.rows) {
      legacyQuestionsOut.push({
        id: `${newId}-q${Number(r.question_number)}`,
        exam_id: newId,
        legacy_exam_id: meta.id,
        exam_version: Number(r.exam_version) || 1,
        question_number: Number(r.question_number),
        question_id: String(r.question_id || '').trim(),
        correct_choice: Number(r.correct_choice),
        points: Number(r.points),
        explanation: String(r.explanation || '').trim(),
        area: String(r.area || '').trim(),
        schema_version: 1,
      });
    }
  }
  report.stats.legacy_exams_built = legacyExamsOut.length;
  report.stats.legacy_questions_built = legacyQuestionsOut.length;
  report.stats.covers_found = legacyExamsOut.filter((e) => e.cover_image_url).length;
  report.stats.reveal_false_rounds = legacyExamsOut.filter((e) => !e.reveal_answers).map((e) => e.round_label);
  report.stats.sort_order_fixed = ordered
    .filter((x) => Number(x.meta.sort_order) !== roundNoOf(x.meta))
    .map((x) => ({ round: x.meta.round_label, legacy_sort_order: x.meta.sort_order }));

  const trialExamNewId = roundNoToId.get(roundNoOf(metaById.get(trialExamLegacyId)));
  const trialSetOut = {
    id: 'kcf-trial-set-01',
    legacy_id: String(trialRow.id || ''),
    exam_id: trialExamNewId || 'kcf-mock-01',
    legacy_exam_id: trialExamLegacyId,
    active: String(trialRow.active).toLowerCase() === 'true',
    intro_text: String(trialRow.intro_text || '').trim(),
    question_count: trialQuestions.length,
    questions: trialQuestions.map((q, i) => ({
      index: i + 1,
      prompt: String(q.prompt || '').trim(),
      options: (q.options || []).map((o) => String(o).trim()),
      correct_choice: Number(q.correct_choice),
      explanation: String(q.explanation || '').trim(),
    })),
    schema_version: 1,
  };

  const initialConsonantOut = {
    total: icOut.length,
    active_total: icOut.filter((w) => w.is_active).length,
    levels: Object.keys(levels).sort(),
    themes: Object.entries(themes).map(([name, count]) => ({ name, count })),
    words: icOut,
  };

  /* ━━━━━━━━━━ 5) 쓰기 ━━━━━━━━━━ */
  await fs.mkdir(OUT_DIR, { recursive: true });
  if (report.errors.length) {
    if (REPORT_PATH) {
      await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
      await fs.writeFile(REPORT_PATH, JSON.stringify(report, null, 2));
    }
    console.error(`❌ 검증 오류 ${report.errors.length}건:`);
    for (const e of report.errors.slice(0, 40)) console.error(' -', JSON.stringify(e));
    process.exit(1);
  }

  await fs.writeFile(path.join(OUT_DIR, 'legacy_exams.json'), JSON.stringify({ exams: legacyExamsOut, questions: legacyQuestionsOut }));
  await fs.writeFile(path.join(OUT_DIR, 'exam_trial_set.json'), JSON.stringify(trialSetOut));
  await fs.writeFile(path.join(OUT_DIR, 'initial_consonant.json'), JSON.stringify(initialConsonantOut));

  report.stats.files = {
    legacy_exams: (await fs.stat(path.join(OUT_DIR, 'legacy_exams.json'))).size,
    exam_trial_set: (await fs.stat(path.join(OUT_DIR, 'exam_trial_set.json'))).size,
    initial_consonant: (await fs.stat(path.join(OUT_DIR, 'initial_consonant.json'))).size,
  };
  if (REPORT_PATH) {
    await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
    await fs.writeFile(REPORT_PATH, JSON.stringify(report, null, 2));
  }
  console.log('✅ 이식 완료');
  console.log(JSON.stringify(report.stats, null, 1));
  console.log(`warnings: ${report.warnings.length}`);
  for (const w of report.warnings.slice(0, 20)) console.log(' ⚠️', JSON.stringify(w));
}

main().catch((e) => { console.error(e); process.exit(1); });
