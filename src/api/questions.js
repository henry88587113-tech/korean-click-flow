/**
 * questions.js — 게임 문제 생성·채점(서버 함수 대체).
 *
 * 원본은 QuestionBank(DB) + 서버 판정 함수 구조였다. 이 배포본은
 * banks.json(원본 소스의 이미지 세트 데이터 + 말문클릭 학습 콘텐츠)에서 문제를 만들고,
 * question_code 로 정답표를 조회해 채점한다. 정답은 출제 응답에 넣지 않는다.
 */
import banks from './content/banks.json';
import { toFillBlankReveal, toPublicFillBlankQuestion } from '../lib/fillBlankBuild.js';

export const BANK = banks;

/* ───────────── 구버전(Base44) 이식 문제 풀 (필요할 때 지연 로드) ─────────────
 * banks.json(소량 시드)은 그대로 두고, 구버전에서 수집한 대용량 문항 풀은
 * public/content/kcf-bank/<game>.json 으로 받아 필요할 때 여기에 등록한다.
 * (src/api/migratedBank.js 의 ensureMigratedBank 가 fetch → registerMigratedBank)
 */
const migratedBanks = {};

export function registerMigratedBank(key, data) {
  if (data && typeof data === 'object') migratedBanks[key] = data;
}

export function getMigratedBank(key) {
  return migratedBanks[key] || null;
}

function migRows(key, level) {
  const bank = migratedBanks[key];
  if (!bank) return null;
  const rows = bank[level];
  return Array.isArray(rows) && rows.length ? rows : null;
}

const LEVELS = ['beginner', 'intermediate', 'advanced'];

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function normalizeKo(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?:;])/g, '$1')
    .trim();
}

function stripPunct(value) {
  return normalizeKo(value).replace(/[.,!?~"'`]/g, '').trim();
}

/* ───────────── 정답표 ───────────── */

const fillBlankAnswers = new Map();
const listeningAnswers = new Map();
const tikitakaAnswers = new Map();
const dictationAnswers = new Map();
const wrongSentenceAnswers = new Map();
const wordMatchSets = new Map();
const puzzleAnswers = new Map();
const v6Answers = new Map();
const sceneTruths = new Map();

/* ───────────── 공통: 문장 문제 ───────────── */

function sentencesFor(level) {
  return BANK.sentences[level] || BANK.sentences.beginner;
}

function pick(list, count) {
  return shuffle(list).slice(0, count);
}

export function buildTypingQuestions(level = 'beginner', count = 10) {
  const rows = migRows('typing', level) || sentencesFor(level);
  return pick(rows, Math.min(count, rows.length)).map((s) => ({
    question_code: s.code || s.question_code,
    revision: 1,
    game_type: 'typing',
    source_batch_code: s.source_batch_code || `kcf-typing-${level}`,
    sentence: s.sentence,
    prompt: s.sentence,
    meaning: s.meaning || '',
    pronunciation: s.pronunciation || '',
    pronunciation_symbol: s.pronunciation_symbol || '',
  }));
}

export function buildDictationQuestions(level = 'beginner', count = 10) {
  const rows = migRows('listening_dictation', level) || sentencesFor(level);
  const chosen = pick(rows, Math.min(count, rows.length));
  chosen.forEach((s) => dictationAnswers.set(s.code || s.question_code, s));
  return chosen.map((s) => ({
    question_code: s.code || s.question_code,
    revision: 1,
    game_type: 'listening_dictation',
    source_batch_code: `kcf-dictation-${level}`,
    prompt: s.sentence,
    meaning: s.meaning,
    hint: '',
    pronunciation: '',
    pronunciation_symbol: '',
  }));
}

export function buildFillBlankQuestions(level = 'beginner', count = 10) {
  const rows = migRows('fill_blank', level) || sentencesFor(level);
  const chosen = pick(rows, Math.min(count, rows.length));
  return chosen.map((s) => {
    fillBlankAnswers.set(s.code || s.question_code, s);
    const options = shuffle([s.key, ...s.wrongs.slice(0, 3)]);
    // ⛔ 예문(정답이 든 완성 문장)은 출제 응답에 넣지 않는다 — judgeFillBlank(제출 뒤)에서만 공개.
    return toPublicFillBlankQuestion(
      { ...s, batch: `kcf-fill-${level}` },
      options
    );
  });
}

/** 문제 코드로 원문 문장을 찾는다 — 새로고침 뒤 복원된 문제도 채점할 수 있게(메모리 맵 미스 대비). */
function findFillBlankSourceByCode(code) {
  const key = String(code ?? '');
  if (!key) return null;
  for (const level of LEVELS) {
    const hit = (BANK.sentences[level] || []).find((s) => s.code === key);
    if (hit) return hit;
  }
  const fb = migratedBanks.fill_blank;
  if (fb) {
    for (const level of Object.keys(fb)) {
      const hit = (fb[level] || []).find((s) => (s.code || s.question_code) === key);
      if (hit) return hit;
    }
  }
  return null;
}

export function buildListeningQuestions(level = 'beginner', count = 10) {
  const rows = migRows('listening', level) || sentencesFor(level);
  const chosen = pick(rows, Math.min(count, rows.length));
  return chosen.map((s) => {
    const code = s.code || s.question_code;
    listeningAnswers.set(code, s);
    let options;
    if (Array.isArray(s.options) && s.options.length >= 2) {
      options = shuffle([...new Set([s.sentence, ...s.options])].slice(0, 4));
    } else {
      const others = pick(
        rows.filter((r) => (r.code || r.question_code) !== code).map((r) => r.sentence),
        3
      );
      options = shuffle([s.sentence, ...others]);
    }
    return {
      question_code: code,
      revision: 1,
      game_type: 'listening',
      source_batch_code: `kcf-listening-${level}`,
      prompt: s.sentence,
      options,
      meaning: s.meaning,
      hint: '',
      pronunciation: '',
      pronunciation_symbol: '',
    };
  });
}

export function buildSentenceOrderQuestions(level = 'beginner', count = 10) {
  // 각 항목은 { parts, answer, meaning } — 조각과 영어 뜻이 "같은 문장" 기준으로 묶여 있다.
  // (예전에는 orderParts[i] 와 sentences[i] 를 인덱스로 짝지어 서로 다른 문장의 뜻이 붙었다.)
  const migrated = migRows('sentence_order', level);
  if (migrated) {
    const chosen = pick(migrated, Math.min(count, migrated.length));
    return chosen.map((row) => {
      const chunks = (Array.isArray(row.parts) && row.parts.length ? row.parts : String(row.answer || '').split(' ')).slice();
      const answer = row.answer || chunks.join(' ');
      let shuffled = shuffle(chunks);
      for (let attempt = 0; attempt < 8 && chunks.length > 1 && shuffled.join(' ') === chunks.join(' '); attempt += 1) {
        shuffled = shuffle(chunks);
      }
      return {
        question_code: row.code || row.question_code,
        revision: 1,
        game_type: 'sentence_order',
        source_batch_code: row.source_batch_code || `kcf-order-${level}`,
        parts: shuffled,
        shuffledSegments: shuffled,
        answer,
        correct_answer: answer,
        correctOrder: row.correctOrder || chunks,
        accepted_answers: [answer, ...(row.accepted_answers || [])],
        meaning: row.meaning || '',
        hint: row.hint || '문장 조각을 올바른 순서로 배열하세요.',
      };
    });
  }
  const rows = BANK.orderParts[level] || BANK.orderParts.beginner;
  const indexes = shuffle(rows.map((_, i) => i)).slice(0, Math.min(count, rows.length));
  return indexes.map((i) => {
    const row = rows[i] || {};
    const chunks = Array.isArray(row) ? row : row.parts || [];
    const answer = Array.isArray(row) ? chunks.join(' ') : row.answer || chunks.join(' ');
    const meaning = Array.isArray(row) ? '' : row.meaning || '';
    // 조각을 섞되, 우연히 정답 순서로 놓이면 다시 섞는다(그냥 누르면 만점이 되는 일 방지).
    let shuffled = shuffle(chunks);
    for (let attempt = 0; attempt < 8 && chunks.length > 1 && shuffled.join(' ') === chunks.join(' '); attempt += 1) {
      shuffled = shuffle(chunks);
    }
    return {
      question_code: `kcf_order_${level}_${i + 1}`,
      revision: 1,
      game_type: 'sentence_order',
      source_batch_code: `kcf-order-${level}`,
      parts: shuffled,
      shuffledSegments: shuffled,
      answer,
      correct_answer: answer,
      correctOrder: chunks,
      accepted_answers: [answer],
      meaning,
      hint: '',
    };
  });
}

export function buildTikitakaQuestions(level = 'beginner', count = 10) {
  const migrated = migRows('tikitaka', level);
  if (migrated) {
    const chosen = pick(migrated, Math.min(count, migrated.length));
    return chosen.map((d) => {
      const code = d.code || d.question_code;
      const options = shuffle(d.options || []);
      tikitakaAnswers.set(code, { answer: d.answer, question: d.prompt });
      return {
        question_code: code,
        revision: 1,
        game_type: 'tikitaka',
        source_batch_code: d.source_batch_code || `kcf-tikitaka-${level}`,
        prompt: d.prompt,
        options,
        meaning: String(d.meaning || ''),
        hint: d.hint || '',
        example: d.example || '',
        example_translation: d.example_translation || String(d.meaning || ''),
      };
    });
  }
  const rows = BANK.dialogues[level] || BANK.dialogues.beginner;
  const chosen = pick(rows, Math.min(count, rows.length));
  return chosen.map((d, idx) => {
    const code = `kcf_tiki_${level}_${idx + 1}_${Math.random().toString(36).slice(2, 6)}`;
    const options = shuffle(d.options);
    tikitakaAnswers.set(code, { answer: d.options[0], question: d.question });
    return {
      question_code: code,
      revision: 1,
      game_type: 'tikitaka',
      source_batch_code: `kcf-tikitaka-${level}`,
      prompt: `가: ${d.question}\n나: ___`,
      options,
      // 'English meaning' 칸에는 실제 영어 뜻을 보여 준다 —
      // 예전에는 한국어 정답 문장(options[0])을 넣어 영어 칸에 한국어가 나왔다(뮤즈 검수 FAIL).
      meaning: String(d.en || ''),
      hint: '',
      example: `가: ${d.question}  나: ${d.options[0]}`,
      example_translation: String(d.en || ''),
    };
  });
}

export function buildVerbTypingQuestions(level = 'beginner', count = 10) {
  const migrated = migRows('verb_typing', level);
  if (migrated) {
    const chosen = pick(migrated, Math.min(count, migrated.length));
    return chosen.map((v) => ({
      question_code: v.code || v.question_code,
      revision: 1,
      game_type: 'typing',
      source_batch_code: v.source_batch_code || `kcf-verb-${level}`,
      verb_prompt: v.verb_prompt,
      prompt: v.verb_prompt,
      correct_answer: v.answer,
      accepted_answers: v.accepted || [],
      meaning: v.meaning || v.answer,
    }));
  }
  const rows = BANK.verbs[level] || BANK.verbs.beginner;
  const chosen = pick(rows, Math.min(count, rows.length));
  return chosen.map((v, i) => ({
    question_code: `kcf_verb_${level}_${i + 1}_${v.answer}`,
    revision: 1,
    game_type: 'typing',
    source_batch_code: `kcf-verb-${level}`,
    verb_prompt: v.prompt,
    prompt: v.prompt,
    correct_answer: v.answer,
    accepted_answers: v.accepted || [],
    meaning: v.answer,
  }));
}

export function buildWrongSentenceQuestions(level = 'beginner', count = 10) {
  const migrated = migRows('wrong_sentence', level);
  if (migrated) {
    const chosen = pick(migrated, Math.min(count, migrated.length));
    return chosen.map((q) => {
      const code = q.code || q.question_code;
      wrongSentenceAnswers.set(code, { answer: q.corrected_sentence, corrected: q.corrected_sentence });
      return {
        question_code: code,
        revision: 1,
        source_batch_code: q.source_batch_code || `kcf-wrong-${level}`,
        instruction: q.instruction,
        question_mode: q.question_mode || 'find_correct',
        options: shuffle(q.options || []),
        corrected_sentence: q.corrected_sentence,
        translation: q.translation || '',
        pronunciation: q.pronunciation || '',
        explanation: q.explanation || '',
        topic: q.topic || level,
      };
    });
  }
  const rows = sentencesFor(level);
  const chosen = pick(rows, Math.min(count, rows.length));
  return chosen.map((s) => {
    const wrongSentence = s.sentence.replace(s.key, s.wrongs[0]);
    const others = pick(
      rows.filter((r) => r.code !== s.code).map((r) => r.sentence),
      3
    );
    const code = `kcf_wrong_${s.code}`;
    wrongSentenceAnswers.set(code, { answer: wrongSentence, corrected: s.sentence });
    return {
      question_code: code,
      revision: 1,
      source_batch_code: `kcf-wrong-${level}`,
      instruction: '다음 중 틀린 문장을 찾으세요.',
      question_mode: 'find_wrong',
      options: shuffle([wrongSentence, ...others]),
      corrected_sentence: s.sentence,
      translation: s.meaning,
      pronunciation: '',
      explanation: `"${s.key}" 자리에 "${s.wrongs[0]}"을 쓰면 문장이 어색합니다.`,
      topic: level,
    };
  });
}

export function buildImageWordQuestions(level = 'beginner', count = 10) {
  const rows = migRows('image_word_typing', level) || BANK.imageWord || [];
  return pick(rows, Math.min(count, rows.length)).map((q) => ({
    ...q,
    revision: 1,
    game_type: 'image_word_typing',
  }));
}

export function buildSceneQuestions(level = 'intermediate', count = 10) {
  const rows = (BANK.imageScenes && BANK.imageScenes[level]) || [];
  return pick(rows, Math.min(count, rows.length)).map((q) => {
    sceneTruths.set(q.question_code, q);
    return {
      question_code: q.question_code,
      revision: 1,
      game_type: 'image_word_typing',
      source_batch_code: q.source_batch_code,
      image_url: q.image_url,
      time_limit: q.time_limit,
      required_count: q.required_count,
      display_instruction: q.display_instruction,
    };
  });
}

const V6_POS_IDS = ['opt_a', 'opt_b', 'opt_c', 'opt_d'];

/** V6 선택형 — 문항 옵션 id 를 위치 기반(opt_a..opt_d)으로 정규화하고 정답 id 도 위치에 맞춘다. */
function normalizeV6Choice(q) {
  const rawOptions = Array.isArray(q.options) ? q.options : [];
  const texts = rawOptions.map((o) => (typeof o === 'string' ? o : String(o?.text ?? '')));
  let answerIdx = -1;
  if (Array.isArray(q.options) && q.options.length && typeof q.options[0] === 'object') {
    answerIdx = q.options.findIndex((o) => o?.id === q.answer_id || (q.answer_text && o?.text === q.answer_text));
  } else {
    answerIdx = q.answer_id ? V6_POS_IDS.indexOf(q.answer_id) : -1;
    if (answerIdx < 0 && q.answer_text) answerIdx = texts.indexOf(q.answer_text);
  }
  const options = texts.map((text, i) => ({ id: V6_POS_IDS[i] || `opt_${i}`, text }));
  const answerId = answerIdx >= 0 ? (V6_POS_IDS[answerIdx] || options[answerIdx]?.id || '') : (q.answer_id || '');
  return { question_code: q.question_code, image_url: q.image_url, options, answer_id: answerId, answer_text: texts[answerIdx] || q.answer_text || '' };
}

export function buildV6ChoiceQuestions(level = 'intermediate', count = 10) {
  const rows = migRows('v6_choice', level) || (BANK.v6Choice && BANK.v6Choice[level]) || [];
  const chosen = pick(rows, Math.min(count, rows.length));
  const normalized = chosen.map(normalizeV6Choice);
  normalized.forEach((q) => v6Answers.set(q.question_code, q));
  return normalized.map((q) => ({
    question_code: q.question_code,
    revision: 1,
    image_url: q.image_url,
    options: q.options,
  }));
}

/* ───────────── 단어 매칭 ───────────── */

export function buildWordMatchQuestions(level = 'beginner', count = 10) {
  const rows = migRows('word_match', level) || BANK.wordMatch[level] || BANK.wordMatch.beginner;
  const chosen = pick(rows, Math.min(count, rows.length));
  return chosen.map((set) => {
    const left = set.pairs.map((p, i) => ({ id: `l${i + 1}`, text: p.en }));
    const right = shuffle(set.pairs).map((p, i) => ({ id: `r${i + 1}`, text: p.ko }));
    const pairMap = {};
    right.forEach((r) => {
      const idx = set.pairs.findIndex((p) => p.ko === r.text);
      pairMap[`l${idx + 1}`] = r.id;
    });
    wordMatchSets.set(set.code, { category: set.category, left, right, pairMap, pairs: set.pairs });
    return {
      question_code: set.code,
      revision: 1,
      game_type: 'word_match',
      source_batch_code: `kcf-word-match-${level}`,
      category: set.category,
      left_items: shuffle(left),
      right_items: shuffle(right),
      pair_count: 5,
    };
  });
}

export function judgeWordMatchPairInLocal(questionCode, leftId, rightId) {
  const set = wordMatchSets.get(questionCode);
  if (!set) return null;
  return set.pairMap[leftId] === rightId;
}

export function wordMatchAnswerKey(questionCodes = []) {
  const out = {};
  for (const code of questionCodes) {
    const set = wordMatchSets.get(code);
    if (set) out[code] = { category: set.category, pairs: set.pairs };
  }
  return out;
}

/* ───────────── 낱말 퍼즐 ───────────── */

function buildPuzzle(level) {
  const rows = BANK.puzzles[level] || BANK.puzzles.beginner;
  const words = shuffle(rows).slice(0, 10);
  const gridCols = Math.max(...words.map((w) => w.answer.length));
  const puzzleId = `kcf_puzzle_${level}_${Math.random().toString(36).slice(2, 8)}`;
  const questionCode = `kcf_pz_${level}_${Math.random().toString(36).slice(2, 8)}`;
  const answerMap = {};
  const wordList = words.map((w, i) => {
    answerMap[i + 1] = w.answer;
    return {
      word_no: i + 1,
      direction: 'across',
      start_row: i,
      start_col: 0,
      length: w.answer.length,
      clue: w.clue,
      tile_pool: shuffle(w.answer.split('')),
    };
  });
  puzzleAnswers.set(questionCode, { puzzleId, level, answers: answerMap });
  return {
    question_code: questionCode,
    revision: 1,
    puzzle_id: puzzleId,
    category: '어휘',
    level,
    grid_rows: words.length,
    grid_cols: gridCols,
    blocked_cells: [],
    words: wordList,
  };
}

export function buildWordPuzzle(level = 'beginner') {
  const migrated = migRows('word_puzzle', level);
  if (migrated) {
    const row = migrated[Math.floor(Math.random() * migrated.length)];
    const code = row.question_code || row.code;
    const answers = {};
    for (const [no, ans] of Object.entries(row.answers || {})) answers[Number(no)] = ans;
    puzzleAnswers.set(code, { puzzleId: row.puzzle_id || code, level, answers });
    return {
      question_code: code,
      revision: 1,
      puzzle_id: row.puzzle_id || code,
      category: row.category || '어휘',
      level: row.level || level,
      grid_rows: row.grid_rows,
      grid_cols: row.grid_cols,
      blocked_cells: row.blocked_cells || [],
      words: row.words || [],
      display_instruction: row.display_instruction || '',
    };
  }
  return buildPuzzle(level);
}

export function judgePuzzleWord(questionCode, wordNo, userAnswer) {
  const p = puzzleAnswers.get(questionCode);
  if (!p) return null;
  const answer = p.answers[Number(wordNo)];
  if (!answer) return null;
  return { isCorrect: stripPunct(userAnswer) === stripPunct(answer), answer };
}

export function puzzleAnswerKey(questionCodes = []) {
  const out = {};
  for (const code of questionCodes) {
    const p = puzzleAnswers.get(code);
    if (!p) continue;
    out[code] = {
      puzzle_id: p.puzzleId,
      category: '어휘',
      level: p.level,
      words: Object.entries(p.answers).map(([no, answer]) => ({
        word_no: Number(no),
        direction: 'across',
        clue: '',
        answer,
      })),
    };
  }
  return out;
}

/* ───────────── 문장 변신 ───────────── */

export function buildSentenceTransformSets(level = 'beginner') {
  const key = level === 'beginner' ? 'beginner' : 'intermediate_advanced';
  const rows = migRows('sentence_transform', key) || BANK.transforms[key] || BANK.transforms.beginner;
  const roundTypes = ['current', 'past', 'future', 'negative_an', 'negative_mot'];
  return shuffle(rows)
    .slice(0, 10)
    .map((r) => ({
      question_code: r.code || r.question_code,
      set_id: r.set_id || r.code || r.question_code,
      base: r.base,
      current: r.current,
      past: r.past,
      future: r.future,
      negative_an: r.negative_an,
      negative_mot: r.negative_mot,
      base_en: r.base_en,
      round_type: roundTypes[Math.floor(Math.random() * roundTypes.length)],
      source_batch_code: `kcf-transform-${key}`,
    }));
}

/* ───────────── 채점 ───────────── */

export function judgeChoiceAnswer(map, questionCode, selected, { errorType = 'wrong_choice' } = {}) {
  const row = map.get(questionCode);
  if (!row) return { ok: false, error: 'question_not_found' };
  const isCorrect = normalizeKo(selected) === normalizeKo(row.key);
  return {
    ok: true,
    is_correct: isCorrect,
    score: isCorrect ? 10 : 0,
    correct_answer: row.key,
    feedback: isCorrect ? '정답입니다.' : `정답은 "${row.key}"입니다.`,
    error_type: isCorrect ? 'none' : errorType,
  };
}

export function judgeFillBlank(questionCode, selected) {
  const row = fillBlankAnswers.get(questionCode) || findFillBlankSourceByCode(questionCode);
  if (!row) return { ok: false, error: 'question_not_found' };
  const judged = judgeChoiceAnswer(new Map([[questionCode, row]]), questionCode, selected);
  if (!judged.ok) return judged;
  // 예문은 정답과 함께, 답을 낸 뒤에만 돌려준다.
  return { ...judged, ...toFillBlankReveal(row) };
}

export function judgeListening(questionCode, selected) {
  const row = listeningAnswers.get(questionCode);
  if (!row) return { ok: false, error: 'question_not_found' };
  const isCorrect = stripPunct(selected) === stripPunct(row.sentence);
  return {
    ok: true,
    is_correct: isCorrect,
    score: isCorrect ? 10 : 0,
    correct_answer: row.sentence,
    feedback: isCorrect ? '정답입니다.' : '다시 들어 보세요.',
    error_type: isCorrect ? 'none' : 'wrong_choice',
  };
}

export function judgeTikitaka(questionCode, selected) {
  const row = tikitakaAnswers.get(questionCode);
  if (!row) return { ok: false, error: 'question_not_found' };
  const isCorrect = normalizeKo(selected) === normalizeKo(row.answer);
  return {
    ok: true,
    is_correct: isCorrect,
    score: isCorrect ? 10 : 0,
    correct_answer: row.answer,
    feedback: isCorrect ? '자연스러운 대답입니다.' : '이 상황에는 다른 표현이 자연스러워요.',
    error_type: isCorrect ? 'none' : 'wrong_choice',
  };
}

export function judgeDictation(questionCode, userAnswer) {
  const row = dictationAnswers.get(questionCode);
  if (!row) return { ok: false, error: 'question_not_found' };
  const isCorrect = stripPunct(userAnswer) === stripPunct(row.sentence);
  return {
    ok: true,
    is_correct: isCorrect,
    score: isCorrect ? 10 : 0,
    correct_answer: row.sentence,
    feedback: isCorrect ? '정확하게 받아썼어요.' : '다시 듣고 천천히 입력해 보세요.',
    error_type: isCorrect ? 'none' : 'typo',
  };
}

export function judgeWrongSentence(questionCode, selected) {
  const row = wrongSentenceAnswers.get(questionCode);
  if (!row) return { ok: false, error: 'question_not_found' };
  const isCorrect = stripPunct(selected) === stripPunct(row.answer);
  return {
    ok: true,
    is_correct: isCorrect,
    score: isCorrect ? 10 : 0,
    correct_answer: row.answer,
    feedback: isCorrect ? '틀린 문장을 잘 찾았어요.' : `틀린 문장은 "${row.answer}"입니다.`,
    error_type: isCorrect ? 'none' : 'wrong_choice',
  };
}

export function judgeSceneAnswer(questionCode, userSentence) {
  const truth = sceneTruths.get(questionCode);
  if (!truth) return { ok: false, error: 'question_not_found' };
  const text = stripPunct(userSentence);
  if (!text) return { ok: true, is_correct: false, score: 0, correct_answer: '', feedback: '문장을 입력해 주세요.', error_type: 'empty' };
  let matched = null;
  for (const row of truth.sentences || []) {
    const candidates = [row.sentence, ...(row.aliases || [])];
    if (candidates.some((c) => stripPunct(c) === text)) {
      matched = row.sentence;
      break;
    }
  }
  // 조사·어미만 조금 다른 경우를 위해 핵심 어절 포함 여부로 한 번 더 확인한다.
  if (!matched) {
    for (const row of truth.sentences || []) {
      const core = stripPunct(row.sentence).slice(0, 8);
      if (core && text.includes(core)) {
        matched = row.sentence;
        break;
      }
    }
  }
  return {
    ok: true,
    is_correct: !!matched,
    score: matched ? 10 : 0,
    correct_answer: matched || (truth.sentences?.[0]?.sentence || ''),
    feedback: matched ? '사진을 잘 설명했어요.' : '사진 속 장면을 더 자세히 표현해 보세요.',
    error_type: matched ? 'none' : 'meaning_mismatch',
  };
}

export function judgeImageChoice(questionCode, selectedOptionId) {
  const q = v6Answers.get(questionCode);
  if (!q) return { ok: false, error: 'question_not_found' };
  const isCorrect = selectedOptionId === q.answer_id;
  return {
    ok: true,
    is_correct: isCorrect,
    score: isCorrect ? 10 : 0,
    correct_text: q.answer_text,
    feedback: isCorrect ? '정답입니다.' : `정답은 "${q.answer_text}"입니다.`,
  };
}

/**
 * 게임·난이도의 '실제 문제 풀' 크기 — 안내 문구("문제은행 N개 중 무작위 10문제")에 쓴다.
 * 예전에는 뽑힌 10개(questions.length)를 돌려줘 "10개 중 무작위 10문제"로 오표기됐다.
 */
export function gamePoolSize(gameType, level = 'beginner') {
  const lv = String(level || 'beginner');
  const gt = String(gameType || 'typing').toLowerCase();
  switch (gt) {
    case 'typing':
      return (migRows('typing', lv) || BANK.sentences[lv] || []).length;
    case 'verb_typing':
      return (migRows('verb_typing', lv) || BANK.verbs[lv] || []).length;
    case 'fill_blank':
      return (migRows('fill_blank', lv) || BANK.sentences[lv] || []).length;
    case 'sentence_order':
      return (migRows('sentence_order', lv) || BANK.orderParts[lv] || []).length;
    case 'tikitaka':
      return (migRows('tikitaka', lv) || BANK.dialogues[lv] || BANK.dialogues.beginner || []).length;
    case 'listening':
      return (migRows('listening', lv) || BANK.sentences[lv] || []).length;
    case 'listening_dictation':
      return (migRows('listening_dictation', lv) || BANK.sentences[lv] || []).length;
    case 'wrong_sentence':
      return (migRows('wrong_sentence', lv) || BANK.sentences[lv] || []).length;
    case 'image_word_typing':
      if (lv === 'intermediate_advanced') return ((BANK.imageScenes && BANK.imageScenes.intermediate) || []).length;
      if (lv === 'intermediate' || lv === 'advanced') {
        return (migRows('v6_choice', lv) || (BANK.v6Choice && BANK.v6Choice[lv]) || []).length;
      }
      return (migRows('image_word_typing', 'beginner') || BANK.imageWord || []).length;
    case 'sentence_transform': {
      const key = lv === 'beginner' ? 'beginner' : 'intermediate_advanced';
      return (migRows('sentence_transform', key) || (BANK.transforms && BANK.transforms[key]) || []).length;
    }
    case 'word_match': {
      const key = BANK.wordMatch[lv] ? lv : 'beginner';
      return (migRows('word_match', lv) || BANK.wordMatch[key] || []).length;
    }
    case 'word_puzzle': {
      const key = BANK.puzzles[lv] ? lv : 'beginner';
      return (migRows('word_puzzle', lv) || BANK.puzzles[key] || []).length;
    }
    default:
      return (migRows('typing', lv) || BANK.sentences[lv] || []).length;
  }
}

export { LEVELS, shuffle };
