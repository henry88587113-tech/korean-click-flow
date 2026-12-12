import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import WrongAnswerPractice from '@/components/games/WrongAnswerPractice';

// sentence_order 오답 record — 본 게임과 동일하게 originalParts/displayedParts/correctAnswer 저장.
const sentenceOrderRecord = {
  gameType: 'sentence_order',
  isCorrect: false,
  questionIndex: 0,
  prompt: '싫어요. / 환불하고',
  userAnswer: '환불하고 싫어요.',
  correctAnswer: '싫어요. 환불하고',
  originalParts: ['싫어요.', '환불하고'],
  displayedParts: ['환불하고', '싫어요.'],
  questionCode: 'SQ001',
  languageType: 'korean',
};

function renderPractice(records) {
  return render(<WrongAnswerPractice records={records} reviewQuestions={{}} />);
}

describe('틀린 sentence_order 오답 다시 풀기 — 문장 조각 배열', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. 주관식 text input이 렌더링되지 않는다', () => {
    renderPractice([sentenceOrderRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    expect(screen.queryByPlaceholderText(/정답 입력|다시 입력/)).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('2. originalParts/displayedParts 기반 조각 버튼 렌더링', () => {
    renderPractice([sentenceOrderRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    // displayedParts 두 조각 모두 보여야 함
    expect(screen.getByText('싫어요.')).toBeInTheDocument();
    expect(screen.getByText('환불하고')).toBeInTheDocument();
  });

  it('3. 조각 선택/취소 가능', () => {
    renderPractice([sentenceOrderRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    // 조각 클릭 → 선택 영역으로 이동
    fireEvent.click(screen.getByText('싫어요.'));
    fireEvent.click(screen.getByText('환불하고'));
    // "확인" 버튼 활성화 (모든 조각 선택됨)
    expect(screen.getByRole('button', { name: '확인' })).not.toBeDisabled();
  });

  it('4. 올바른 순서 → correct', () => {
    renderPractice([sentenceOrderRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    // displayedParts = ['환불하고', '싫어요.'] → 올바른 순서는 ['싫어요.', '환불하고']
    fireEvent.click(screen.getByText('싫어요.'));
    fireEvent.click(screen.getByText('환불하고'));
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.getByText('정답입니다!')).toBeInTheDocument();
  });

  it('5. 잘못된 순서 → wrong', () => {
    renderPractice([sentenceOrderRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    // 거꾸로 배치
    fireEvent.click(screen.getByText('환불하고'));
    fireEvent.click(screen.getByText('싫어요.'));
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.getByText('다시 확인해 보세요.')).toBeInTheDocument();
  });

  it('6. 기존 SentenceOrderGameRunner와 동일 normalization 규칙 적용', () => {
    renderPractice([sentenceOrderRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    // 정답 표시가 본 게임 correctAnswer와 일치
    fireEvent.click(screen.getByText('환불하고'));
    fireEvent.click(screen.getByText('싫어요.'));
    fireEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(screen.getByText(`정답: ${sentenceOrderRecord.correctAnswer}`)).toBeInTheDocument();
  });
});