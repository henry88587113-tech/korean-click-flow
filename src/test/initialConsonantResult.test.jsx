import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InitialConsonantAIGameRunner from '@/features/initialConsonantAI/InitialConsonantAIGameRunner';
import { DIFFICULTY_LEVELS } from '@/features/initialConsonantAI/pilotConfig';

// base44.functions.invoke mock — per-test 커스터마이즈 가능
const invokeMock = vi.fn();
vi.mock('@/api/base44Client', () => ({
  base44: {
    auth: { me: vi.fn().mockResolvedValue({ id: 'u1' }) },
    functions: { invoke: (...args) => invokeMock(...args) },
  },
}));

vi.mock('@/hooks/useSpeechSynthesis', () => ({
  useSpeechSynthesis: () => ({ supported: true, koVoiceAvailable: true, speaking: false, speak: vi.fn(), cancel: vi.fn() }),
}));

vi.mock('@/hooks/useMobileGameViewport', () => ({
  useMobileGameViewport: () => ({ keyboardOpen: false }),
}));

// 공통 3문제 (초성만 사용, word 필드는 서버가 노출하지 않는 비밀 정답 가정)
const QUESTIONS_3 = [
  { question_code: 'ICB001', initial_consonants: 'ㄱㄹ', difficulty: 'BEGINNER', word: '비밀정답1' },
  { question_code: 'ICB002', initial_consonants: 'ㄴㄹ', difficulty: 'BEGINNER', word: '비밀정답2' },
  { question_code: 'ICB003', initial_consonants: 'ㅁㄹ', difficulty: 'BEGINNER', word: '비밀정답3' },
];

const QUESTIONS_3_ADV = [
  { question_code: 'ICA001', initial_consonants: 'ㄱㄹ', difficulty: 'ADVANCED_COMBINED' },
  { question_code: 'ICA002', initial_consonants: 'ㄴㄹ', difficulty: 'ADVANCED_COMBINED' },
  { question_code: 'ICA003', initial_consonants: 'ㅁㄹ', difficulty: 'ADVANCED_COMBINED' },
];

function renderRunner() {
  return render(<MemoryRouter><InitialConsonantAIGameRunner /></MemoryRouter>);
}

// judge 구현을 answer 문자열 기반으로 자유롭게 교체 가능
function setupStart(questions, judgeImpl) {
  invokeMock.mockImplementation(async (fn, payload) => {
    if (fn === 'initialConsonantAIStart') return { ok: true, questions };
    if (fn === 'initialConsonantAIAsk') return { ok: true, reply: '네', countable: true };
    if (fn === 'initialConsonantAIJudge') {
      return judgeImpl ? judgeImpl(payload) : { ok: true, is_correct: payload.answer === '정답' };
    }
    return { ok: false };
  });
}

async function startBeginner(questions = QUESTIONS_3, judgeImpl) {
  setupStart(questions, judgeImpl);
  renderRunner();
  fireEvent.click(screen.getByText('초보자'));
  fireEvent.click(screen.getByRole('button', { name: '게임 시작' }));
  await waitFor(() => expect(screen.getByText('초성 퀴즈')).toBeInTheDocument());
}

async function startAdvanced(questions = QUESTIONS_3_ADV, judgeImpl) {
  setupStart(questions, judgeImpl);
  renderRunner();
  fireEvent.click(screen.getByText('중·고급자'));
  fireEvent.click(screen.getByRole('button', { name: '게임 시작' }));
  await waitFor(() => expect(screen.getByText('초성 퀴즈')).toBeInTheDocument());
}

async function submitAnswer(answer) {
  const input = screen.getByPlaceholderText('단어를 입력하세요');
  fireEvent.change(input, { target: { value: answer } });
  fireEvent.click(screen.getByRole('button', { name: '제출' }));
}

async function expectFeedback(text) {
  await waitFor(() => expect(screen.getByText(new RegExp(text))).toBeInTheDocument(), { timeout: 3000 });
}

// 정답 후 200ms 자동 진행 대기
async function waitAutoAdvance() {
  await act(async () => { await new Promise((r) => setTimeout(r, 320)); });
}

async function clickSkip() {
  fireEvent.click(screen.getByRole('button', { name: '건너뛰기' }));
}

async function awaitResult() {
  await waitFor(() => expect(screen.getByText('초성 AI 파일럿 완료')).toBeInTheDocument(), { timeout: 3000 });
}

beforeEach(() => {
  invokeMock.mockReset();
});

// 테스트 1 — 전체 정답
describe('초성 AI 결과 — 전체 정답', () => {
  it('3문제 모두 첫 제출 정답 → 오답 0, 틀린 문제 다시 풀기 버튼 없음', async () => {
    await startBeginner(QUESTIONS_3, (p) => ({ ok: true, is_correct: true }));
    for (let i = 0; i < 3; i++) {
      await submitAnswer('정답');
      await expectFeedback('정답입니다');
      await waitAutoAdvance();
    }
    await awaitResult();
    // 기본 결과 카드 요소 존재
    expect(screen.getByText(/맞힌 문제/)).toBeInTheDocument();
    // 기본 view=wrong → 틀린 문제 없음 안내
    expect(screen.getByText('틀린 문제가 없습니다.')).toBeInTheDocument();
    // 모든 문제 보기 → 3개
    fireEvent.click(screen.getByRole('button', { name: '모든 문제 보기' }));
    expect(screen.getAllByText(/문제 \d/).length).toBe(3);
    // 다시 풀기 버튼 없음
    expect(screen.queryByRole('button', { name: /틀린 문제만 다시 풀기/ })).not.toBeInTheDocument();
    // 비밀 정답 노출 없음
    expect(screen.queryByText('비밀정답1')).not.toBeInTheDocument();
  });
});

// 테스트 2 — 오답 존재 (정답 후 오답, 건너뜀)
describe('초성 AI 결과 — 오답 존재', () => {
  it('Q1 정답 / Q2 오답 후 정답 / Q3 건너뜀 → 오답만 보기 2개, 다시 풀기 (2)', async () => {
    const correctAnswers = { ICB001: '기름', ICB002: '나뢰', ICB003: '물레' };
    await startBeginner(QUESTIONS_3, (p) => ({ ok: true, is_correct: p.answer === correctAnswers[p.question_code] }));

    // Q1 정답
    await submitAnswer('기름');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    // Q2 오답 후 정답
    await submitAnswer('틀린답');
    await expectFeedback('오답입니');
    await submitAnswer('나뢰');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    // Q3 건너뛰기
    await clickSkip();
    await awaitResult();

    // 모든 문제 보기 → 3개
    fireEvent.click(screen.getByRole('button', { name: '모든 문제 보기' }));
    expect(screen.getAllByText(/문제 \d/).length).toBe(3);

    // 오답만 보기 → 2개 (Q2, Q3)
    fireEvent.click(screen.getByRole('button', { name: '오답만 보기' }));
    expect(screen.getAllByText(/문제 \d/).length).toBe(2);

    // 틀린 문제만 다시 풀기 (2)
    expect(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(2\)/ })).toBeInTheDocument();
  });
});

// 테스트 3 — 학생 답 표시 (정답)
describe('초성 AI 결과 — 정답 카드 표시', () => {
  it('ㄱㄹ / 기름 정답 → 카드에 초성·내 답·정답 배지 (대표 단어 비노출)', async () => {
    await startBeginner([QUESTIONS_3[0]], (p) => ({ ok: true, is_correct: p.answer === '기름' }));
    await submitAnswer('기름');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    await awaitResult();
    fireEvent.click(screen.getByRole('button', { name: '모든 문제 보기' }));
    expect(screen.getByText('ㄱㄹ')).toBeInTheDocument();
    expect(screen.getByText('기름')).toBeInTheDocument();
    expect(screen.getByText('정답')).toBeInTheDocument();
    // 비밀 정답(word) 노출 없음
    expect(screen.queryByText('비밀정답1')).not.toBeInTheDocument();
    // "정답:" 라벨(대표 정답 강제 노출) 없음
    expect(screen.queryByText(/정답:/)).not.toBeInTheDocument();
  });
});

// 테스트 4 — 오답 표시
describe('초성 AI 결과 — 오답 카드 표시', () => {
  it('ㄱㄹ / 사과 오답 → 초성·내 답·오답 배지 (대표 단어 비노출)', async () => {
    await startBeginner([QUESTIONS_3[0]], (p) => ({ ok: true, is_correct: false }));
    await submitAnswer('사과');
    await expectFeedback('오답입니');
    await clickSkip();
    await awaitResult();
    fireEvent.click(screen.getByRole('button', { name: '모든 문제 보기' }));
    expect(screen.getByText('ㄱㄹ')).toBeInTheDocument();
    expect(screen.getByText('사과')).toBeInTheDocument();
    expect(screen.getByText('오답')).toBeInTheDocument();
    expect(screen.queryByText('비밀정답1')).not.toBeInTheDocument();
    expect(screen.queryByText(/정답:/)).not.toBeInTheDocument();
  });
});

// 테스트 5 — 건너뛰기
describe('초성 AI 결과 — 건너뛰기', () => {
  it('건너뛴 문제는 오답만 보기에 포함, 내 답 대신 건너뜀 표시, 다시 풀기 대상', async () => {
    await startBeginner([QUESTIONS_3[0]], (p) => ({ ok: true, is_correct: false }));
    await clickSkip();
    await awaitResult();
    // 오답만 보기(기본)에 포함
    expect(screen.getByText('ㄱㄹ')).toBeInTheDocument();
    expect(screen.getByText('건너뜀')).toBeInTheDocument();
    expect(screen.getByText('오답')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(1\)/ })).toBeInTheDocument();
  });
});

// 테스트 6 — 문제 중복 기록 방지
describe('초성 AI 결과 — 중복 record 방지', () => {
  it('같은 문제에서 오답 후 정답 → 결과 카드 1개만 생성, 복습 대상 유지', async () => {
    await startBeginner([QUESTIONS_3[0]], (p) => ({ ok: true, is_correct: p.answer === '기름' }));
    await submitAnswer('틀린답');
    await expectFeedback('오답입니');
    await submitAnswer('기름');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    await awaitResult();
    // 모든 문제 보기 → 카드 1개
    fireEvent.click(screen.getByRole('button', { name: '모든 문제 보기' }));
    expect(screen.getAllByText(/문제 \d/).length).toBe(1);
    // 오답만 보기(기본) → hadWrongAttempt 이므로 복습 대상 포함
    fireEvent.click(screen.getByRole('button', { name: '오답만 보기' }));
    expect(screen.getAllByText(/문제 \d/).length).toBe(1);
    expect(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(1\)/ })).toBeInTheDocument();
  });
});

// 테스트 7 — 틀린 문제만 다시 풀기 (문제 재사용, 서버 재조회 없음, qIndex 0)
describe('초성 AI 결과 — 틀린 문제 다시 풀기 시작', () => {
  it('오답 2개 → 재도전 시 원래 오답 2개만 출제, initialConsonantAIStart 재호출 없음, qIndex 0', async () => {
    const correct = { ICB001: '기름', ICB002: '나뢰', ICB003: '물레' };
    await startBeginner(QUESTIONS_3, (p) => ({ ok: true, is_correct: p.answer === correct[p.question_code] }));
    // Q1 정답
    await submitAnswer('기름');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    // Q2 오답 후 건너뛰기
    await submitAnswer('틀린');
    await expectFeedback('오답입니');
    await clickSkip();
    // Q3 오답 후 건너뛰기
    await submitAnswer('틀린');
    await expectFeedback('오답입니');
    await clickSkip();
    await awaitResult();

    const startCallsBefore = invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIStart').length;
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(2\)/ }));
    await waitFor(() => expect(screen.getByText('초성 퀴즈')).toBeInTheDocument());
    // initialConsonantAIStart 재호출 없음
    const startCallsAfter = invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIStart').length;
    expect(startCallsAfter).toBe(startCallsBefore);
    // qIndex 0 → 1/2 표시
    expect(screen.getByText('1/2')).toBeInTheDocument();
    // 출제된 문제가 원래 오답 2개(ICB002, ICB003). ICB001(정답)은 미포함 확인은 초성으로 간접.
    // Q2 초성 ㄴㄹ, Q3 초성 ㅁㄹ
    expect(screen.getByText('ㄴㄹ')).toBeInTheDocument();
  });
});

// 테스트 8 — 재도전 판정 (서버 initialConsonantAIJudge 재사용)
describe('초성 AI 재도전 — 서버 판정 재사용', () => {
  it('재도전 중 답 제출 시 initialConsonantAIJudge 호출 (프론트 직접 판정 X)', async () => {
    const correct = { ICB001: '기름', ICB002: '나뢰', ICB003: '물레' };
    await startBeginner(QUESTIONS_3, (p) => ({ ok: true, is_correct: p.answer === correct[p.question_code] }));
    await submitAnswer('기름');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    await submitAnswer('틀린');
    await expectFeedback('오답입니');
    await clickSkip();
    await submitAnswer('틀린');
    await expectFeedback('오답입니');
    await clickSkip();
    await awaitResult();

    const judgeCallsBefore = invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIJudge').length;
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(2\)/ }));
    await waitFor(() => expect(screen.getByText('초성 퀴즈')).toBeInTheDocument());
    // 재도전 Q1(=원 Q2) 정답
    await submitAnswer('나뢰');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    const judgeCallsAfter = invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIJudge').length;
    expect(judgeCallsAfter).toBeGreaterThan(judgeCallsBefore);
  });
});

// 테스트 9 — 재도전 완료
describe('초성 AI 재도전 — 완료 후 복습 대상 갱신 + 최초 점수 유지', () => {
  it('재도전 2개 모두 정답 → 틀린 문제가 없습니다, 최초 점수 유지', async () => {
    const correct = { ICB001: '기름', ICB002: '나뢰', ICB003: '물레' };
    await startBeginner(QUESTIONS_3, (p) => ({ ok: true, is_correct: p.answer === correct[p.question_code] }));
    await submitAnswer('기름');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    await submitAnswer('틀린');
    await expectFeedback('오답입니');
    await clickSkip();
    await submitAnswer('틀린');
    await expectFeedback('오답입니');
    await clickSkip();
    await awaitResult();
    // 최초 점수: 1/3
    expect(screen.getByText('1/3')).toBeInTheDocument();

    // 재도전
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(2\)/ }));
    await waitFor(() => expect(screen.getByText('초성 퀴즈')).toBeInTheDocument());
    // 재도전 Q1 정답
    await submitAnswer('나뢰');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    // 재도전 Q2 정답
    await submitAnswer('물레');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    await awaitResult();

    // 복습 대상 0 → 틀린 문제가 없습니다.
    expect(screen.getByText('틀린 문제가 없습니다.')).toBeInTheDocument();
    // 최초 점수 유지 (1/3)
    expect(screen.getByText('1/3')).toBeInTheDocument();
    // 다시 풀기 버튼 없음
    expect(screen.queryByRole('button', { name: /틀린 문제만 다시 풀기/ })).not.toBeInTheDocument();
  });
});

// 테스트 10 — 모든 난이도
describe('초성 AI 결과 — 난이도 무관 동작', () => {
  it('중·고급자(ADVANCED_COMBINED)에서도 동일 결과/복습 로직 동작', async () => {
    await startAdvanced(QUESTIONS_3_ADV, (p) => ({ ok: true, is_correct: p.answer === '정답' }));
    await submitAnswer('정답');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    await clickSkip();
    await submitAnswer('틀린');
    await expectFeedback('오답입니');
    await clickSkip();
    await awaitResult();
    // 오답만 보기(기본) → 2개
    expect(screen.getAllByText(/문제 \d/).length).toBe(2);
    expect(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(2\)/ })).toBeInTheDocument();
    // 모든 문제 보기 → 3개
    fireEvent.click(screen.getByRole('button', { name: '모든 문제 보기' }));
    expect(screen.getAllByText(/문제 \d/).length).toBe(3);
  });
});

// 테스트 11 — 모든 실제 difficulty 순회 parameterized (공통 코드 경로 검증)
// 시나리오(각 난이도 동일):
//   Q1: 첫 시도 정답 / Q2: 오답 후 정답 / Q3: 건너뛰기
// 예상:
//   모든 문제 보기 = 3 / 오답만 보기 = 2(Q2,Q3) / 틀린 문제만 다시 풀기 (2)
//   재도전 문제 = 원래 Q2+Q3 / initialConsonantAIStart 재호출 없음 / 최초 점수 유지
describe.each(DIFFICULTY_LEVELS)('초성 AI 결과 — 전 난이도 순회 [%s]', (diff) => {
  it('Q1정답/Q2오답후정답/Q3건너뜀 → 동일 결과·복습 로직, 서버 재조회 없음, 최초 점수 유지', async () => {
    const isBeginner = diff === 'BEGINNER';
    const questions = isBeginner ? QUESTIONS_3 : QUESTIONS_3_ADV;
    const correct = isBeginner
      ? { ICB001: '기름', ICB002: '나뢰', ICB003: '물레' }
      : { ICA001: '기름', ICA002: '나뢰', ICA003: '물레' };
    const starter = isBeginner ? startBeginner : startAdvanced;
    await starter(questions, (p) => ({ ok: true, is_correct: p.answer === correct[p.question_code] }));

    // Q1 첫 시도 정답
    await submitAnswer('기름');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    // Q2 오답 후 정답
    await submitAnswer('틀린답');
    await expectFeedback('오답입니');
    await submitAnswer('나뢰');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    // Q3 건너뛰기
    await clickSkip();
    await awaitResult();

    // 최초 점수: Q1 + Q2 = 2/3
    expect(screen.getByText('2/3')).toBeInTheDocument();

    // 모든 문제 보기 = 3
    fireEvent.click(screen.getByRole('button', { name: '모든 문제 보기' }));
    expect(screen.getAllByText(/문제 \d/).length).toBe(3);

    // 오답만 보기 = Q2(hadWrongAttempt) + Q3(skipped) = 2
    fireEvent.click(screen.getByRole('button', { name: '오답만 보기' }));
    expect(screen.getAllByText(/문제 \d/).length).toBe(2);

    // 틀린 문제만 다시 풀기 (2)
    expect(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(2\)/ })).toBeInTheDocument();

    // 재도전 시작 — initialConsonantAIStart 재호출 없음
    const startCallsBefore = invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIStart').length;
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기 \(2\)/ }));
    await waitFor(() => expect(screen.getByText('초성 퀴즈')).toBeInTheDocument());
    const startCallsAfter = invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIStart').length;
    expect(startCallsAfter).toBe(startCallsBefore);

    // 재도전 문제 = 원래 Q2 + Q3 만 (2문제). qIndex 0 → 1/2
    expect(screen.getByText('1/2')).toBeInTheDocument();
    // Q2 초성 ㄴㄹ 확인 (원본 Q2 재사용)
    expect(screen.getByText('ㄴㄹ')).toBeInTheDocument();

    // 재도전 중 서버 initialConsonantAIJudge 재사용
    const judgeCallsBefore = invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIJudge').length;
    await submitAnswer('나뢰');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    const judgeCallsAfter = invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIJudge').length;
    expect(judgeCallsAfter).toBeGreaterThan(judgeCallsBefore);

    // 재도전 Q2(=원 Q3) 정답 후 완료
    await submitAnswer('물레');
    await expectFeedback('정답입니다');
    await waitAutoAdvance();
    await awaitResult();

    // 복습 대상 0 → 틀린 문제가 없습니다.
    expect(screen.getByText('틀린 문제가 없습니다.')).toBeInTheDocument();
    // 최초 점수 유지 (2/3)
    expect(screen.getByText('2/3')).toBeInTheDocument();
    // 다시 풀기 버튼 없음
    expect(screen.queryByRole('button', { name: /틀린 문제만 다시 풀기/ })).not.toBeInTheDocument();
    // 대표 정답 단어 비노출
    expect(screen.queryByText('비밀정답1')).not.toBeInTheDocument();
    expect(screen.queryByText(/정답:/)).not.toBeInTheDocument();
  });
});