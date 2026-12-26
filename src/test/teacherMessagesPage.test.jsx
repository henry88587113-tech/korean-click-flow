/**
 * 📬 학생용 「선생님 메시지」 페이지 (TeacherMessagesPage) — 컴포넌트 검증
 *   · 첫 진입 3단계 안내 카드 + 건너뛰기(tutorial-skip)
 *   · 내 언어 번역 메시지 + 한국어 원문 토글(접힌 상태에선 원문 미노출)
 *   · 📊 내 학습 리포트 카드(실제 수치) + [✅ 확인했어요] → markMessageConfirmed
 *   · 내 언어로 답장 → sendStudentReply(원문 그대로 — 한국어 번역은 서비스가 저장)
 *   · 🎤 미지원 브라우저 → 1줄 안내(에러 없음) / 지원 브라우저 → 입력창에 텍스트만 채움(자동 발송 없음)
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const markMessageConfirmed = vi.fn(async () => true);
const sendStudentReply = vi.fn(async () => ({ ok: true, reply: { id: 'r1' } }));

vi.mock('@/lib/studentMessengerService', () => ({
  markMessageConfirmed: (...a) => markMessageConfirmed(...a),
  sendStudentReply: (...a) => sendStudentReply(...a),
  loadMyMessenger: vi.fn(async () => ({ messages: [], replies: [] })),
}));
vi.mock('@/components/SiteHeader', () => ({ default: () => <div data-testid="site-header" /> }));
vi.mock('@/hooks/useMyTeacherMessages', () => ({
  useMyTeacherMessages: () => mockHookValue,
  broadcastTeacherMessagesChanged: () => {},
}));

let mockHookValue = { messages: [], replies: [], loading: false, error: '', unreadCount: 0, refetch: vi.fn() };

import TeacherMessagesPage from '@/pages/TeacherMessagesPage';

const MSG = {
  id: 'm1',
  kind: 'text',
  student_uid: 'u1',
  student_lang: 'en',
  text_ko: '내일까지 숙제 내세요',
  translated: { en: 'Please submit your homework by tomorrow.' },
  pinned: true,
  due_date: '2026-12-28',
  due_label: '내일까지',
  created_at: '2026-12-27T00:00:00.000Z',
  confirmed: false,
};

const REPORT = {
  id: 'm2',
  kind: 'report',
  student_uid: 'u1',
  student_lang: 'en',
  text_ko: '이번 주 학습 기록을 보내 드려요!',
  translated: { en: 'Here is your study record for this week!' },
  report: {
    sessions: 4, questions: 30, accuracy: 73, recent7: 3, studyDays: 3, streak: 2,
    stamps: 2, stampAccuracy: 90, speaking: 4, speakingTrend: { prevRate: 100, recentRate: 0, dir: 'better', delta: -100, detail: '' },
    listenRepeat: 1, topGame: 'typing', topGameCount: 3, lastActive: '2026-12-26',
    accuracyDelta: 35, hasAny: true,
  },
  pinned: false,
  created_at: '2026-12-27T01:00:00.000Z',
  confirmed: true,
};

function renderPage() {
  return render(
    <MemoryRouter>
      <TeacherMessagesPage />
    </MemoryRouter>
  );
}

describe('학생용 선생님 메시지 페이지', () => {
  beforeEach(() => {
    localStorage.clear();
    markMessageConfirmed.mockClear();
    sendStudentReply.mockClear();
    mockHookValue = { messages: [REPORT, MSG], replies: [], loading: false, error: '', unreadCount: 1, refetch: vi.fn() };
  });
  afterEach(() => { cleanup(); });

  it('첫 진입 3단계 안내 카드 — 건너뛰기(tutorial-skip)로 닫고 다시 열기', () => {
    renderPage();
    expect(screen.getByTestId('tutorial-card')).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-step-1')).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-step-2')).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-step-3')).toBeInTheDocument();
    expect(screen.getByTestId('tutorial-skip').textContent).toContain('건너뛰기');
    fireEvent.click(screen.getByTestId('tutorial-skip'));
    expect(screen.queryByTestId('tutorial-card')).toBeNull();
    expect(localStorage.getItem('kcf.teacherMsg.tutorial.v1')).toBe('1');
    fireEvent.click(screen.getByTestId('tutorial-reopen'));
    expect(screen.getByTestId('tutorial-card')).toBeInTheDocument();
  });

  it('번역문 크게 + 한국어 원문 토글(접힌 상태에선 원문 미노출)', () => {
    localStorage.setItem('kcf.teacherMsg.tutorial.v1', '1');
    renderPage();
    expect(screen.getByTestId('msg-text-m1').textContent).toBe('Please submit your homework by tomorrow.');
    expect(screen.queryByTestId('msg-original-m1')).toBeNull();
    fireEvent.click(screen.getByTestId('msg-original-toggle-m1'));
    expect(screen.getByTestId('msg-original-m1').textContent).toBe('내일까지 숙제 내세요');
    expect(screen.getByTestId('msg-due-m1').textContent).toContain('내일까지');
    expect(screen.getByTestId('msg-pinned-m1')).toBeInTheDocument();
  });

  it('📊 내 학습 리포트 카드 — 실제 수치 표 + 향상 배지', () => {
    localStorage.setItem('kcf.teacherMsg.tutorial.v1', '1');
    renderPage();
    const card = screen.getByTestId('report-card-m2');
    expect(card.textContent).toContain('📊');
    expect(screen.getByTestId('report-metrics-m2').textContent).toContain('4');
    expect(screen.getByTestId('report-metrics-m2').textContent).toContain('73%');
    expect(screen.getByTestId('report-metrics-m2').textContent).toContain('100% → 0%');
    expect(screen.getByTestId('report-trend-m2').textContent).toContain('+35');
    // 이미 확인된 카드는 [✅ 확인했어요] 대신 완료 표시
    expect(screen.getByTestId('confirm-done-m2')).toBeInTheDocument();
    expect(screen.queryByTestId('confirm-btn-m2')).toBeNull();
  });

  it('[✅ 확인했어요] → markMessageConfirmed 호출', async () => {
    localStorage.setItem('kcf.teacherMsg.tutorial.v1', '1');
    renderPage();
    fireEvent.click(screen.getByTestId('confirm-btn-m1'));
    await waitFor(() => expect(markMessageConfirmed).toHaveBeenCalledWith('m1'));
    await waitFor(() => expect(screen.getByTestId('confirm-done-m1')).toBeInTheDocument());
  });

  it('외국어 자유 답장 → sendStudentReply(원문·학생 언어)', async () => {
    localStorage.setItem('kcf.teacherMsg.tutorial.v1', '1');
    renderPage();
    fireEvent.change(screen.getByTestId('reply-input-m1'), { target: { value: 'Thank you teacher! I will do it.' } });
    fireEvent.click(screen.getByTestId('reply-send-m1'));
    await waitFor(() => expect(sendStudentReply).toHaveBeenCalledTimes(1));
    const arg = sendStudentReply.mock.calls[0][0];
    expect(arg.textOriginal).toBe('Thank you teacher! I will do it.');
    expect(arg.lang).toBe('en');
    expect(arg.message.id).toBe('m1');
    await waitFor(() => expect(screen.getByTestId('reply-sent-m1')).toBeInTheDocument());
  });

  it('🎤 미지원 브라우저 → 친절한 1줄 안내(크래시 없음)', () => {
    localStorage.setItem('kcf.teacherMsg.tutorial.v1', '1');
    const prev = window.SpeechRecognition;
    const prevWebkit = window.webkitSpeechRecognition;
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    renderPage();
    fireEvent.click(screen.getByTestId('reply-mic-m1'));
    expect(screen.getByTestId('reply-mic-hint-m1').textContent).toContain('음성 입력을 지원하지 않아요');
    window.SpeechRecognition = prev;
    window.webkitSpeechRecognition = prevWebkit;
  });

  it('🎤 지원 브라우저 → 말한 텍스트가 입력창에 채워지고 자동 발송은 없다', () => {
    localStorage.setItem('kcf.teacherMsg.tutorial.v1', '1');
    class FakeRec {
      start() {
        setTimeout(() => {
          this.onresult?.({ resultIndex: 0, results: [[{ transcript: 'I understood teacher' }]] });
          this.onend?.();
        }, 0);
      }
      stop() {}
      abort() {}
    }
    window.SpeechRecognition = FakeRec;
    renderPage();
    fireEvent.click(screen.getByTestId('reply-mic-m1'));
    return waitFor(() => {
      expect(screen.getByTestId('reply-input-m1').value).toBe('I understood teacher');
      expect(sendStudentReply).not.toHaveBeenCalled();
    }).finally(() => { delete window.SpeechRecognition; });
  });
});

import { cleanup } from '@testing-library/react';
