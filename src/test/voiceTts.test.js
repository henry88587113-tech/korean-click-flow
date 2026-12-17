import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  FIRST_CHUNK_CHARS, FIRST_TIMEOUT_MS, VOICE_API_BASE, VOICES, splitText, splitForSpeech, estimateVoiceMs, speakVoiceApi, stopVoiceAudio,
} from '@/lib/voiceTts';
import { speakTutor, TUTOR_VOICE_KO } from '@/lib/koreanSpeech';

/**
 * 성우 음성(younggo-voice-api) 모듈의 순수 로직 검증.
 * - 문장 분할(120자·문장 경계) → 첫소리가 빨리 나오는지의 근거
 * - 한국어/영어 성우 선택 규칙 (ko → SunHi, 남자 캐릭터 → InJoon, 영어 문장 → Jenny)
 * - 실패(타임아웃·HTTP 오류) 시 onError 로 알려 폴백이 걸리는지
 */

afterEach(() => {
  stopVoiceAudio();
  vi.restoreAllMocks();
});

describe('voiceTts 설정', () => {
  it('성우 API 주소와 말문클릭 성우가 매핑되어 있다', () => {
    expect(VOICE_API_BASE).toBe('https://younggo-voice-api.vercel.app/api/tts');
    expect(VOICES.ko).toBe('ko-KR-SunHiNeural');
    expect(VOICES.koMale).toBe('ko-KR-InJoonNeural');
    expect(VOICES.en).toBe('en-US-JennyNeural');
  });

  it('아바타 민준의 기본 목소리는 남자 성우(인준)다', () => {
    expect(TUTOR_VOICE_KO).toBe('ko-KR-InJoonNeural');
  });
});

describe('splitText', () => {
  it('짧은 문장은 그대로 한 덩어리', () => {
    expect(splitText('안녕하세요! 만나서 반가워요.')).toEqual(['안녕하세요! 만나서 반가워요.']);
  });

  it('빈 문자열은 빈 배열', () => {
    expect(splitText('   ')).toEqual([]);
    expect(splitText(null)).toEqual([]);
  });

  it('120자를 넘으면 문장 경계에서 나눈다', () => {
    const sentence = '오늘은 카페에서 커피를 주문하는 연습을 해 볼 거예요. ';
    const text = sentence.repeat(6).trim();
    const chunks = splitText(text);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(120));
    // 문장 중간에서 뚝 끊기지 않는다 (각 덩어리가 마침표로 끝난다)
    chunks.slice(0, -1).forEach((c) => expect(c.endsWith('.')).toBe(true));
  });

  it('문장부호가 없는 긴 문장도 120자 이하로 자른다', () => {
    const text = '한국어를 배우는 외국인 학습자를 위한 아주 긴 문장을 일부러 문장부호 없이 길게 이어서 작성해 보았습니다 그리고 계속 이어서 더 길게 작성해 봅니다 '.repeat(2).trim();
    expect(text.length).toBeGreaterThan(120);
    const chunks = splitText(text);
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(120));
    expect(chunks.join(' ').replace(/\s+/g, ' ')).toContain('한국어를 배우는');
  });
});

describe('splitForSpeech — 첫 덩어리를 짧게(첫소리 지연 단축)', () => {
  it('첫 덩어리는 56자 이하로 잘라 첫 MP3 응답을 빨리 받는다', () => {
    expect(FIRST_CHUNK_CHARS).toBeLessThanOrEqual(60);
    const text = '오늘은 카페에서 커피를 주문하는 연습을 해 볼 거예요. 무엇을 마시고 싶으세요? 달콤한 라테도 좋고 진한 아메리카노도 좋아요.';
    const chunks = splitForSpeech(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].length).toBeLessThanOrEqual(FIRST_CHUNK_CHARS);
    // 나머지는 120자 이하로 다시 합쳐 요청 횟수를 늘리지 않는다
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(120));
    // 말이 사라지지 않고 순서대로 이어진다
    const joined = chunks.join(' ').replace(/\s+/g, ' ').trim();
    expect(joined).toBe(text.replace(/\s+/g, ' ').trim());
  });

  it('짧은 문장은 나누지 않는다', () => {
    expect(splitForSpeech('안녕하세요! 만나서 반가워요.')).toEqual(['안녕하세요! 만나서 반가워요.']);
  });

  it('첫 성우 요청의 글자 수가 56자 이하다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock);
    speakVoiceApi({
      text: '네, 좋아요. 오늘 날씨가 정말 좋네요. 주말에 뭐 하셨어요? 저는 친구랑 영화를 봤어요.',
      lang: 'ko-KR',
      voice: VOICES.koMale,
    });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 3000 });
    const firstUrl = new URL(fetchMock.mock.calls[0][0]);
    expect([...(firstUrl.searchParams.get('text') || '')].length).toBeLessThanOrEqual(FIRST_CHUNK_CHARS);
  });

  it('첫 문장 타임아웃은 4.5초 — 느린 서버는 브라우저 음성으로 빨리 넘긴다', () => {
    expect(FIRST_TIMEOUT_MS).toBeLessThanOrEqual(4500);
  });
});

describe('estimateVoiceMs', () => {
  it('문장이 길수록 발화 시간이 길다', () => {
    const short = estimateVoiceMs('안녕하세요.');
    const long = estimateVoiceMs('안녕하세요. 오늘은 카페에서 커피를 주문하는 연습을 해 볼 거예요. 무엇을 드릴까요?');
    expect(short).toBeGreaterThan(0);
    expect(long).toBeGreaterThan(short);
  });
});

describe('speakVoiceApi — 실패 시 onError(폴백 신호)', () => {
  it('HTTP 오류면 onError 로 알리고, onEnd 는 부르지 않는다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const onError = vi.fn();
    const onEnd = vi.fn();
    speakVoiceApi({ text: '안녕하세요. 반갑습니다.', lang: 'ko-KR', onError, onEnd });
    await vi.waitFor(() => expect(onError).toHaveBeenCalled(), { timeout: 3000 });
    expect(onEnd).not.toHaveBeenCalled();
    const [err, info] = onError.mock.calls[0];
    expect(String(err.message)).toContain('tts_http_500');
    expect(info.remaining).toContain('안녕하세요');
  });

  it('요청 URL 에 성우·속도가 실린다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock);
    speakVoiceApi({ text: '안녕하세요', lang: 'ko-KR', rate: '-4%' });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 3000 });
    const url = fetchMock.mock.calls[0][0];
    expect(url).toContain('voice=ko-KR-SunHiNeural');
    expect(url).toContain('rate=-4%25');
    expect(decodeURIComponent(url)).toContain('text=안녕하세요');
  });

  it('영어뿐인 문장은 Jenny 성우로, 남자 캐릭터는 인준 성우로 요청한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock);
    // 한국어 설명 뒤에 영어 문장이 오면 문장 단위로 나뉘어 영어 문장만 Jenny 가 읽는다
    speakVoiceApi({ text: '좋아요. Nice to meet you.', lang: 'ko-KR' });
    await vi.waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(2), { timeout: 3000 });
    const urls = fetchMock.mock.calls.map((c) => decodeURIComponent(c[0]).replace(/\+/g, ' '));
    expect(urls.some((u) => u.includes('voice=ko-KR-SunHiNeural') && u.includes('좋아요'))).toBe(true);
    expect(urls.some((u) => u.includes('voice=en-US-JennyNeural') && u.includes('Nice to meet you'))).toBe(true);

    stopVoiceAudio();
    const male = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', male);
    speakVoiceApi({ text: '안녕하세요, 저는 인준입니다.', lang: 'ko-KR', voice: VOICES.koMale });
    await vi.waitFor(() => expect(male).toHaveBeenCalled(), { timeout: 3000 });
    expect(decodeURIComponent(male.mock.calls[0][0]).replace(/\+/g, ' ')).toContain('voice=ko-KR-InJoonNeural');
  });
});

describe('숫자 읽기 교정 (#37532) — 화면은 4,500원, 소리는 사천오백 원', () => {
  it('성우 요청 글자에는 아라비아 숫자 대신 한글 발음이 실린다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock);
    speakVoiceApi({ text: '불고기가 4,500원이에요. 맛있죠?', lang: 'ko-KR', voice: VOICES.koMale });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 3000 });
    const asked = decodeURIComponent(fetchMock.mock.calls[0][0]).replace(/\+/g, ' ');
    expect(asked).toContain('사천오백 원');
    expect(asked).not.toContain('4,500');
  });

  it('여러 문장이면 문장마다 숫자를 읽는 말로 바꿔 요청한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal('fetch', fetchMock);
    speakVoiceApi({
      text: '김밥은 1,500원이고 라떼는 3,000원이에요. 둘 다 주문하시겠어요?',
      lang: 'ko-KR',
      voice: VOICES.koMale,
    });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled(), { timeout: 3000 });
    const asked = fetchMock.mock.calls.map((c) => decodeURIComponent(c[0]).replace(/\+/g, ' ')).join(' ');
    expect(asked).toContain('천오백 원');
    if (asked.includes('3,000')) throw new Error('숫자가 그대로 성우에게 전달됐습니다');
  });
});

describe('speakTutor — 성우 실패 시 브라우저 음성으로 자동 폴백', () => {
  it('내장 음성 폴백이 rAF 정지(백그라운드)로 멈춰도 예상 시간 뒤 onEnd 로 풀린다', async () => {
    // 백그라운드 탭에서는 requestAnimationFrame 이 돌지 않아 가상 발화 타임라인이 멈춘다.
    // 그때 onEnd 가 영영 안 불리면 통화가 '말하는 중'에 갇혀 마이크가 켜지지 않는다.
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    vi.useFakeTimers();
    try {
      const onEnd = vi.fn();
      speakTutor({ text: '안녕하세요 반갑습니다', onEnd });
      // fetch 실패 → 폴백까지의 마이크로태스크를 풀어 준다
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
      expect(onEnd).not.toHaveBeenCalled();
      vi.advanceTimersByTime(20000);
      expect(onEnd).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('API 가 실패해도 onEnd 가 불려 아바타가 멈추지 않는다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    const onEngine = vi.fn();
    const onEnd = vi.fn();
    speakTutor({ text: '안녕하세요. 반갑습니다.', onEngine, onEnd });
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalled(), { timeout: 3000 });
    expect(onEngine).toHaveBeenCalledWith('api');
    expect(onEngine).toHaveBeenCalledWith('browser');
  });
});
