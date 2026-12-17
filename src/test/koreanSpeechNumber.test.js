import { describe, it, expect } from 'vitest';
import { readSino, readNative, readNumberWithUnit, toSpokenKorean, speechPreview } from '@/lib/koreanSpeechNumber';

/**
 * TTS 숫자 읽기 교정 (2026-12-17 성헌님 제보 #37532)
 *  · 화면에는 `4,500원` 그대로, 음성은 `사천오백 원` 으로 읽어야 한다.
 *  · `4` 를 고유어 '네'로 읽어 "네 천오백 원" 이 되던 문제를 막는다.
 */

describe('readSino — 한자어 읽기', () => {
  it('4,500 → 사천오백 / 2,300 → 이천삼백', () => {
    expect(readSino('4,500')).toBe('사천오백');
    expect(readSino('2300')).toBe('이천삼백');
  });

  it('15,000 → 만 오천 / 12,000 → 만 이천 (1만은 일만으로 읽지 않는다)', () => {
    expect(readSino('15,000')).toBe('만 오천');
    expect(readSino('12000')).toBe('만 이천');
    expect(readSino('10000')).toBe('만');
  });

  it('1,500 → 천오백 / 100 → 백 / 10 → 십 (앞의 일은 읽지 않는다)', () => {
    expect(readSino('1,500')).toBe('천오백');
    expect(readSino('100')).toBe('백');
    expect(readSino('10')).toBe('십');
  });

  it('큰 수 단위도 읽는다', () => {
    expect(readSino('100000')).toBe('십만');
    expect(readSino('100000000')).toBe('일억');
    expect(readSino('123456789')).toBe('일억 이천삼백사십오만 육천칠백팔십구');
  });

  it('0 은 영', () => {
    expect(readSino('0')).toBe('영');
  });
});

describe('readNative — 고유어 읽기', () => {
  it('1~99 를 자연스럽게 읽는다', () => {
    expect(readNative(1)).toBe('한');
    expect(readNative(3)).toBe('세');
    expect(readNative(4)).toBe('네');
    expect(readNative(20)).toBe('스무');
    expect(readNative(21)).toBe('스물한');
  });

  it('0 이나 100 이상은 고유어로 읽지 않는다', () => {
    expect(readNative(0)).toBe('');
    expect(readNative(120)).toBe('');
  });
});

describe('toSpokenKorean — 단위별 읽기 (브리프 필수 케이스)', () => {
  it('4,500원 → 사천오백 원', () => {
    expect(toSpokenKorean('4,500원')).toBe('사천오백 원');
  });

  it('15,000원 → 만 오천 원', () => {
    expect(toSpokenKorean('15,000원')).toBe('만 오천 원');
  });

  it('2,300원 → 이천삼백 원', () => {
    expect(toSpokenKorean('2,300원')).toBe('이천삼백 원');
  });

  it('1,500원 → 천오백 원 · 12,000원 → 만 이천 원 · 3,000원 → 삼천 원', () => {
    expect(toSpokenKorean('1,500원')).toBe('천오백 원');
    expect(toSpokenKorean('12,000원')).toBe('만 이천 원');
    expect(toSpokenKorean('3,000원')).toBe('삼천 원');
  });

  it('문장 속에서도 읽는 부분만 바뀐다', () => {
    expect(toSpokenKorean('불고기가 4,500원이에요.')).toBe('불고기가 사천오백 원이에요.');
    expect(toSpokenKorean('여기 1,500원짜리 김밥도 있어요.')).toBe('여기 천오백 원짜리 김밥도 있어요.');
  });
});

describe('toSpokenKorean — 개수·시간·나이·퍼센트', () => {
  it('사람·개수는 고유어 (3명 → 세 명, 5개 → 다섯 개)', () => {
    expect(toSpokenKorean('3명')).toBe('세 명');
    expect(toSpokenKorean('5개')).toBe('다섯 개');
    expect(toSpokenKorean('4잔')).toBe('네 잔');
    expect(toSpokenKorean('20살')).toBe('스무 살');
  });

  it('99 를 넘는 개수는 한자어로 읽는다', () => {
    expect(toSpokenKorean('120명')).toBe('백이십 명');
  });

  it('시는 고유어, 분·초는 한자어', () => {
    expect(toSpokenKorean('3시')).toBe('세 시');
    expect(toSpokenKorean('3시 30분')).toBe('세 시 삼십 분');
    expect(toSpokenKorean('12시')).toBe('열두 시');
  });

  it('시간은 열 시간까지 고유어', () => {
    expect(toSpokenKorean('2시간')).toBe('두 시간');
    expect(toSpokenKorean('24시간')).toBe('이십사 시간');
  });

  it('층·점·호·번지·년·월·일은 한자어', () => {
    expect(toSpokenKorean('3층')).toBe('삼 층');
    expect(toSpokenKorean('4점')).toBe('사 점');
    expect(toSpokenKorean('2026년')).toBe('이천이십육 년');
    expect(toSpokenKorean('12월 25일')).toBe('십이 월 이십오 일');
  });

  it('퍼센트·소수도 읽는다', () => {
    expect(toSpokenKorean('30%')).toBe('삼십 퍼센트');
    expect(toSpokenKorean('36.5도')).toBe('삼십육 점 오 도');
  });

  it('범위 표기는 "에서"로 읽는다', () => {
    expect(toSpokenKorean('3~4명')).toBe('세에서 네 명');
  });

  it('₩4,500 처럼 통화 기호만 있으면 원을 붙인다', () => {
    expect(toSpokenKorean('₩4,500')).toBe('사천오백 원');
  });
});

describe('toSpokenKorean — 건드리면 안 되는 글자', () => {
  it('한국어가 없는 영어 문장은 그대로 둔다', () => {
    expect(toSpokenKorean('It costs 4,500 won.')).toBe('It costs 4,500 won.');
  });

  it('한국어가 없으면 기호·코드도 그대로', () => {
    expect(toSpokenKorean('2026-12-17')).toBe('2026-12-17');
  });

  it('시각·버전·경로 같은 표기는 그대로 둔다', () => {
    expect(toSpokenKorean('오후 10:30 에 봐요')).toContain('10:30');
    expect(toSpokenKorean('버전 v1.2 예요')).toContain('v1.2');
  });

  it('숫자가 없는 문장은 그대로 둔다', () => {
    const s = '안녕하세요! 오늘 기분이 어때요?';
    expect(toSpokenKorean(s)).toBe(s);
  });
});

describe('speechPreview — 화면 글자는 그대로, 읽는 글자만 바뀐다', () => {
  it('display 는 원문 그대로다', () => {
    const preview = speechPreview('불고기가 4,500원이에요.');
    expect(preview.display).toBe('불고기가 4,500원이에요.');
    expect(preview.speech).toBe('불고기가 사천오백 원이에요.');
  });
});
