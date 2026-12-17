import React, { useCallback, useEffect, useState } from 'react';
import {
  PhoneCall, Bell, Clock, CalendarDays, Zap, CheckCircle2,
  ShieldCheck, AlarmClock, UserRound,
} from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { TUTOR_SCENARIOS, getScenario } from '@/lib/koreanTutorEngine';
import {
  CHANGE_EVENT, loadSchedule, saveSchedule, nextOccurrence, dueNow,
  notificationPermission, askNotificationPermission, primeRingtone, requestTestCall,
} from '@/lib/scheduledCall';
import { getIdentity, getSavedName, logCallEvent, pushScheduleToCloud, setSavedName } from '@/lib/callTelemetry';
import { assignmentToSchedule, minutesToLabel, periodText, saveStudentTime } from '@/lib/callAssignment';
import { cn } from '@/lib/utils';

function pad(n) {
  return String(n).padStart(2, '0');
}

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

const REPEAT_LABEL = {
  daily: '매일',
  weekdays: '월~금',
  once: '1회',
};

/* '주 3회'는 요일을 직접 고른 값(custom)으로 저장한다 — 예약 엔진이 요일 배열을 그대로 본다.
   [1,3,5]=월·수·금, [2,4,6]=화·목·토 → 화면의 주기 선택값으로 되돌려 보여 준다. */
const PRESET_MWF = [1, 3, 5];
const PRESET_TTS = [2, 4, 6];

function presetOf(schedule) {
  if (schedule.repeat !== 'custom') return schedule.repeat;
  const days = Array.isArray(schedule.days) ? schedule.days.join(',') : '';
  if (days === PRESET_MWF.join(',')) return 'mwf';
  if (days === PRESET_TTS.join(',')) return 'tts';
  return 'custom';
}

/**
 * ScheduledCallCard — 학생 화면(#/ai-tutor)의 「📞 예약 전화」 카드.
 *
 *  · 학생이 직접: 매일 / 주 3회(월·수·금, 화·목·토) / 요일 직접 고르기 / 1회 중에 고르고
 *    시각·주제를 정해 저장한다. 저장하면 이 기기에 남고, 로그인했다면 서버(관리자 현황)에도 남는다.
 *  · 관리자가 배정한 학생: 주기·제한 시간·주제는 선생님이 정하고, 학생은 '내 통화 시간'만 고른다.
 *  · ⚡ 10초 뒤 테스트 전화 — 저장 없이 바로 수신 화면을 확인한다.
 */
export default function ScheduledCallCard({
  assignment = null,
  adminMode = false,
  assignLoading = false,
  callMinutes = 5,
}) {
  const [schedule, setSchedule] = useState(() => loadSchedule());
  const [draft, setDraft] = useState(() => loadSchedule());
  const [open, setOpen] = useState(false);
  const [perm, setPerm] = useState(() => notificationPermission());
  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [nameDraft, setNameDraft] = useState(() => getSavedName() || getIdentity().student_name || '');
  const [signedIn, setSignedIn] = useState(() => !!getIdentity().student_user_id);

  const assigned = !!assignment?.enabled;
  const assignedMinutes = assignment?.minutes || callMinutes;

  useEffect(() => {
    if (!assigned) return;
    setDraft((d) => ({
      ...d,
      hour: assignment.hour === null ? d.hour : assignment.hour,
      minute: assignment.minute === null ? d.minute : assignment.minute,
      scenario: assignment.scenario || d.scenario,
    }));
  }, [assigned, assignment?.hour, assignment?.minute, assignment?.scenario]);

  useEffect(() => {
    const reload = () => {
      const fresh = loadSchedule();
      setSchedule(fresh);
      setDraft(fresh);
    };
    window.addEventListener(CHANGE_EVENT, reload);
    window.addEventListener('storage', reload);
    setPerm(notificationPermission());
    return () => {
      window.removeEventListener(CHANGE_EVENT, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(iv);
  }, []);

  const repeatLabel = useCallback((s) => {
    if (s.repeat === 'daily') return REPEAT_LABEL.daily;
    if (s.repeat === 'weekdays') return REPEAT_LABEL.weekdays;
    if (s.repeat === 'once') return REPEAT_LABEL.once;
    const picked = (s.days || []).map((d) => DAY_NAMES[d] || '').filter(Boolean);
    return picked.length ? picked.join('·') : REPEAT_LABEL.weekdays;
  }, []);

  const timeText = (s) => `${pad(s.hour)}:${pad(s.minute)}`;

  const nextText = useCallback((s) => {
    if (!s.enabled) return '예약이 꺼져 있어요.';
    const at = nextOccurrence(s, nowMs);
    if (!at) return '다음 전화 시간이 없어요.';
    const now = new Date(nowMs);
    const sameDay = at.toDateString() === now.toDateString();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toDateString() === at.toDateString();
    const dayLabel = sameDay ? '오늘' : tomorrow ? '내일' : `${at.getMonth() + 1}/${at.getDate()}`;
    const weekday = DAY_NAMES[at.getDay()] || '';
    return `다음 전화 ${dayLabel}${tomorrow || (!sameDay && weekday) ? `(${weekday})` : ''} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
  }, [nowMs]);

  const persist = useCallback(async (next, { silent = false } = {}) => {
    const saved = saveSchedule(next);
    setSchedule(saved);
    setDraft(saved);
    if (!silent) setMsg('예약을 저장했어요.');
    pushScheduleToCloud(saved).then((res) => {
      if (!res.ok && !silent) setMsg('이 기기에 저장했어요. (로그인하면 선생님 화면에도 보여요)');
    });
    logCallEvent('scheduled', {
      scenario: saved.scenario,
      detail: saved.enabled ? `enabled ${repeatLabel(saved)} ${timeText(saved)}` : 'disabled',
    });
    return saved;
  }, [repeatLabel]);

  const saveAssignedTime = useCallback(async () => {
    setSaving(true);
    const p = await askNotificationPermission();
    setPerm(p);
    const hour = Number(draft.hour) || 0;
    const minute = Number(draft.minute) || 0;
    const res = await saveStudentTime(assignment, hour, minute);
    const next = assignmentToSchedule({ ...assignment, hour, minute }, loadSchedule());
    const saved = saveSchedule(next);
    setSchedule(saved);
    setDraft(saved);
    pushScheduleToCloud(saved).catch(() => {});
    logCallEvent('scheduled', {
      scenario: saved.scenario,
      detail: `assigned ${periodText(assignment?.period)} ${pad(hour)}:${pad(minute)} · ${assignedMinutes}min`,
    });
    setMsg(res.ok
      ? `통화 시간을 ${pad(hour)}:${pad(minute)} 로 저장했어요. (${periodText(assignment?.period)} · ${minutesToLabel(assignedMinutes)} 통화)`
      : `이 기기에는 ${pad(hour)}:${pad(minute)} 로 저장했어요. 선생님 화면에는 이 기기를 로그인한 뒤 보여요.`);
    setSaving(false);
    setOpen(false);
  }, [assignedMinutes, assignment, draft.hour, draft.minute]);

  const toggleEnabled = useCallback(async (on) => {
    primeRingtone();
    const p = on ? await askNotificationPermission() : perm;
    setPerm(p);
    await persist({ ...schedule, enabled: !!on }, { silent: !on });
    if (on) setMsg('예약 전화를 켰어요. 앱이 열려 있으면 그 시간에 전화가 울려요.');
  }, [perm, schedule, persist]);

  const openDialog = () => {
    setDraft(schedule);
    setPerm(notificationPermission());
    setOpen(true);
  };

  const saveDraft = useCallback(async () => {
    if (assigned) {
      await saveAssignedTime();
      return;
    }
    setSaving(true);
    const p = draft.enabled ? await askNotificationPermission() : perm;
    setPerm(p);
    await persist(draft);
    setSaving(false);
    setOpen(false);
  }, [assigned, draft, persist, perm, saveAssignedTime]);

  const testNow = useCallback(async ({ saveFirst = false } = {}) => {
    primeRingtone();
    if (saveFirst) await persist(draft, { silent: true });
    const scenario = (saveFirst ? draft.scenario : schedule.scenario) || 'intro';
    requestTestCall(10000, { scenario });
    logCallEvent('test_requested', { scenario, test: true, detail: '10s test call' });
    setMsg('10초 뒤에 민준 선생님이 전화해요. 앱을 켜 두세요.');
  }, [draft, schedule.scenario, persist]);

  /* 이름 저장 — 관리자 화면에서 누구인지 보이게 */
  const saveName = useCallback(() => {
    const v = setSavedName(nameDraft);
    setSignedIn(!!getIdentity().student_user_id);
    setMsg(v ? `이름을 '${v}' 로 저장했어요. 선생님 화면에 이 이름으로 보여요.` : '이름을 지웠어요.');
  }, [nameDraft]);

  const permState = perm;
  const isOn = schedule.enabled;
  const dueSoon = isOn && dueNow(schedule, nowMs);

  return (
    <div className="rounded-2xl border border-emerald-200 bg-white p-3" data-testid="sched-card">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[12px] font-extrabold text-slate-800">
            <span className="text-[13px]">📞</span> 예약 전화 (민준 선생님이 먼저 전화해요)
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[9.5px] font-black',
                isOn ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500',
              )}
              data-testid="sched-status-badge"
            >
              {isOn ? 'ON' : 'OFF'}
            </span>
          </p>
          <p className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
            {assigned
              ? '선생님이 정한 주기로 민준이 전화해요. 시간은 내가 골라요.'
              : isOn
                ? `${repeatLabel(schedule)} ${timeText(schedule)} · ${getScenario(schedule.scenario).emoji} ${getScenario(schedule.scenario).title}`
                : '시간을 정해 두면 그 시각에 민준 선생님이 먼저 전화해요. (앱을 켜 둔 동안)'}
          </p>
          {assigned && (
            <p className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] font-bold text-emerald-700" data-testid="sched-assigned">
              <ShieldCheck className="h-3 w-3" /> 선생님 배정 · {periodText(assignment.period)} · {minutesToLabel(assignedMinutes)} 통화
              <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px]">
                내 시간 {assignment.hour !== null ? `${pad(assignment.hour)}:${pad(assignment.minute || 0)}` : '미선택'}
              </span>
            </p>
          )}
          {assignLoading && !assigned && (
            <p className="mt-1 text-[10px] font-semibold text-slate-400" data-testid="sched-assign-loading">
              선생님 배정 확인 중…
            </p>
          )}
          {isOn && (
            <p className={cn('mt-1 flex items-center gap-1 text-[10px] font-semibold', dueSoon ? 'text-emerald-600' : 'text-slate-500')} data-testid="sched-next">
              <Clock className="h-3 w-3" /> {nextText(schedule)}
            </p>
          )}
          {permState !== 'granted' && permState !== 'unsupported' && (
            <button
              type="button"
              onClick={async () => { primeRingtone(); setPerm(await askNotificationPermission()); }}
              className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-700 underline decoration-amber-300 underline-offset-2"
              data-testid="sched-perm-ask"
            >
              <Bell className="h-3 w-3" /> {permState === 'denied' ? '알림이 차단돼 있어요 (브라우저 설정에서 허용)' : '알림 허용하고 전화 알림 받기'}
            </button>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          onClick={() => toggleEnabled(!isOn)}
          className={cn(
            'relative h-6 w-11 shrink-0 rounded-full transition',
            isOn ? 'bg-emerald-500' : 'bg-slate-300',
          )}
          data-testid="sched-toggle"
          aria-label="예약 전화 켜기"
        >
          <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', isOn ? 'left-[22px]' : 'left-0.5')} />
        </button>
      </div>

      <div className="mt-2.5 grid gap-1.5">
        <button
          type="button"
          onClick={openDialog}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-[12px] font-extrabold text-white shadow-sm transition hover:bg-blue-500 active:scale-[0.99]"
          data-testid="sched-open"
        >
          <AlarmClock className="h-4 w-4" />
          {assigned ? `⏰ 내 통화 시간 선택 (${assignment.hour !== null ? `${pad(assignment.hour)}:${pad(assignment.minute || 0)}` : '시간 미선택'})` : '예약 시간·요일 정하기'}
        </button>
        <button
          type="button"
          onClick={() => testNow()}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-2.5 text-[12px] font-black text-amber-950 shadow-sm transition hover:brightness-105 active:scale-[0.99]"
          data-testid="sched-test"
        >
          <Zap className="h-4 w-4" aria-hidden="true" /> 10초 뒤 테스트 전화 받기
        </button>
      </div>

      {/* 내 이름 */}
      <div className="mt-2 rounded-xl bg-slate-50 p-2">
        <div className="flex items-center gap-1.5">
          <UserRound className="h-3 w-3 shrink-0 text-slate-400" />
          <input
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            placeholder="선생님 화면에 보일 내 이름"
            className="h-7 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 outline-none focus:border-blue-400"
            data-testid="sched-name"
          />
          <button
            type="button"
            onClick={saveName}
            className="h-7 shrink-0 rounded-lg bg-slate-800 px-2 text-[10.5px] font-bold text-white"
            data-testid="sched-name-save"
          >
            저장
          </button>
        </div>
        <button
          type="button"
          onClick={() => { setSignedIn(!!getIdentity().student_user_id); }}
          className="mt-1.5 flex w-full items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-blue-700"
          data-testid="sched-signin-state"
        >
          {signedIn ? '✅ 로그인됨 — 선생님 화면에서 실시간으로 보여요' : '로그인하면 선생님 화면에서 실시간으로 보여요'}
        </button>
        {!signedIn && (
          <p className="mt-1 text-[9.5px] leading-relaxed text-amber-700">
            로그인 없이도 이 기기에서는 예약·통화가 모두 동작해요. 로그인하면 선생님 화면에서 실시간으로 보여요.
          </p>
        )}
      </div>

      {msg && (
        <p className="mt-1.5 flex items-start gap-1 rounded-lg bg-blue-50 px-2 py-1.5 text-[10.5px] leading-relaxed text-blue-800" data-testid="sched-msg">
          <PhoneCall className="mt-0.5 h-3 w-3 shrink-0 text-blue-600" /> {msg}
        </p>
      )}

      {/* 설정 창 */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-md" data-testid="sched-dialog">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">📞 예약 전화 설정</DialogTitle>
            <DialogDescription className="text-[12px] leading-relaxed">
              시간이 되면 민준 선생님이 먼저 전화해요. 받으면 바로 한국어 대화가 시작됩니다.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {assigned && (
              <p className="flex items-start gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold leading-relaxed text-emerald-900">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                선생님 배정: {periodText(assignment.period)} · {minutesToLabel(assignedMinutes)} 통화 ·{' '}
                {getScenario(assignment.scenario || 'intro').emoji} {getScenario(assignment.scenario || 'intro').title}
                <br />시간만 내가 정할 수 있어요.
              </p>
            )}
            <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
              <span className="text-[12px] font-bold text-slate-800">예약 전화 켜기</span>
              {assigned ? (
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-700">배정됨 · 항상 켜짐</span>
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={!!draft.enabled}
                  onClick={() => { primeRingtone(); setDraft((d) => ({ ...d, enabled: !d.enabled })); }}
                  className={cn('relative h-6 w-11 rounded-full transition', draft.enabled ? 'bg-emerald-500' : 'bg-slate-300')}
                  data-testid="sched-dialog-enable"
                >
                  <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', draft.enabled ? 'left-[22px]' : 'left-0.5')} />
                </button>
              )}
            </label>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-700" htmlFor="sched-time">시각</label>
                <div className="mt-1 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  <input
                    id="sched-time"
                    type="time"
                    step="60"
                    value={`${pad(draft.hour)}:${pad(draft.minute)}`}
                    onChange={(e) => {
                      const v = e.target.value || '';
                      const [h, m] = v.split(':').map((n) => parseInt(n, 10));
                      setDraft((d) => ({
                        ...d,
                        hour: Number.isFinite(h) ? Math.min(23, Math.max(0, h)) : d.hour,
                        minute: Number.isFinite(m) ? Math.min(59, Math.max(0, m)) : d.minute,
                      }));
                    }}
                    className="h-9 w-full border-0 bg-transparent text-[13px] font-semibold text-slate-800 outline-none"
                    data-testid="sched-time"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700" htmlFor="sched-repeat">주기</label>
                <div className="mt-1 flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2">
                  <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    id="sched-repeat"
                    value={assigned ? 'custom' : presetOf(draft)}
                    disabled={assigned}
                    onChange={(e) => {
                      const v = e.target.value;
                      setDraft((d) => {
                        if (v === 'mwf') return { ...d, repeat: 'custom', days: PRESET_MWF.slice() };
                        if (v === 'tts') return { ...d, repeat: 'custom', days: PRESET_TTS.slice() };
                        if (v === 'custom') return { ...d, repeat: 'custom' };
                        return { ...d, repeat: v };
                      });
                    }}
                    className="h-9 w-full border-0 bg-transparent text-[12.5px] font-semibold text-slate-800 outline-none disabled:text-slate-500"
                    data-testid="sched-repeat"
                  >
                    {assigned && <option value="custom">{periodText(assignment.period)}</option>}
                    {!assigned && draft.repeat === 'weekdays' && <option value="weekdays">월~금 (평일)</option>}
                    {!assigned && <option value="daily">매일</option>}
                    {!assigned && <option value="mwf">주 3회 (월·수·금)</option>}
                    {!assigned && <option value="tts">주 3회 (화·목·토)</option>}
                    {!assigned && <option value="custom">요일 직접 고르기</option>}
                    {!assigned && <option value="once">1회만</option>}
                  </select>
                </div>
              </div>
            </div>

            {!assigned && draft.repeat === 'custom' && (
              <div>
                <p className="text-[11px] font-bold text-slate-700">요일</p>
                <div className="mt-1 flex flex-wrap gap-1" data-testid="sched-days">
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                    const on = (draft.days || []).includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDraft((s) => ({
                          ...s,
                          days: on ? s.days.filter((x) => x !== d) : Array.from(new Set([...s.days, d])).sort((a, b) => a - b),
                        }))}
                        className={cn(
                          'h-8 w-8 rounded-full text-[11.5px] font-bold transition',
                          on ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-blue-50',
                        )}
                        data-testid={`sched-day-${d}`}
                      >
                        {DAY_NAMES[d]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-slate-700" htmlFor="sched-scenario">대화 주제</label>
              <select
                id="sched-scenario"
                value={draft.scenario}
                disabled={assigned}
                onChange={(e) => setDraft((d) => ({ ...d, scenario: e.target.value }))}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-[12.5px] font-semibold text-slate-800 outline-none disabled:text-slate-500"
                data-testid="sched-scenario"
              >
                {TUTOR_SCENARIOS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.emoji} {s.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl bg-blue-50 px-3 py-2">
              <p className="flex items-center gap-1 text-[11px] font-bold text-blue-800">
                <Clock className="h-3.5 w-3.5" /> {nextText(draft)}
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-blue-900/70">
                무료 구조라 앱(브라우저·설치한 앱)이 열려 있을 때만 울려요. 앱을 완전히 끄면 울리지 않아요.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={saveDraft}
                disabled={saving}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-[12px] font-black text-white disabled:opacity-50"
                data-testid="sched-save"
              >
                {saving ? <PhoneCall className="h-4 w-4 animate-pulse" /> : <CheckCircle2 className="h-4 w-4" />} 저장
              </button>
              <button
                type="button"
                onClick={() => testNow({ saveFirst: !assigned })}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 py-2.5 text-[11.5px] font-black text-amber-950"
                data-testid="sched-dialog-test"
              >
                <Zap className="h-4 w-4" /> 10초 테스트
              </button>
            </div>

            {msg && <p className="text-[10.5px] leading-relaxed text-slate-500">{msg}</p>}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
