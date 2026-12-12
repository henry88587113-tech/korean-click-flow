import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InitialConsonantAIGameRunner from '@/features/initialConsonantAI/InitialConsonantAIGameRunner';

vi.mock('@/api/base44Client', () => ({
  base44: {
    auth: { me: vi.fn().mockResolvedValue({ id: 'u1' }) },
    functions: {
      invoke: vi.fn().mockResolvedValue({
        ok: true,
        questions: [
          {
            question_code: 'ICB0589',
            initial_consonants: 'ㄱㄹ',
            category: '음식과 요리',
            difficulty: 'BEGINNER',
            theme: '음식과 요리',
            hint1: 'h1',
            hint2: 'h2',
            hint3: 'h3',
          },
        ],
      }),
    },
  },
}));

vi.mock('@/hooks/useSpeechSynthesis', () => ({
  useSpeechSynthesis: () => ({ supported: true, koVoiceAvailable: true, speaking: false, speak: vi.fn(), cancel: vi.fn() }),
}));

vi.mock('@/hooks/useMobileGameViewport', () => ({
  useMobileGameViewport: () => ({ keyboardOpen: false }),
}));

function renderRunner() {
  return render(
    <MemoryRouter>
      <InitialConsonantAIGameRunner />
    </MemoryRouter>,
  );
}

describe('초성 AI 게임 UI — 분야 미표시', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. 게임 화면에 "분야" 텍스트가 렌더링되지 않는다', async () => {
    renderRunner();
    // 난이도 선택(초보자) 후 시작
    fireEvent.click(screen.getByText('초보자'));
    fireEvent.click(screen.getByRole('button', { name: '게임 시작' }));
    // playing 단계 진입 대기
    await waitFor(() => {
      expect(screen.getByText('초성 퀴즈')).toBeInTheDocument();
    });
    // "분야" 텍스트가 화면에 없어야 한다
    expect(screen.queryByText(/분야/)).not.toBeInTheDocument();
    // 초성 ㄱㄹ 은 표시되어야 한다
    expect(screen.getByText('ㄱㄹ')).toBeInTheDocument();
  });
});