import { describe, it, expect } from 'vitest';
import { compareTextAnswers, normalizeTextAnswer } from '../../base44/shared/textAnswerUtils';

describe('textAnswerUtils - 정답 비교', () => {
  it('1. "안녕하세요." / "안녕하세요." → 정답', () => {
    const result = compareTextAnswers({ userAnswer: '안녕하세요.', correctAnswer: '안녕하세요.' });
    expect(result.isCorrect).toBe(true);
  });

  it('2. "안녕하세요." / "안녕하세요" → 오답 (마침표 누락)', () => {
    const result = compareTextAnswers({ userAnswer: '안녕하세요', correctAnswer: '안녕하세요.' });
    expect(result.isCorrect).toBe(false);
  });

  it('3. "물을 주세요." / "물을주세요." → 오답 (띄어쓰기)', () => {
    const result = compareTextAnswers({ userAnswer: '물을주세요.', correctAnswer: '물을 주세요.' });
    expect(result.isCorrect).toBe(false);
  });

  it('4. "만나서 반가워요." / "만나서  반가워요." → 오답 (이중 공백)', () => {
    const result = compareTextAnswers({ userAnswer: '만나서  반가워요.', correctAnswer: '만나서 반가워요.' });
    expect(result.isCorrect).toBe(false);
  });

  it('5. "I\'m ready." / "i\'m ready." → 오답 (대소문자)', () => {
    const result = compareTextAnswers({ userAnswer: "i'm ready.", correctAnswer: "I'm ready." });
    expect(result.isCorrect).toBe(false);
  });

  it('6. "다시-시작" / "다시 시작" → 오답 (하이픈 vs 공백)', () => {
    const result = compareTextAnswers({ userAnswer: '다시 시작', correctAnswer: '다시-시작' });
    expect(result.isCorrect).toBe(false);
  });

  it('7. NFKC 정규화로 같은 문자는 정답', () => {
    // ﬁ (U+FB01, LATIN SMALL LIGATURE FI) → NFKC → "fi"
    expect(normalizeTextAnswer('ﬁ')).toBe('fi');
    const result = compareTextAnswers({ userAnswer: 'ﬁ', correctAnswer: 'fi' });
    expect(result.isCorrect).toBe(true);
  });

  it('8. 앞 공백 차이 → 오답', () => {
    const result = compareTextAnswers({ userAnswer: ' 안녕', correctAnswer: '안녕' });
    expect(result.isCorrect).toBe(false);
  });

  it('9. 뒤 공백 차이 → 오답', () => {
    const result = compareTextAnswers({ userAnswer: '안녕 ', correctAnswer: '안녕' });
    expect(result.isCorrect).toBe(false);
  });

  it('10. 물음표 차이 → 오답', () => {
    const result = compareTextAnswers({ userAnswer: '안녕', correctAnswer: '안녕?' });
    expect(result.isCorrect).toBe(false);
  });
});