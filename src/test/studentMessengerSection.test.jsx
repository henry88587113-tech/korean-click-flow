/**
 * 관리자 📨 학생 전달함 (StudentMessengerSection) — 컴포넌트 검증
 *   · 자연어 지시 → 확인 카드(미리보기) 전까지 자동 발송 0건 → [보내기] 클릭 시에만 전송
 *   · 템플릿 7종(📊 학습이력 보내기 포함) → 학생별 번역·리포트 미리보기
 *   · 보낸 메시지 통계 · [안 읽은 학생만 다시 알림] · [카톡·왓츠앱 복사] · 필터/검색 · 스레드(한국어 번역 + 빠른 답장)
 *   · 🎤 미지원 브라우저 → 1줄 안내
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

const svc = vi.hoisted(() => ({
  loadMessengerAdminBundle: vi.fn(),
  loadAdminFeed: vi.fn(),
  reportForStudent: vi.fn(),
  sendTeacherMessages: vi.fn(),
  sendTeacherReply: vi.fn(),
  setMessagePinned: vi.fn(async () => true),
  deleteManyMessagesAndReplies: vi.fn(async () => 2),
  newBatchId: vi.fn(() => 'batch_new'),
}));
vi.mock('@/lib/studentMessengerService', () => svc);
vi.mock('@/lib/AuthContext', () => ({ useAuth: () => ({ user: { id: 'admin1', email: 'admin@malmunclick.com', full_name: '선생님' } }) }));

import StudentMessengerSection from '@/components/admin/StudentMessengerSection';

const ROSTER = [
  { uid: 'u_am', name: 'Amina', email: 'amina@example.com', classId: 'beginner', classLabel: '초급반', language: 'en', active: true },
  { uid: 'u_ang', name: 'Anggi Saputri', email: 'anggi@example.com', classId: 'beginner', classLabel: '초급반', language: 'id', active: true },
  { uid: 'u_min', name: 'Minaah', email: 'minaah@example.com', classId: 'intermediate', classLabel: '중급반', language: 'en', active: true },
];

const REPORT = {
  sessions: 4, questions: 30, accuracy: 73, recent7: 3, studyDays: 3, streak: 2,
  stamps: 2, stampAccuracy: 90, speaking: 4, speakingTrend: { prevRate: 100, recentRate: 0, dir: 'better', detail: '' },
  listenRepeat: 1, topGame: 'typing', topGameCount: 3, lastActive: '2026-12-26',
  accuracyDelta: 35, hasAny: true,
};

const SENT_MESSAGES = [
  {
    id: 'm1', batch_id: 'b_old', kind: 'text', student_uid: 'u_am', student_name: 'Amina', student_class: '초급반', student_class_id: 'beginner',
    student_lang: 'en', text_ko: '어제 숙제 꼭 내세요', translated: { en: 'Please submit yesterday homework' }, pinned: false,
    due_label: '어제까지', created_at: '2026-12-26T01:00:00.000Z', created_ts: 1000, confirmed: true,
  },
  {
    id: 'm2', batch_id: 'b_old', kind: 'text', student_uid: 'u_min', student_name: 'Minaah', student_class: '중급반', student_class_id: 'intermediate',
    student_lang: 'en', text_ko: '어제 숙제 꼭 내세요', translated: { en: 'Please submit yesterday homework' }, pinned: false,
    due_label: '어제까지', created_at: '2026-12-26T01:00:00.000Z', created_ts: 1000, confirmed: false,
  },
];
const SENT_REPLIES = [
  {
    id: 'r1', message_id: 'm1', batch_id: 'b_old', student_uid: 'u_am', student_name: 'Amina', student_lang: 'en',
    from_role: 'student', text_original: 'Yes teacher, I will do it today!', original_lang: 'en',
    text_ko: '네 선생님, 오늘 꼭 할게요!', translated: { en: 'Yes teacher, I will do it today!' },
    translation_ok: true, created_at: '2026-12-26T02:00:00.000Z', created_ts: 2000,
  },
];

const origFetch = global.fetch;

describe('관리자 학생 전달함', () => {
  beforeEach(() => {
    localStorage.clear();
    Object.values(svc).forEach((f) => f.mockClear && f.mockClear());
    svc.newBatchId.mockReturnValue('batch_new');
    svc.setMessagePinned.mockResolvedValue(true);
    svc.deleteManyMessagesAndReplies.mockResolvedValue(2);
    svc.loadMessengerAdminBundle.mockResolvedValue({
      roster: ROSTER,
      sources: { learningSessions: [] },
      counts: { applications: 3 },
    });
    svc.loadAdminFeed.mockResolvedValue({ messages: SENT_MESSAGES, replies: SENT_REPLIES });
    svc.reportForStudent.mockReturnValue(REPORT);
    svc.sendTeacherMessages.mockImplementation(async ({ batchId, items }) => ({ batchId, created: items.map((it, i) => ({ id: `new${i}`, ...it })), failed: [] }));
    svc.sendTeacherReply.mockResolvedValue({ ok: true, reply: { id: 'tr1' } });
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ ok: true, reply: 'Translated preview text', provider: 'groq' }),
    }));
  });
  afterEach(() => {
    global.fetch = origFetch;
    cleanup();
  });

  it('자연어 지시 → 확인 카드(미리보기)만 열고 자동 발송은 없다 → [보내기]에만 전송', async () => {
    render(<StudentMessengerSection />);
    await waitFor(() => expect(screen.getByTestId('messenger-summary').textContent).toContain('학생 3명'));

    fireEvent.change(screen.getByTestId('messenger-instruction-input'), { target: { value: '초급반한테 내일까지 숙제 열심히 내라고 전해줘' } });
    fireEvent.click(screen.getByTestId('messenger-parse-btn'));
    expect(screen.getByTestId('messenger-draft-card')).toBeInTheDocument();
    expect(screen.getByTestId('draft-mode-badge').textContent).toContain('일반 메시지');
    expect(screen.getByTestId('draft-recipient-count').textContent).toBe('대상 2명');
    expect(screen.getByTestId('draft-text-ko').value).toBe('내일까지 숙제 열심히 내세요');
    expect(screen.getByTestId('draft-due-label').textContent).toContain('내일까지');
    expect(svc.sendTeacherMessages).not.toHaveBeenCalled(); // 자동 즉시 발송 금지

    await waitFor(() => expect(screen.getByTestId('draft-student-translation-u_am').value).toBe('Translated preview text'));
    expect(screen.getByTestId('draft-student-translation-u_ang').value).toBe('Translated preview text');
    // 영어(en) 1개 언어만 무료 번역 호출
    // 영어(en) + 인도네시아어(id) — 서로 다른 언어 2개만 무료 번역 호출(같은 언어는 공유)
    expect(global.fetch).toHaveBeenCalledTimes(2);
    global.fetch.mock.calls.forEach((c) => expect(JSON.parse(c[1].body).tier).toBe('free'));

    fireEvent.click(screen.getByTestId('draft-send-btn'));
    await waitFor(() => expect(svc.sendTeacherMessages).toHaveBeenCalledTimes(1));
    const arg = svc.sendTeacherMessages.mock.calls[0][0];
    expect(arg.batchId).toBe('batch_new');
    expect(arg.items.map((x) => x.student.uid)).toEqual(['u_am', 'u_ang']);
    expect(arg.items[0].textKo).toBe('내일까지 숙제 열심히 내세요');
    expect(arg.items[0].translated).toBe('Translated preview text');
    expect(arg.items[0].dueDate).toBe('2026-12-28');
  });

  it('템플릿 7종 · 📊 학습이력 보내기 → report 모드 + 학생별 실제 리포트 미리보기', async () => {
    render(<StudentMessengerSection />);
    await waitFor(() => expect(screen.getByTestId('template-report')).toBeInTheDocument());
    ['homework', 'timeChange', 'attendance', 'praise', 'certificate', 'speaking', 'report'].forEach((id) => {
      expect(screen.getByTestId(`template-${id}`)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId('template-report'));
    expect(screen.getByTestId('draft-mode-badge').textContent).toContain('학습이력 발송 모드');
    expect(screen.getByTestId('draft-recipient-count').textContent).toBe('대상 3명');
    expect(screen.getByTestId('draft-report-metrics-u_am').textContent).toContain('73%');
    expect(screen.getByTestId('draft-student-u_am').textContent).toContain('향상 +35%p');
    // 기본 리포트 코멘트는 템플릿 → 오프라인 정적 번역(무료 API 호출 0)
    await waitFor(() => expect(screen.getByTestId('draft-student-translation-u_am').value).toContain('study record'));
    expect(global.fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('draft-send-btn'));
    await waitFor(() => expect(svc.sendTeacherMessages).toHaveBeenCalledTimes(1));
    const items = svc.sendTeacherMessages.mock.calls[0][0].items;
    expect(items).toHaveLength(3);
    items.forEach((it) => {
      expect(it.kind).toBe('report');
      expect(it.report).toEqual(REPORT);
      expect(it.student.uid).toBe(it.report === REPORT ? it.student.uid : '');
    });
  });

  it('보낸 메시지 통계 · [안 읽은 학생만 다시 알림] · [카톡·왓츠앱 복사] · 필터/검색', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<StudentMessengerSection />);
    await waitFor(() => expect(screen.getByTestId('batch-card-b_old')).toBeInTheDocument());
    const stats = screen.getByTestId('batch-stats-b_old').textContent;
    expect(stats).toContain('대상 2명');
    expect(stats).toContain('확인 1명');
    expect(stats).toContain('미확인 1명');
    expect(stats).toContain('답장 1개');

    // 카톡·왓츠앱 복사 — 한국어 원문 + 학생 언어 번역
    fireEvent.click(screen.getByTestId('batch-copy-btn-b_old'));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0][0];
    expect(copied).toContain('어제 숙제 꼭 내세요');
    expect(copied).toContain('Please submit yesterday homework');

    // 안 읽은 학생만 다시 알림 → 미확인(Minaah) 1명만 대상
    fireEvent.click(screen.getByTestId('batch-remind-btn-b_old'));
    expect(screen.getByTestId('draft-recipient-count').textContent).toBe('대상 1명');
    expect(screen.getByTestId('draft-student-u_min')).toBeInTheDocument();
    expect(screen.queryByTestId('draft-student-u_am')).toBeNull();
    fireEvent.click(screen.getByTestId('draft-cancel-btn'));

    // 필터 — 답장 대기 1회차
    fireEvent.click(screen.getByTestId('filter-replies'));
    expect(screen.getByTestId('batch-card-b_old')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('filter-all'));

    // 검색 — 없는 이름은 0건
    fireEvent.change(screen.getByTestId('messenger-search'), { target: { value: '없는학생zzz' } });
    expect(screen.queryByTestId('batch-card-b_old')).toBeNull();
    fireEvent.change(screen.getByTestId('messenger-search'), { target: { value: 'Minaah' } });
    expect(screen.getByTestId('batch-card-b_old')).toBeInTheDocument();
  });

  it('답장 스레드 — 학생 외국어 답장을 한국어 자동 번역(크게) + 원문 보기 + 빠른 답장 칩 → sendTeacherReply', async () => {
    render(<StudentMessengerSection />);
    await waitFor(() => expect(screen.getByTestId('batch-card-b_old')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('batch-expand-btn-b_old'));
    fireEvent.click(screen.getByTestId('recipient-thread-b_old-u_am'));
    expect(screen.getByTestId('thread-panel')).toBeInTheDocument();
    expect(screen.getByTestId('thread-reply-ko-r1').textContent).toBe('네 선생님, 오늘 꼭 할게요!');
    expect(screen.getByTestId('thread-reply-orig-r1').textContent).toBe('Yes teacher, I will do it today!');

    fireEvent.click(screen.getByTestId('quick-reply-1'));
    expect(screen.getByTestId('thread-reply-input').value).toBe('고마워요!');
    fireEvent.change(screen.getByTestId('thread-reply-input'), { target: { value: '고마워요! 내일 확인할게요.' } });
    fireEvent.click(screen.getByTestId('thread-reply-send'));
    await waitFor(() => expect(svc.sendTeacherReply).toHaveBeenCalledTimes(1));
    const arg = svc.sendTeacherReply.mock.calls[0][0];
    expect(arg.textKo).toBe('고마워요! 내일 확인할게요.');
    expect(arg.message.id).toBe('m1');
  });

  it('🎤 미지원 브라우저 → 친절한 1줄 안내(자동 발송 없음)', async () => {
    const prev = window.SpeechRecognition;
    const prevWebkit = window.webkitSpeechRecognition;
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    render(<StudentMessengerSection />);
    await waitFor(() => expect(screen.getByTestId('messenger-mic')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('messenger-mic'));
    expect(screen.getByTestId('messenger-mic-hint').textContent).toContain('음성 입력을 지원하지 않아요');
    expect(svc.sendTeacherMessages).not.toHaveBeenCalled();
    window.SpeechRecognition = prev;
    window.webkitSpeechRecognition = prevWebkit;
  });

  it('🎤 지원 브라우저 → 지시 입력창에만 텍스트가 채워진다(전송·해석 자동 실행 없음)', async () => {
    class FakeRec {
      start() {
        setTimeout(() => {
          this.onresult?.({ resultIndex: 0, results: [[{ transcript: '전체한테 내일까지 숙제 내라고 전해줘' }]] });
          this.onend?.();
        }, 0);
      }
      stop() {}
      abort() {}
    }
    window.SpeechRecognition = FakeRec;
    render(<StudentMessengerSection />);
    await waitFor(() => expect(screen.getByTestId('messenger-mic')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('messenger-mic'));
    await waitFor(() => expect(screen.getByTestId('messenger-instruction-input').value).toBe('전체한테 내일까지 숙제 내라고 전해줘'));
    expect(screen.queryByTestId('messenger-draft-card')).toBeNull();
    expect(svc.sendTeacherMessages).not.toHaveBeenCalled();
    delete window.SpeechRecognition;
  });
});
