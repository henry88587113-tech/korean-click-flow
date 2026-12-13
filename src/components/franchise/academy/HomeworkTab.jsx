import React, { useMemo, useState } from 'react';
import {
  Check, ClipboardCheck, ClipboardList, ExternalLink, Loader2, MessageSquare, Plus, Trash2, X,
} from 'lucide-react';
import { CopyButton, EmptyState, Field, Modal, Pill, Progress, SectionCard, inputClass } from '@/components/franchise/ui';
import { HOMEWORK_GAMES } from '@/lib/franchise/constants';
import { saveRow, deleteRow, uid } from '@/lib/franchise/store';
import { homeworkOf, homeworkStatus, resultsOf, studentsOf } from '@/lib/franchise/stats';
import { gameDisplayName, homeworkLink } from '@/lib/homework';
import { buildKakaoMessage, copyText, summarizeHomework } from '@/lib/franchise/kakaoTemplates';
import { LEVEL_TONE } from '@/lib/franchise/constants';

const LEVEL_LABEL = { beginner: '초급', intermediate: '중급', advanced: '고급', intermediate_advanced: '중·고급' };

function dday(due) {
  if (!due) return { label: '기한 없음', tone: 'bg-slate-100 text-slate-500 border-slate-200' };
  const end = new Date(`${due}T23:59:59`).getTime();
  const diff = end - Date.now();
  if (diff < 0) return { label: '기한 지남', tone: 'bg-rose-50 text-rose-600 border-rose-200' };
  const days = Math.ceil(diff / 86400000);
  if (days <= 1) return { label: '오늘까지', tone: 'bg-amber-50 text-amber-700 border-amber-200' };
  return { label: `D-${days}`, tone: 'bg-blue-50 text-blue-600 border-blue-200' };
}

/**
 * HomeworkTab — 한국어 게임 숙제 배정 + 미완료 확인 (원장 고충 3)
 */
export default function HomeworkTab({ academy, data, reload }) {
  const homework = homeworkOf(data.homework || [], academy.code);
  const results = data.homeworkResults || [];
  const students = studentsOf(data.students || [], academy.code);
  const classes = useMemo(() => Array.from(new Set(students.map((s) => s.class_name).filter(Boolean))), [students]);

  const [assigning, setAssigning] = useState(false);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [busyStudent, setBusyStudent] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    game_code: HOMEWORK_GAMES[0]?.code || 'fill_blank',
    difficulty: 'beginner',
    title: '',
    due_date: '',
    target_class: '',
    memo: '',
  });

  const game = HOMEWORK_GAMES.find((g) => g.code === form.game_code) || HOMEWORK_GAMES[0];
  const levels = game?.levels || ['beginner'];

  const openAssign = () => {
    const g = HOMEWORK_GAMES[0];
    const due = new Date();
    due.setDate(due.getDate() + 3);
    setError('');
    setForm({
      game_code: g?.code || 'fill_blank',
      difficulty: g?.levels?.[0] || 'beginner',
      title: '',
      due_date: `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`,
      target_class: '',
      memo: '',
    });
    setAssigning(true);
  };

  const assign = async () => {
    setBusy(true);
    setError('');
    try {
      const auto = `${gameDisplayName(form.game_code)} · ${LEVEL_LABEL[form.difficulty] || form.difficulty}`;
      await saveRow('homework', {
        id: uid('hw'),
        academy_code: academy.code,
        title: form.title.trim() || auto,
        game_code: form.game_code,
        difficulty: form.difficulty,
        due_date: form.due_date,
        target_class: form.target_class,
        memo: form.memo.trim(),
        assigned_at: new Date().toISOString(),
        created_date: new Date().toISOString(),
      });
      setAssigning(false);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const toggleDone = async (hw, student) => {
    const done = resultsOf(results, hw.id).find((r) => r.student_id === student.id);
    setBusyStudent(student.id);
    try {
      if (done) {
        await deleteRow('homeworkResults', done.id);
      } else {
        await saveRow('homeworkResults', {
          id: uid('hwr'),
          academy_code: academy.code,
          homework_id: hw.id,
          student_id: student.id,
          status: 'done',
          done_at: new Date().toISOString(),
          created_date: new Date().toISOString(),
        });
      }
      await reload();
    } finally {
      setBusyStudent('');
    }
  };

  const remove = async (hw) => {
    if (!window.confirm(`'${hw.title}' 숙제를 삭제할까요?`)) return;
    await deleteRow('homework', hw.id);
    const done = results.filter((r) => r.homework_id === hw.id);
    for (const r of done) await deleteRow('homeworkResults', r.id);
    setDetail(null);
    await reload();
  };

  const copyPending = async (hw) => {
    const st = homeworkStatus(hw, results, students);
    const target = st.pending[0] || students[0];
    const msg = buildKakaoMessage('homework', {
      academy,
      student: target || {},
      pending: [summarizeHomework(hw)],
      attendance: {},
      growth: {},
    });
    const ok = await copyText(msg.ko);
    setCopied(ok);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-slate-500">
          게임 숙제 <b className="text-slate-700">{homework.length}개</b> · 미완료 학생은 카톡 문구로 바로 안내할 수 있어요.
        </p>
        <button type="button" onClick={openAssign} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700">
          <Plus className="h-4 w-4" /> 숙제 내기
        </button>
      </div>

      {homework.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={ClipboardList}
            title="배정한 숙제가 없습니다"
            desc="‘숙제 내기’로 게임을 고르면 학생들이 바로 풀 수 있습니다. (5분이면 끝나는 분량)"
          />
        </SectionCard>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {homework.map((hw) => {
            const st = homeworkStatus(hw, results, students);
            const dd = dday(hw.due_date);
            return (
              <article key={hw.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-[14.5px] font-bold text-slate-900">{hw.title}</h3>
                    <p className="mt-0.5 text-[11.5px] text-slate-500">
                      {gameDisplayName(hw.game_code)} · {LEVEL_LABEL[hw.difficulty] || hw.difficulty}
                      {hw.target_class ? ` · ${hw.target_class}` : ' · 전체'}
                    </p>
                  </div>
                  <Pill tone={dd.tone}>{dd.label}</Pill>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between text-[11.5px]">
                    <span className="text-slate-500">완료 {st.done.length}/{st.total}명</span>
                    <span className={`font-bold ${st.rate === 100 ? 'text-emerald-600' : 'text-slate-700'}`}>{st.rate}%</span>
                  </div>
                  <Progress value={st.rate} tone={st.rate === 100 ? 'bg-emerald-500' : st.rate >= 50 ? 'bg-blue-500' : 'bg-amber-500'} />
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetail(hw)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-slate-800"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5" /> 명단 보기
                  </button>
                  <button
                    type="button"
                    onClick={() => copyPending(hw)}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1.5 text-[11.5px] font-semibold text-amber-700 hover:bg-amber-50"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> {copied ? '복사됨' : '미완료 문구'}
                  </button>
                  <a
                    href={`#${homeworkLink({ kind: 'game', game_code: hw.game_code, difficulty: hw.difficulty })}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-600 hover:border-blue-300 hover:text-blue-600"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> 게임 열기
                  </a>
                  <button type="button" onClick={() => remove(hw)} className="ml-auto rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500" aria-label="삭제">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 숙제 내기 */}
      <Modal
        open={assigning}
        title="게임 숙제 내기"
        desc="게임과 난이도를 고르면 학생 화면에 바로 뜹니다."
        onClose={() => setAssigning(false)}
        footer={
          <>
            <button type="button" onClick={() => setAssigning(false)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-[12.5px] font-semibold text-slate-500 hover:bg-slate-50">취소</button>
            <button type="button" onClick={assign} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700 disabled:bg-slate-300">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} 숙제 내기
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="게임" required>
            <select
              className={inputClass}
              value={form.game_code}
              onChange={(e) => {
                const g = HOMEWORK_GAMES.find((x) => x.code === e.target.value);
                setForm((f) => ({ ...f, game_code: e.target.value, difficulty: g?.levels?.[0] || 'beginner' }));
              }}
            >
              {HOMEWORK_GAMES.map((g) => <option key={g.code} value={g.code}>{g.name} ({g.area})</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="난이도">
              <select className={inputClass} value={form.difficulty} onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value }))}>
                {levels.map((l) => <option key={l} value={l}>{LEVEL_LABEL[l] || l}</option>)}
              </select>
            </Field>
            <Field label="기한">
              <input className={inputClass} type="date" value={form.due_date} onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))} />
            </Field>
          </div>
          <Field label="대상 반" hint="비워 두면 전체 학생">
            <select className={inputClass} value={form.target_class} onChange={(e) => setForm((f) => ({ ...f, target_class: e.target.value }))}>
              <option value="">전체 학생</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="숙제 이름" hint="비워 두면 게임 이름으로 자동 입력">
            <input className={inputClass} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder={`${gameDisplayName(form.game_code)} · ${LEVEL_LABEL[form.difficulty] || form.difficulty}`} />
          </Field>
          <Field label="학생에게 남길 말">
            <textarea className={`${inputClass} min-h-[70px]`} value={form.memo} onChange={(e) => setForm((f) => ({ ...f, memo: e.target.value }))} placeholder="예) 조사 은/는, 이/가 구분에 집중하세요." />
          </Field>
          <div className="rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500">
            대상 학생 {form.target_class ? students.filter((s) => s.class_name === form.target_class).length : students.length}명 ·{' '}
            <a href={`#${homeworkLink({ kind: 'game', game_code: form.game_code, difficulty: form.difficulty })}`} className="font-semibold text-blue-600 hover:underline">게임 미리 보기</a>
          </div>
          {error && <p className="text-[12.5px] font-semibold text-rose-600">{error}</p>}
        </div>
      </Modal>

      {/* 명단 상세 */}
      <Modal
        open={!!detail}
        title={detail?.title || ''}
        desc={detail ? `${gameDisplayName(detail.game_code)} · 기한 ${detail.due_date || '-'}${detail.memo ? ` · ${detail.memo}` : ''}` : ''}
        onClose={() => setDetail(null)}
        width="max-w-xl"
      >
        {detail && (() => {
          const st = homeworkStatus(detail, results, students);
          return (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <span className="text-[12.5px] text-slate-600">완료 <b className="text-emerald-600">{st.done.length}</b> / 미완료 <b className="text-amber-600">{st.pending.length}</b></span>
                <CopyButton
                  text={buildKakaoMessage('homework', {
                    academy,
                    student: st.pending[0] || {},
                    pending: [summarizeHomework(detail)],
                    attendance: {},
                    growth: {},
                  }).ko}
                  label="미완료 문구 복사"
                />
              </div>

              <div>
                <p className="mb-1.5 text-[12px] font-bold text-slate-600">미완료 {st.pending.length}명</p>
                {st.pending.length === 0 ? (
                  <p className="rounded-xl bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">모두 완료했어요 👏</p>
                ) : (
                  <ul className="space-y-1">
                    {st.pending.map((s) => (
                      <li key={s.id} className="flex items-center gap-2 rounded-lg border border-amber-100 bg-amber-50/50 px-2.5 py-1.5">
                        <span>{s.country_flag}</span>
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-slate-700">{s.name}</span>
                        <Pill tone={LEVEL_TONE[s.level]}>{s.level}</Pill>
                        <button
                          type="button"
                          onClick={() => toggleDone(detail, s)}
                          disabled={busyStudent === s.id}
                          className="rounded-md bg-white px-2 py-1 text-[11px] font-bold text-emerald-600 shadow-sm ring-1 ring-emerald-100 hover:bg-emerald-50"
                        >
                          {busyStudent === s.id ? '저장…' : '완료 표시'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-1.5 text-[12px] font-bold text-slate-600">완료 {st.done.length}명</p>
                <ul className="flex flex-wrap gap-1">
                  {st.done.map((s) => {
                    const r = resultsOf(results, detail.id).find((x) => x.student_id === s.id);
                    return (
                      <li key={s.id} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11.5px] font-semibold text-emerald-700">
                        <Check className="h-3 w-3" /> {s.name}{r?.score ? ` ${r.score}점` : ''}
                        <button type="button" onClick={() => toggleDone(detail, s)} disabled={busyStudent === s.id} className="ml-0.5 text-emerald-400 hover:text-rose-500" aria-label="완료 취소">
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    );
                  })}
                  {!st.done.length && <li className="text-[11.5px] text-slate-400">아직 없습니다.</li>}
                </ul>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
