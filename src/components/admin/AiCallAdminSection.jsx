import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, Phone, PhoneCall, PhoneOff, PhoneIncoming, RefreshCw, Users, CheckCircle2,
  AlertTriangle, ExternalLink, Gauge, UserPlus, Play, TrendingUp, History,
} from 'lucide-react';
import base44 from '@/api/base44Client';
import {
  buildOverviewRows, fetchCallOverview, readLocalEvents, subscribeCallOverview, STATUS_META,
} from '@/lib/callTelemetry';
import {
  DAILY_FREE_LIMIT, DEFAULT_CALL_MINUTES, MINUTE_OPTIONS, PERIOD_OPTIONS, fetchCallReplay,
  keyForDevice, keyForProfile, removeAssignment, saveAssignment,
  subscribeAssignments, subscribeDevices, subscribeMonthlyStats, subscribeUsageToday, usagePercent,
} from '@/lib/callAssignment';
import CallReplayModal from '@/components/ai-tutor/CallReplayModal';

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

const BADGE = {
  green: 'bg-green-100 text-green-700 border border-green-200',
  red: 'bg-rose-100 text-rose-600 border border-rose-200',
  amber: 'bg-amber-100 text-amber-700 border border-amber-200',
  blue: 'bg-blue-100 text-blue-600 border border-blue-200',
  gray: 'bg-gray-100 text-gray-600 border border-gray-200',
};

/* 무료 한도(500회)를 넘겼을 때만 쓰는 아주 거친 추정 단가 — 표시용 */
const OVER_LIMIT_WON_PER_TURN = 1.5;

const SCENARIO_LABELS = {
  intro: '자기소개', cafe: '카페·주문', direction: '길 묻기', topik: 'TOPIK 말하기', daily: '일상 회화', free: '자유 대화',
};

function pad(n) {
  return String(n).padStart(2, '0');
}

function timeText(ms) {
  if (!ms) return '-';
  const d = new Date(Number(ms));
  if (Number.isNaN(d.getTime())) return '-';
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return sameDay ? hm : `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}

function repeatText(s) {
  if (!s) return '-';
  if (s.repeat === 'daily') return '매일';
  if (s.repeat === 'weekdays') return '월~금';
  if (s.repeat === 'once') return '1회';
  const days = Array.isArray(s.days) ? s.days.map((d) => DAY_NAMES[d] || '').filter(Boolean) : [];
  return days.length ? days.join('·') : '요일 선택';
}

function scheduleText(s) {
  if (!s) return '설정 없음';
  return `${repeatText(s)} ${pad(Number(s.hour) || 0)}:${pad(Number(s.minute) || 0)}`;
}

function scenarioText(id) {
  return SCENARIO_LABELS[id] || id || '-';
}

/**
 * AssignRow — 회원 1명(또는 기기 1대) AI 전화 배정 줄.
 * 관리자가 체크하고 주기·제한 시간을 정해 저장하면 ai_call_assignments/{학생키} 로 올라간다.
 */
function AssignRow({ row, onSave, onRemove, saving }) {
  const a = row.assignment;
  const [enabled, setEnabled] = useState(!!a);
  const [period, setPeriod] = useState(a?.period || 'daily');
  const [minutes, setMinutes] = useState(a?.minutes || DEFAULT_CALL_MINUTES);
  const [scenario, setScenario] = useState(a?.scenario || 'intro');

  useEffect(() => {
    setEnabled(!!a);
    setPeriod(a?.period || 'daily');
    setMinutes(a?.minutes || DEFAULT_CALL_MINUTES);
    setScenario(a?.scenario || 'intro');
  }, [a?.docId, a?.enabled, a?.period, a?.minutes, a?.scenario]);

  const dirty = !!a !== enabled
    || (enabled && (a?.period !== period || a?.minutes !== minutes || a?.scenario !== scenario));

  return (
    <div className="border-t border-slate-100 px-3 py-2.5" data-testid="admin-assign-row" data-student-key={row.key}>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 shrink-0 accent-emerald-600"
            data-testid="admin-assign-check"
          />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[12px] font-bold text-slate-800">
              {row.name}
              <span className={row.type === 'member' ? 'rounded bg-blue-50 px-1 text-[9px] font-bold text-blue-700' : 'rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-700'}>
                {row.type === 'member' ? '회원' : '기기'}
              </span>
              {a?.enabled && (
                <span className="rounded-full bg-emerald-100 px-1.5 text-[9px] font-black text-emerald-700" data-testid="admin-assign-on">
                  배정중
                </span>
              )}
            </span>
            <span className="block truncate text-[10px] text-slate-500">
              {row.email || (row.device_id ? `기기 ${String(row.device_id).slice(0, 12)}` : '-')}
              {row.last_at ? ` · 최근 ${timeText(row.last_at)}` : ''}
            </span>
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-1">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="h-7 rounded-lg border border-slate-200 bg-white px-1.5 text-[10.5px] font-semibold text-slate-700"
            data-testid="admin-assign-period"
          >
            {PERIOD_OPTIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          <select
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            className="h-7 rounded-lg border border-slate-200 bg-white px-1.5 text-[10.5px] font-semibold text-slate-700"
            data-testid="admin-assign-minutes"
          >
            {MINUTE_OPTIONS.map((m) => <option key={m} value={m}>{m}분</option>)}
          </select>
          <select
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            className="h-7 rounded-lg border border-slate-200 bg-white px-1.5 text-[10.5px] font-semibold text-slate-700"
            data-testid="admin-assign-scenario"
          >
            {Object.entries(SCENARIO_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
          <span className="rounded-lg bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600" data-testid="admin-assign-student-time">
            학생 시간 {a?.hour !== null && a?.hour !== undefined ? `${pad(a.hour)}:${pad(a.minute || 0)}` : (row.studentHour !== null && row.studentHour !== undefined ? `${pad(row.studentHour)}:${pad(row.studentMinute || 0)}` : '미선택')}
          </span>
          <button
            type="button"
            onClick={() => onSave(row, { enabled, period, minutes, scenario })}
            disabled={saving || !dirty}
            className="h-7 rounded-lg bg-blue-600 px-2 text-[10.5px] font-bold text-white disabled:opacity-40"
            data-testid="admin-assign-save"
          >
            {saving ? '저장 중' : (a && !enabled ? '해제 저장' : '배정 저장')}
          </button>
          {a && (
            <button
              type="button"
              onClick={() => onRemove(a)}
              className="h-7 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[10.5px] font-bold text-rose-600"
              data-testid="admin-assign-delete"
            >
              삭제
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * AiCallAdminSection — 관리자 화면 「📞 AI 전화 배정·실시간 현황」 (본사 전용)
 *
 *  · ai_call_schedules / ai_call_logs 를 onSnapshot 으로 실시간 구독한다.
 *  · 구독이 막히면(권한·쿼터) 자동으로 20초 폴링 → 그래도 안 되면 이 브라우저 기록을 보여 준다.
 *  · 위쪽: 오늘 AI 사용량 게이지(무료 500회) + 학생별 이번 달 통화 횟수·분
 *  · 가운데: 회원·기기별 AI 전화 배정(매일 / 주 3회 · 5분 제한)
 *  · 아래: 학생별 예약·최근 상태, 통화 리플레이(▶ 다시 듣기) 버튼
 */
export default function AiCallAdminSection() {
  const [data, setData] = useState({ schedules: [], logs: [], partial: true });
  const [mode, setMode] = useState('connecting'); // connecting | live | polling
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState(0);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);

  const [usage, setUsage] = useState({ turns: 0, minutes: 0 });
  const [monthly, setMonthly] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [devices, setDevices] = useState([]);
  const [assignErr, setAssignErr] = useState('');
  const [savingKey, setSavingKey] = useState('');
  const [members, setMembers] = useState([]);
  const [search, setSearch] = useState('');
  const [showAllMembers, setShowAllMembers] = useState(false);
  const [replay, setReplay] = useState({ open: false, loading: false, data: null, logId: '' });

  const loadOnce = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetchCallOverview();
      setData({ ...res, partial: false });
      setUpdated(Date.now());
      if (mode !== 'live') setMode('polling');
    } catch (e) {
      setError(e?.code || e?.message || 'read_failed');
      setData({ schedules: [], logs: readLocalEvents().filter((r) => r.student_name), partial: true });
      setMode('polling');
      setUpdated(Date.now());
    } finally {
      setBusy(false);
    }
  }, [mode]);

  useEffect(() => {
    let alive = true;
    let poll = null;
    let unsub = null;
    let gotData = false;
    setMode('connecting');
    setError('');
    const startPolling = () => {
      if (poll) return;
      poll = setInterval(() => {
        fetchCallOverview()
          .then((res) => {
            if (!alive) return;
            setData({ ...res, partial: false });
            setUpdated(Date.now());
          })
          .catch(() => {});
      }, 20000);
    };

    unsub = subscribeCallOverview(
      (payload) => {
        if (!alive) return;
        gotData = true;
        setData(payload);
        setMode(payload.partial ? 'connecting' : 'live');
        setUpdated(Date.now());
      },
      (err) => {
        if (!alive) return;
        setMode('polling');
        setError(err?.code || err?.message || 'subscribe_failed');
        startPolling();
        fetchCallOverview()
          .then((res) => { if (alive) { setData({ ...res, partial: false }); setUpdated(Date.now()); } })
          .catch(() => {});
      },
    );

    const fallbackTimer = setTimeout(() => {
      if (alive && !gotData) startPolling();
    }, 5000);

    return () => {
      alive = false;
      if (unsub) unsub();
      if (poll) clearInterval(poll);
      clearTimeout(fallbackTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  /* 오늘 AI 사용량 · 이번 달 학생별 통계 — 실시간 */
  useEffect(() => {
    const un1 = subscribeUsageToday((v) => setUsage({
      turns: Number(v?.turns) || 0,
      minutes: Number(v?.minutes) || 0,
      date: v?.date || '',
    }), () => {});
    const un2 = subscribeMonthlyStats((rows) => setMonthly(rows), () => {});
    return () => { un1?.(); un2?.(); };
  }, []);

  /* 학생 기기 목록(학생이 #/ai-tutor 를 열면 등록됨) — 실시간 */
  useEffect(() => {
    const un = subscribeDevices((rows) => setDevices(rows), () => {});
    return () => un?.();
  }, []);

  /* 배정 목록 — 실시간 */
  useEffect(() => {
    const un = subscribeAssignments((rows) => {
      setAssignments(rows);
      setAssignErr('');
    }, (e) => setAssignErr(e?.code || e?.message || 'assign_read_failed'));
    return () => un?.();
  }, []);

  /* 회원 목록(말문클릭 가입 회원) */
  useEffect(() => {
    let alive = true;
    Promise.all([
      base44.entities.UserProfile.list('-created_date', 500).catch(() => []),
      base44.entities.User.list('-created_date', 500).catch(() => []),
    ]).then(([profiles, users]) => {
      if (!alive) return;
      const byId = new Map();
      (Array.isArray(users) ? users : []).forEach((u) => {
        byId.set(u.id, {
          id: u.id,
          user_id: u.id,
          email: u.email || '',
          full_name: u.full_name || u.name || '',
          primary_role: u.role || 'learner',
        });
      });
      (Array.isArray(profiles) ? profiles : []).forEach((p) => {
        const id = p.user_id || p.id;
        const prev = byId.get(id) || { id, user_id: id };
        byId.set(id, {
          ...prev,
          ...p,
          email: p.email || prev.email || '',
          display_name: p.display_name || prev.display_name || prev.full_name || '',
        });
      });
      setMembers(Array.from(byId.values()));
    }).catch(() => { if (alive) setMembers([]); });
    return () => { alive = false; };
  }, []);

  const rows = useMemo(() => buildOverviewRows(data.schedules, data.logs), [data]);
  const logs = data.logs || [];

  const stats = useMemo(() => {
    const enabled = (data.schedules || []).filter((s) => s.enabled).length;
    const today = new Date().toDateString();
    const todayLogs = logs.filter((l) => l.at && new Date(Number(l.at)).toDateString() === today);
    return {
      enabled,
      // 예약/이벤트가 아직 없어도 '기기 등록'만 된 학생을 놓치지 않게 둘 중 큰 값
      devices: Math.max(rows.length, (devices || []).length),
      todayEvents: todayLogs.length,
      completed: todayLogs.filter((l) => l.event === 'completed').length,
      answered: todayLogs.filter((l) => l.event === 'answered').length,
      declined: todayLogs.filter((l) => l.event === 'declined' || l.event === 'missed').length,
    };
  }, [data, logs, rows, devices]);

  const ringing = logs.find((l) => l.event === 'ringing' && Date.now() - Number(l.at) < 60000);

  /* ── 배정 줄 만들기: 회원 + 기기 + (회원 목록에 없는) 기존 배정 ── */
  const assignRows = useMemo(() => {
    const byKey = new Map((assignments || []).map((a) => [a.student_key, a]));
    const list = [];
    const learners = members.filter((m) => {
      const role = m.primary_role || m.role || '';
      if (showAllMembers) return true;
      return role === 'learner' || role === 'user' || role === 'student' || byKey.has(keyForProfile(m));
    });
    const q = search.trim().toLowerCase();
    learners.forEach((m) => {
      const key = keyForProfile(m);
      const name = m.display_name || m.full_name || m.user_id || '회원';
      const email = m.email || '';
      if (q && !`${name} ${email}`.toLowerCase().includes(q)) return;
      list.push({ key, name, email, type: 'member', assignment: byKey.get(key) || null });
    });

    /* 기기: 등록된 기기(ai_call_devices) + 예약/이벤트에 남은 기기를 합친다 */
    const deviceMap = new Map();
    (devices || []).forEach((d) => {
      const id = d.device_id;
      if (!id) return;
      deviceMap.set(id, {
        name: d.student_name || '기기',
        email: d.student_email || '',
        last_at: Number(d.__updated) || Number(d.at) || 0,
        studentHour: d.student_hour,
        studentMinute: d.student_minute,
      });
    });
    [...(data.schedules || []), ...logs].forEach((x) => {
      const id = x.device_id;
      if (!id) return;
      const prev = deviceMap.get(id) || {};
      deviceMap.set(id, {
        name: x.student_name || prev.name || '기기',
        email: x.student_email || prev.email || '',
        last_at: Math.max(Number(prev.last_at) || 0, Number(x.at) || Number(x.updated_at) || 0),
        studentHour: prev.studentHour,
        studentMinute: prev.studentMinute,
      });
    });
    Array.from(deviceMap.entries())
      .sort((a, b) => (b[1].last_at || 0) - (a[1].last_at || 0))
      .forEach(([id, v]) => {
        const key = keyForDevice(id);
        if (q && !`${v.name} ${v.email} ${id}`.toLowerCase().includes(q)) return;
        list.push({
          key,
          name: v.name,
          email: v.email,
          type: 'device',
          device_id: id,
          last_at: v.last_at,
          studentHour: v.studentHour,
          studentMinute: v.studentMinute,
          assignment: byKey.get(key) || null,
        });
      });

    (assignments || []).forEach((a) => {
      if (list.some((r) => r.key === a.student_key)) return;
      list.push({
        key: a.student_key,
        name: a.student_name || '학생',
        email: a.student_email || '',
        type: a.student_key.startsWith('device:') ? 'device' : 'member',
        device_id: a.device_id || '',
        assignment: a,
      });
    });
    return list;
  }, [assignments, members, devices, data, logs, search, showAllMembers]);

  const assignedCount = useMemo(() => (assignments || []).filter((a) => a.enabled).length, [assignments]);

  const handleAssignSave = useCallback(async (row, draft) => {
    setSavingKey(row.key);
    const res = await saveAssignment({
      student_key: row.key,
      student_name: row.name,
      student_email: row.email,
      device_id: row.device_id || '',
      enabled: draft.enabled,
      period: draft.period,
      minutes: draft.minutes,
      scenario: draft.scenario,
      assigned_by: 'admin',
      assigned_at: row.assignment?.assigned_at || Date.now(),
    });
    setSavingKey('');
    if (!res.ok) setAssignErr(res.error || 'write_failed');
    else {
      setAssignments((prev) => {
        const next = prev.filter((a) => a.student_key !== row.key);
        if (draft.enabled) next.push(res.assignment);
        return next;
      });
    }
  }, []);

  const handleAssignRemove = useCallback(async (a) => {
    if (!window.confirm(`${a.student_name || '학생'} 님의 AI 전화 배정을 삭제할까요?`)) return;
    setSavingKey(a.student_key);
    await removeAssignment(a);
    setSavingKey('');
    setAssignments((prev) => prev.filter((x) => x.student_key !== a.student_key));
  }, []);

  const openReplay = useCallback(async (logId) => {
    setReplay({ open: true, loading: true, data: null, logId });
    const found = await fetchCallReplay(logId);
    setReplay({ open: true, loading: false, data: found, logId });
  }, []);

  /* ── 사용량 게이지 숫자 ── */
  const turns = Number(usage?.turns) || 0;
  const pct = usagePercent(turns);
  const over = turns > DAILY_FREE_LIMIT;
  const extraWon = over ? Math.round((turns - DAILY_FREE_LIMIT) * OVER_LIMIT_WON_PER_TURN) : 0;
  const monthRows = useMemo(() => [...monthly].sort((a, b) => (Number(b.calls) || 0) - (Number(a.calls) || 0)), [monthly]);

  return (
    <div className="space-y-4" data-testid="admin-sched-panel">
      {/* 머리말 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-[13.5px] font-black text-slate-700">
            실시간 현황
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
                mode === 'live' ? 'bg-green-100 text-green-700' : mode === 'polling' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-600'
              }`}
              data-testid="admin-sched-live"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${mode === 'live' ? 'animate-pulse bg-green-500' : mode === 'polling' ? 'bg-amber-500' : 'animate-pulse bg-blue-500'}`} />
              {mode === 'live' ? 'LIVE' : mode === 'polling' ? 'POLLING' : '연결 중'}
            </span>
            {ringing && (
              <span className="inline-flex animate-bounce items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-white">
                <PhoneIncoming className="h-3 w-3" /> 지금 울리는 전화
              </span>
            )}
          </h2>
          <p className="mt-0.5 text-[11.5px] text-slate-500">
            학생이 예약을 저장하거나 전화를 받으면 이 화면에 실시간으로 나타납니다. (말문클릭 Firestore · {timeText(updated)} 갱신)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="#/ai-tutor"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:border-blue-400"
          >
            <ExternalLink className="h-3.5 w-3.5" /> 학생 화면 열기
          </a>
          <button
            type="button"
            onClick={() => { setVersion((v) => v + 1); loadOnce(); }}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white disabled:opacity-50"
            data-testid="admin-sched-refresh"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> 새로고침
          </button>
        </div>
      </div>

      {/* ── 오늘 AI 무료 사용량 게이지 ── */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-white px-3 py-3" data-testid="admin-usage-gauge">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-[11.5px] font-black text-slate-800">
              <Gauge className="h-3.5 w-3.5 text-emerald-600" /> 오늘 AI 사용량
            </p>
            <p className="mt-0.5 text-[17px] font-black leading-tight text-slate-800" data-testid="admin-usage-text">
              {turns.toLocaleString()} / {DAILY_FREE_LIMIT.toLocaleString()}회
              <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-black ${over ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                무료 한도 {pct}%
              </span>
              <span className="ml-1.5 text-[11px] font-bold text-slate-500">
                · 예상 추가 요금 {extraWon.toLocaleString()}원
              </span>
            </p>
            <p className="mt-0.5 text-[10px] text-slate-500">
              학생이 Gemini와 대화 1턴을 할 때마다 1회씩 올라갑니다(실시간). {over ? '무료 한도를 넘어 추정 요금이 표시됩니다.' : '무료 한도 안에서는 0원입니다.'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold text-slate-500">오늘 통화 시간</p>
            <p className="text-[15px] font-black text-slate-800">{Number(usage?.minutes) || 0}분</p>
          </div>
        </div>
        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full rounded-full transition-all ${over ? 'bg-rose-500' : pct > 80 ? 'bg-amber-400' : 'bg-emerald-500'}`}
            style={{ width: `${Math.min(100, pct)}%` }}
          />
        </div>
      </div>

      {/* ── 학생별 이번 달 통화 통계 ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
          <p className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <TrendingUp className="h-3.5 w-3.5 text-emerald-600" /> 학생별 이번 달 통화
          </p>
          <p className="text-[10px] text-slate-500">{monthRows.length}명</p>
        </div>
        {monthRows.length === 0 ? (
          <p className="px-4 py-4 text-center text-[11px] text-slate-500">
            이번 달 통화 기록이 아직 없습니다.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-[11.5px]">
              <thead className="bg-slate-50 text-[10px] font-bold text-slate-500">
                <tr>
                  <th className="px-3 py-1.5">학생</th>
                  <th className="px-3 py-1.5">통화 횟수</th>
                  <th className="px-3 py-1.5">총 통화 시간</th>
                  <th className="px-3 py-1.5">AI 대화 턴</th>
                </tr>
              </thead>
              <tbody>
                {monthRows.map((r) => (
                  <tr key={r.id || r.student_key} className="border-t border-slate-100" data-testid="admin-usage-student-row">
                    <td className="px-3 py-1.5 font-bold text-slate-800">{r.student_name || r.student_key}</td>
                    <td className="px-3 py-1.5">{Number(r.calls) || 0}회</td>
                    <td className="px-3 py-1.5">{Number(r.minutes) || 0}분</td>
                    <td className="px-3 py-1.5">{Number(r.turns) || 0}턴</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 회원 AI 전화 배정 ── */}
      <div className="overflow-hidden rounded-2xl border border-blue-200 bg-white" data-testid="admin-assign-panel">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-blue-50/60 px-3 py-2">
          <p className="flex items-center gap-1.5 text-[12px] font-black text-slate-800">
            <UserPlus className="h-3.5 w-3.5 text-emerald-600" /> 회원 AI 전화 배정
            <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-700">배정 {assignedCount}명</span>
          </p>
          <div className="flex items-center gap-1.5">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="이름·이메일 검색"
              className="h-7 w-36 rounded-lg border border-slate-200 bg-white px-2 text-[10.5px] text-slate-700 outline-none focus:border-blue-400"
              data-testid="admin-assign-search"
            />
            <button
              type="button"
              onClick={() => setShowAllMembers((v) => !v)}
              className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-600"
              data-testid="admin-assign-showall"
            >
              {showAllMembers ? '학생만' : '전체 회원'}
            </button>
          </div>
        </div>
        <p className="border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px] leading-relaxed text-slate-500">
          체크 → 주기(<b>매일 / 주 3회 월·수·금 / 주 3회 화·목·토</b>) → 통화 제한 시간(기본 <b>5분</b>) → <b>배정 저장</b>.
          학생은 <b>#/ai-tutor</b> 에서 자기 시간(시:분)만 고릅니다. 배정된 학생은 5회 체험 제한 없이 통화해요.
        </p>
        {assignErr && (
          <p className="flex items-start gap-1.5 border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[10.5px] leading-relaxed text-amber-800">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> 배정 저장 연결 오류({assignErr}). 이 기기 저장소에도 함께 보관됩니다.
          </p>
        )}
        {assignRows.length === 0 ? (
          <p className="px-4 py-6 text-center text-[11px] text-slate-500">
            회원·기기 목록이 없습니다. 학생이 #/ai-tutor 를 한 번 열면 이 기기 기록이 나타납니다.
          </p>
        ) : (
          <div className="max-h-[420px] overflow-y-auto">
            {assignRows.slice(0, 80).map((row) => (
              <AssignRow
                key={row.key}
                row={row}
                saving={savingKey === row.key}
                onSave={handleAssignSave}
                onRemove={handleAssignRemove}
              />
            ))}
          </div>
        )}
      </div>

      {error && (
        <p className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          실시간 연결 오류({error}). 20초 자동 새로고침으로 계속 확인합니다. 기록은 이 기기 저장소에도 남아 있습니다.
        </p>
      )}

      {/* 요약 카드 */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <p className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500"><Users className="h-3 w-3" /> 예약 켜진 학생</p>
          <p className="mt-0.5 text-xl font-black text-slate-800">{stats.enabled}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <p className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500"><Phone className="h-3 w-3" /> 연결된 기기</p>
          <p className="mt-0.5 text-xl font-black text-slate-800">{stats.devices}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
          <p className="flex items-center gap-1 text-[10.5px] font-semibold text-slate-500"><Activity className="h-3 w-3" /> 오늘 이벤트</p>
          <p className="mt-0.5 text-xl font-black text-slate-800">{stats.todayEvents}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
          <p className="flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700"><CheckCircle2 className="h-3 w-3" /> 통화 수락 / 완료</p>
          <p className="mt-0.5 text-xl font-black text-emerald-700">{stats.answered} / {stats.completed}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5">
          <p className="flex items-center gap-1 text-[10.5px] font-semibold text-rose-600"><PhoneOff className="h-3 w-3" /> 거절 · 부재중</p>
          <p className="mt-0.5 text-xl font-black text-rose-600">{stats.declined}</p>
        </div>
      </div>

      {/* 학생별 현황 */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
          <p className="text-[12px] font-black text-slate-800">학생별 예약 · 최근 전화 상태</p>
          <p className="text-[10px] text-slate-500">총 {rows.length}건</p>
        </div>

        {rows.length === 0 ? (
          <div className="px-4 py-10 text-center" data-testid="admin-sched-empty">
            <p className="text-[12.5px] font-semibold text-slate-800">아직 예약 전화 기록이 없습니다.</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              학생이 <b>#/ai-tutor</b> 에서 예약을 저장하거나 <b>⚡ 10초 뒤 테스트 전화</b>를 받으면
              이 화면에 이름·시간·상태가 바로 나타납니다.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-[11.5px]">
              <thead className="bg-slate-50 text-[10.5px] font-bold text-slate-500">
                <tr>
                  <th className="px-3 py-2">학생</th>
                  <th className="px-3 py-2">예약</th>
                  <th className="px-3 py-2">주제</th>
                  <th className="px-3 py-2">ON/OFF</th>
                  <th className="px-3 py-2">최근 상태</th>
                  <th className="px-3 py-2">마지막 시각</th>
                  <th className="px-3 py-2">기기</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const s = row.schedule;
                  const last = row.last;
                  const meta = STATUS_META[last?.event] || null;
                  const name = last?.student_name || s?.student_name || '학생';
                  const email = last?.student_email || s?.student_email || '';
                  const isRinging = last?.event === 'ringing' && Date.now() - Number(last.at) < 60000;
                  return (
                    <tr key={row.device_id} className="border-t border-slate-100" data-testid="admin-sched-row">
                      <td className="px-3 py-2">
                        <p className="font-bold text-slate-800">{name}</p>
                        <p className="text-[10px] text-slate-500">{email || '-'}</p>
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-700">{scheduleText(s)}</td>
                      <td className="px-3 py-2 text-slate-600">{scenarioText(s?.scenario || last?.scenario)}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                          s?.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'
                        }`}>
                          {s ? (s.enabled ? 'ON' : 'OFF') : '-'}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        {meta ? (
                          <span className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold ${BADGE[meta.color] || BADGE.gray} ${isRinging ? 'animate-pulse' : ''}`}>
                            {isRinging && <PhoneIncoming className="h-2.5 w-2.5" />}
                            {meta.label}
                            {last?.test ? ' · 테스트' : ''}
                          </span>
                        ) : (
                          <span className={`inline-flex rounded-full px-1.5 py-0.5 text-[9.5px] font-bold ${BADGE.gray}`}>대기중</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-500">{timeText(last?.at)}</td>
                      <td className="px-3 py-2 font-mono text-[10px] text-slate-500">{String(row.device_id).slice(0, 10)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 최근 이벤트 로그 + 통화 리플레이 */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
          <p className="text-[12px] font-black text-slate-800">최근 전화 이벤트</p>
          <p className="text-[10px] text-slate-500">최신 20건 · ▶ 통화 리플레이</p>
        </div>
        {logs.length === 0 ? (
          <p className="px-4 py-6 text-center text-[11px] text-slate-500">이벤트 기록이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {logs.slice(0, 20).map((l) => {
              const meta = STATUS_META[l.event] || { label: l.event, color: 'gray' };
              const name = l.student_name || '학생';
              return (
                <li key={l.id || `${l.device_id}-${l.at}`} className="flex flex-wrap items-center gap-2 px-3 py-2 text-[11px]">
                  <span className={`inline-flex min-w-[74px] justify-center rounded-full px-1.5 py-0.5 text-[9.5px] font-bold ${BADGE[meta.color] || BADGE.gray}`}>
                    {meta.label}
                  </span>
                  <span className="font-bold text-slate-800">{name}</span>
                  <span className="text-slate-500">{scenarioText(l.scenario)}</span>
                  {l.test && <span className="rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-700">테스트</span>}
                  {l.event === 'completed' && l.duration_ms > 0 && (
                    <span className="text-slate-500">{Math.round(Number(l.duration_ms) / 1000)}초 통화</span>
                  )}
                  {l.event === 'completed' && (
                    <button
                      type="button"
                      onClick={() => openReplay(l.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[9.5px] font-black text-emerald-700 transition hover:bg-emerald-100"
                      data-testid="admin-replay-btn"
                    >
                      <Play className="h-2.5 w-2.5" /> 통화 리플레이
                    </button>
                  )}
                  <span className="ml-auto font-mono text-[10px] text-slate-500">{timeText(l.at)}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* 사용 안내 */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5">
        <p className="flex items-center gap-1.5 text-[11px] font-black text-slate-800">
          <PhoneCall className="h-3.5 w-3.5 text-emerald-600" /> 실시간 테스트 방법
        </p>
        <ol className="mt-1 list-inside list-decimal space-y-0.5 text-[10.5px] leading-relaxed text-slate-600">
          <li>위 <b>회원 AI 전화 배정</b>에서 학생을 체크하고 <b>매일 / 주 3회 · 5분</b>으로 <b>배정 저장</b>합니다.</li>
          <li>학생 폰에서 <b>#/ai-tutor</b> → <b>📞 예약 전화</b> 카드의 <b>내 통화 시간 선택</b>으로 시:분을 저장합니다.</li>
          <li>그 시간에 전화가 울리고, 받으면 <b>⏱ 남은 시간 05:00</b> 카운트다운이 시작됩니다.</li>
          <li>5분이 되면 민준 선생님이 마무리 인사를 하고 자동 종료되며, 이 화면에서 <b>▶ 통화 리플레이</b>로 전체 대화를 다시 들을 수 있습니다.</li>
          <li>배정 없이도 학생이 직접 예약(매일·주 3회·요일 선택)하고 <b>⚡ 10초 테스트 전화</b>를 받을 수 있습니다.</li>
        </ol>
        <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
          ※ 무료 구조상 브라우저·설치한 앱이 열려 있을 때만 울립니다. 앱을 완전히 종료해도 울리려면 Web Push 서버가 필요합니다.
          ※ 학생 폰이 로그인 상태여야 이 화면에 실시간으로 보입니다(비로그인 체험은 그 기기 저장소에만 남습니다).
        </p>
      </div>

      {/* 통화 리플레이 모달 */}
      <CallReplayModal
        open={replay.open}
        onOpenChange={(v) => setReplay((r) => ({ ...r, open: v }))}
        replay={replay.data}
        title={replay.loading ? '대화 대본 불러오는 중…' : '▶ 통화 리플레이'}
      />
    </div>
  );
}
