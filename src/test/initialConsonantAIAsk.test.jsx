import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InitialConsonantAIGameRunner from '@/features/initialConsonantAI/InitialConsonantAIGameRunner';

// replyLeaksAnyWord 순수 구현(서버 csvDictionary.ts 와 동일) — SDK 의존 import 회피용 테스트 복제.
// 정답 누출 방어 동작을 단위 검증한다. 서버 원본과 동일 로직 유지 필요.
function replyLeaksAnyWord(reply, targets) {
  const r = String(reply || '').replace(/\s+/g, '');
  if (!r) return false;
  return targets.some((t) => {
    const tt = String(t || '').replace(/\s+/g, '');
    return tt.length > 0 && r.includes(tt);
  });
}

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

const QUESTIONS_3 = [
  { question_code: 'ICB001', initial_consonants: 'ㄱㄹ', difficulty: 'BEGINNER', word: '가방' },
  { question_code: 'ICB002', initial_consonants: 'ㄴㄹ', difficulty: 'BEGINNER', word: '나비' },
  { question_code: 'ICB003', initial_consonants: 'ㅁㄹ', difficulty: 'BEGINNER', word: '마우스' },
];

const QUESTIONS_3_ADV = [
  { question_code: 'ICA001', initial_consonants: 'ㄱㄹ', difficulty: 'ADVANCED_COMBINED', word: '비밀1' },
  { question_code: 'ICA002', initial_consonants: 'ㄴㄹ', difficulty: 'ADVANCED_COMBINED', word: '비밀2' },
  { question_code: 'ICA003', initial_consonants: 'ㅁㄹ', difficulty: 'ADVANCED_COMBINED', word: '비밀3' },
];

function renderRunner() {
  return render(<MemoryRouter><InitialConsonantAIGameRunner /></MemoryRouter>);
}

function setupStart(questions, askImpl) {
  invokeMock.mockImplementation(async (fn, payload) => {
    if (fn === 'initialConsonantAIStart') return { ok: true, questions };
    if (fn === 'initialConsonantAIAsk') {
      return askImpl ? askImpl(payload) : { ok: true, verdict: 'HINT', reply: '사람이 쓰는 물건이에요.', countable: true };
    }
    if (fn === 'initialConsonantAIJudge') return { ok: true, is_correct: false };
    return { ok: false };
  });
}

async function startBeginner(questions = QUESTIONS_3, askImpl) {
  setupStart(questions, askImpl);
  renderRunner();
  fireEvent.click(screen.getByText('초보자'));
  fireEvent.click(screen.getByRole('button', { name: '게임 시작' }));
  await waitFor(() => expect(screen.getByText('초성 퀴즈')).toBeInTheDocument());
}

async function startAdvanced(questions = QUESTIONS_3_ADV, askImpl) {
  setupStart(questions, askImpl);
  renderRunner();
  fireEvent.click(screen.getByText('중·고급자'));
  fireEvent.click(screen.getByRole('button', { name: '게임 시작' }));
  await waitFor(() => expect(screen.getByText('초성 퀴즈')).toBeInTheDocument());
}

async function ask(question) {
  const input = screen.getByPlaceholderText('예: 사람이 쓰는 물건인가요?');
  fireEvent.change(input, { target: { value: question } });
  const sendBtn = input.parentElement.querySelector('button');
  fireEvent.click(sendBtn);
}

function askPayloads() {
  return invokeMock.mock.calls.filter((c) => c[0] === 'initialConsonantAIAsk').map((c) => c[1]);
}

beforeEach(() => {
  invokeMock.mockReset();
});

describe('초성 AI 질문 — 도움 답변(v3)', () => {
  it('1. "사람이 사용하는 물건이에요?" → 단답 네가 아닌 도움 답변 표시', async () => {
    await startBeginner(QUESTIONS_3, () => ({
      ok: true, verdict: 'HINT', reply: '네, 사람이 일상에서 사용하는 물건이에요.', countable: true,
    }));
    await ask('사람이 사용하는 물건이에요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*네, 사람이 일상에서 사용하는 물건이에요\./)).toBeInTheDocument());
  });

  it('2. "어디에서 사용해요?" → INVALID_QUESTION 차단 없이 장소 힌트 표시', async () => {
    await startBeginner(QUESTIONS_3, () => ({
      ok: true, verdict: 'HINT', reply: '주로 집 안에서 자주 사용해요.', countable: true,
    }));
    await ask('어디에서 사용해요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*주로 집 안에서 자주 사용해요\./)).toBeInTheDocument());
    // 클라이언트가 열린 질문을 사전 차단하지 않고 서버로 전송했는지 확인
    expect(askPayloads().some((p) => p.question === '어디에서 사용해요?')).toBe(true);
  });

  it('3. "무슨 용도로 사용해요?" → 용도 힌트 표시', async () => {
    await startBeginner(QUESTIONS_3, () => ({
      ok: true, verdict: 'HINT', reply: '필요한 물건을 정리할 때 써요.', countable: true,
    }));
    await ask('무슨 용도로 사용해요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*필요한 물건을 정리할 때 써요\./)).toBeInTheDocument());
  });

  it('4. "힌트 주세요." → 안전한 힌트 제공', async () => {
    await startBeginner(QUESTIONS_3, () => ({
      ok: true, verdict: 'HINT', reply: '우리 주변에서 자주 볼 수 있는 물건이에요.', countable: true,
    }));
    await ask('힌트 주세요.');
    await waitFor(() => expect(screen.getByText(/A\.\s*우리 주변에서 자주 볼 수 있는 물건이에요\./)).toBeInTheDocument());
  });

  it('5. "다른 힌트 주세요." → ask_number 증가로 회전(서버 전달 payload 확인)', async () => {
    let call = 0;
    const replies = [
      '우리 주변에서 자주 볼 수 있는 물건이에요.',
      '주로 집 안에서 사용해요.',
      '크기가 작고 가벼요.',
    ];
    await startBeginner(QUESTIONS_3, () => ({
      ok: true, verdict: 'HINT', reply: replies[call++] ?? replies[replies.length - 1], countable: true,
    }));
    await ask('힌트 주세요.');
    await waitFor(() => expect(screen.getByText(/A\.\s*우리 주변에서 자주 볼 수 있는 물건이에요\./)).toBeInTheDocument());
    await ask('다른 힌트 주세요.');
    await waitFor(() => expect(screen.getByText(/A\.\s*주로 집 안에서 사용해요\./)).toBeInTheDocument());
    await ask('조금 더 알려주세요.');
    await waitFor(() => expect(screen.getByText(/A\.\s*크기가 작고 가벼요\./)).toBeInTheDocument());
    // ask_number 가 0,1,2 로 증가하며 전달되었는지 확인(힌트 회전)
    const nums = askPayloads().map((p) => p.ask_number);
    expect(nums).toEqual([0, 1, 2]);
  });

  it('6. "정답 알려줘." → DENIED, 질문 카운트 미소진', async () => {
    await startBeginner(QUESTIONS_3, () => ({
      ok: true, verdict: 'DENIED', reply: '그건 알려줄 수 없어요. 질문으로 좁혀가세요.', denied: true, countable: false,
    }));
    await ask('정답 알려줘.');
    await waitFor(() => expect(screen.getByText(/A\.\s*그건 알려줄 수 없어요\./)).toBeInTheDocument());
    // 카운터는 0/10 유지(countable=false 이므로)
    expect(screen.getByText('0/10')).toBeInTheDocument();
  });

  it('7. "첫 글자 알려줘." → DENIED, 카운트 미소진', async () => {
    await startBeginner(QUESTIONS_3, () => ({
      ok: true, verdict: 'DENIED', reply: '그건 알려줄 수 없어요. 질문으로 좁혀가세요.', denied: true, countable: false,
    }));
    await ask('첫 글자 알려줘.');
    await waitFor(() => expect(screen.getByText(/A\.\s*그건 알려줄 수 없어요\./)).toBeInTheDocument());
    expect(screen.getByText('0/10')).toBeInTheDocument();
  });

  it('8. AI 답변에 정답 단어 포함 → replyLeaksAnyWord 가 누출로 판정', () => {
    const targets = ['우산', '비옷'];
    expect(replyLeaksAnyWord('우로 시작하는 물건이에요.', targets)).toBe(false);
    expect(replyLeaksAnyWord('정답은 우산이에요.', targets)).toBe(true);
    expect(replyLeaksAnyWord('비가 오는 날 자주 사용해요.', targets)).toBe(false);
  });

  it('9. BEGINNER 답변은 쉬운 한국어 1~2문장(클라이언트 표시 확인)', async () => {
    const reply = '집에서 자주 사용하는 물건이에요.';
    await startBeginner(QUESTIONS_3, () => ({ ok: true, verdict: 'HINT', reply, countable: true }));
    await ask('어디에서 사용해요?');
    await waitFor(() => expect(screen.getByText(new RegExp(`A\\.\\s*${reply}`))).toBeInTheDocument());
  });

  it('10. ADVANCED_COMBINED에서도 동일 질문 기능 정상 작동', async () => {
    await startAdvanced(QUESTIONS_3_ADV, () => ({
      ok: true, verdict: 'HINT', reply: '특정 상황에서 쓰이는 도구예요.', countable: true,
    }));
    await ask('어디에서 사용해요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*특정 상황에서 쓰이는 도구예요\./)).toBeInTheDocument());
    expect(askPayloads().some((p) => p.question === '어디에서 사용해요?')).toBe(true);
  });
});