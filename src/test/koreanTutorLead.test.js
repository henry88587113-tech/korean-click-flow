import { describe, it, expect } from 'vitest';
import { buildTutorTurn, leadTutorReply } from '@/lib/koreanTutorEngine';
import { isPoliteKo, guardTutorReply } from '@/lib/tutorReplyGuard';

/**
 * 한국인 주도형 티키타카 (#37532)
 *  · 내장 엔진도 매 턴 ① 리액션 ② 선생님 한마디 ③ 바로 대답할 수 있는 질문을 담는다.
 *  · 어떤 경우에도 존댓말(-요체)이고, 교정문을 그대로 읽는 동문서답이 없어야 한다.
 */

describe('leadTutorReply — 리액션 + 선생님 한마디 + 다음 질문', () => {
  const reply = { ko: '좋아요! 조금 더 이야기해 볼까요?', en: 'Good! Shall we talk a little more?' };

  it('딱딱한 첫 마디를 살아 있는 리액션으로 바꾸고, 선생님 한마디를 붙인다', () => {
    const led = leadTutorReply({ reply, userText: '어제 불고기를 먹었어요', turnIndex: 2, scenarioId: 'daily' });
    expect(led.ko).not.toMatch(/^좋아요!/);
    expect(led.ko).toMatch(/불고기|그거|맛있|진짜/);
    expect(led.ko.split(/(?<=[.!?])\s+/).length).toBeGreaterThanOrEqual(3);
    expect(isPoliteKo(led.ko)).toBe(true);
  });

  it('질문이 없으면 바로 대답할 수 있는 질문을 하나 붙인다', () => {
    const led = leadTutorReply({
      reply: { ko: '그렇군요! 정말 좋은 경험이었네요.', en: 'I see! That was a really good experience.' },
      userText: '주말에 친구를 만나요',
      turnIndex: 3,
      scenarioId: 'free',
    });
    expect(led.ko).toMatch(/[?？]$/);
    expect(isPoliteKo(led.ko)).toBe(true);
  });

  it('질문이 이미 있으면 질문을 더 붙이지 않는다', () => {
    const led = leadTutorReply({
      reply: { ko: '좋아요! 어디에서 드셨어요?', en: 'Good! Where did you eat it?' },
      userText: '김치찌개를 먹었어요',
      turnIndex: 2,
      scenarioId: 'daily',
    });
    expect((led.ko.match(/[?？]/g) || []).length).toBe(1);
  });

  it('첫 대답(인사·이름)과 TOPIK·역할극은 말투를 건드리지 않는다', () => {
    const greeting = { ko: '만나서 반가워요, 마리 씨! 어느 나라에서 오셨어요?', en: 'Nice to meet you, Marie! Which country are you from?' };
    expect(leadTutorReply({ reply: greeting, userText: '제 이름은 마리예요', turnIndex: 1, scenarioId: 'intro' }).ko).toBe(greeting.ko);
    const topik = { ko: '좋습니다. 이유를 한 가지 더 말해 보세요.', en: 'Good. Please add one more reason.' };
    expect(leadTutorReply({ reply: topik, userText: '저는 김치찌개를 좋아합니다', turnIndex: 3, scenarioId: 'topik' }).ko).toBe(topik.ko);
  });
});

describe('buildTutorTurn — 내장 엔진 응답도 존댓말 + 동문서답 없음', () => {
  it('음식 이야기에는 리액션·선생님 한마디가 붙고, 교정문 가드도 통과한다', () => {
    const userText = '저는 어제 친구랑 불고기를 먹었어요';
    const turn = buildTutorTurn({ scenarioId: 'daily', turnIndex: 3, userText, analysis: null });
    expect(turn.ko).toMatch(/[?？]/);
    expect(isPoliteKo(turn.ko)).toBe(true);
    const guarded = guardTutorReply({ ko: turn.ko, fallbackKo: '다시 말해 볼까요?', learnerText: userText });
    expect(guarded.replaced).toBe(false);
  });
});
