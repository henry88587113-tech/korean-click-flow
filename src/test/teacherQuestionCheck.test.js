import { describe, it, expect } from 'vitest';
import { inspectQuestionCsvFile } from '@/lib/questionCsvUtils';
import { checkQuestionQuality } from '@/lib/questionQualityCheck';

/**
 * 교사 업로드 저장 전 자동 체크 + 1기기 1계정 가드의 단위 검사.
 * (2026-12-17 성헌님 확정 4대 안전망 · 0원 1기기 1계정)
 */

const HEADER = 'language_type,level,game_type,usage_type,question,answer,wrong1,wrong2,wrong3,meaning,pronunciation,pronunciation_symbol,hint,example,example_translation,source_batch_code,is_active';

function makeFile(rows) {
  const csv = [HEADER, ...rows].join('\n');
  return { name: 'test.csv', text: async () => csv };
}

const META = { gameType: 'fill_blank', language: 'korean', difficulty: 'beginner' };

describe('교사 업로드 저장 전 자동 체크', () => {
  it('정상 문항은 통과한다', async () => {
    const res = await inspectQuestionCsvFile(makeFile([
      'korean,beginner,fill_blank,practice,내일 친구를 ___.,만나요,만나고,만나는,만나기,meet a friend tomorrow,,,,,,,true',
    ]), META);
    expect(res.ok).toBe(true);
  });

  it('한글 활용 오타(어려워여)를 저장 전에 막는다', async () => {
    const res = await inspectQuestionCsvFile(makeFile([
      'korean,beginner,fill_blank,practice,어제 날씨가 ___.,추웠어여,추웠어요,추웠서요,추웠어,It was cold yesterday,,,,,,,true',
    ]), META);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => /자동검수/.test(e.message) && /오타/.test(e.message))).toBe(true);
  });

  it('한국어 문제에 영어 정답을 막는다(언어 혼용)', async () => {
    const res = await inspectQuestionCsvFile(makeFile([
      'korean,beginner,fill_blank,practice,오늘 기분이 ___.,good,좋아요,나빠요,슬퍼요,I feel good,,,,,,,true',
    ]), META);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => /자동검수/.test(e.message) && /영어/.test(e.message))).toBe(true);
  });
});

describe('문항 품질 검사(공통)', () => {
  it('빈 보기·정답 누락을 잡는다', () => {
    const res = checkQuestionQuality({ question: '빈칸 ___', answer: '', options: ['가', '', '다', '라'], gameType: 'fill_blank' });
    expect(res.ok).toBe(false);
    expect(res.errors.join(' ')).toMatch(/정답/);
  });

  it('한 보기가 다른 보기를 품으면 잡는다', () => {
    const res = checkQuestionQuality({ question: '무엇을 할까요?', answer: '만나요', options: ['네, 만나요', '만나요', '가요', '와요'], gameType: 'typing' });
    expect(res.ok).toBe(false);
  });
});
