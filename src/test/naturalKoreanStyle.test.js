import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildTutorTurn, TUTOR_SCENARIOS, objectParticle, praiseFor } from '@/lib/koreanTutorEngine';
import { guardTutorReply, softenStiffKorean, isPoliteKo } from '@/lib/tutorReplyGuard';
import { askFastTutor } from '@/lib/fastTutor';

/**
 * 2026-12-25 자연스러운 한국인 대화법 회귀 테스트 (말문클릭)
 *  · 금지 번역투(“그렇군요”, “좋아요!”, “어떻게 도와드릴까요”…)가 내장 엔진·후처리 가드에 남지 않는다.
 *  · 모든 시나리오(자기소개·카페·길 묻기·TOPIK·일상·자유)의 내장 폴백이 존댓말이고 사람 말투다.
 *  · 메아리 교정(recast)이 어색한 문장을 살짝 되받아 준다.
 */

const BANNED = ['그렇군요', '어떻게 도와드릴까요', '무엇이 필요하십니까', '좋은 질문입니다', '을(를)', '/ Tell me more'];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('내장 엔진 폴백 — 전 시나리오 자연스러운 한국인 말투', () => {
  const inputs = [
    '제 이름은 마리예요', '저는 프랑스에서 왔어요', '축구를 좋아해요', '학생이에요',
    '아이스 아메리카노 주세요', '보통 사이즈로 주세요', '포장해 주세요', '카드로 할게요', '얼마예요?',
    '지하철역이 어디에 있어요?', '걸어서 얼마나 걸려요?', '다시 말해 주세요',
    '저는 어제 친구랑 불고기를 먹었어요', '오늘 날씨가 좋아요', '너무 피곤해요', '주말에 친구를 만나요',
    '요즘 드라마를 보고 있어요', '운동을 시작했어요', '요즘 한국어 공부가 재미있어요',
    '안녕하세요. 저는 마리입니다. 프랑스에서 왔고 한국어를 공부하고 있습니다.',
  ];

  it('어떤 시나리오·턴에서도 금지 번역투가 없고 존댓말이다', () => {
    for (const scenario of TUTOR_SCENARIOS) {
      for (let turn = 1; turn <= 4; turn += 1) {
        for (const text of inputs) {
          const out = buildTutorTurn({ scenarioId: scenario.id, turnIndex: turn, userText: text, analysis: null });
          for (const bad of BANNED) expect(out.ko, `${scenario.id}/${turn}: ${out.ko}`).not.toContain(bad);
          expect(isPoliteKo(out.ko), `${scenario.id}/${turn}: ${out.ko}`).toBe(true);
          expect(out.en.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('목적격 조사가 받침에 맞게 붙는다 (축구를 / 음악을)', () => {
    expect(objectParticle('축구')).toBe('를');
    expect(objectParticle('음악')).toBe('을');
    const intro = buildTutorTurn({ scenarioId: 'intro', turnIndex: 2, userText: '축구를 좋아해요', analysis: null });
    expect(intro.ko).toContain('축구를 좋아하시는군요');
    expect(intro.ko).not.toContain('(를)');
  });

  it('칭찬도 사람 말투다', () => {
    expect(praiseFor([])).toMatch(/자연스러웠어요/);
    expect(praiseFor([])).not.toMatch(/완벽해요/);
  });

  it('메아리 교정 — 어색한 문장을 살짝 되받아 준다', () => {
    const analysis = {
      original: '저는 어제 학교를 가요',
      corrected: '저는 어제 학교에 갔어요.',
      issues: [{ kind: 'tense', from: '가요', to: '갔어요', why: '지난 일은 과거형' }],
      tips: [],
      hasIssues: true,
      isEnglish: false,
      wordCount: 5,
    };
    const out = buildTutorTurn({ scenarioId: 'daily', turnIndex: 2, userText: analysis.original, analysis });
    expect(out.ko).toContain("'저는 어제 학교에 갔어요'");
    expect(out.ko).toContain('이렇게 말하시는 거죠?');
    expect(isPoliteKo(out.ko)).toBe(true);
  });
});

describe('후처리 가드 — 번역투를 사람 말로', () => {
  it('딱딱한 상투어를 바꾼다', () => {
    expect(softenStiffKorean('좋은 질문입니다! 어떻게 도와드릴까요?')).toBe('오, 좋은 질문이에요! 뭐 도와드릴까요?');
    expect(softenStiffKorean('당신은 뭘 좋아해요?')).toBe('뭘 좋아해요?');
  });

  it('guardTutorReply 가 번역투를 고쳐서 통과시킨다', () => {
    const res = guardTutorReply({ ko: '그렇군요! 좋은 질문입니다. 저는 커피를 좋아해요.', fallbackKo: '대체 답', learnerText: '뭐 좋아해요?' });
    expect(res.replaced).toBe(false);
    expect(res.ko).not.toContain('그렇군요');
    expect(res.ko).not.toContain('좋은 질문입니다');
    expect(res.ko).toContain('아, 그렇네요');
  });
});

describe('실시간 엔진 지시문에 자연스러운 한국인 대화법이 들어 있다', () => {
  it('geminiTutor 지시문', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/lib/geminiTutor.js'), 'utf8');
    expect(src).toContain('진짜 한국인 구어 대화법');
    expect(src).toContain('메아리 교정');
    expect(src).toContain('역할극이면 그곳의 진짜 한국 직원처럼');
    for (const r of ['아, 진짜요?', '오~ 좋네요', '에이, 아쉽네요']) expect(src).toContain(r);
  });

  it('fastTutor 가 보내는 systemPrompt', async () => {
    const spy = vi.fn(async () => ({ ok: true, json: async () => ({ ok: true, data: { ko: '좋은 질문입니다! 뭐 먹고 싶어요?', en: 'x', fixed: '', issues: [], tip: '', chips: [] } }) }));
    global.fetch = spy;
    const res = await askFastTutor({ scenarioTitle: '카페 주문', level: '초급', history: [], userText: '아메리카노 주세요' });
    const body = JSON.parse(spy.mock.calls[0][1].body);
    expect(body.systemPrompt).toContain('진짜 한국 직원처럼');
    expect(body.systemPrompt).toContain('추임새');
    expect(res.ko).not.toContain('좋은 질문입니다');
    expect(res.ko).toContain('오, 좋은 질문이에요');
  });
});
