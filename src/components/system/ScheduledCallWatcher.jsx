import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { Phone, PhoneOff, Bell, PhoneIncoming } from 'lucide-react';
import KoreanTutorAvatar from '@/components/ai-tutor/KoreanTutorAvatar';
import { getScenario } from '@/lib/koreanTutorEngine';
import { primeSpeech } from '@/lib/koreanSpeech';
import {
  ACCEPT_EVENT, SCENARIO_IDS, TEST_EVENT,
  consumeTestCall, disableIfOnce, dueNow, loadSchedule, markFired, peekTestCall,
  primeRingtone, showIncomingNotification, closeIncomingNotification,
  startRingtone, stopVibrate, vibrateIncoming,
} from '@/lib/scheduledCall';
import { logCallEvent, pushScheduleToCloud } from '@/lib/callTelemetry';

/**
 * ScheduledCallWatcher — 앱 어디에 있든 예약 전화를 울리는 전역 워처.
 *
 *  · 15초마다 예약(localStorage)을 확인한다. (테스트 전화는 따로 정확한 타이머)
 *  · 울릴 때: 앱 안 전체 화면 수신 화면 + 시스템 알림(다른 앱·탭을 보고 있어도) + 진동.
 *  · 「전화 받기」 → 벨소리 정지 · 오디오 잠금 해제 → #/ai-tutor 에서 민준 선생님이 먼저 인사하며 통화 시작.
 *  · 앱이 완전히 꺼져 있을 때는 브라우저 타이머가 없으므로 울리지 않는다(무료 구조의 한계).
 */
export default function ScheduledCallWatcher() {
  const navigate = useNavigate();
  const location = useLocation();

  const [incoming, setIncoming] = useState(null);
  const incomingRef = useRef(null);
  const ringRef = useRef(null);
  const autoRef = useRef(null);
  const testTimerRef = useRef(null);
  const declineRef = useRef(null);

  const clearAuto = () => {
    if (autoRef.current) {
      clearTimeout(autoRef.current);
      autoRef.current = null;
    }
  };

  const stopRing = () => {
    try { ringRef.current?.stop?.(); } catch (e) { /* noop */ }
    ringRef.current = null;
    stopVibrate();
  };

  /* ── 울리기 ── */
  const fire = useCallback(({ scenario, test = false, fromNotification = false }) => {
    if (incomingRef.current) return;
    const id = SCENARIO_IDS.includes(scenario) ? scenario : 'intro';
    const item = { scenario: id, test: !!test, at: Date.now() };
    incomingRef.current = item;
    setIncoming(item);

    ringRef.current = startRingtone();
    vibrateIncoming();
    logCallEvent('ringing', { scenario: id, test: !!test });

    if (!fromNotification) {
      showIncomingNotification({
        title: '📞 민준 선생님 전화 왔어요',
        body: `${getScenario(id).emoji} ${getScenario(id).title} — 한국어로 이야기해요`,
        scenario: id,
        test: !!test,
      });
    }

    clearAuto();
    // 45초 동안 받지 않으면 부재중으로 정리한다(알림은 닫고 기록만 남긴다)
    autoRef.current = setTimeout(() => {
      declineRef.current?.('missed');
    }, 45000);
  }, []);

  /* ── 거절 / 부재중 ── */
  const decline = useCallback((reason = 'declined') => {
    const item = incomingRef.current;
    stopRing();
    clearAuto();
    incomingRef.current = null;
    setIncoming(null);
    closeIncomingNotification();
    if (item) logCallEvent(reason, { scenario: item.scenario, test: item.test, detail: reason });
  }, []);
  declineRef.current = decline;

  /* ── 전화 받기 ── */
  const accept = useCallback(() => {
    const item = incomingRef.current;
    if (!item) return;
    stopRing();
    clearAuto();
    incomingRef.current = null;
    setIncoming(null);
    closeIncomingNotification();
    // 이 클릭(사용자 제스처) 안에서 오디오 잠금을 풀어 둔다 — 통화 인사가 바로 나오게
    primeRingtone();
    primeSpeech();
    const params = new URLSearchParams({ autostart_call: '1', scenario: item.scenario });
    if (item.test) params.set('test', '1');
    navigate(`/ai-tutor?${params.toString()}`);
    try {
      window.dispatchEvent(new CustomEvent(ACCEPT_EVENT, { detail: { scenario: item.scenario, test: item.test } }));
    } catch (e) {
      /* noop */
    }
  }, [navigate]);

  const dismiss = useCallback(() => {
    stopRing();
    clearAuto();
    incomingRef.current = null;
    setIncoming(null);
  }, []);

  /* ── 테스트 타이머 걸기 ── */
  const armTestTimer = useCallback(() => {
    const pending = peekTestCall();
    if (!pending) return;
    const delay = pending.at - Date.now();
    if (delay > 65000) return; // 너무 먼 테스트 예약은 무시
    if (testTimerRef.current) clearTimeout(testTimerRef.current);
    testTimerRef.current = setTimeout(() => {
      testTimerRef.current = null;
      if (incomingRef.current) return;
      const p = peekTestCall();
      consumeTestCall();
      fire({ scenario: p?.scenario || loadSchedule().scenario, test: true });
    }, Math.max(0, delay));
  }, [fire]);

  /* ── 15초 예약 체크 ── */
  useEffect(() => {
    const tick = () => {
      if (incomingRef.current) return;
      const pending = peekTestCall();
      if (pending && pending.at <= Date.now() + 120) {
        consumeTestCall();
        fire({ scenario: pending.scenario || loadSchedule().scenario, test: true });
        return;
      }
      const schedule = loadSchedule();
      if (dueNow(schedule)) {
        markFired(schedule, new Date());
        const updated = disableIfOnce(schedule);
        // 1회 예약은 울린 뒤 꺼진 상태를 서버(관리자 현황)에도 알린다
        if (updated && schedule.enabled && !updated.enabled) {
          pushScheduleToCloud(updated).catch(() => {});
        }
        fire({ scenario: schedule.scenario, test: false });
      }
    };

    tick();
    armTestTimer();
    const iv = setInterval(tick, 15000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    const onFocus = () => tick();
    const onTest = () => armTestTimer();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    window.addEventListener(TEST_EVENT, onTest);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(TEST_EVENT, onTest);
    };
  }, [armTestTimer, fire]);

  /* ── 알림 클릭으로 들어온 경우 (#/ai-tutor?incoming_call=1) ── */
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('incoming_call') !== '1') return;
    const scenario = params.get('scenario') || 'intro';
    const test = params.get('test') === '1';
    fire({ scenario, test, fromNotification: true });
    navigate('/ai-tutor', { replace: true });
  }, [location.search, fire, navigate]);

  /* ── 정리 ── */
  useEffect(() => () => {
    stopRing();
    clearAuto();
    if (testTimerRef.current) clearTimeout(testTimerRef.current);
  }, []);

  if (!incoming) return null;

  const scenario = getScenario(incoming.scenario);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-between overflow-hidden bg-slate-950 px-5 py-8 text-white"
      role="dialog"
      aria-modal="true"
      aria-label="전화 왔어요"
      data-testid="incoming-call-overlay"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_22%,rgba(37,99,235,0.36),transparent_58%)]" />
      <div className="pointer-events-none absolute -bottom-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-blue-500/20 blur-3xl" />

      <div className="relative z-10 mt-2 flex flex-col items-center text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold tracking-wide text-blue-200 ring-1 ring-inset ring-white/15">
          <Bell className="h-3 w-3" /> 예약 전화
          {incoming.test && (
            <span className="ml-1 rounded-full bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-black text-amber-950">테스트</span>
          )}
        </span>
        <p className="mt-4 text-[13px] font-semibold text-white/60">전화가 왔어요</p>
        <h2 className="mt-1 text-[26px] font-black leading-tight tracking-tight">민준 선생님</h2>
        <p className="text-[12px] font-medium text-white/70">말문클릭 한국어 선생님</p>
      </div>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center">
        <div className="relative w-64 sm:w-72">
          <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-blue-400/20 [animation-duration:2.4s]" />
          <KoreanTutorAvatar
            compact
            subtitle=""
            className="relative aspect-[4/4.4] w-full border-4 border-white/20 shadow-[0_0_60px_rgba(37,99,235,0.55)]"
            topRight={(
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-500 px-2 py-0.5 text-[10px] font-black text-white">
                <PhoneIncoming className="h-3 w-3" /> 수신
              </span>
            )}
          />
        </div>

        <div className="mt-6 max-w-xs text-center">
          <p className="rounded-2xl bg-white/10 px-3 py-1.5 text-[12.5px] font-semibold leading-snug text-white/90 ring-1 ring-inset ring-white/10">
            {scenario.emoji} {scenario.title}
            <span className="mt-0.5 block text-[11px] font-normal text-white/60">{scenario.goal}</span>
          </p>
          <p className="mt-3 flex items-center justify-center gap-1 text-[10.5px] text-white/45">
            <Bell className="h-3 w-3" /> 받으면 민준 선생님이 먼저 한국어로 말해요
          </p>
        </div>
      </div>

      <div className="relative z-10 mb-1 flex w-full max-w-sm items-end justify-center gap-14 sm:gap-20">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => decline('declined')}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-600 shadow-[0_8px_30px_rgba(225,29,72,0.45)] transition hover:bg-rose-500 active:scale-95"
            aria-label="거절"
            data-testid="incoming-decline"
          >
            <PhoneOff className="h-7 w-7" />
          </button>
          <span className="text-[11.5px] font-semibold text-white/70">거절</span>
        </div>

        <div className="flex flex-col items-center gap-2">
          <span className="relative inline-flex h-[74px] w-[74px] items-center justify-center">
            {/* 위아래로 움직이는 애니메이션은 버튼 위치를 계속 바꿔 '누를 수 없는' 것처럼 보이게 한다.
                → 버튼은 고정하고 뒤의 파동(ping)만 움직인다. */}
            <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-emerald-400/40 [animation-duration:1.8s]" />
            <button
              type="button"
              onClick={accept}
              className="relative flex h-[74px] w-[74px] items-center justify-center rounded-full bg-emerald-500 shadow-[0_10px_36px_rgba(16,185,129,0.55)] transition-colors hover:bg-emerald-400 active:scale-95"
              aria-label="전화 받기"
              data-testid="incoming-accept"
            >
              <Phone className="h-8 w-8 text-emerald-950" />
            </button>
          </span>
          <span className="text-[12px] font-black text-emerald-300">전화 받기</span>
        </div>
      </div>

      <button
        type="button"
        onClick={dismiss}
        className="relative z-10 mt-3 text-[10.5px] font-medium text-white/35 underline underline-offset-2"
        data-testid="incoming-dismiss"
      >
        나중에 받기
      </button>
    </div>,
    document.body,
  );
}
