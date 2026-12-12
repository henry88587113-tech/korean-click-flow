import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { act } from 'react';
import { MemoryRouter } from 'react-router-dom';
import TypingGameRunner from '@/components/games/TypingGameRunner';

// ── Hook Mock ──────────────────────────────────────────────
const saveResultMock = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useGuestTrial', () => ({
  useGuestTrial: () => ({
    isGuest: false,
    trialState: { completedPlayCount: 0, remainingPlayCount: 5 },
    canStart: () => ({ allowed: true, isGuest: false }),
    markCompleted: () => {},
    refresh: () => {},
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

// MeaningPronunciation가 사용하는 useSpeechPlayer를 speak spy로 mock.
// (실제 hook API shape — state/supported/speaking/loading/speak/cancel)
// speechStateRef로 per-test state 제어 가능(error 시 버튼 재활성화 검증 등).
const speechSpeakMock = vi.hoisted(() => vi.fn());
const speechStateRef = vi.hoisted(() => ({ state: 'idle', speaking: false, loading: false }));
vi.mock('@/hooks/useSpeechPlayer', () => ({
  useSpeechPlayer: () => ({
    state: speechStateRef.state,
    supported: true,
    speaking: speechStateRef.speaking,
    loading: speechStateRef.loading,
    speak: speechSpeakMock,
    cancel: () => {},
  }),
  __resetSpeechCacheForTests: () => {},
}));

// ── Config ─────────────────────────────────────────────────
const BEGINNER_CONFIG = {
  level: 'beginner',
  title: '초보자 타이핑 게임',
  questions: ['안녕하세요.', '감사합니다.'],
  timeLimit: 60,
  allowRetry: true,
  scorePerQuestion: 100,
};

const INTERMEDIATE_CONFIG = {
  level: 'intermediate',
  title: '중급자 타이핑 게임',
  questions: ['오늘 날씨가 좋아요.', '점심 먹었어요?'],
  timeLimit: 45,
  allowRetry: false,
  scorePerQuestion: 100,
};

const ADVANCED_CONFIG = {
  level: 'advanced',
  title: '고급자 타이핑 게임',
  questions: ['복잡한 문장입니다.', '또 다른 문장입니다.'],
  timeLimit: 30,
  allowRetry: false,
  scorePerQuestion: 100,
};

const TEN_QUESTION_CONFIG = {
  level: 'beginner',
  title: '10문제 타이핑 게임',
  questions: Array.from({ length: 10 }, (_, i) => `문장${i + 1}.`),
  timeLimit: 60,
  allowRetry: false,
  scorePerQuestion: 100,
};

const VERB_TYPING_CONFIG = {
  level: 'beginner',
  title: '동사 타이핑 게임',
  questions: ['공부하다', '먹다'],
  timeLimit: 60,
  allowRetry: false,
  scorePerQuestion: 100,
  gameType: 'verb_typing',
};

// ── Helpers ────────────────────────────────────────────────
function renderGame(config) {
  return render(
    <MemoryRouter>
      <TypingGameRunner config={config} />
    </MemoryRouter>
  );
}

function startGame() {
  fireEvent.click(screen.getByRole('button', { name: /게임 시작/ }));
}

function typeAnswer(text) {
  fireEvent.change(screen.getByPlaceholderText('여기에 문장을 입력하세요.'), {
    target: { value: text },
  });
}

function clickSubmit() {
  fireEvent.click(screen.getByRole('button', { name: '제출' }));
}

function clickNextQuestion() {
  fireEvent.click(screen.getByRole('button', { name: '다음 문제' }));
}

function clickRestart() {
  fireEvent.click(screen.getByRole('button', { name: /다시 하기/ }));
}

function advance(ms) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function openQuitModal() {
  const buttons = screen.getAllByRole('button', { name: '게임 그만하기' });
  fireEvent.click(buttons[0]);
}

function clickContinue() {
  fireEvent.click(screen.getByRole('button', { name: '계속하기' }));
}

// ── Setup / Teardown ───────────────────────────────────────
beforeEach(() => {
  vi.useFakeTimers();
  saveResultMock.mockClear();
  speechStateRef.state = 'idle';
  speechStateRef.speaking = false;
  speechStateRef.loading = false;
  speechSpeakMock.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

// ── Tests: 초보자 ──────────────────────────────────────────
describe('초보자 타이핑 게임', () => {
  it('8. 시작 시간 60초', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    expect(screen.getByText('01:00')).toBeInTheDocument();
  });

  it('9. 1초 뒤 59초', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    advance(1000);
    expect(screen.getByText('00:59')).toBeInTheDocument();
  });

  it('10. 오답 시 정답 공개 (1회 판정)', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByText('오답입니다.')).toBeInTheDocument();
    expect(screen.getByText('정답:')).toBeInTheDocument();
    expect(screen.getAllByText('안녕하세요.').length).toBeGreaterThanOrEqual(1);
  });

  it('11. 오답 후 다음 문제 버튼 표시', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByRole('button', { name: '다음 문제' })).toBeInTheDocument();
  });

  it('12. 오답 후 1.2초 자동 이동', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByText('문제 1 / 2')).toBeInTheDocument();
    advance(1200);
    expect(screen.getByText('문제 2 / 2')).toBeInTheDocument();
  });

  it('13. 오답 자동 이동 후 60초 초기화', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    advance(1200);
    expect(screen.getByText('01:00')).toBeInTheDocument();
  });
});

// ── Tests: 중급자 ──────────────────────────────────────────
describe('중급자 타이핑 게임', () => {
  it('17. 시작 시간 45초', () => {
    renderGame(INTERMEDIATE_CONFIG);
    startGame();
    expect(screen.getByText('00:45')).toBeInTheDocument();
  });

  it('18. 첫 오답 즉시 정답 공개', () => {
    renderGame(INTERMEDIATE_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByText('오답입니다.')).toBeInTheDocument();
    expect(screen.getByText('정답:')).toBeInTheDocument();
  });

  it('19. 재입력 없음', () => {
    renderGame(INTERMEDIATE_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByPlaceholderText('여기에 문장을 입력하세요.')).toBeDisabled();
  });

  it('20. 오답 후 타이머 정지 (자동 이동 전)', () => {
    renderGame(INTERMEDIATE_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    const before = screen.getByText('00:45').textContent;
    advance(1000);
    expect(screen.getByText('00:45').textContent).toBe(before);
  });

  it('21. 오답 자동 이동 후 45초 초기화', () => {
    renderGame(INTERMEDIATE_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    advance(1200);
    expect(screen.getByText('00:45')).toBeInTheDocument();
  });
});

// ── Tests: 고급자 ──────────────────────────────────────────
describe('고급자 타이핑 게임', () => {
  it('22. 시작 시간 30초', () => {
    renderGame(ADVANCED_CONFIG);
    startGame();
    expect(screen.getByText('00:30')).toBeInTheDocument();
  });

  it('23. 첫 오답 즉시 정답 공개', () => {
    renderGame(ADVANCED_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByText('오답입니다.')).toBeInTheDocument();
    expect(screen.getByText('정답:')).toBeInTheDocument();
  });

  it('24. 재입력 없음', () => {
    renderGame(ADVANCED_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByPlaceholderText('여기에 문장을 입력하세요.')).toBeDisabled();
  });

  it('25. 오답 후 타이머 정지 (자동 이동 전)', () => {
    renderGame(ADVANCED_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    const before = screen.getByText('00:30').textContent;
    advance(1000);
    expect(screen.getByText('00:30').textContent).toBe(before);
  });

  it('26. 오답 자동 이동 후 30초 초기화', () => {
    renderGame(ADVANCED_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    advance(1200);
    expect(screen.getByText('00:30')).toBeInTheDocument();
  });
});

// ── Tests: 공통 규칙 ────────────────────────────────────────
describe('공통 규칙', () => {
  it('27. 정답 시 100점 증가', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    expect(screen.getByText('0점')).toBeInTheDocument();
    typeAnswer('안녕하세요.');
    clickSubmit();
    expect(screen.getByText('100점')).toBeInTheDocument();
  });

  it('28. 정답 후 800ms 뒤 자동 이동', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('안녕하세요.');
    clickSubmit();
    expect(screen.getByText('정답입니다!')).toBeInTheDocument();
    advance(800);
    expect(screen.getByText('문제 2 / 2')).toBeInTheDocument();
  });

  it('29. 시간 종료 시 정답 공개', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    advance(60000);
    expect(screen.getByText('시간이 끝났습니다.')).toBeInTheDocument();
    expect(screen.getByText('정답:')).toBeInTheDocument();
  });

  it('30. 시간 종료 후 자동 이동 없음', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    advance(60000);
    advance(2000);
    expect(screen.getByText('문제 1 / 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다음 문제' })).toBeInTheDocument();
  });

  it('31. 시간 종료 시 오답 1회만 기록', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    advance(60000);
    advance(5000);
    expect(screen.getByText('오답 1')).toBeInTheDocument();
  });

  it('32. 게임 그만하기 모달이 열리면 타이머 정지', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    advance(2000);
    expect(screen.getByText('00:58')).toBeInTheDocument();
    openQuitModal();
    expect(screen.getByText('게임을 그만하시겠어요?')).toBeInTheDocument();
    advance(5000);
    expect(screen.getByText('00:58')).toBeInTheDocument();
  });

  it('33. 계속하기 시 남은 시간부터 재개', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    advance(2000);
    openQuitModal();
    advance(5000);
    expect(screen.getByText('00:58')).toBeInTheDocument();
    clickContinue();
    advance(1000);
    expect(screen.getByText('00:57')).toBeInTheDocument();
  });

  it('34. 다시 하기 시 상태 초기화', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    // Q1 정답
    typeAnswer('안녕하세요.');
    clickSubmit();
    advance(800);
    // Q2 정답
    typeAnswer('감사합니다.');
    clickSubmit();
    advance(800);
    // 결과 화면
    expect(screen.getByRole('button', { name: /다시 하기/ })).toBeInTheDocument();
    clickRestart();
    // 인트로 화면으로 돌아감
    expect(screen.getByRole('button', { name: /게임 시작/ })).toBeInTheDocument();
  });

  it('35. Enter 키 제출 가능', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    const input = screen.getByPlaceholderText('여기에 문장을 입력하세요.');
    fireEvent.change(input, { target: { value: '안녕하세요.' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(screen.getByText('정답입니다!')).toBeInTheDocument();
  });

  it('36. 최종 오답 상태에서 중복 제출 불가', () => {
    renderGame(INTERMEDIATE_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByRole('button', { name: '제출' })).toBeDisabled();
  });

  it('37. 문제 듣기 버튼 클릭 → useSpeechPlayer.speak 호출 + 타이핑 입력 막히지 않음', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    speechSpeakMock.mockClear();
    // MeaningPronunciation 렌더링 + 문제 듣기 버튼 존재
    const listenBtn = screen.getByRole('button', { name: /문제 듣기/ });
    fireEvent.click(listenBtn);
    expect(speechSpeakMock).toHaveBeenCalledTimes(1);
    expect(speechSpeakMock).toHaveBeenCalledWith('안녕하세요.', 'ko-KR');
    // 음성 상태가 타이핑 입력 자체를 막지 않음
    const input = screen.getByPlaceholderText('여기에 문장을 입력하세요.');
    expect(input).not.toBeDisabled();
    fireEvent.change(input, { target: { value: '안녕하세요.' } });
    expect(input).toHaveValue('안녕하세요.');
  });

  it('38. 음성 재생 실패(error) 후 문제 듣기 버튼 재활성화 + 재클릭 시 speak 재호출', () => {
    // useSpeechPlayer가 error 상태를 반환하는 상황 시뮬레이션
    speechStateRef.state = 'error';
    speechStateRef.speaking = false;
    speechStateRef.loading = false;
    renderGame(BEGINNER_CONFIG);
    startGame();
    speechSpeakMock.mockClear();
    // error 상태에서도 듣기 버튼은 disabled 되지 않는다(재시도 보장)
    const listenBtn = screen.getByRole('button', { name: /문제 듣기/ });
    expect(listenBtn).not.toBeDisabled();
    // 게임 UI 계속 사용 가능 — 타이핑 입력창 존재
    expect(screen.getByPlaceholderText('여기에 문장을 입력하세요.')).toBeInTheDocument();
    // 재클릭 → speak 재호출
    fireEvent.click(listenBtn);
    expect(speechSpeakMock).toHaveBeenCalledTimes(1);
    expect(speechSpeakMock).toHaveBeenCalledWith('안녕하세요.', 'ko-KR');
  });
});

// ── Tests: 공식 문제 판정 규칙 ──────────────────────────────────
describe('공식 문제 판정 규칙', () => {
  it('1. 오답 제출 후 같은 문제 재제출 불가', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByText('오답 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '제출' })).toBeDisabled();
  });

  it('2. 오답 수가 즉시 1 증가', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    expect(screen.getByText('오답 0')).toBeInTheDocument();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByText('오답 1')).toBeInTheDocument();
  });

  it('3. 오답 기록에 사용자 답과 정답 저장', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    // Q1 오답
    typeAnswer('틀린답');
    clickSubmit();
    advance(1200);
    // Q2 정답 → 결과 화면
    typeAnswer('감사합니다.');
    clickSubmit();
    advance(800);
    // saveResult 호출 확인
    expect(saveResultMock).toHaveBeenCalledTimes(1);
    const callArg = saveResultMock.mock.calls[0][0];
    expect(callArg.answerRecords).toHaveLength(2);
    const wrongRecord = callArg.answerRecords[0];
    expect(wrongRecord.userAnswer).toBe('틀린답');
    expect(wrongRecord.correctAnswer).toBe('안녕하세요.');
    expect(wrongRecord.isCorrect).toBe(false);
  });

  it('4. 오답 후 자동으로 다음 문제 이동', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByText('문제 1 / 2')).toBeInTheDocument();
    advance(1200);
    expect(screen.getByText('문제 2 / 2')).toBeInTheDocument();
  });

  it('5. 정답 후 자동으로 다음 문제 이동', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('안녕하세요.');
    clickSubmit();
    expect(screen.getByText('문제 1 / 2')).toBeInTheDocument();
    advance(800);
    expect(screen.getByText('문제 2 / 2')).toBeInTheDocument();
  });

  it('6. Enter 연타 시 한 문제 한 번만 판정', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    const input = screen.getByPlaceholderText('여기에 문장을 입력하세요.');
    fireEvent.change(input, { target: { value: '안녕하세요.' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(screen.getByText('정답 1')).toBeInTheDocument();
    expect(screen.getByText('100점')).toBeInTheDocument();
  });

  it('7. 10번째 문제 후 결과 화면 이동', () => {
    renderGame(TEN_QUESTION_CONFIG);
    startGame();
    for (let i = 0; i < 9; i++) {
      typeAnswer('틀린답');
      clickSubmit();
      advance(1200);
    }
    typeAnswer('틀린답');
    clickSubmit();
    advance(1200);
    expect(screen.getByRole('button', { name: /다시 하기/ })).toBeInTheDocument();
  });

  it('8. 10문제 결과에서 정답 수+오답 수=10', () => {
    renderGame(TEN_QUESTION_CONFIG);
    startGame();
    for (let i = 0; i < 10; i++) {
      if (i < 3) {
        typeAnswer(`문장${i + 1}.`);
      } else {
        typeAnswer('틀린답');
      }
      clickSubmit();
      advance(i < 3 ? 800 : 1200);
    }
    expect(saveResultMock).toHaveBeenCalledTimes(1);
    const callArg = saveResultMock.mock.calls[0][0];
    expect(callArg.correctCount + callArg.wrongCount).toBe(10);
    expect(callArg.correctCount).toBe(3);
    expect(callArg.wrongCount).toBe(7);
  });

  it('9. 동사 타이핑에 동일 적용 — 오답 1회 판정 후 자동 이동', () => {
    renderGame(VERB_TYPING_CONFIG);
    startGame();
    typeAnswer('틀린답');
    clickSubmit();
    expect(screen.getByText('오답입니다.')).toBeInTheDocument();
    expect(screen.getByText('정답:')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '제출' })).toBeDisabled();
    advance(1200);
    expect(screen.getByText('문제 2 / 2')).toBeInTheDocument();
  });

  it('10. 빠른 연속 클릭에도 1회만 판정', () => {
    renderGame(BEGINNER_CONFIG);
    startGame();
    typeAnswer('안녕하세요.');
    const submitBtn = screen.getByRole('button', { name: '제출' });
    fireEvent.click(submitBtn);
    expect(submitBtn).toBeDisabled();
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    expect(screen.getByText('정답 1')).toBeInTheDocument();
    expect(screen.getByText('100점')).toBeInTheDocument();
  });

});