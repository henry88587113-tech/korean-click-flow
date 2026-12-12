import { describe, it, expect, vi, beforeEach } from 'vitest';
import { judgeWithCsv, CSV_JUDGE_VERSION } from '../../base44/shared/initialConsonantAI/csvDictionary';

// STDICT(표준국어대사전) mock — 테스트에서 사전 존재 여부를 결정적으로 제어.
// 실제 STDICT API 호출을 하지 않는다(네트워크/키 의존 제거).
const lookupExactWordMock = vi.fn();
vi.mock('../../base44/shared/stdDictionaryClient', () => ({
  lookupExactWord: (...args: unknown[]) => lookupExactWordMock(...args),
}));

// mock CSV 사전(초성 게임 큐레이션 풀). 나팔/무무/도용은 CSV에 없어 STDICT fallback 경로를 탄다.
const MOCK_WORDS = [
  { question_code: 'T_OO_AI', level: 'BEGINNER', word: '아이', normalized_word: '아이', initials: 'ㅇㅇ', is_active: true },
  { question_code: 'T_OO_OI', level: 'BEGINNER', word: '오이', normalized_word: '오이', initials: 'ㅇㅇ', is_active: true },
  { question_code: 'T_GR', level: 'BEGINNER', word: '기름', normalized_word: '기름', initials: 'ㄱㄹ', is_active: true },
  { question_code: 'T_SG', level: 'BEGINNER', word: '사과', normalized_word: '사과', initials: 'ㅅㄱ', is_active: true },
  { question_code: 'T_NP', level: 'BEGINNER', word: '나평', normalized_word: '나평', initials: 'ㄴㅍ', is_active: true },
  { question_code: 'T_DY', level: 'ADVANCED_COMBINED', word: '도움', normalized_word: '도움', initials: 'ㄷㅇ', is_active: true },
  { question_code: 'T_MM', level: 'ADVANCED_COMBINED', word: '무면', normalized_word: '무면', initials: 'ㅁㅁ', is_active: true },
  { question_code: 'T_SGG', level: 'ADVANCED_COMBINED', word: '사괵', normalized_word: '사괵', initials: 'ㅅㄱㄱ', is_active: true },
  { question_code: 'T_OO_ADV', level: 'ADVANCED_COMBINED', word: '우웅', normalized_word: '우웅', initials: 'ㅇㅇ', is_active: true },
];

function makeSvc(words = MOCK_WORDS) {
  return {
    entities: {
      InitialConsonantWord: {
        filter: async (query: Record<string, unknown>) =>
          words.filter((r) =>
            Object.entries(query).every(([k, v]) => (r as Record<string, unknown>)[k] === v)
          ),
      },
    },
  };
}

// STDICT가 "found"로 응답할 단어 목록 (실제 한국어 단어). not_found는 그 외.
const STDICT_FOUND = new Set(['나팔', '무무', '도용', '아이', '오이', '사과', '기름']);

beforeEach(() => {
  lookupExactWordMock.mockReset();
  lookupExactWordMock.mockImplementation(async (q: unknown) => {
    const w = String(q ?? '').trim();
    if (STDICT_FOUND.has(w)) return { status: 'found', exact_match_count: 1, sense_count: 1, ambiguous: false, matches: [{ normalized_word: w }] };
    return { status: 'not_found', exact_match_count: 0, sense_count: 0, ambiguous: false, matches: [] };
  });
});

describe('초성 AI 정답 판정 — 엄격 3단계 (judgeWithCsv)', () => {
  it('버전이 strict-validation 으로 갱신됨', () => {
    expect(CSV_JUDGE_VERSION).toContain('strict-validation');
  });

  // ---- 정상 단어 ----
  it('ㅇㅇ + 아이 → CORRECT (CSV 사전 존재)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_OO_AI', '아이');
    expect(r).toEqual({ ok: true, is_correct: true, reason: 'correct' });
    expect(lookupExactWordMock).not.toHaveBeenCalled(); // CSV fast-path
  });

  it('ㅇㅇ + 오이 → CORRECT (CSV 사전 존재)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_OO_AI', '오이');
    expect(r).toEqual({ ok: true, is_correct: true, reason: 'correct' });
    expect(lookupExactWordMock).not.toHaveBeenCalled();
  });

  it('ㄴㅍ + 나팔 → CORRECT (CSV 없음 → STDICT found)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '나팔');
    expect(r).toEqual({ ok: true, is_correct: true, reason: 'correct' });
    expect(lookupExactWordMock).toHaveBeenCalledWith('나팔');
  });

  it('ㄷㅇ + 도용 → CORRECT (STDICT found)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_DY', '도용');
    expect(r).toEqual({ ok: true, is_correct: true, reason: 'correct' });
  });

  it('ㅁㅁ + 무무 → CORRECT (STDICT found — 무무는 실제 한국어 단어)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_MM', '무무');
    expect(r).toEqual({ ok: true, is_correct: true, reason: 'correct' });
  });

  // ---- 비정상 문자열 (STEP 4: invalid_chars) ----
  it('ㄴㅍ + 나팔4 → WRONG (invalid_chars)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '나팔4');
    expect(r).toEqual({ ok: true, is_correct: false, reason: 'invalid_chars' });
    expect(lookupExactWordMock).not.toHaveBeenCalled();
  });
  it('ㄴㅍ + 4나팔 → WRONG (invalid_chars)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '4나팔');
    expect(r).toEqual({ ok: true, is_correct: false, reason: 'invalid_chars' });
  });
  it('ㄴㅍ + 나팔! → WRONG (invalid_chars)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '나팔!');
    expect(r).toEqual({ ok: true, is_correct: false, reason: 'invalid_chars' });
  });
  it('ㄴㅍ + 나 팔 → WRONG (invalid_chars — 내부 공백)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '나 팔');
    expect(r).toEqual({ ok: true, is_correct: false, reason: 'invalid_chars' });
  });
  it('ㄴㅍ + 나팔ABC → WRONG (invalid_chars)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '나팔ABC');
    expect(r).toEqual({ ok: true, is_correct: false, reason: 'invalid_chars' });
  });
  it('ㄴㅍ + ㄴㅍ → WRONG (invalid_chars — 자모는 완성형 음절 아님)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', 'ㄴㅍ');
    expect(r).toEqual({ ok: true, is_correct: false, reason: 'invalid_chars' });
  });
  it('빈 답 / 공백만 → WRONG (empty)', async () => {
    expect((await judgeWithCsv(makeSvc(), 'T_NP', '')).reason).toBe('empty');
    expect((await judgeWithCsv(makeSvc(), 'T_NP', '   ')).reason).toBe('empty');
  });

  // ---- 사전에 없는 조어 (STEP 5: not_in_dictionary) ----
  it('ㅅㄱㄱ + 사고구 → WRONG (not_in_dictionary, 초성이 맞아도 사전 없음)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_SGG', '사고구');
    expect(r).toEqual({ ok: true, is_correct: false, reason: 'not_in_dictionary' });
    expect(lookupExactWordMock).toHaveBeenCalledWith('사고구');
  });

  // ---- 초성 불일치 (STEP 7: initial_mismatch) ----
  it('ㄱㄹ + 사과 → WRONG (initial_mismatch, 사과는 사전에 있어도 초성 ㅅㄱ≠ㄱㄹ)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_GR', '사과');
    expect(r).toEqual({ ok: true, is_correct: false, reason: 'initial_mismatch' });
  });

  // ---- STDICT 오류 → JUDGE_ERROR (오답으로 처리하지 않음) ----
  it('STDICT error → judge_error (오답 아님, 서버 오류 분리)', async () => {
    lookupExactWordMock.mockResolvedValueOnce({ status: 'error', error: 'stdict_timeout' });
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '나팔');
    expect(r).toEqual({ ok: false, error: 'judge_error' });
  });

  // ---- difficulty 무관 ----
  it('ADVANCED ㅇㅇ 문제 + BEGINNER CSV 단어 아이 → CORRECT (level 무관)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_OO_ADV', '아이');
    expect(r).toEqual({ ok: true, is_correct: true, reason: 'correct' });
  });
  it('BEGINNER ㄴㅍ 문제 + STDICT 단어 나팔 → CORRECT (난이도 공통 경로)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '나팔');
    expect(r.ok && r.is_correct).toBe(true);
  });
  it('ADVANCED ㄷㅇ 문제 + STDICT 단어 도용 → CORRECT (난이도 공통 경로)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_DY', '도용');
    expect(r.ok && r.is_correct).toBe(true);
  });

  // ---- 대표 정답 단어 비노출 ----
  it('판정 응답에 정답 단어 미포함 (정답 미노출 정책)', async () => {
    const r = await judgeWithCsv(makeSvc(), 'T_NP', '나팔');
    expect(JSON.stringify(r)).not.toContain('나평'); // rep word
    expect(JSON.stringify(r)).not.toContain('나팔'); // student answer 노출 금지
  });
});