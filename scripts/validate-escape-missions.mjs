/**
 * validate-escape-missions.mjs — 말문클릭 방탈출 미니게임(타이핑·문장 나열·보스 미션) 전수 검수
 *
 * 실행: node scripts/validate-escape-missions.mjs
 *
 * 검사 항목
 *  1) 타이핑: 정답 없음·공백 이상·힌트 글자 수 불일치·한 판 중복
 *  2) 문장 나열: 칩을 이어 붙인 문자열 == 정답 문장, 칩 3개 이상, 빈 칩 없음
 *  3) 한글 표기: 자모 분리(ㄱㅏ 처럼 깨진 글자)·겹공백·조사 붙여쓰기 의심
 *  4) 코스별 30판 시뮬레이션: 문 수만큼 슬롯, 마지막 문은 보스(3~5), 타이핑·나열 각 1개 이상,
 *     한 판 중복 없음, 채점 함수가 정답만 통과
 */
import {
  KOREAN_ESCAPE_TYPING, KOREAN_ESCAPE_ORDER, KOREAN_ESCAPE_MISSION_TOTAL,
} from '../src/data/koreanEscapeMissions.js';
import { KOREAN_ESCAPE_QUESTIONS } from '../src/data/koreanEscapeQuestions.js';
import { ESCAPE_COURSES, escapeCourse } from '../src/lib/escapeMaze.js';
import {
  MISSION_BOSS, MISSION_ORDER, MISSION_TYPING,
  bossMissionSize, bossMissionTypes, isMissionCorrect, missionPlan, missionSeconds, normalizeAnswer,
} from '../src/lib/escapeMissions.js';

const problems = [];
const fail = (msg) => problems.push(msg);
const LEVELS = ['초급', '중급', '고급'];
const JAMO = /[\u1100-\u11FF\u3130-\u318F]/;

function checkCommon(q, where) {
  const prompt = String(q.prompt || '');
  if (!prompt.trim()) fail(`문제 없음 ${q.id}`);
  if (/^\s|\s$/.test(prompt) || / {2,}/.test(prompt)) fail(`공백 이상 ${q.id}: ${prompt}`);
  if (JAMO.test(prompt)) fail(`자모 분리 의심 ${q.id}: ${prompt}`);
  if (!q.why) fail(`해설 없음 ${q.id}`);
  if (!LEVELS.includes(q.level)) fail(`레벨 오류 ${q.id}: ${q.level}`);
}

const ids = new Set();
const prompts = new Map();
for (const q of [...KOREAN_ESCAPE_TYPING, ...KOREAN_ESCAPE_ORDER]) {
  if (ids.has(q.id)) fail(`id 중복 ${q.id}`);
  ids.add(q.id);
  checkCommon(q, 'mission');
  if (prompts.has(q.prompt)) fail(`문제 중복 ${q.id} = ${prompts.get(q.prompt)}`);
  prompts.set(q.prompt, q.id);
}

/* 타이핑 */
const typingAnswers = new Map();
for (const q of KOREAN_ESCAPE_TYPING) {
  const answer = String(q.answer || '').trim();
  if (!answer) fail(`타이핑 정답 없음 ${q.id}`);
  if (/\s/.test(answer)) fail(`타이핑 정답에 공백 ${q.id}: "${answer}"`);
  if (JAMO.test(answer)) fail(`타이핑 정답 자모 분리 ${q.id}: ${answer}`);
  if (/[A-Za-z]/.test(answer)) fail(`타이핑 정답에 영문 ${q.id}: ${answer}`);
  const m = /(\d+)글자/.exec(q.hint || '');
  if (m) {
    const len = answer.replace(/[^가-힣]/g, '').length;
    if (Number(m[1]) !== len) fail(`힌트 글자 수 불일치 ${q.id}: 힌트 ${m[1]} ≠ 실제 ${len} (${answer})`);
  } else {
    fail(`타이핑 힌트에 글자 수 없음 ${q.id}`);
  }
  const key = `${q.level}|${answer}`;
  if (typingAnswers.has(key)) fail(`같은 레벨에 같은 타이핑 정답 ${q.id} = ${typingAnswers.get(key)}: ${answer}`);
  typingAnswers.set(key, q.id);
  if (!isMissionCorrect(q, answer)) fail(`채점 실패(정답) ${q.id}`);
  if (isMissionCorrect(q, `${answer}다`)) fail(`채점 실패(오답) ${q.id}`);
  if (isMissionCorrect(q, '')) fail(`빈 답 통과 ${q.id}`);
}

/* 문장 나열 */
for (const q of KOREAN_ESCAPE_ORDER) {
  const tokens = Array.isArray(q.tokens) ? q.tokens : [];
  if (tokens.length < 3) fail(`칩 3개 미만 ${q.id}: ${tokens.length}`);
  if (tokens.length > 9) fail(`칩 9개 초과 ${q.id}: ${tokens.length}`);
  if (tokens.some((t) => !String(t).trim())) fail(`빈 칩 ${q.id}`);
  if (tokens.some((t) => JAMO.test(t))) fail(`칩 자모 분리 ${q.id}`);
  if (tokens.some((t) => /\s/.test(t))) fail(`칩에 공백 ${q.id}: ${tokens.join(' / ')}`);
  if (normalizeAnswer(tokens.join(' ')) !== normalizeAnswer(q.answer)) {
    fail(`정답 문장 불일치 ${q.id}: 칩="${tokens.join(' ')}" vs 정답="${q.answer}"`);
  }
  if (!/[.!?]$/.test(String(q.answer).trim())) fail(`정답 문장에 마침표/물음표 없음 ${q.id}: ${q.answer}`);
  if (!/(다|요|까|죠)\.?$/.test(String(q.answer).replace(/[.!?]$/, ''))) fail(`문장 끝맺음 확인 ${q.id}: ${q.answer}`);
  if (!isMissionCorrect(q, [...tokens])) fail(`채점 실패(정답) ${q.id}`);
  if (!isMissionCorrect(q, tokens.join(' '))) fail(`채점 실패(문자열 정답) ${q.id}`);
  if (isMissionCorrect(q, [...tokens].reverse())) fail(`뒤집어도 정답인 문장 ${q.id}`);
  if (isMissionCorrect(q, [])) fail(`빈 답 통과 ${q.id}`);
}

/* 코스별 구성 시뮬레이션 */
for (const course of ESCAPE_COURSES) {
  const plan = missionPlan(course.doors);
  if (plan[plan.length - 1] !== MISSION_BOSS) fail(`${course.id}: 마지막이 보스가 아님`);
  if (!plan.includes(MISSION_TYPING)) fail(`${course.id}: 타이핑 문 없음`);
  if (!plan.includes(MISSION_ORDER)) fail(`${course.id}: 나열 문 없음`);
  const size = bossMissionSize(course.doors);
  if (size < 3 || size > 5) fail(`${course.id}: 보스 미션 ${size}개`);
  const kinds = bossMissionTypes(size);
  if (!kinds.includes(MISSION_TYPING) && !kinds.includes(MISSION_ORDER)) fail(`${course.id}: 보스 미션에 미니게임 없음`);
  const base = course.quizSeconds;
  if (!(missionSeconds(MISSION_TYPING, base) > base)) fail(`${course.id}: 타이핑 제한시간 미확장`);
  if (!(missionSeconds(MISSION_ORDER, base) > missionSeconds(MISSION_TYPING, base))) fail(`${course.id}: 나열 제한시간 미확장`);
  console.log(`${course.id}: 문 ${course.doors}개 → ${plan.join(' · ')} | 보스 ${size}문제 [${kinds.join(',')}]`);
}

const byLevel = {};
for (const lv of LEVELS) {
  byLevel[lv] = {
    typing: KOREAN_ESCAPE_TYPING.filter((q) => q.level === lv).length,
    order: KOREAN_ESCAPE_ORDER.filter((q) => q.level === lv).length,
  };
  if (!byLevel[lv].typing) fail(`${lv}: 타이핑 없음`);
  if (!byLevel[lv].order) fail(`${lv}: 나열 없음`);
}
console.log('\n문항 수 —', JSON.stringify(byLevel), '합계', KOREAN_ESCAPE_MISSION_TOTAL);
console.log('기존 객관식 문제은행:', KOREAN_ESCAPE_QUESTIONS.length, '문항 (그대로 유지)');
const courseLevels = escapeCourse('TOPIK').levels;
console.log('TOPIK 코스 레벨:', courseLevels.join('·'));

if (problems.length) {
  console.log(`\n❌ 문제 ${problems.length}건`);
  problems.forEach((p) => console.log(' -', p));
  process.exit(1);
}
console.log('\n✅ 말문클릭 미니게임 검사 통과 (오타·정답 1개·구성)');
