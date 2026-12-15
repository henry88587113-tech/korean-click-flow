import { describe, expect, it } from 'vitest';
import {
  compareWithAiSpeech, isLikelyEcho, longestCommonRun, normalizeSpeechText, rememberAiSpeech,
} from '../src/lib/echoGuard';

describe('echoGuard — 자문자답(에코) 차단', () => {
  it('스피커로 되돌아온 같은 문장은 에코로 잡는다', () => {
    const ai = '오늘 기분이 어때요? 주말에 뭐 했어요?';
    expect(isLikelyEcho('오늘 기분이 어때요 주말에 뭐 했어요', [ai])).toBe(true);
  });

  it('AI 말을 그대로 따라 말한 학습자 발화도 에코로 본다(순서 연속 일치)', () => {
    const ai = '주말에 친구를 만나서 영화를 봤어요.';
    expect(isLikelyEcho('주말에 친구를 만나서 영화를 봤어요', [ai])).toBe(true);
  });

  it('짧은 정상 대답(네, 좋아요)은 에코로 보지 않는다', () => {
    const ai = '오늘 날씨가 좋네요. 산책할래요?';
    expect(isLikelyEcho('네 좋아요', [ai])).toBe(false);
    expect(isLikelyEcho('응', [ai])).toBe(false);
  });

  it('질문 단어를 일부 다시 쓴 자연스러운 대답은 남긴다', () => {
    const ai = '주말에 뭐 했어요?';
    expect(isLikelyEcho('주말에 친구랑 떡볶이를 먹었어요', [ai])).toBe(false);
  });

  it('영어 문장도 같은 규칙으로 잡는다', () => {
    const ai = 'Do you like playing soccer with your friends?';
    expect(isLikelyEcho('do you like playing soccer with your friends', [ai])).toBe(true);
    expect(isLikelyEcho('I like playing soccer', [ai])).toBe(false);
  });

  it('긴 문장의 일부만 그대로 돌아와도 substring 으로 잡는다', () => {
    const ai = '안녕하세요 저는 말문클릭 한국어 선생님 민준입니다 만나서 반가워요';
    const r = compareWithAiSpeech('말문클릭 한국어 선생님 민준입니다', ai);
    expect(r.echo).toBe(true);
    expect(r.reason).toBe('substring');
  });

  it('정규화는 구두점·대소문자·조사를 그대로 두고 비교만 쉽게 한다', () => {
    expect(normalizeSpeechText('안녕하세요!  반가워요.')).toBe('안녕하세요 반가워요');
  });

  it('최장 연속 일치 계산', () => {
    expect(longestCommonRun(['a', 'b', 'c'], ['b', 'c', 'd'])).toBe(2);
    expect(longestCommonRun([], ['a'])).toBe(0);
  });

  it('기억은 최신이 앞, 중복 없이 최대 3개', () => {
    let h = [];
    h = rememberAiSpeech(h, 'one');
    h = rememberAiSpeech(h, 'two');
    h = rememberAiSpeech(h, 'one');
    expect(h[0]).toBe('one');
    expect(h.length).toBe(2);
  });
});
