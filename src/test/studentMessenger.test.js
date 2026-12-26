/**
 * 📨 학생 전달함(양방향 자동 번역) 순수 로직 단위 검사 — vitest(node).
 *   · 자연어 지시 파싱(대상·모드·기한·고정·본문 다듬기)
 *   · 학생 명부 병합(모집 신청서 · 프로필 · 교실) · 언어 결정
 *   · 학습 리포트(실제 기록만 — 없는 항목은 지어내지 않음) · 향상 배지 · 수치 행
 *   · 무료 번역 폴백(템플릿 정적 번역 · /api/tutor mock · 실패 시 원문 유지)
 *   · [카톡·왓츠앱 복사] 문구
 */
import { describe, expect, it, vi } from 'vitest';
import {
  parseTeacherInstruction,
  normalizeMessageBody,
  detectDue,
  resolveStudentLang,
  buildRoster,
  buildLearningReport,
  getReportMetrics,
  reportImprovement,
  reportSummaryKo,
  translateFreeText,
  translateToKorean,
  buildPersonalCopyText,
  buildBatchCopyText,
  pickTranslation,
  TEMPLATES,
  DEFAULT_REPORT_COMMENT,
  lookupTemplateTranslation,
  speechLocaleForLang,
  todayKst,
  addDaysYmd,
} from '@/lib/studentMessenger';

const TODAY = '2026-12-27'; // 일요일

const ROSTER = [
  { uid: 'u_am', name: 'Amina', email: 'amina@example.com', classId: 'beginner', classLabel: '초급반', language: 'en', active: true },
  { uid: 'u_qa', name: 'QA1217', email: 'qa1217@example.com', classId: 'beginner', classLabel: '초급반', language: 'en', active: true },
  { uid: 'u_min', name: 'Minaah', email: 'minaah@example.com', classId: 'intermediate', classLabel: '중급반', language: 'en', active: true },
  { uid: 'u_ang', name: 'Anggi Saputri', email: 'anggi@example.com', classId: 'beginner', classLabel: '초급반', language: 'id', active: true },
];

describe('자연어 지시 파싱', () => {
  it('초급반 · 내일까지 · 숙제 내라고', () => {
    const p = parseTeacherInstruction('초급반한테 내일까지 숙제 내라고 전해줘', ROSTER, { today: TODAY });
    expect(p.ok).toBe(true);
    expect(p.mode).toBe('text');
    expect(p.targetType).toBe('class');
    expect(p.classId).toBe('beginner');
    expect(p.dueDate).toBe('2026-12-28');
    expect(p.dueLabel).toBe('내일까지');
    expect(p.message).toBe('내일까지 숙제 내세요');
    expect(p.pinned).toBe(false);
  });

  it('전체 · 내일 수업 10분 늦게 시작한다고', () => {
    const p = parseTeacherInstruction('전체한테 내일 수업 10분 늦게 시작한다고 전해줘', ROSTER, { today: TODAY });
    expect(p.mode).toBe('text');
    expect(p.targetType).toBe('all');
    expect(p.dueDate).toBe('2026-12-28');
    expect(p.dueLabel).toBe('내일');
    expect(p.message).toBe('내일 수업 10분 늦게 시작합니다');
  });

  it('특정 학생(Amina) · 오늘 잘했다고', () => {
    const p = parseTeacherInstruction('Amina한테 오늘 잘했다고 전해줘', ROSTER, { today: TODAY });
    expect(p.targetType).toBe('students');
    expect(p.studentUids).toEqual(['u_am']);
    expect(p.matchedStudents.map((s) => s.name)).toEqual(['Amina']);
    expect(p.message).toBe('오늘 잘했습니다');
  });

  it('학습이력 보내줘 → report 모드 + 기본 코멘트', () => {
    const p = parseTeacherInstruction('전체 학생들한테 학습이력 보내줘', ROSTER, { today: TODAY });
    expect(p.mode).toBe('report');
    expect(p.targetType).toBe('all');
    expect(p.message).toBe(DEFAULT_REPORT_COMMENT);
  });

  it('초급반한테 학습이력 보내줘 → report + class', () => {
    const p = parseTeacherInstruction('초급반한테 학습이력 보내줘', ROSTER, { today: TODAY });
    expect(p.mode).toBe('report');
    expect(p.targetType).toBe('class');
    expect(p.classId).toBe('beginner');
    expect(p.message).toBe(DEFAULT_REPORT_COMMENT);
  });

  it('QA1217한테 학습이력 보내줘 → 특정 학생 report', () => {
    const p = parseTeacherInstruction('QA1217한테 학습이력 보내줘', ROSTER, { today: TODAY });
    expect(p.mode).toBe('report');
    expect(p.targetType).toBe('students');
    expect(p.studentUids).toEqual(['u_qa']);
    expect(p.message).toBe(DEFAULT_REPORT_COMMENT);
  });

  it('안 읽은 학생 · 금요일까지 · 고정(중요)', () => {
    const p = parseTeacherInstruction('안 읽은 학생한테 중요: 금요일까지 출석 체크하라고 전해줘', ROSTER, { today: TODAY });
    expect(p.targetType).toBe('unread');
    expect(p.pinned).toBe(true);
    expect(p.dueLabel).toBe('금요일까지');
    expect(p.dueDate).toBe('2027-01-01');
    expect(p.message).toBe('중요: 금요일까지 출석 체크하세요');
  });

  it('대상 표현이 없으면 targetType none — 본문은 그대로', () => {
    const p = parseTeacherInstruction('내일까지 숙제 제출하세요!', ROSTER, { today: TODAY });
    expect(p.targetType).toBe('none');
    expect(p.message).toBe('내일까지 숙제 제출하세요!');
    expect(p.dueDate).toBe('2026-12-28');
  });

  it('빈 입력은 ok:false', () => {
    expect(parseTeacherInstruction('   ', ROSTER).ok).toBe(false);
  });

  it('전달체 → 공손한 문장 다듬기', () => {
    expect(normalizeMessageBody('숙제 내라고')).toBe('숙제 내세요');
    expect(normalizeMessageBody('공부하라고')).toBe('공부하세요');
    expect(normalizeMessageBody('읽으라고')).toBe('읽으세요');
    expect(normalizeMessageBody('수업 시작한다고')).toBe('수업 시작합니다');
    expect(normalizeMessageBody('오늘 잘했다고')).toBe('오늘 잘했습니다');
    expect(normalizeMessageBody('이미 완성된 문장이에요')).toBe('이미 완성된 문장이에요');
  });
});

describe('기한 감지', () => {
  it('내일/모레/오늘/날짜/요일', () => {
    expect(detectDue('내일까지 숙제', TODAY)).toEqual({ date: '2026-12-28', label: '내일까지' });
    expect(detectDue('모레까지 제출', TODAY)).toEqual({ date: '2026-12-29', label: '모레까지' });
    expect(detectDue('오늘까지 확인', TODAY)).toEqual({ date: TODAY, label: '오늘까지' });
    expect(detectDue('1월 2일까지 신청', TODAY)).toEqual({ date: '2027-01-02', label: '1월 2일까지' });
    expect(detectDue('12월 30일까지', TODAY)).toEqual({ date: '2026-12-30', label: '12월 30일까지' });
    expect(detectDue('수요일까지', TODAY)).toEqual({ date: '2026-12-30', label: '수요일까지' });
    expect(detectDue('기한 없음', TODAY)).toEqual({ date: '', label: '' });
  });
});

describe('학생 언어·명부', () => {
  it('언어 결정 — 신청서 언어 → 모국어 → 국적 → 기본 en', () => {
    expect(resolveStudentLang({ language: 'id', country_code: 'NG' })).toBe('id');
    expect(resolveStudentLang({ native_language: 'Indonesian', country_code: 'ID' })).toBe('id');
    expect(resolveStudentLang({ country_code: 'MM' })).toBe('my');
    expect(resolveStudentLang({ country: 'Vietnam' })).toBe('vi');
    expect(resolveStudentLang({ ui_language: 'ko' })).toBe('en');
    expect(resolveStudentLang({})).toBe('en');
  });

  it('명부 병합 — 반려보다 받음 우선 · 관리자 제외 · 프로필/교실 반영', () => {
    const roster = buildRoster({
      applications: [
        { owner_user_id: 'u1', name: 'Sulli_설리', email: 's@x.com', language: 'en', country: '나이지리아', class_id: 'intermediate', korean_level: 'intermediate', status: 'received', created_date: '2026-12-21T00:00:00Z' },
        { owner_user_id: 'u2', name: 'Boluwatife', email: 'b@x.com', language: 'en', status: 'rejected', created_date: '2026-12-21T00:00:00Z' },
        { owner_user_id: 'u2', name: 'Boluwatife', email: 'b@x.com', language: 'en', status: 'received', created_date: '2026-12-23T00:00:00Z' },
        { owner_user_id: 'u_admin', name: '관리자', email: 'admin@malmunclick.com', status: 'received' },
      ],
      profiles: [
        { user_id: 'u3', nickname: 'QA1217', country_code: 'KR', ui_language: 'ko' },
        { user_id: 'u1', nickname: '', native_language: 'English', country_code: 'NG' },
      ],
      classroom: [{ owner_user_id: 'u1', class_id: 'intermediate', last_active_at: '2026-12-26T00:00:00Z' }],
      learningSessions: [{ owner_user_id: 'u3' }],
      adminUids: ['u_admin'],
    });
    const byUid = Object.fromEntries(roster.map((s) => [s.uid, s]));
    expect(roster.length).toBe(3);
    expect(byUid.u_admin).toBeUndefined();
    expect(byUid.u1.classId).toBe('intermediate');
    expect(byUid.u1.classLabel).toBe('중급반');
    expect(byUid.u1.active).toBe(true);
    expect(byUid.u2.appStatus).toBe('received');
    expect(byUid.u2.active).toBe(true);
    expect(byUid.u3.name).toBe('QA1217');
    expect(byUid.u3.language).toBe('ko'); // 국적 KR → 한국어(번역 없음)
  });
});

describe('학습 리포트 — 실제 기록만', () => {
  const now = Date.parse('2026-12-27T03:00:00Z'); // 2026-12-27 12:00 KST

  const sources = {
    learningSessions: [
      // 최근 7일(12/21~12/27): 3세션 17/20
      { _id: 's1', owner_user_id: 'u1', completion_status: 'completed', total_questions: 10, correct_count: 8, ended_at: '2026-12-26T03:00:00Z', game_type: 'typing' },
      { _id: 's2', owner_user_id: 'u1', completion_status: 'completed', total_questions: 5, correct_count: 5, ended_at: '2026-12-25T03:00:00Z', game_type: 'typing' },
      { _id: 's3', owner_user_id: 'u1', completion_status: 'completed', total_questions: 5, correct_count: 4, ended_at: '2026-12-26T05:00:00Z', game_type: 'listening' },
      // 이전 7일(12/14~12/20): 1세션 5/10
      { _id: 's4', owner_user_id: 'u1', completion_status: 'completed', total_questions: 10, correct_count: 5, ended_at: '2026-12-18T03:00:00Z', game_type: 'typing' },
      // 다른 학생 기록 — 절대 섞이면 안 됨
      { _id: 's5', owner_user_id: 'u2', completion_status: 'completed', total_questions: 99, correct_count: 99, ended_at: '2026-12-26T03:00:00Z', game_type: 'typing' },
      // 중복 session_id 는 1회만
      { _id: 's6', session_id: 's1', owner_user_id: 'u1', completion_status: 'completed', total_questions: 10, correct_count: 8, ended_at: '2026-12-26T03:00:00Z' },
    ],
    studyStamps: [
      { owner_user_id: 'u1', correct: 8, total: 10, completed_at: '2026-12-25T03:00:00Z' },
      { owner_user_id: 'u1', correct: 10, total: 10, completed_at: '2026-12-26T03:00:00Z' },
    ],
    koenLogs: [
      { owner_user_id: 'u1', ts: 1000, hasError: true },
      { owner_user_id: 'u1', ts: 2000, hasError: true },
      { owner_user_id: 'u1', ts: 3000, hasError: false },
      { owner_user_id: 'u1', ts: 4000, hasError: false },
    ],
    classroom: [{ owner_user_id: 'u1', class_id: 'beginner', last_active_at: '2026-12-26T05:00:00Z' }],
    listenSessions: [{ owner_user_id: 'u1', completed_steps: 2 }, { owner_user_id: 'u1', completed_steps: 0 }],
  };

  it('내 기록만 집계 — 세션·정답률·최근7일·학습일·연속·스탬프·입트임 추이', () => {
    const r = buildLearningReport('u1', sources, { now });
    expect(r.hasAny).toBe(true);
    expect(r.sessions).toBe(4);
    expect(r.questions).toBe(30);
    expect(r.correct).toBe(22);
    expect(r.accuracy).toBe(73);
    expect(r.recent7).toBe(3);
    expect(r.recentAccuracy).toBe(85); // 17/20
    expect(r.prev7Accuracy).toBe(50); // 5/10
    expect(r.accuracyDelta).toBe(35);
    expect(r.studyDays).toBe(3); // 12/18, 12/25, 12/26
    expect(r.streak).toBe(2); // 12/26, 12/25
    expect(r.stamps).toBe(2);
    expect(r.stampAccuracy).toBe(90);
    expect(r.speaking).toBe(4);
    expect(r.speakingTrend.dir).toBe('better');
    expect(r.speakingTrend.prevRate).toBe(100);
    expect(r.speakingTrend.recentRate).toBe(0);
    expect(r.listenRepeat).toBe(1);
    expect(r.topGame).toBe('typing');
    expect(r.topGameCount).toBe(3);
    expect(r.lastActive).toBe('2026-12-26');
  });

  it('향상 배지·수치 행·요약 — 실제 값만', () => {
    const r = buildLearningReport('u1', sources, { now });
    expect(reportImprovement(r)).toMatchObject({ dir: 'up', delta: 35, kind: 'accuracy' });
    const rows = getReportMetrics(r);
    expect(rows.find((x) => x.key === 'sessions').value).toBe('4');
    expect(rows.find((x) => x.key === 'accuracy').value).toBe('73%');
    expect(rows.find((x) => x.key === 'recent7').value).toBe('3');
    expect(rows.find((x) => x.key === 'stamps').value).toBe('2 · 90%');
    expect(rows.find((x) => x.key === 'topGame').value).toBe('타이핑 게임');
    expect(rows.find((x) => x.key === 'speakingTrend').value).toBe('100% → 0%');
    const summary = reportSummaryKo(r);
    expect(summary).toContain('학습 세션 4회');
    expect(summary).toContain('정답률 73%');
    expect(summary).not.toContain('99');
  });

  it('기록이 없는 학생은 hasAny:false · 빈 행 · "기록 없음" (지어내지 않음)', () => {
    const r = buildLearningReport('u_none', {}, { now });
    expect(r.hasAny).toBe(false);
    expect(r.sessions).toBe(0);
    expect(r.accuracy).toBeNull();
    expect(r.speakingTrend).toBeNull();
    expect(getReportMetrics(r)).toEqual([]);
    expect(reportSummaryKo(r)).toBe('기록 없음');
    expect(reportImprovement(r).dir).toBe('none');
  });

  it('단어 매칭처럼 answered_count·correct_count 가 total_questions 보다 커도 정답률 ≤ 100%', () => {
    const r = buildLearningReport('u_w', {
      learningSessions: [
        { _id: 'w1', owner_user_id: 'u_w', completion_status: 'completed', total_questions: 10, answered_count: 50, correct_count: 50, ended_at: '2026-12-26T03:00:00Z', game_type: 'word_match' },
        { _id: 'w2', owner_user_id: 'u_w', completion_status: 'completed', total_questions: 10, answered_count: 10, correct_count: 2, ended_at: '2026-12-20T03:00:00Z', game_type: 'wrong_sentence' },
      ],
    }, { now });
    expect(r.questions).toBe(60);
    expect(r.correct).toBe(52);
    expect(r.accuracy).toBe(87);
    expect(r.accuracy).toBeLessThanOrEqual(100);
    expect(r.recentAccuracy).toBe(100);
    expect(r.prev7Accuracy).toBe(20);
    expect(r.accuracyDelta).toBe(80);
  });

  it('다른 학생(uid) 기록은 섞이지 않는다', () => {
    const r2 = buildLearningReport('u2', sources, { now });
    expect(r2.sessions).toBe(1);
    expect(r2.questions).toBe(99);
    expect(r2.speaking).toBe(0);
    expect(r2.stamps).toBe(0);
  });
});

describe('무료 번역(₩0) — 템플릿 정적 번역 · /api/tutor tier:free · 실패 시 원문 유지', () => {
  it('템플릿 본문은 정적 번역(오프라인)으로 즉시', async () => {
    const body = TEMPLATES.find((t) => t.id === 'homework').body;
    const preset = lookupTemplateTranslation(body, 'en');
    expect(preset.length).toBeGreaterThan(20);
    const fetchImpl = vi.fn();
    const res = await translateFreeText(body, 'en', { fetchImpl });
    expect(res).toEqual({ ok: true, text: preset, provider: 'preset' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('/api/tutor 를 tier:free · outputMode:raw 로 호출하고 번역문만 돌려준다', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, reply: '"Please submit your homework by tomorrow! 💪"', provider: 'groq' }),
    }));
    const res = await translateFreeText('내일까지 숙제 내세요! 특별히 길게 쓴 임의 문장입니다.', 'en', { fetchImpl });
    expect(res.ok).toBe(true);
    expect(res.text).toBe('Please submit your homework by tomorrow! 💪');
    expect(res.provider).toBe('groq');
    const sent = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(sent.tier).toBe('free');
    expect(sent.outputMode).toBe('raw');
    expect(sent.site).toBe('malmun');
  });

  it('번역 실패(네트워크/HTTP) → 원문 그대로 + ok:false (지어내지 않음)', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) }));
    const res = await translateFreeText('완전히 새로운 문장 abc123', 'vi', { fetchImpl, noCache: true });
    expect(res.ok).toBe(false);
    expect(res.text).toBe('완전히 새로운 문장 abc123');
    expect(res.fallback).toBe(true);
  });

  it('학생 답장 → 한국어 번역', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, reply: '선생님 감사합니다! 열심히 공부할게요.', provider: 'groq' }),
    }));
    const res = await translateToKorean('Thank you teacher! I will study hard.', 'en', { fetchImpl });
    expect(res.ok).toBe(true);
    expect(res.text).toBe('선생님 감사합니다! 열심히 공부할게요.');
    const sent = JSON.parse(fetchImpl.mock.calls[0][1].body);
    expect(sent.tier).toBe('free');
  });
});

describe('복사 문구 · 번역 꺼내기 · 음성 locale', () => {
  it('개인 문구 — 한국어 원문 + 학생 언어 번역 + 리포트 수치', () => {
    const text = buildPersonalCopyText({
      textKo: '오늘 잘했어요!',
      translated: 'Great job today!',
      lang: 'en',
      dueLabel: '내일까지',
      report: { sessions: 4, questions: 30, accuracy: 73 },
      commentKo: '오늘 잘했어요!',
      commentTranslated: 'Great job today!',
      studentName: 'Amina',
    });
    expect(text).toContain('한국어 원문');
    expect(text).toContain('오늘 잘했어요!');
    expect(text).toContain('English');
    expect(text).toContain('Great job today!');
    expect(text).toContain('학습 세션 4회');
  });

  it('회차 문구 — 언어별 번역을 한 번에', () => {
    const msg = (uid, name, lang, tr) => ({
      id: uid, student_uid: uid, student_name: name, student_lang: lang, kind: 'text',
      text_ko: '내일까지 숙제 내세요', translated: { [lang]: tr }, student_class: '초급반', pinned: true, due_label: '내일까지',
    });
    const text = buildBatchCopyText({ messages: [msg('a', 'Amina', 'en', 'Do your homework by tomorrow'), msg('b', 'Anggi', 'id', 'Kerjakan PR sampai besok')] });
    expect(text).toContain('한국어');
    expect(text).toContain('내일까지 숙제 내세요');
    expect(text).toContain('🌍 English (1명)');
    expect(text).toContain('Do your homework by tomorrow');
    expect(text).toContain('🌍 Indonesian (1명)');
    expect(text).toContain('Kerjakan PR sampai besok');
  });

  it('pickTranslation — 저장된 학생 언어 번역만', () => {
    expect(pickTranslation({ student_lang: 'id', translated: { id: 'Halo', en: 'Hello' } })).toBe('Halo');
    expect(pickTranslation({ student_lang: 'fr', translated: { en: 'Hello' } })).toBe('Hello');
    expect(pickTranslation({ student_lang: 'en', translated: 'plain' })).toBe('plain');
  });

  it('음성 입력 locale 매핑', () => {
    expect(speechLocaleForLang('en')).toBe('en-US');
    expect(speechLocaleForLang('vi')).toBe('vi-VN');
    expect(speechLocaleForLang('id')).toBe('id-ID');
    expect(speechLocaleForLang('hi')).toBe('hi-IN');
    expect(speechLocaleForLang('my')).toBe('my-MM');
    expect(speechLocaleForLang('ja')).toBe('ja-JP');
    expect(speechLocaleForLang('zh')).toBe('zh-CN');
    expect(speechLocaleForLang('es')).toBe('es-ES');
    expect(speechLocaleForLang('ko')).toBe('ko-KR');
  });

  it('날짜 유틸', () => {
    expect(todayKst(Date.parse('2026-12-26T20:00:00Z'))).toBe('2026-12-27');
    expect(addDaysYmd('2026-12-30', 3)).toBe('2027-01-02');
  });
});
