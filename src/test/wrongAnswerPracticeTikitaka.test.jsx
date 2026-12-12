import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import WrongAnswerPractice from '@/components/games/WrongAnswerPractice';

// 티키타카 오답 record — 본 게임과 동일하게 gameType/options/correctAnswer 저장.
const tikitakaRecord = {
  gameType: 'tikitaka',
  isCorrect: false,
  questionIndex: 0,
  prompt: '가: 안녕하세요! / 나: ___',
  userAnswer: '잘가요!',
  correctAnswer: '안녕하세요!',
  options: ['안녕하세요!', '잘가요!', '반갑습니다!', '안녕히 가세요!'],
  questionCode: 'TQ001',
  languageType: 'korean',
};

function optionButton(opt) {
  return screen.getByRole('button', { name: new RegExp(opt) });
}

function renderPractice(records) {
  return render(<WrongAnswerPractice records={records} reviewQuestions={{}} />);
}

describe('틀린 티키타카 오답 다시 풀기 — 객관식', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. 틀린 티키타카 record 전달 시 오답풀이 진입', () => {
    renderPractice([tikitakaRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    expect(optionButton('안녕하세요!')).toBeInTheDocument();
  });

  it('2. 주관식 text input이 렌더링되지 않는다', () => {
    renderPractice([tikitakaRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    expect(screen.queryByPlaceholderText(/정답 입력|다시 입력/)).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('3. 기존 options가 버튼으로 렌더링된다', () => {
    renderPractice([tikitakaRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    tikitakaRecord.options.forEach((opt) => {
      expect(optionButton(opt)).toBeInTheDocument();
    });
  });

  it('4. 정답 option 선택 시 correct', () => {
    renderPractice([tikitakaRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    fireEvent.click(optionButton('안녕하세요!'));
    expect(screen.getByText('정답입니다!')).toBeInTheDocument();
  });

  it('5. 오답 option 선택 시 wrong', () => {
    renderPractice([tikitakaRecord]);
    fireEvent.click(screen.getByRole('button', { name: /틀린 문제만 다시 풀기/ }));
    fireEvent.click(optionButton('잘가요!'));
    expect(screen.getByText('오답입니다.')).toBeInTheDocument();
  });
});