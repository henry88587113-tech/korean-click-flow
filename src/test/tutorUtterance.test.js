import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  UTTERANCE_SILENCE_MS,
  UTTERANCE_SILENCE_FINAL_MS,
  UTTERANCE_SILENCE_CONTINUE_MS,
  UTTERANCE_SILENCE_ENDING_MS,
  createUtteranceListener,
  mergeHeardText,
  settleDelayFor,
} from '@/lib/koreanSpeech';

/**
 * 「말하는 도중에 끊겨」 + 「답이 늦다」 회귀 시험.
 *
 * 배경 (성헌님 실기기 관찰)
 *  · 안드로이드 크롬은 SpeechRecognition 을 continuous=false 로 쓰면 첫 결과(또는 0.5~1초 호흡)에서
 *    onend 를 부르고, 그 순간까지 들린 말만 '확정'이 된다. 앱이 그 확정을 곧바로 전송하면
 *    "안녕하세요 저는" 까지만 잘려서 선생님께 가고, 뒤에 이어 말한 "학생이에요" 는 다음 턴이 됐다.
 *  · 그래서 인식기는 continuous=true 로 계속 듣고, 브라우저가 스스로 끝내면(onend) 들은 말을
 *    이어받아 다시 켜며, 마지막 말에서 조용해졌을 때 **한 번만** 전송한다.
 *  · 2026-12-16 낮: 1.8초(+미확정 2.5초)는 "답변이 늦다"는 지적을 받아 0.65~1.5초로 줄였다.
 *  · 2026-12-16 저녁: 그 0.65초가 실기기에서 더 큰 문제를 만들었다. 성헌님이 폰으로 통화해 보시고
 *    "내가 말할 때는 계속 듣고 있어야 하는데 중간에 계속 끊어지니까 앞에 있는 걸 아바타가 못 알아들어"
 *    라고 제보하셨다. → 침묵 대기는 **최소 1.6초** 로 되돌리고(1.6~2.1초),
 *      인식 결과는 덮어쓰지 않고 병합해(mergeHeardText) 어떤 경우에도 앞말이 사라지지 않게 한다.
 *      긴 문장은 [누르고 말하기](holdStart~holdEnd)로 침묵 타이머 없이 말하고 손을 떼면 0초 전송.
 *
 * 이 시험은 진짜 마이크 대신 브라우저 인식기를 흉내 내 그 동작을 고정한다.
 */

class FakeRecognition {
  static instances = [];

  constructor() {
    this.lang = '';
    this.continuous = false;
    this.interimResults = false;
    this.maxAlternatives = 1;
    this.started = false;
    this.aborted = false;
    FakeRecognition.instances.push(this);
  }

  start() { this.started = true; }

  stop() { this.stopped = true; }

  abort() {
    this.aborted = true;
    // 실제 브라우저도 abort 뒤에 onend 를 부르지만, 앱은 정리하며 핸들러를 떼어 낸다
    this.onend?.();
  }

  /** event.results 누적을 흉내 낸다 — [[발화, 확정여부], ...] */
  emit(results, resultIndex = 0) {
    const list = results.map(([text, isFinal]) => {
      const alt = [{ transcript: text, confidence: 0.9 }];
      alt.isFinal = !!isFinal;
      return alt;
    });
    this.onresult?.({ resultIndex, results: list });
  }

  end() { this.onend?.(); }

  fail(code) { this.onerror?.({ error: code }); }
}

const last = () => FakeRecognition.instances[FakeRecognition.instances.length - 1];

function makeListener(opts = {}) {
  const commits = [];
  const partials = [];
  const errors = [];
  const states = [];
  const listener = createUtteranceListener({
    silenceMs: UTTERANCE_SILENCE_MS,
    onCommit: (text) => commits.push(text),
    onPartial: (text) => partials.push(text),
    onError: (message, code) => errors.push(code),
    onState: (state) => states.push(state),
    ...opts,
  });
  return { listener, commits, partials, errors, states };
}

beforeEach(() => {
  FakeRecognition.instances = [];
  window.SpeechRecognition = FakeRecognition;
  window.webkitSpeechRecognition = FakeRecognition;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  delete window.SpeechRecognition;
  delete window.webkitSpeechRecognition;
});

describe('말 끝 감지(createUtteranceListener)', () => {
  it('자동 전송 침묵 시간은 최소 1.6초 — 숨 고르기로 문장이 잘리지 않는다', () => {
    expect(UTTERANCE_SILENCE_MS).toBeGreaterThanOrEqual(1600);
    expect(UTTERANCE_SILENCE_MS).toBeLessThanOrEqual(1800);
    expect(UTTERANCE_SILENCE_FINAL_MS).toBeGreaterThanOrEqual(1600);
    expect(UTTERANCE_SILENCE_ENDING_MS).toBeGreaterThanOrEqual(1600);
    expect(UTTERANCE_SILENCE_CONTINUE_MS).toBeGreaterThanOrEqual(1600);
  });

  it('들린 말의 끝 모양으로 대기 시간을 고른다 — 문장 끝은 짧게, 이어 말하는 중은 넉넉히', () => {
    // 마침표·물음표로 끝난 문장
    expect(settleDelayFor('오늘 날씨가 좋네요.', false)).toBe(UTTERANCE_SILENCE_FINAL_MS);
    // 서술 어미(요)로 끝난 문장 — 기본보다 조금 짧게
    expect(settleDelayFor('오늘 날씨가 좋네요', false)).toBe(UTTERANCE_SILENCE_ENDING_MS);
    // 연결어로 끝나면 아직 말이 이어질 것 같다 — 넉넉히 기다린다
    expect(settleDelayFor('그런데', false)).toBe(UTTERANCE_SILENCE_CONTINUE_MS);
    expect(settleDelayFor('저는 어제 친구랑', false)).toBe(UTTERANCE_SILENCE_CONTINUE_MS);
    // 브라우저가 최종 결과로 끊었는데 문장 모양이 아니면 기본 침묵 — 여기서 바로 자르면 말이 끊긴다
    expect(settleDelayFor('오늘 날씨가', true)).toBe(UTTERANCE_SILENCE_MS);
    // 아직 몇 글자뿐이면 더 기다린다
    expect(settleDelayFor('저', false)).toBe(UTTERANCE_SILENCE_CONTINUE_MS);
  });

  it('인식기는 continuous=true 로 계속 듣는다', () => {
    const { listener } = makeListener();
    listener.start();
    expect(last().continuous).toBe(true);
    expect(last().interimResults).toBe(true);
    listener.stop();
  });

  it('문장이 끝난 확정 결과도 1.6초는 기다린 뒤 보낸다 — 1초 호흡으로 잘리지 않게', () => {
    const { listener, commits } = makeListener();
    listener.start();
    last().emit([['오늘 날씨가 정말 좋네요', true]]);
    vi.advanceTimersByTime(1000);                 // 1초 숨 고르기 — 아직 보내지 않는다
    expect(commits).toEqual([]);
    vi.advanceTimersByTime(700);                  // 1.7초 — 이제 말이 끝난 것으로 본다
    expect(commits).toEqual(['오늘 날씨가 정말 좋네요']);
  });

  it('아직 이어 말하는 중(연결어로 끝남)이면 기다렸다가 한 문장으로 보낸다', () => {
    const { listener, commits, partials } = makeListener();
    listener.start();
    const rec = last();

    rec.emit([['저는 어제 친구랑', true]]);
    vi.advanceTimersByTime(1000);                 // 1초 호흡 — 아직 이어 말한다
    expect(commits).toEqual([]);

    rec.emit([['저는 어제 친구랑', true], ['떡볶이를 먹었어요', true]]);
    expect(partials[partials.length - 1]).toBe('저는 어제 친구랑 떡볶이를 먹었어요');
    vi.advanceTimersByTime(UTTERANCE_SILENCE_MS);  // 말이 끝났으니 기본 침묵 뒤에 보낸다
    expect(commits).toEqual(['저는 어제 친구랑 떡볶이를 먹었어요']);
  });

  it('브라우저가 말 도중 인식을 끝내도(onend) 문장이 잘리지 않고 이어 붙는다', () => {
    const { listener, commits } = makeListener();
    listener.start();
    const first = last();
    first.emit([['안녕하세요 저는', true]]);
    first.end();                              // 안드로이드 크롬의 조기 종료

    expect(commits).toEqual([]);
    vi.advanceTimersByTime(200);              // 앱이 다시 듣기 시작
    const second = last();
    expect(second).not.toBe(first);
    expect(second.started).toBe(true);

    second.emit([['학생이에요', true]]);
    vi.advanceTimersByTime(500);
    expect(commits).toEqual([]);              // 0.5초 침묵으로는 자르지 않는다

    vi.advanceTimersByTime(UTTERANCE_SILENCE_MS);
    expect(commits).toEqual(['안녕하세요 저는 학생이에요']);
  });

  it('같은 인식 세션에서 결과 배열이 비워져도(reset) 앞말이 사라지지 않는다 — 앞말 유실 제보의 핵심', () => {
    const { listener, commits, partials } = makeListener();
    listener.start();
    const rec = last();
    // 안드로이드 크롬이 결과 배열을 비우고 새 조각만 보내는 상황
    rec.emit([['안녕하세요 저는', true]]);
    rec.emit([['학생이에요', false]], 0);
    expect(partials[partials.length - 1]).toBe('안녕하세요 저는 학생이에요');
    rec.emit([['학생이에요', false], ['잘 부탁드립니다', false]], 0);
    expect(partials[partials.length - 1]).toBe('안녕하세요 저는 학생이에요 잘 부탁드립니다');
    vi.advanceTimersByTime(UTTERANCE_SILENCE_CONTINUE_MS);
    expect(commits).toEqual(['안녕하세요 저는 학생이에요 잘 부탁드립니다']);
  });

  it('마이크가 여러 번 끊겼다 다시 켜져도 조각이 순서대로 한 문장으로 이어진다', () => {
    const { listener, commits } = makeListener();
    listener.start();
    last().emit([['어제 친구랑', true]]);
    last().end();
    vi.advanceTimersByTime(200);
    last().emit([['영화를 봤는데', true]]);
    last().end();
    vi.advanceTimersByTime(400);
    last().emit([['정말 재미있었어요', true]]);
    vi.advanceTimersByTime(UTTERANCE_SILENCE_ENDING_MS);
    expect(commits).toEqual(['어제 친구랑 영화를 봤는데 정말 재미있었어요']);
  });

  it('[누르고 말하기] 는 누르고 있는 동안 절대 자동 전송하지 않고, 손을 떼면 0초로 보낸다', () => {
    const { listener, commits } = makeListener();
    listener.start();
    const rec = last();
    listener.holdStart();
    rec.emit([['오늘은 날씨가 좋아서', true]]);
    vi.advanceTimersByTime(UTTERANCE_SILENCE_CONTINUE_MS * 3); // 아주 길게 쉬어도
    expect(commits).toEqual([]);                                // 자동 전송 없음
    expect(listener.getText()).toBe('오늘은 날씨가 좋아서');

    rec.emit([['오늘은 날씨가 좋아서', true], ['산책을 했어요', true]]);
    listener.holdEnd();                                         // 손을 떼는 순간
    expect(commits).toEqual(['오늘은 날씨가 좋아서 산책을 했어요']);
    expect(listener.isActive()).toBe(false);
  });

  it('[누르고 말하기] 를 아무 말 없이 떼면 계속 듣는다', () => {
    const { listener, commits } = makeListener();
    listener.start();
    listener.holdStart();
    listener.holdEnd();
    expect(commits).toEqual([]);
    expect(listener.isActive()).toBe(true);
    last().emit([['다시 말해 볼게요', true]]);
    vi.advanceTimersByTime(UTTERANCE_SILENCE_ENDING_MS);
    expect(commits).toEqual(['다시 말해 볼게요']);
  });

  it('[말 끝 · 보내기] flush() 는 침묵을 기다리지 않고 지금까지 들린 말을 바로 보낸다', () => {
    const { listener, commits } = makeListener();
    listener.start();
    last().emit([['저는 한국어를', false], ['배우고 있어요', false]]);
    expect(commits).toEqual([]);
    expect(listener.getText()).toBe('저는 한국어를 배우고 있어요');

    listener.flush();
    expect(commits).toEqual(['저는 한국어를 배우고 있어요']);
  });

  it('stop() 은 보내지 않고 취소한다(마이크 끄기·통화 종료)', () => {
    const { listener, commits } = makeListener();
    listener.start();
    last().emit([['잘 들리세요', true]]);
    listener.stop();
    vi.advanceTimersByTime(UTTERANCE_SILENCE_MS * 3);
    expect(commits).toEqual([]);
  });

  it('AI 가 말하는 중(isBlocked)에는 결과를 버리고, 보내지도 않는다(자문자답 차단)', () => {
    let blocked = false;
    const { listener, commits, partials } = makeListener({ isBlocked: () => blocked });
    listener.start();
    const rec = last();
    rec.emit([['안녕하세요 오늘은', true]]);
    expect(partials[partials.length - 1]).toBe('안녕하세요 오늘은');

    // AI 가 말하기 시작 — 인식기는 결과를 통째로 버리고, 침묵 타이머가 울려도 보내지 않는다
    blocked = true;
    rec.emit([['안녕하세요 오늘은', true], ['뭐 해요', true]]);
    expect(partials[partials.length - 1]).toBe('안녕하세요 오늘은');
    vi.advanceTimersByTime(UTTERANCE_SILENCE_CONTINUE_MS * 2);
    expect(commits).toEqual([]);

    // AI 발화가 끝나면 들고 있던 말을 그대로 보낸다
    blocked = false;
    vi.advanceTimersByTime(UTTERANCE_SILENCE_CONTINUE_MS);
    expect(commits).toEqual(['안녕하세요 오늘은']);
  });

  it('무음(no-speech)은 오류로 띄우지 않고 다시 듣는다', () => {
    const { listener, errors } = makeListener();
    listener.start();
    const rec = last();
    rec.fail('no-speech');
    rec.end();
    expect(errors).toEqual([]);
    vi.advanceTimersByTime(200);
    expect(last()).not.toBe(rec);
    expect(last().started).toBe(true);
    listener.stop();
  });

  it('마이크 권한 거부는 한 번 알리고 멈춘다', () => {
    const { listener, errors, states } = makeListener();
    listener.start();
    last().fail('not-allowed');
    expect(errors).toEqual(['not-allowed']);
    expect(states).toContain('blocked');
    expect(listener.isActive()).toBe(false);
  });

  it('한 발화가 너무 길면(maxMs) 그때까지 들은 말을 보낸다', () => {
    const { listener, commits } = makeListener({ maxMs: 5000 });
    listener.start();
    last().emit([['아주 긴 이야기를', true]]);
    vi.advanceTimersByTime(5000);
    expect(commits).toEqual(['아주 긴 이야기를']);
  });
});

describe('앞말 병합(mergeHeardText)', () => {
  it('늘어난 결과는 새 값을 쓴다', () => {
    expect(mergeHeardText('오늘 날씨가', '오늘 날씨가 좋아요')).toBe('오늘 날씨가 좋아요');
  });

  it('줄어든 결과(결과 배열 초기화)는 긴 앞말을 지킨다', () => {
    expect(mergeHeardText('오늘 날씨가 좋아요', '좋아요')).toBe('오늘 날씨가 좋아요');
    expect(mergeHeardText('오늘 날씨가 좋아요', '오늘 날씨가')).toBe('오늘 날씨가 좋아요');
  });

  it('겹치는 자리는 두 번 붙이지 않는다', () => {
    expect(mergeHeardText('저는 어제 친구랑', '친구랑 떡볶이를 먹었어요'))
      .toBe('저는 어제 친구랑 떡볶이를 먹었어요');
  });

  it('아무 겹침이 없는 새 조각은 뒤에 이어 붙인다(잃지 않는다)', () => {
    expect(mergeHeardText('안녕하세요', '반갑습니다')).toBe('안녕하세요 반갑습니다');
  });

  it('같은 문장을 고쳐 말하면 더 긴 쪽을 쓴다', () => {
    expect(mergeHeardText('오늘 날씨가 좋아요', '오늘 날씨가 좋네요')).toBe('오늘 날씨가 좋네요');
  });
});
