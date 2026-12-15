// TOPIK 게임 출제·채점 로직 검증 스크립트.
//   실행: node tools/topik-logic-check.mjs
// · 문항마다 정답 판정/오답 판정, 순서 배열 칩 복원, 해설 유무를 확인한다.
// · 한 판 구성(10문항·유형 5종)·점수 계산·유형별 정확도·오답 복습 문항 조회까지 검사한다.
// · 배포 전 차단기(qa-gate/gate.mjs)가 같은 항목을 검사하므로, 문항을 고친 뒤 빠르게 볼 때 쓴다.
import { TOPIK_LEVELS, TOPIK_QUESTIONS, TOPIK_TYPES } from '../src/data/koreanTopikQuestions.js';
import {
  buildTopikRound, judgeTopikAnswer, shuffleTokens, computeTopikScore,
  computeTopikTypeAccuracies, buildTopikReviewRound, TOPIK_MAX_SCORE,
} from '../src/lib/topikGameUtils.js';

let errors = 0;
const fail = (m) => { errors += 1; console.log('FAIL', m); };

for (const level of TOPIK_LEVELS) {
  const byType = TOPIK_QUESTIONS[level.id];
  let count = 0;
  for (const type of TOPIK_TYPES) {
    for (const q of byType[type]) {
      count += 1;
      if (q.type === 'order') {
        // 1) 정답 그대로 → 정답
        if (!judgeTopikAnswer(q, q.answer).isCorrect) fail(`${q.id} 정답 판정 실패`);
        // 2) 섞은 칩을 원래 순서로 되돌리면 정답
        const shuffled = shuffleTokens(q.tokens);
        if (!judgeTopikAnswer(q, q.tokens).isCorrect) fail(`${q.id} 정답 순서 판정 실패`);
        // 3) 뒤집으면 오답이어야 한다(단어가 우연히 대칭인 경우 제외)
        const reversed = [...q.tokens].reverse();
        if (reversed.join(' ') !== q.answer && judgeTopikAnswer(q, reversed).isCorrect) fail(`${q.id} 뒤집어도 정답 처리`);
        // 4) 일부만 넣으면 오답
        if (judgeTopikAnswer(q, q.tokens.slice(0, 2)).isCorrect) fail(`${q.id} 일부만으로 정답 처리`);
        // 5) 섞은 칩이 정답 순서와 같지 않아야 한다
        if (shuffled.join(' ') === q.answer && q.tokens.length > 3) fail(`${q.id} 칩이 섞이지 않음`);
        // 6) 실제 러너처럼 '칩 인덱스'로 제출해도 정답이 된다(토큰 배열로 변환 후 채점)
        const tokenOrder = shuffled;
        const picked = tokenOrder
          .map((tok, i) => ({ tok, i }))
          .sort((a, b) => q.tokens.indexOf(a.tok) - q.tokens.indexOf(b.tok))
          .map((o) => o.i);
        const submitted = picked.map((i) => tokenOrder[i]);
        if (submitted.join(' ') !== q.answer) fail(`${q.id} 칩 인덱스 제출 복원 실패`);
        if (!judgeTopikAnswer(q, submitted).isCorrect) fail(`${q.id} 칩 인덱스 제출이 오답 처리`);
      } else {
        if (!judgeTopikAnswer(q, q.answer).isCorrect) fail(`${q.id} 정답 판정 실패`);
        const wrong = q.options.find((o) => o !== q.answer);
        if (judgeTopikAnswer(q, wrong).isCorrect) fail(`${q.id} 오답이 정답 처리`);
        if (q.options.length !== 4) fail(`${q.id} 보기 4개 아님`);
        if (new Set(q.options).size !== 4) fail(`${q.id} 보기 중복`);
        if (!q.options.includes(q.answer)) fail(`${q.id} 정답이 보기에 없음`);
        if (!q.why || q.why.length < 10) fail(`${q.id} 해설 부족`);
      }
    }
  }
  console.log(`${level.id}: ${count}문항 검사`);
}

// 한 판 구성·채점·오답 복습 흐름
for (const level of TOPIK_LEVELS) {
  const round = buildTopikRound(level.id);
  if (round.length !== 10) fail(`${level.id} 한 판 문항 ${round.length}`);
  const records = round.map((q, i) => ({
    questionIndex: i, questionId: q.id, type: q.type, prompt: q.question,
    userAnswer: i % 3 === 0 ? '틀린답' : q.answer, correctAnswer: q.answer,
    isCorrect: i % 3 !== 0, answerStatus: i % 3 === 0 ? 'answered' : 'answered',
    explanation: q.why, points: i % 3 !== 0 ? 10 : 0, maxPoints: 10,
  }));
  const correct = records.filter((r) => r.isCorrect).length;
  const score = computeTopikScore(correct);
  if (score !== correct * 10 || score > TOPIK_MAX_SCORE) fail(`${level.id} 점수 계산`);
  const acc = computeTopikTypeAccuracies(records);
  const accTotal = Object.values(acc).reduce((s, v) => s + v.total, 0);
  if (accTotal !== 10) fail(`${level.id} 유형별 합계 ${accTotal}`);
  const review = buildTopikReviewRound(records);
  if (review.length !== records.filter((r) => !r.isCorrect).length) fail(`${level.id} 오답 복습 문항 수`);
  if (review.some((q) => !q || !q.why)) fail(`${level.id} 오답 복습 문항 조회 실패`);
  console.log(`${level.id}: 점수 ${score} · 유형 ${Object.keys(acc).length}종 · 오답 복습 ${review.length}문항`);
}

console.log(errors === 0 ? 'OK — 모든 검사 통과' : `실패 ${errors}건`);
process.exit(errors === 0 ? 0 : 1);
