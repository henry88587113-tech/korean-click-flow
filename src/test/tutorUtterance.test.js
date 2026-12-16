import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  UTTERANCE_SILENCE_MS,
  UTTERANCE_SILENCE_FINAL_MS,
  UTTERANCE_SILENCE_CONTINUE_MS,
  UTTERANCE_SILENCE_ENDING_MS,
  createUtteranceListener,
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
 *  · 2026-12-16: 1.8초(+미확정 2.5초)는 "답변이 늦다"는 지적을 받아, 들린 말의 끝 모양을 보고
 *    0.65초(문장 끝) ~ 1.5초(이어 말하는 중) 사이에서 고른다.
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
  it('기본 침묵 시간은 0.85~1.0초(예전 1.8초보다 짧다)', () => {
    expect(UTTERANCE_SILENCE_MS).toBeGreaterThanOrEqual(850);
    expect(UTTERANCE_SILENCE_MS).toBeLessThanOrEqual(1000);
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

  it('문장이 끝난 확정 결과는 0.7초 침묵이면 바로 보낸다(답이 늦지 않게)', () => {
    const { listener, commits } = makeListener();
    listener.start();
    last().emit([['오늘 날씨가 정말 좋네요', true]]);
    vi.advanceTimersByTime(300);
    expect(commits).toEqual([]);                  // 0.3초로는 자르지 않는다
    vi.advanceTimersByTime(450);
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
