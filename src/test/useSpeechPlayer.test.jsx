import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSpeechPlayer, __resetSpeechCacheForTests } from '@/hooks/useSpeechPlayer';

// generateSpeechAudio fallback mock
const invokeMock = vi.hoisted(() => vi.fn());
vi.mock('@/api/base44Client', () => ({
  base44: {
    functions: { invoke: invokeMock },
  },
}));

const FAKE_URL = 'https://example.com/tts.mp3';

function makeSynthMock({ withOnstart = true, onstartDelayMs = 0, failOnerror = false } = {}) {
  const synth = {
    cancel: vi.fn(),
    speak: vi.fn(),
    paused: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    getVoices: vi.fn(() => []),
  };
  const Utterance = vi.fn().mockImplementation(() => {
    const self = {
      lang: '',
      voice: null,
      rate: 1,
      onstart: null,
      onend: null,
      onerror: null,
    };
    // speak 호출 시 onstart/onerror 트리거 스케줄
    synth.speak.mockImplementation((u) => {
      if (failOnerror) {
        setTimeout(() => u.onerror && u.onerror({}), 0);
      } else if (withOnstart) {
        setTimeout(() => u.onstart && u.onstart({}), onstartDelayMs);
      }
      // withOnstart=false → onstart 절대 발생 안 함 (timeout fallback)
    });
    return self;
  });
  return { synth, Utterance };
}

function installSynth(synth, Utterance) {
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });
  // @ts-ignore
  window.SpeechSynthesisUtterance = Utterance;
}
function removeSynth() {
  try { delete window.speechSynthesis; } catch { window.speechSynthesis = undefined; }
  // @ts-ignore
  try { delete window.SpeechSynthesisUtterance; } catch { window.SpeechSynthesisUtterance = undefined; }
}

// Audio mock — play() 즉시 resolve, onplay 호출
function installAudioMock() {
  const AudioMock = vi.fn().mockImplementation((src) => {
    const audio = {
      src,
      preload: '',
      onplay: null,
      onplaying: null,
      onended: null,
      onerror: null,
      play: vi.fn(() => Promise.resolve()),
      pause: vi.fn(),
    };
    setTimeout(() => audio.onplay && audio.onplay({}), 0);
    return audio;
  });
  // @ts-ignore
  window.Audio = AudioMock;
  return AudioMock;
}

describe('useSpeechPlayer — 음성 재생 계층', () => {
  beforeEach(() => {
    __resetSpeechCacheForTests();
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({ ok: true, url: FAKE_URL });
  });
  afterEach(() => {
    removeSynth();
    vi.useRealTimers();
  });

  it('1. speechSynthesis 정상 → browser TTS 사용 (fallback 미호출)', async () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    const { result } = renderHook(() => useSpeechPlayer());
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    act(() => { vi.advanceTimersByTime(10); });
    expect(synth.speak).toHaveBeenCalled();
    expect(invokeMock).not.toHaveBeenCalled();
    expect(result.current.speaking).toBe(true);
  });

  it('2. speechSynthesis 미지원 → fallback 사용', async () => {
    vi.useRealTimers();
    removeSynth();
    installAudioMock();
    const { result } = renderHook(() => useSpeechPlayer());
    await act(async () => {
      result.current.speak('안녕', 'ko-KR');
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(invokeMock).toHaveBeenCalledWith('generateSpeechAudio', expect.objectContaining({ text: '안녕', language_code: 'ko' }));
  });

  it('3. speechSynthesis onerror → fallback 사용', async () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: false, failOnerror: true });
    installSynth(synth, Utterance);
    installAudioMock();
    const { result } = renderHook(() => useSpeechPlayer());
    await act(async () => {
      result.current.speak('안녕', 'ko-KR');
      await vi.advanceTimersByTimeAsync(20);
    });
    expect(invokeMock).toHaveBeenCalled();
  });

  it('4. speechSynthesis 존재하지만 일정 시간 내 onstart 없음 → fallback 사용', async () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: false }); // onstart 절대 발생 안 함
    installSynth(synth, Utterance);
    installAudioMock();
    const { result } = renderHook(() => useSpeechPlayer());
    await act(async () => {
      result.current.speak('안녕', 'ko-KR');
      await vi.advanceTimersByTimeAsync(2000); // ONSTART_TIMEOUT_MS(1500) 초과
    });
    expect(invokeMock).toHaveBeenCalled();
  });

  it('5. fallback audio 정상 → 재생 성공 (url 캐시)', async () => {
    vi.useRealTimers();
    removeSynth();
    const AudioMock = installAudioMock();
    const { result } = renderHook(() => useSpeechPlayer());
    await act(async () => {
      result.current.speak('안녕', 'ko-KR');
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(AudioMock).toHaveBeenCalledWith(FAKE_URL);
  });

  it('6. 같은 텍스트 반복 시 캐시 → invoke 1회만', async () => {
    vi.useRealTimers();
    removeSynth();
    installAudioMock();
    const { result } = renderHook(() => useSpeechPlayer());
    await act(async () => {
      result.current.speak('안녕', 'ko-KR');
      await new Promise((r) => setTimeout(r, 30));
    });
    await act(async () => {
      result.current.speak('안녕', 'ko-KR');
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(invokeMock).toHaveBeenCalledTimes(1);
  });

  it('7. unmount → 음성/audio 모두 cancel', async () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    const { result, unmount } = renderHook(() => useSpeechPlayer());
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    act(() => { vi.advanceTimersByTime(10); });
    unmount();
    expect(synth.cancel).toHaveBeenCalled();
  });

  it('8. 빠른 연속 클릭 → 중복 재생 없음 (cancel 후 새 재생)', async () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    const { result } = renderHook(() => useSpeechPlayer());
    act(() => { result.current.speak('첫', 'ko-KR'); });
    act(() => { result.current.speak('둘', 'ko-KR'); });
    // 두 speak 모두 시작 전 clearBrowserSpeech → cancel 호출. 두 번째 speak가
    // 첫 재생을 중단한 뒤 새 재생을 시작하므로 cancel이 최소 2회 호출되어야 한다.
    expect(synth.cancel.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('9. fallback Audio.play() reject → state=error, loading/speaking 해제 (unhandled rejection 없음)', async () => {
    vi.useRealTimers();
    removeSynth();
    const AudioMock = vi.fn().mockImplementation((src) => {
      const audio = {
        src,
        preload: '',
        onplay: null,
        onplaying: null,
        onended: null,
        onerror: null,
        play: vi.fn(() => Promise.reject(new Error('autoplay blocked'))),
        pause: vi.fn(),
      };
      return audio;
    });
    // @ts-ignore
    window.Audio = AudioMock;
    const { result } = renderHook(() => useSpeechPlayer());
    await act(async () => {
      result.current.speak('안녕', 'ko-KR');
      await new Promise((r) => setTimeout(r, 30));
      await new Promise((r) => setTimeout(r, 0));
    });
    // playPromise.catch → setState("error") 처리. unhandled rejection 없이 로딩 해제.
    expect(result.current.state).toBe('error');
    expect(result.current.loading).toBe(false);
    expect(result.current.speaking).toBe(false);
    // @ts-ignore
    delete window.Audio;
  });
});

// ============================================================================
// DICTATION_SPEECH_STABILIZATION_V1 — opt-in 안정화 옵션 회귀 테스트.
// 옵션 미전달 시 기존 동작은 위 기존 테스트(1~9)가 그대로 담당한다.
// ============================================================================
describe('useSpeechPlayer — Dictation 전용 opt-in 안정화 옵션', () => {
  beforeEach(() => {
    __resetSpeechCacheForTests();
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({ ok: true, url: FAKE_URL });
  });
  afterEach(() => {
    removeSynth();
    vi.useRealTimers();
  });

  it('TEST 1: 옵션 없이 useSpeechPlayer() → 기존 동작 유지 (onstart→onend→idle)', () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    const { result } = renderHook(() => useSpeechPlayer());
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    act(() => { vi.advanceTimersByTime(10); });
    expect(result.current.speaking).toBe(true);
    const utterance = synth.speak.mock.calls[0][0];
    act(() => { utterance.onend({}); });
    expect(result.current.state).toBe('idle');
    expect(result.current.speaking).toBe(false);
    expect(result.current.loading).toBe(false);
  });

  it('TEST 2: preferLanguageVoice=true + ko-KR voice 존재 → utterance.voice에 Korean voice 지정', async () => {
    vi.useFakeTimers();
    const koVoice = { lang: 'ko-KR', name: 'Google 한국의' };
    const { synth, Utterance } = makeSynthMock({ withOnstart: false });
    synth.getVoices = vi.fn(() => [{ lang: 'en-US' }, koVoice]);
    installSynth(synth, Utterance);
    const { result } = renderHook(() => useSpeechPlayer({ preferLanguageVoice: true }));
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.speak.mock.calls[0][0].voice).toBe(koVoice);
  });

  it('TEST 2b: voices 처음 비어 있음 → voiceschanged 대기 후 로딩된 voice로 재생', async () => {
    vi.useFakeTimers();
    const koVoice = { lang: 'ko-KR', name: 'Google 한국의' };
    const { synth, Utterance } = makeSynthMock({ withOnstart: false });
    let voices = [];
    synth.getVoices = vi.fn(() => voices);
    let voicesChangedCb = null;
    synth.addEventListener.mockImplementation((ev, cb) => { voicesChangedCb = cb; });
    installSynth(synth, Utterance);
    const { result } = renderHook(() => useSpeechPlayer({ preferLanguageVoice: true }));
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    // voices 로딩 전에는 재생하지 않는다
    expect(synth.speak).not.toHaveBeenCalled();
    voices = [koVoice];
    act(() => { voicesChangedCb && voicesChangedCb(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.speak.mock.calls[0][0].voice).toBe(koVoice);
  });

  it('TEST 2c: voices 끝내 비어 있음 → ~600ms 대기 후 voice 미지정으로라도 재생 시도 (무한 대기 금지)', async () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: false });
    synth.getVoices = vi.fn(() => []);
    installSynth(synth, Utterance);
    const { result } = renderHook(() => useSpeechPlayer({ preferLanguageVoice: true }));
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.speak.mock.calls[0][0].voice).toBe(null);
  });

  it('TEST 3: onstart 발생 + onend 미발생 → watchdog 경과 후 영구 speaking 상태 아님', () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    const { result } = renderHook(() => useSpeechPlayer({ speakingWatchdogMs: 5000 }));
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    act(() => { vi.advanceTimersByTime(10); }); // onstart
    expect(result.current.speaking).toBe(true);
    act(() => { vi.advanceTimersByTime(5000); }); // watchdog
    expect(result.current.speaking).toBe(false);
    expect(result.current.loading).toBe(false);
    expect(['error', 'idle']).toContain(result.current.state);
  });

  it('TEST 4: 첫 utterance stuck + retryBrowserOnceOnStall → cancel 후 새 utterance로 정확히 1회 재시도', () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    const { result } = renderHook(() =>
      useSpeechPlayer({ speakingWatchdogMs: 1000, retryBrowserOnceOnStall: true })
    );
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    act(() => { vi.advanceTimersByTime(10); }); // onstart #1
    expect(result.current.speaking).toBe(true);
    act(() => { vi.advanceTimersByTime(1000); }); // watchdog #1 → cancel + 재시도
    expect(synth.cancel).toHaveBeenCalled();
    expect(Utterance).toHaveBeenCalledTimes(2); // 재시도는 새 utterance 정확히 1개
    act(() => { vi.advanceTimersByTime(10); }); // onstart #2
    expect(result.current.speaking).toBe(true);
  });

  it('TEST 5: 재시도 utterance도 stuck → 무한 재시도 없음, speaking/loading에서 복귀', () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    const { result } = renderHook(() =>
      useSpeechPlayer({ speakingWatchdogMs: 1000, retryBrowserOnceOnStall: true })
    );
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    act(() => { vi.advanceTimersByTime(1010); }); // onstart #1 + watchdog #1 → 1회 재시도
    act(() => { vi.advanceTimersByTime(10); }); // onstart #2
    act(() => { vi.advanceTimersByTime(1000); }); // watchdog #2 → 재시도 없이 종료
    expect(Utterance).toHaveBeenCalledTimes(2); // 3번째 utterance 없음 (무한 재시도 금지)
    expect(result.current.speaking).toBe(false);
    expect(result.current.loading).toBe(false);
    expect(['error', 'idle']).toContain(result.current.state);
  });

  it('TEST 6: 새 speak() 호출 시 이전 watchdog timer 정리 → 이전 음성 callback이 새 state 덮어쓰지 않음', () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    const { result } = renderHook(() =>
      useSpeechPlayer({ speakingWatchdogMs: 1000, retryBrowserOnceOnStall: true })
    );
    act(() => { result.current.speak('첫', 'ko-KR'); });
    act(() => { vi.advanceTimersByTime(10); }); // t=10: onstart #1 → watchdog #1 예약(t=1010)
    const first = synth.speak.mock.calls[0][0];
    act(() => { result.current.speak('둘', 'ko-KR'); }); // watchdog #1 정리
    act(() => { vi.advanceTimersByTime(10); }); // t=20: onstart #2
    expect(result.current.speaking).toBe(true);
    // 이전(첫) utterance의 늦은 onend → 새 재생 상태 덮어쓰지 않음
    act(() => { first.onend({}); });
    expect(result.current.speaking).toBe(true);
    // t=1010: 이전 watchdog이 살아 있었다면 재시도(3번째 utterance)가 발생했을 것
    act(() => { vi.advanceTimersByTime(990); });
    expect(Utterance).toHaveBeenCalledTimes(2);
    expect(result.current.speaking).toBe(true);
  });

  it('TEST 7: unmount → onstart timer / watchdog / speechSynthesis / Audio 모두 정리', () => {
    vi.useFakeTimers();
    const { synth, Utterance } = makeSynthMock({ withOnstart: true });
    installSynth(synth, Utterance);
    installAudioMock();
    const { result, unmount } = renderHook(() => useSpeechPlayer({ speakingWatchdogMs: 1000 }));
    act(() => { result.current.speak('안녕', 'ko-KR'); });
    act(() => { vi.advanceTimersByTime(10); }); // onstart → watchdog 예약
    unmount();
    expect(synth.cancel).toHaveBeenCalled();
    // 정리된 onstart/watchdog timer가 unmount 이후 추가 이벤트를 트리거하지 않는다
    act(() => { vi.advanceTimersByTime(3000); });
  });
});