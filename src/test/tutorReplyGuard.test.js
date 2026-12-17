import { describe, expect, it } from 'vitest';
import { guardTutorReply, isEchoReply, isPoliteKo, sanitizeChips, softenToPolite } from '@/lib/tutorReplyGuard';

/**
 * 2026-12-17 테스크 ② 검수 지적 — 민준 선생님 답변 후처리 가드
 *  · 2차(한영 혼용) 대화에서 교정된 사용자 문장이 AI 말풍선에 그대로 나오던 문제
 *  · 5차 대화에서 갑자기 반말("카페에 가서 뭐 마실까?")로 바뀌던 문제
 */
describe('tutorReplyGuard', () => {
  it('존댓말 답변은 그대로 둔다', () => {
    const r = guardTutorReply({
      ko: '불고기 좋아하시는군요! 저도 지난주에 먹었어요.',
      fallbackKo: '흥미롭네요!',
    });
    expect(r.replaced).toBe(false);
    expect(r.ko).toBe('불고기 좋아하시는군요! 저도 지난주에 먹었어요.');
  });

  it('흔한 반말 꼬리는 존댓말로 고친다', () => {
    expect(softenToPolite('카페에 가서 뭐 마실까?')).toBe('카페에 가서 뭐 마실까요?');
    expect(softenToPolite('불고기 맛있어!')).toBe('불고기 맛있어요!');
    expect(softenToPolite('뭐 먹을래?')).toBe('뭐 먹을래요?');
  });

  it('고칠 수 없는 반말이면 내장 엔진의 정중한 답으로 바꾼다', () => {
    const r = guardTutorReply({ ko: '그거 좋다. 다음에 먹어 봐.', fallbackKo: '그거 좋네요. 다음에 드셔 보세요.' });
    expect(r.replaced).toBe(true);
    expect(r.reason).toBe('rude');
    expect(r.ko).toBe('그거 좋네요. 다음에 드셔 보세요.');
  });

  it('JSON 통짜가 말풍선·음성으로 새지 않게 막는다', () => {
    const r = guardTutorReply({
      ko: '{"ko":"회사 근처군요!","en":"Near your company!","fixed":"","issues":[],"chips":[]}',
      fallbackKo: '회사 근처시군요! 거기 뭐가 맛있어요?',
    });
    expect(r.replaced).toBe(true);
    expect(r.reason).toBe('json');
    expect(r.ko).toBe('회사 근처시군요! 거기 뭐가 맛있어요?');
  });

  it('교정된 사용자 문장을 그대로 되풀이하면 동문서답으로 보고 바꾼다', () => {
    const r = guardTutorReply({
      ko: '저는 어제 카페에 갔어요.',
      fallbackKo: '카페에 가셨군요! 거기서 뭐 드셨어요?',
      learnerText: 'I went to 카페 yesterday',
      corrected: '저는 어제 카페에 갔어요.',
    });
    expect(r.reason).toBe('echo');
    expect(r.ko).toBe('카페에 가셨군요! 거기서 뭐 드셨어요?');
    expect(isEchoReply('저는 어제 카페에 갔어요!', '', '저는 어제 카페에 갔어요')).toBe(true);
    expect(isEchoReply('카페에 가셨군요!', '', '저는 어제 카페에 갔어요')).toBe(false);
    // 한두 글자만 바뀐 교정문(친구랑 → 친구와)도 되풀이로 본다
    expect(isEchoReply('저는 어제 친구와 불고기를 먹었어요.', '저는 yesterday 친구랑 불고기를 먹었어요', '저는 어제 친구랑 불고기를 먹었어요.')).toBe(true);
    expect(isEchoReply('불고기를 먹었어요? 맛있었겠네요!', '저는 yesterday 친구랑 불고기를 먹었어요', '저는 어제 친구랑 불고기를 먹었어요.')).toBe(false);
  });

  it('문장 끝이 명사인 짧은 감탄은 반말로 보지 않는다', () => {
    expect(isPoliteKo('정말 맛있는 불고기!')).toBe(true);
    expect(isPoliteKo('좋아요 😊')).toBe(true);
    expect(isPoliteKo('카페에 가서 뭐 마실까?')).toBe(false);
  });

  it('추천 답변 칩에서 지시문·중복·영어 뜻 없는 칩을 걸러낸다', () => {
    const chips = sanitizeChips([
      { ko: '불고기 먹어봤어요?', en: '' },
      { ko: '다음에 먹고 싶은 음식 말하기' },
      { ko: '오늘 하루 어땠는지 말해 보세요.', en: 'Share how your day was.' },
      { ko: '불고기를 먹어 봤어요.', en: 'I have tried bulgogi.' },
      { ko: '불고기를 먹어 봤어요.', en: 'duplicate' },
    ]);
    expect(chips.map((c) => c.ko)).toEqual(['불고기 먹어봤어요?', '불고기를 먹어 봤어요.']);
  });
});
