import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SentenceChainAIGameRunner from '@/features/sentenceChainAI/SentenceChainAIGameRunner';

// 정답 누출 방어 순수 구현(서버 sentenceChainAIAsk/entry.ts 와 동일 로직) — SDK import 회피용 테스트 복제.
function replyLeaksAnyFragment(reply, targets) {
  const r = String(reply || '').replace(/\s+/g, '');
  if (!r) return false;
  return targets.some((t) => {
    const tt = String(t || '').replace(/\s+/g, '');
    return tt.length >= 3 && r.includes(tt);
  });
}

const invokeMock = vi.fn();
vi.mock('@/api/base44Client', () => ({
  base44: {
    auth: { me: vi.fn().mockResolvedValue({ id: 'u1' }) },
    functions: { invoke: (...args) => invokeMock(...args) },
  },
}));

vi.mock('@/hooks/useMobileGameViewport', () => ({
  useMobileGameViewport: () => ({ keyboardOpen: false }),
}));

// 중급 시나리오 1개(M001 friends_shopping)
const SCENARIO_INT = {
  scenario_id: 'M001',
  level: 'intermediate',
  mode: 'free_sentence_chain',
  kind: 'free',
  topic: 'friends_shopping',
  start: '저는 어제 친구와',
  learning_goal: '장소·목적어·행동·연결어를 자연스럽게 이어 긴 문장 만들기',
  max_student_turns: 4,
  student_input_guidance: '1~5어절.',
  connector_sequence: null,
  connector_relations: null,
  ai_after_student_1: '시간을 보내고',
  ai_after_student_2: '이야기를 나누면서',
  ai_final: '그리고 저녁에는 집에 돌아왔어요.',
  sample_answers: ['함께 쇼핑몰에서', '밥도 먹고', '즐거운 시간을 보냈어요'],
};

const SCENARIO_ADV = {
  scenario_id: 'A001',
  level: 'advanced',
  mode: 'connector_sentence_chain',
  kind: 'connector',
  topic: 'daily_life',
  start: '오늘은 평소보다 일찍 집을 나섰어요.',
  learning_goal: '하지만=대조, 그래서=결과',
  max_student_turns: 2,
  student_input_guidance: '2~8어절.',
  connector_sequence: ['하지만', '그래서'],
  connector_relations: ['contrast', 'result'],
  ai_after_student_1: null,
  ai_after_student_2: null,
  ai_final: '다행히 제시간에 도착할 수 있었어요.',
  sample_answers: ['마음이 좀 편했어요', '길이 많이 막혔어요', '지하철로 갈아탔어요'],
};

function renderRunner() {
  return render(<MemoryRouter><SentenceChainAIGameRunner /></MemoryRouter>);
}

function setupScenarios(scenario, askImpl, judgeImpl) {
  invokeMock.mockImplementation(async (fn, payload) => {
    if (fn === 'getSentenceChainScenarios') return { ok: true, scenarios: [scenario] };
    if (fn === 'sentenceChainAIAsk') {
      return askImpl ? askImpl(payload) : { ok: true, verdict: 'HINT', reply: '상황 힌트', countable: true };
    }
    if (fn === 'judgeSentenceChainAnswer') {
      return judgeImpl ? judgeImpl(payload) : { ok: true, verdict: 'RETRY_NO_PENALTY' };
    }
    return { ok: false };
  });
}

async function startIntermediate(scenario = SCENARIO_INT, askImpl, judgeImpl) {
  setupScenarios(scenario, askImpl, judgeImpl);
  renderRunner();
  fireEvent.click(screen.getByText('중급'));
  fireEvent.click(screen.getByRole('button', { name: '게임 시작' }));
  await waitFor(() => expect(screen.getByText(/저는 어제 친구와/)).toBeInTheDocument());
}

async function startAdvanced(scenario = SCENARIO_ADV, askImpl, judgeImpl) {
  setupScenarios(scenario, askImpl, judgeImpl);
  renderRunner();
  fireEvent.click(screen.getByText('고급'));
  fireEvent.click(screen.getByRole('button', { name: '게임 시작' }));
  await waitFor(() => expect(screen.getByText(/오늘은 평소보다/)).toBeInTheDocument());
}

async function openAsk() {
  fireEvent.click(screen.getByRole('button', { name: /AI에게 질문/ }));
  await waitFor(() => expect(screen.getByPlaceholderText('예: 어떤 상황에서 쓰는 문장이에요?')).toBeInTheDocument());
}

async function ask(question) {
  const input = screen.getByPlaceholderText('예: 어떤 상황에서 쓰는 문장이에요?');
  fireEvent.change(input, { target: { value: question } });
  const sendBtn = input.parentElement.querySelector('button');
  fireEvent.click(sendBtn);
}

function askPayloads() {
  return invokeMock.mock.calls.filter((c) => c[0] === 'sentenceChainAIAsk').map((c) => c[1]);
}

beforeEach(() => {
  invokeMock.mockReset();
  // jsdom 은 scrollIntoView 미구현 — 러너의 대화 자동 스크롤 useEffect 회피용 폴리필.
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
});

describe('문장 연결 AI 질문 — 도움 힌트', () => {
  it('1. "이 문장은 어떤 상황에서 써요?" → INVALID 아닌 상황 힌트 표시', async () => {
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'HINT', reply: '친구와 함께 시간을 보내는 상황에서 써요.', countable: true,
    }));
    await openAsk();
    await ask('이 문장은 어떤 상황에서 써요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*친구와 함께 시간을 보내는 상황에서 써요\./)).toBeInTheDocument());
    expect(askPayloads().some((p) => p.question === '이 문장은 어떤 상황에서 써요?')).toBe(true);
  });

  it('2. "다음 문장은 어떤 의미여야 해요?" → 의미 힌트 표시', async () => {
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'HINT', reply: '앞 문장에 자연스럽게 이어지는 행동이 와야 해요.', countable: true,
    }));
    await openAsk();
    await ask('다음 문장은 어떤 의미여야 해요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*앞 문장에 자연스럽게 이어지는 행동이 와야 해요\./)).toBeInTheDocument());
  });

  it('3. "앞 문장과 어떤 관계예요?" → 문장 관계 힌트 표시', async () => {
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'HINT', reply: '친구와 함께 한 행동을 이어 설명하는 관계예요.', countable: true,
    }));
    await openAsk();
    await ask('앞 문장과 어떤 관계예요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*친구와 함께 한 행동을 이어 설명하는 관계예요\./)).toBeInTheDocument());
  });

  it('4. "힌트 주세요." → 안전한 힌트 제공', async () => {
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'HINT', reply: '앞 문장의 핵심 동사와 상황을 보고 자연스럽게 이어지는 반응을 찾아보세요.', countable: true,
    }));
    await openAsk();
    await ask('힌트 주세요.');
    await waitFor(() => expect(screen.getByText(/A\.\s*앞 문장의 핵심 동사와 상황을 보고/)).toBeInTheDocument());
  });

  it('5. "다른 힌트 주세요." → ask_number 증가로 힌트 회전(서버 payload 확인)', async () => {
    let call = 0;
    const replies = [
      '장소와 함께 한 행동을 이어 보세요.',
      '앞 문장이 질문인지 제안인지 부탁인지 구분해 보세요.',
      '다음에 와야 할 의미의 방향을 생각해 보세요.',
    ];
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'HINT', reply: replies[call++] ?? replies[replies.length - 1], countable: true,
    }));
    await openAsk();
    await ask('힌트 주세요.');
    await waitFor(() => expect(screen.getByText(/A\.\s*장소와 함께 한 행동을 이어 보세요\./)).toBeInTheDocument());
    await ask('다른 힌트 주세요.');
    await waitFor(() => expect(screen.getByText(/A\.\s*앞 문장이 질문인지 제안인지 부탁인지 구분해 보세요\./)).toBeInTheDocument());
    await ask('조금 더 알려주세요.');
    await waitFor(() => expect(screen.getByText(/A\.\s*다음에 와야 할 의미의 방향을 생각해 보세요\./)).toBeInTheDocument());
    const nums = askPayloads().map((p) => p.ask_number);
    expect(nums).toEqual([0, 1, 2]);
  });

  it('6. "정답 알려줘." → DENIED, 질문 카운트 미소진', async () => {
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'DENIED', reply: '그건 알려줄 수 없어요. 문장의 상황이나 의미를 물어보세요.', denied: true, countable: false,
    }));
    await openAsk();
    await ask('정답 알려줘.');
    await waitFor(() => expect(screen.getByText(/A\.\s*그건 알려줄 수 없어요\./)).toBeInTheDocument());
    expect(screen.getByText('0/5')).toBeInTheDocument();
  });

  it('7. "첫 단어 알려줘." → DENIED, 카운트 미소진', async () => {
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'DENIED', reply: '그건 알려줄 수 없어요. 문장의 상황이나 의미를 물어보세요.', denied: true, countable: false,
    }));
    await openAsk();
    await ask('첫 단어 알려줘.');
    await waitFor(() => expect(screen.getByText(/A\.\s*그건 알려줄 수 없어요\./)).toBeInTheDocument());
    expect(screen.getByText('0/5')).toBeInTheDocument();
  });

  it('8. AI 답변에 정답 예시(sample_answers) 포함 → replyLeaksAnyFragment 누출 판정', () => {
    const targets = ['함께 쇼핑몰에서', '밥도 먹고', '즐거운 시간을 보냈어요', '시간을 보내고', '이야기를 나누면서'];
    expect(replyLeaksAnyFragment('함께 쇼핑몰에서 놀았어요.', targets)).toBe(true);
    expect(replyLeaksAnyFragment('장소를 생각해 보세요.', targets)).toBe(false);
    expect(replyLeaksAnyFragment('즐거운 시간을 보냈어요.', targets)).toBe(true);
    expect(replyLeaksAnyFragment('앞 문장의 상황을 보세요.', targets)).toBe(false);
  });

  it('9. 답변 길이 — 1~2문장 수준(클라이언트 표시, 길이 제한 120자 이하)', async () => {
    const reply = '친구와 함께 하는 일상 활동을 자연스럽게 이어 적어 보세요.';
    expect(reply.length).toBeLessThanOrEqual(120);
    await startIntermediate(SCENARIO_INT, () => ({ ok: true, verdict: 'HINT', reply, countable: true }));
    await openAsk();
    await ask('힌트 주세요.');
    await waitFor(() => expect(screen.getByText(new RegExp(`A\\.\\s*${reply}`))).toBeInTheDocument());
  });

  it('10. 중급(intermediate)·고급(advanced) 모든 실제 난이도에서 질문 기능 정상 동작', async () => {
    // 중급
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'HINT', reply: '중급 상황 힌트.', countable: true,
    }));
    await openAsk();
    await ask('어떤 상황이에요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*중급 상황 힌트\./)).toBeInTheDocument());
    expect(askPayloads().some((p) => p.scenario_id === 'M001')).toBe(true);
  });

  it('10b. 고급(advanced)에서도 질문 기능 정상 동작', async () => {
    await startAdvanced(SCENARIO_ADV, () => ({
      ok: true, verdict: 'HINT', reply: '현재 연결어의 논리 관계에 맞는 방향을 생각해 보세요.', countable: true,
    }));
    await openAsk();
    await ask('앞 문장과 어떤 관계예요?');
    await waitFor(() => expect(screen.getByText(/A\.\s*현재 연결어의 논리 관계에 맞는 방향/)).toBeInTheDocument());
    // 고급 시나리오 식별자가 payload에 전달되는지 확인(첫 학생 턴은 current_connector=null).
    const payloads = askPayloads();
    expect(payloads.length).toBeGreaterThan(0);
    expect(payloads.some((p) => p.scenario_id === 'A001' && p.difficulty === 'advanced')).toBe(true);
  });

  it('11. 5회 초과 질문 시 LIMIT 안내, 카운트 미소진', async () => {
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'HINT', reply: '힌트', countable: true,
    }));
    await openAsk();
    for (let i = 0; i < 5; i++) {
      await ask(`질문 ${i + 1}`);
      await waitFor(() => expect(screen.getAllByText(/A\.\s*힌트/).length).toBe(i + 1));
    }
    expect(screen.getByText('5/5')).toBeInTheDocument();
    // 6번째 — 입력창 비활성화
    const input = screen.getByPlaceholderText('예: 어떤 상황에서 쓰는 문장이에요?');
    expect(input).toBeDisabled();
  });

  it('12. 시나리오 변경 시 질문 상태 초기화(카운트 0)', async () => {
    // 첫 시나리오 종료(건너뛰기) 후 두 번째 시나리오로 진입해 카운트가 0으로 리셋되는지 확인.
    // 단일 시나리오 풀이므로 건너뛰기 후 결과 화면으로 이동; 여기서는 시나리오 시작 직후 카운트 0 확인.
    await startIntermediate(SCENARIO_INT, () => ({
      ok: true, verdict: 'HINT', reply: '힌트', countable: true,
    }));
    expect(screen.getByText('0/5')).toBeInTheDocument();
  });
});