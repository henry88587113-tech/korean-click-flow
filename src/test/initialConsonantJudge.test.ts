import { describe, it, expect } from 'vitest';
import { extractInitials, isInitialsMatch, isValidHangulSyllables } from '../../base44/shared/initialConsonantAI/hangulInitials';

describe('초성 추출 및 판정 (hangulInitials)', () => {
  it('1. 기름 → ㄱㄹ', () => {
    expect(extractInitials('기름')).toBe('ㄱㄹ');
  });
  it('2. 가루 → ㄱㄹ', () => {
    expect(extractInitials('가루')).toBe('ㄱㄹ');
  });
  it('3. 거리 → ㄱㄹ', () => {
    expect(extractInitials('거리')).toBe('ㄱㄹ');
  });
  it('4. 사과 → ㅅㄱ (초성 다르면 다른 초성)', () => {
    expect(extractInitials('사과')).toBe('ㅅㄱ');
  });
  it('5. 안녕하세요 → ㅇㄴㅎㅅㅇ', () => {
    expect(extractInitials('안녕하세요')).toBe('ㅇㄴㅎㅅㅇ');
  });
  it('6. 공백/구두점 제거 후 초성 계산', () => {
    expect(extractInitials(' 기 를 .')).toBe('ㄱㄹ');
  });
  it('7. 문제 초성 ㄱㄹ + 답 기름 → 정답', () => {
    expect(isInitialsMatch('ㄱㄹ', '기름')).toBe(true);
  });
  it('8. 문제 초성 ㄱㄹ + 답 가루 → 정답 (DB 미조회)', () => {
    expect(isInitialsMatch('ㄱㄹ', '가루')).toBe(true);
  });
  it('9. 문제 초성 ㄱㄹ + 초성 다른 답 → 오답', () => {
    expect(isInitialsMatch('ㄱㄹ', '사과')).toBe(false);
  });
  it('10. category/theme와 무관 — 초성만 판정', () => {
    // ㄱㄹ 초성이면 theme 무관 정답
    expect(isInitialsMatch('ㄱㄹ', '거리')).toBe(true);
    expect(isInitialsMatch('ㄱㄹ', '구름')).toBe(true);
  });
  it('11. 빈 답 → 오답', () => {
    expect(isInitialsMatch('ㄱㄹ', '')).toBe(false);
    expect(isInitialsMatch('ㄱㄹ', '   ')).toBe(false);
  });
  it('12. 빈 출제 초성 → 오답(판정 불가)', () => {
    expect(isInitialsMatch('', '기름')).toBe(false);
  });
});

describe('한글 완성형 음절 검증 (isValidHangulSyllables) — 정답 판정 STEP 4', () => {
  it('13. 정상 한글 단어 → true', () => {
    expect(isValidHangulSyllables('아이')).toBe(true);
    expect(isValidHangulSyllables('오이')).toBe(true);
    expect(isValidHangulSyllables('나팔')).toBe(true);
    expect(isValidHangulSyllables('기름')).toBe(true);
    expect(isValidHangulSyllables('도용')).toBe(true);
    expect(isValidHangulSyllables('무무')).toBe(true);
  });
  it('14. 숫자 포함 → false (제거하지 않고 전체 거부)', () => {
    expect(isValidHangulSyllables('나팔4')).toBe(false);
    expect(isValidHangulSyllables('4나팔')).toBe(false);
  });
  it('15. 구두점/특수문자 포함 → false', () => {
    expect(isValidHangulSyllables('나팔!')).toBe(false);
    expect(isValidHangulSyllables('나팔?')).toBe(false);
    expect(isValidHangulSyllables('😀나팔')).toBe(false);
  });
  it('16. 내부 공백 → false (trim은 앞뒤만)', () => {
    expect(isValidHangulSyllables('나 팔')).toBe(false);
  });
  it('17. 영문 포함 → false', () => {
    expect(isValidHangulSyllables('ABC')).toBe(false);
    expect(isValidHangulSyllables('나팔ABC')).toBe(false);
  });
  it('18. 한글 자모(ㄴㅍ 등) → false (완성형 음절 아님)', () => {
    expect(isValidHangulSyllables('ㄴㅍ')).toBe(false);
    expect(isValidHangulSyllables('ㅇㅇ')).toBe(false);
  });
  it('19. 빈 문자열/공백만 → false', () => {
    expect(isValidHangulSyllables('')).toBe(false);
    expect(isValidHangulSyllables('   ')).toBe(false);
  });
  it('20. 앞뒤 공백 trim 후 정상 단어 → true', () => {
    expect(isValidHangulSyllables('  나팔  ')).toBe(true);
    expect(isValidHangulSyllables(' 아이 ')).toBe(true);
  });
});