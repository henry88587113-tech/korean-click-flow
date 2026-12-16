import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { askFastTutor, TUTOR_API_URL } from '@/lib/fastTutor';

/**
 * 초고속 경로(younggo-voice-api /api/tutor) 시험.
 *  · 통화에서 '말 끝 → 첫 소리'를 줄이는 1순위 경로라, 보내는 모양과 받은 답의 변환이 고정되어야 한다.
 *  · 실패(느림·오류·빈 답)는 조용히 false 로 돌려주고, 화면은 기존 Gemini 경로로 넘어간다.
 */

const okBody = {
  ok: true,
  provider: 'groq',
  model: 'openai/gpt-oss-120b',
  reply: '친구랑 떡볶이를 드셨군요! 어떤 떡볶이였어요?',
  data: {
    ko: '친구랑 떡볶이를 드셨군요! 어떤 떡볶이였어요?',
    en: "You had tteokbokki with a friend! What kind was it?",
    fixed: '저는 어제 친구와 떡볶이를 먹었어요.',
    issues: [{ from: '친구랑', to: '친구와', why: '격식 있는 자리에서는 조사 와/과를 씁니다.' }],
    tip: '',
    chips: ['매운 떡볶이를 먹었어요.', '치즈 떡볶이가 맛있었어요.'],
  },
};

let originalFetch;

beforeEach(() => {
  originalFetch = global.fetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

function mockFetch(impl) {
  const spy = vi.fn(impl);
  global.fetch = spy;
  return spy;
}

describe('askFastTutor', () => {
  it('사이트·언어·짧은 출력 설정으로 보내고, 답을 화면 모양으로 바꾼다', async () => {
    const spy = mockFetch(async () => ({ ok: true, json: async () => okBody }));

    const res = await askFastTutor({
      scenarioTitle: '카페 주문',
      level: '초급',
      history: [{ role: 'tutor', ko: '안녕하세요!' }, { role: 'learner', ko: '안녕하세요' }],
      userText: '저는 어제 친구랑 떡볶이를 먹었어요',
    });

    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe(TUTOR_API_URL);
    const body = JSON.parse(init.body);
    expect(body.site).toBe('malmun');
    expect(body.lang).toBe('ko');
    expect(body.outputMode).toBe('raw');
    expect(body.maxTokens).toBeLessThanOrEqual(300); // 통화 지연을 줄이려고 짧게 제한한다
    expect(body.messages[body.messages.length - 1]).toEqual({ role: 'user', content: '저는 어제 친구랑 떡볶이를 먹었어요' });
    expect(body.messages[0]).toEqual({ role: 'assistant', content: '안녕하세요!' });

    expect(res.ok).toBe(true);
    expect(res.ko).toBe(okBody.data.ko);
    expect(res.en).toContain('tteokbokki');
    expect(res.corrected).toBe(okBody.data.fixed);
    expect(res.issues).toHaveLength(1);
    expect(res.chips).toEqual([
      { ko: '매운 떡볶이를 먹었어요.', en: '' },
      { ko: '치즈 떡볶이가 맛있었어요.', en: '' },
    ]);
  });

  it('JSON 이 아닌 평문 답도 그대로 쓴다(모델이 스키마를 어겼을 때)', async () => {
    mockFetch(async () => ({ ok: true, json: async () => ({ ok: true, reply: '좋아요! 오늘 뭐 했어요?' }) }));
    const res = await askFastTutor({ userText: '안녕하세요' });
    expect(res.ok).toBe(true);
    expect(res.ko).toBe('좋아요! 오늘 뭐 했어요?');
  });

  it('실패는 조용히 알린다 — 화면은 Gemini 경로로 넘어간다', async () => {
    mockFetch(async () => ({ ok: false, status: 429 }));
    expect(await askFastTutor({ userText: '안녕하세요' })).toEqual({ ok: false, reason: 'http_429' });

    mockFetch(async () => ({ ok: true, json: async () => ({ ok: false }) }));
    expect(await askFastTutor({ userText: '안녕하세요' })).toEqual({ ok: false, reason: 'provider_failed' });

    mockFetch(async () => { throw new Error('boom'); });
    expect(await askFastTutor({ userText: '안녕하세요' })).toEqual({ ok: false, reason: 'network' });
  });

  it('빈 발화는 보내지 않는다', async () => {
    const spy = mockFetch(async () => ({ ok: true, json: async () => okBody }));
    expect(await askFastTutor({ userText: '   ' })).toEqual({ ok: false, reason: 'empty' });
    expect(spy).not.toHaveBeenCalled();
  });
});
