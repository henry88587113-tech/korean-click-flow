import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { act } from 'react';
import { MemoryRouter } from 'react-router-dom';
import SentenceTransformGameRunner from '@/components/games/SentenceTransformGameRunner';
import { I18nProvider } from '@/i18n/I18nContext';

const saveResultMock = vi.hoisted(() => vi.fn());

// 10개 세트 × 각 1개 랜덤 변신 목표 — 서버가 지정한 round_type을 모방한다.
const TEST_SETS = vi.hoisted(() => {
  const roundTypes = [
    'current', 'past', 'future', 'negative_an', 'negative_mot',
    'past', 'current', 'future', 'negative_mot', 'negative_an',
  ];
  return roundTypes.map((round_type, i) => {
    const n = i + 1;
    return {
      question_code: `st_ko_beg_test_${String(n).padStart(4, '0')}`,
      set_id: `S${String(n).padStart(3, '0')}`,
      base: `동작${n}을 하다`,
      current: `동작${n}을 해요`,
      past: `동작${n}을 했어요`,
      future: `동작${n}을 할 거예요`,
      negative_an: `동작${n}을 안 할 거예요`,
      negative_mot: `동작${n}을 못 할 거예요`,
      base_en: `to do action ${n}`,
      current_en: `I do action ${n}.`,
      past_en: `I did action ${n}.`,
      future_en: `I will do action ${n}.`,
      negative_an_en: `I will not do action ${n}.`,
      negative_mot_en: `I cannot do action ${n}.`,
      source_batch_code: 'test_batch',
      round_type: round_type,
    };
  });
});

// ── Hook / Service Mock ─────────────────────────────────────
vi.mock('@/services/sentenceTransformService', () => ({
  fetchSentenceTransformSets: vi.fn(async () => ({ ok: true, sets: TEST_SETS })),
}));

vi.mock('@/hooks/useGameAccessGate', () => ({
  useGameAccessGate: () => ({
    profileLoading: false,
    blockReason: null,
    requestStart: (cb) => cb(),
    clearBlock: () => {},
    refreshGuest: () => {},
  }),
}));

vi.mock('@/hooks/useGameResultSave', () => ({
  useGameResultSave: () => ({
    isAuthenticated: true,
    saveState: 'idle',
    saveResult: saveResultMock,
    retrySave: () => {},
    resetSave: () => {},
  }),
}));

vi.mock('@/hooks/useSpeechPlayer', () => ({
  useSpeechPlayer: () => ({
    state: 'idle',
    speaking: false,
    loading: false,
    speak: () => {},
    cancel: () => {},
  }),
}));

vi.mock('@/hooks/useMobileGameViewport', () => ({
  useMobileGameViewport: () => {},
}));

// ── Helpers ──────────────────────────────────────────────────
const ROUND_LABELS = {
  current: '현재형',
  past: '과거형',
  future: '미래형',
  negative_an: "'안' 부정형",
  negative_mot: "'못' 부정형",
};

function sourceOf(set) {
  if (set.round_type === 'current') return set.base;
  if (set.round_type === 'past') return set.current;
  if (set.round_type === 'future') return set.past;
  return set.future;
}
function sourceEnOf(set) {
  if (set.round_type === 'current') return set.base_en;
  if (set.round_type === 'past') return set.current_en;
  if (set.round_type === 'future') return set.past_en;
  return set.future_en;
}
function targetOf(set) {
  return set[set.round_type];
}

async function startGame(difficulty = 'beginner') {
  render(
    <I18nProvider>
      <MemoryRouter>
        <SentenceTransformGameRunner difficulty={difficulty} />
      </MemoryRouter>
    </I18nProvider>
  );
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function advance(ms) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function typeAndSubmit(text) {
  fireEvent.change(screen.getByPlaceholderText('바꾼 문장을 입력하세요'), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole('button', { name: '제출' }));
}

function clickBeginnerTarget(set) {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(targetOf(set)) }));
}

function playFullBeginnerGame() {
  for (let i = 0; i < 10; i += 1) {
    clickBeginnerTarget(TEST_SETS[i]);
    advance(800);
  }
}

function playFullTypingGame(answers) {
  for (let i = 0; i < 10; i += 1) {
    typeAndSubmit(answers[i]);
    advance(800);
  }
}

// ── Setup / Teardown ────────────────────────────────────────
beforeEach(() => {
  vi.useFakeTimers();
  saveResultMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

// ── 초급: 10문장 × 각 1 변신 목표 ─────────────────────────────
describe('문장 변신 러너 — 10문장 랜덤 구조 (초급 5지선다)', () => {
  it('첫 문제: 문제 1/10, 서버 지정 변신 목표의 SOURCE·영어·보기 5개·목표 배지 표시', async () => {
    await startGame('beginner');
    expect(screen.getByText('문제 1 / 10')).toBeInTheDocument();
    const first = TEST_SETS[0];
    expect(screen.getByText(sourceOf(first), { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText(sourceEnOf(first))).toBeInTheDocument();
    expect(screen.getByText('현재형으로 바꾸세요.')).toBeInTheDocument();
    expect(screen.getByText('목표 · 현재형')).toBeInTheDocument();
    // 5지선다 보기 5개
    const optionButtons = screen.getAllByRole('button').filter((b) =>
      ['동작1을 해요', '동작1을 했어요', '동작1을 할 거예요', '동작1을 안 할 거예요', '동작1을 못 할 거예요']
        .some((t) => b.textContent.includes(t))
    );
    expect(optionButtons).toHaveLength(5);
  });

  it('문제 이동 시 다음 문장 기준으로 SOURCE·영어·목표 배지 전환 (2번째 문장 = past 목표)', async () => {
    await startGame('beginner');
    clickBeginnerTarget(TEST_SETS[0]);
    advance(800);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
    const second = TEST_SETS[1];
    expect(screen.getByText(sourceOf(second), { selector: 'p' })).toBeInTheDocument();
    expect(screen.getByText(sourceEnOf(second))).toBeInTheDocument();
    expect(screen.getByText('목표 · 과거형')).toBeInTheDocument();
    expect(screen.getByText('과거형으로 바꾸세요.')).toBeInTheDocument();
  });

  it('정답 선택 후 800ms 뒤 자동 다음 문제 이동 (799ms에는 이동하지 않음)', async () => {
    await startGame('beginner');
    clickBeginnerTarget(TEST_SETS[0]);
    advance(799);
    expect(screen.getByText('문제 1 / 10')).toBeInTheDocument();
    advance(1);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
  });

  it('판정 후 중복 클릭 차단 — 재클릭해도 이중 채점/이동 없음', async () => {
    await startGame('beginner');
    clickBeginnerTarget(TEST_SETS[0]);
    expect(screen.getByText('10점')).toBeInTheDocument();
    clickBeginnerTarget(TEST_SETS[0]);
    clickBeginnerTarget(TEST_SETS[0]);
    expect(screen.getByText('10점')).toBeInTheDocument();
    advance(800);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
  });

  it('오답 선택도 800ms 후 자동 이동 (재시도 버튼 없음)', async () => {
    await startGame('beginner');
    fireEvent.click(screen.getByRole('button', { name: /동작1을 했어요/ })); // current 목표에 과거형 선택 → 오답
    expect(screen.getByText(/오답입니다/)).toBeInTheDocument();
    advance(800);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
  });

  it('5문제 경계(문제 5→6)에 SET CLEAR/추가 대기 없이 즉시 다음 문장 이동', async () => {
    await startGame('beginner');
    for (let i = 0; i < 5; i += 1) {
      clickBeginnerTarget(TEST_SETS[i]);
      advance(800);
    }
    expect(screen.getByText('문제 6 / 10')).toBeInTheDocument();
    expect(screen.queryByText(/SENTENCE CLEAR/)).toBeNull();
  });

  it('ROUND 개념 제거 — ROUND N/M 표시와 5단계 배지 행이 화면에 없음', async () => {
    await startGame('beginner');
    expect(screen.queryByText(/ROUND/)).toBeNull();
    // 목표 배지는 현재 문제 1개만
    const badges = screen.getAllByText(/^목표 · /);
    expect(badges).toHaveLength(1);
  });

  it('10문제 완료 → 서로 다른 10문장 저장 계약 (questionCode distinct 10, questionIndex 0~9)', async () => {
    await startGame('beginner');
    playFullBeginnerGame();
    expect(saveResultMock).toHaveBeenCalledTimes(1);
    const arg = saveResultMock.mock.calls[0][0];
    expect(arg.gameType).toBe('sentence_transform');
    expect(arg.difficulty).toBe('beginner');
    expect(arg.totalQuestions).toBe(10);
    expect(arg.answerRecords).toHaveLength(10);
    expect(new Set(arg.answerRecords.map((r) => r.questionCode)).size).toBe(10);
    expect(arg.answerRecords.map((r) => r.questionIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // 각 문제의 변신 목표는 서버 지정값 그대로
    arg.answerRecords.forEach((r, i) => {
      expect(r.roundType).toBe(TEST_SETS[i].round_type);
    });
    expect(arg.correctCount).toBe(10);
    expect(arg.score).toBe(100);
  });
});

// ── 중·고급: 직접 타이핑 ─────────────────────────────────────
describe('문장 변신 러너 — 중·고급 입력형 (10문장 랜덤 구조)', () => {
  it('입력 제출 후 800ms 자동 이동 (SET CLEAR 없음)', async () => {
    await startGame('intermediate_advanced');
    typeAndSubmit(targetOf(TEST_SETS[0]));
    expect(screen.getByText(/정답!/)).toBeInTheDocument();
    advance(799);
    expect(screen.getByText('문제 1 / 10')).toBeInTheDocument();
    advance(1);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
  });

  it('제출 후 입력/버튼 잠금 — 연속 제출은 1회만 판정', async () => {
    await startGame('intermediate_advanced');
    typeAndSubmit(targetOf(TEST_SETS[0]));
    const submitBtn = screen.getByRole('button', { name: '제출' });
    expect(submitBtn).toBeDisabled();
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    expect(screen.getByText('10점')).toBeInTheDocument();
    advance(800);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
  });

  it('빈 입력은 제출되지 않는다', async () => {
    await startGame('intermediate_advanced');
    const input = screen.getByPlaceholderText('바꾼 문장을 입력하세요');
    fireEvent.change(input, { target: { value: '   ' } });
    expect(screen.getByRole('button', { name: '제출' })).toBeDisabled();
    expect(screen.getByText('문제 1 / 10')).toBeInTheDocument();
  });

  it('Enter(form submit)로도 제출 정상', async () => {
    await startGame('intermediate_advanced');
    const input = screen.getByPlaceholderText('바꾼 문장을 입력하세요');
    fireEvent.change(input, { target: { value: targetOf(TEST_SETS[0]) } });
    fireEvent.submit(input.closest('form'));
    expect(screen.getByText(/정답!/)).toBeInTheDocument();
  });

  it('10문제 완료 → 서로 다른 10문장 저장, 7정답 → score 70', async () => {
    await startGame('intermediate_advanced');
    const answers = TEST_SETS.map((s, i) => (i < 7 ? targetOf(s) : '가나다'));
    playFullTypingGame(answers);
    expect(saveResultMock).toHaveBeenCalledTimes(1);
    const arg = saveResultMock.mock.calls[0][0];
    expect(arg.difficulty).toBe('intermediate_advanced');
    expect(arg.totalQuestions).toBe(10);
    expect(arg.answerRecords).toHaveLength(10);
    expect(new Set(arg.answerRecords.map((r) => r.questionCode)).size).toBe(10);
    expect(arg.correctCount).toBe(7);
    expect(arg.wrongCount).toBe(3);
    expect(arg.score).toBe(70);
  });
});

// ── 중·고급 입력창 자동 focus ────────────────────────────────
describe('문장 변신 러너 — 중·고급 입력창 자동 focus', () => {
  const inputEl = () => screen.getByPlaceholderText('바꾼 문장을 입력하세요');
  const expectFocused = () => expect(document.activeElement).toBe(inputEl());

  it('게임 시작 첫 문제 표시 즉시 입력창 자동 focus', async () => {
    await startGame('intermediate_advanced');
    expect(screen.getByText('문제 1 / 10')).toBeInTheDocument();
    expectFocused();
  });

  it('정답 제출 → 800ms 다음 문장 진입 시 자동 focus 재지정', async () => {
    await startGame('intermediate_advanced');
    typeAndSubmit(targetOf(TEST_SETS[0]));
    expect(screen.getByText(/정답!/)).toBeInTheDocument();
    advance(800);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
    expectFocused();
  });

  it('오답 제출 → 다음 문장 진입 시 자동 focus 재지정', async () => {
    await startGame('intermediate_advanced');
    typeAndSubmit('가나다');
    expect(screen.getByText(/오답입니다/)).toBeInTheDocument();
    advance(800);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
    expectFocused();
  });

  it('문장 전환(랜덤 목표 변경)마다 자동 focus 유지 — 5번째 문장까지', async () => {
    await startGame('intermediate_advanced');
    for (let i = 0; i < 5; i += 1) {
      expectFocused();
      expect(screen.getByText(`문제 ${i + 1} / 10`)).toBeInTheDocument();
      typeAndSubmit(targetOf(TEST_SETS[i]));
      advance(800);
    }
  });

  it('입력 도중 focus가 풀려도 다음 문장 진입 시 자동 focus 복구', async () => {
    await startGame('intermediate_advanced');
    typeAndSubmit(targetOf(TEST_SETS[0]));
    advance(800);
    expect(screen.getByText('문제 2 / 10')).toBeInTheDocument();
    // 사용자가 다른 곳을 클릭해 focus가 풀린 상황 시뮬레이션
    (screen.getByRole('button', { name: '다시 듣기' }) || document.body).focus?.();
    expect(document.activeElement).not.toBe(inputEl());
    typeAndSubmit('가나다');
    advance(800);
    expect(screen.getByText('문제 3 / 10')).toBeInTheDocument();
    expectFocused();
  });
});