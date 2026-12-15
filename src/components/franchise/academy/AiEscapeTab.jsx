import React, { useMemo, useState } from 'react';
import { Bot, ExternalLink, Loader2, Map, Plus, Sparkles, Trash2 } from 'lucide-react';
import { CopyButton, EmptyState, Field, Modal, Pill, SectionCard, inputClass } from '@/components/franchise/ui';
import { AI_SCENARIOS, ESCAPE_COURSES, LEVELS, LEVEL_TONE } from '@/lib/franchise/constants';
import { deleteRow, saveRow, uid } from '@/lib/franchise/store';

/**
 * AiEscapeTab — AI 아바타 ‘민준’ 대화 미션 + 방탈출 배정
 * 학생 계정 없이도 원장님이 ‘오늘의 말하기 과제’로 내고, 학생은 /ai-tutor · /escape 에서 수행한다.
 */
const EMPTY = {
  kind: 'ai',
  title: '',
  scenario: 'intro',
  course: '입문',
  level: '초급',
  due_date: '',
  memo: '',
};

function dueDefault(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function AiEscapeTab({ academy, data, reload }) {
  const missions = useMemo(
    () =>
      (data.aiMissions || [])
        .filter((m) => m.academy_code === academy.code)
        .sort((a, b) => String(b.created_date || '').localeCompare(String(a.created_date || ''))),
    [data.aiMissions, academy.code]
  );
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const openAi = () => {
    setError('');
    setForm({ ...EMPTY, kind: 'ai', due_date: dueDefault(7) });
  };
  const openEscape = () => {
    setError('');
    setForm({ ...EMPTY, kind: 'escape', due_date: dueDefault(7) });
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const isAi = form.kind === 'ai';
      const autoTitle = isAi
        ? `AI 민준과 ${AI_SCENARIOS.find((s) => s.id === form.scenario)?.label || '대화'}`
        : `방탈출 ${form.course} 코스`;
      await saveRow('aiMissions', {
        id: uid('aim'),
        academy_code: academy.code,
        kind: form.kind,
        title: form.title.trim() || autoTitle,
        scenario: isAi ? form.scenario : '',
        course: isAi ? '' : form.course,
        level: form.level,
        due_date: form.due_date,
        memo: form.memo.trim(),
        created_date: new Date().toISOString(),
      });
      setForm(null);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const messageOf = (m) =>
    `[${academy.name}] ${m.title}\n· 대상: ${m.level}\n· 기한: ${m.due_date || '기한 없음'}${m.memo ? `\n· 안내: ${m.memo}` : ''}\n▶ ${m.kind === 'escape' ? '방탈출' : 'AI 대화'} 바로 가기: https://henry88587113-tech.github.io/korean-click-flow/#${m.kind === 'escape' ? '/escape' : '/ai-tutor'}`;

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={openAi}
          className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-4 text-left transition hover:border-blue-300 hover:shadow"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white"><Bot className="h-5 w-5" /></span>
          <span>
            <span className="block text-[14px] font-bold text-slate-800">AI 민준 대화 미션</span>
            <span className="mt-0.5 block text-[11.5px] leading-relaxed text-slate-500">카페·길찾기·TOPIK 말하기를 학생이 AI 선생님과 연습합니다.</span>
          </span>
        </button>
        <button
          type="button"
          onClick={openEscape}
          className="flex items-start gap-3 rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 to-white p-4 text-left transition hover:border-violet-300 hover:shadow"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white"><Map className="h-5 w-5" /></span>
          <span>
            <span className="block text-[14px] font-bold text-slate-800">방탈출 수업 배정</span>
            <span className="mt-0.5 block text-[11.5px] leading-relaxed text-slate-500">급수에 맞는 미로에서 한국어 문제로 문을 열며 탈출합니다.</span>
          </span>
        </button>
      </div>

      <SectionCard title="배정한 미션" desc={`${missions.length}개`}>
        {missions.length === 0 ? (
          <EmptyState icon={Sparkles} title="배정한 미션이 없습니다" desc="위 카드를 눌러 AI 대화나 방탈출을 숙제처럼 낼 수 있습니다." />
        ) : (
          <ul className="space-y-2">
            {missions.map((m) => (
              <li key={m.id} className="rounded-xl border border-slate-200 px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-[13.5px] font-bold text-slate-800">
                      {m.kind === 'escape' ? <Map className="h-3.5 w-3.5 text-violet-500" /> : <Bot className="h-3.5 w-3.5 text-blue-500" />}
                      {m.title}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-slate-500">
                      {m.kind === 'escape'
                        ? `방탈출 ${m.course} 코스`
                        : `${AI_SCENARIOS.find((s) => s.id === m.scenario)?.label || 'AI 대화'}`}
                      {' · '}기한 {m.due_date || '없음'}
                    </p>
                    {m.memo && <p className="mt-0.5 text-[11.5px] text-slate-400">{m.memo}</p>}
                  </div>
                  <Pill tone={LEVEL_TONE[m.level]}>{m.level}</Pill>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <a
                    href={`#${m.kind === 'escape' ? '/escape' : '/ai-tutor'}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11.5px] font-semibold text-white hover:bg-slate-800"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> 화면 열기
                  </a>
                  <CopyButton text={messageOf(m)} label="안내 문구 복사" />
                  <button
                    type="button"
                    onClick={async () => { if (!window.confirm(`'${m.title}' 미션을 삭제할까요?`)) return; await deleteRow('aiMissions', m.id); await reload(); }}
                    className="ml-auto rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                    aria-label="삭제"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <div className="grid gap-3 sm:grid-cols-2">
        <SectionCard title="AI 민준 대화 주제" desc="/ai-tutor 화면과 같은 주제">
          <ul className="space-y-1 text-[12px] text-slate-600">
            {AI_SCENARIOS.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                <span>{s.label}</span>
                <span className="text-[10.5px] text-slate-400">#{s.id}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
        <SectionCard title="방탈출 코스" desc="/escape 화면과 같은 코스">
          <ul className="space-y-1 text-[12px] text-slate-600">
            {ESCAPE_COURSES.map((c) => (
              <li key={c.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5">
                <span className="font-semibold">{c.label}</span>
                <span className="text-[10.5px] text-slate-400">{c.desc}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <Modal
        open={!!form}
        title={form?.kind === 'escape' ? '방탈출 수업 배정' : 'AI 민준 대화 미션'}
        desc={form?.kind === 'escape' ? '급수에 맞는 코스를 골라 주세요.' : '학생이 AI 선생님과 연습할 주제를 골라 주세요.'}
        onClose={() => setForm(null)}
        footer={
          <>
            <button type="button" onClick={() => setForm(null)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-[12.5px] font-semibold text-slate-500 hover:bg-slate-50">취소</button>
            <button type="button" onClick={save} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700 disabled:bg-slate-300">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} 배정하기
            </button>
          </>
        }
      >
        {form && (
          <div className="space-y-3">
            {form.kind === 'ai' ? (
              <Field label="대화 주제">
                <select className={inputClass} value={form.scenario} onChange={(e) => setForm({ ...form, scenario: e.target.value })}>
                  {AI_SCENARIOS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </Field>
            ) : (
              <Field label="방탈출 코스">
                <select className={inputClass} value={form.course} onChange={(e) => setForm({ ...form, course: e.target.value })}>
                  {ESCAPE_COURSES.map((c) => <option key={c.id} value={c.id}>{c.label} — {c.desc}</option>)}
                </select>
              </Field>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Field label="난이도 / 급수">
                <select className={inputClass} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                  {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </Field>
              <Field label="기한">
                <input className={inputClass} type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              </Field>
            </div>
            <Field label="미션 이름" hint="비워 두면 자동으로 정해집니다">
              <input className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="학생에게 남길 말">
              <textarea className={`${inputClass} min-h-[70px]`} value={form.memo} onChange={(e) => setForm({ ...form, memo: e.target.value })} placeholder="예) 아메리카노 한 잔 주문하고, 사이즈와 온도를 말해 보세요." />
            </Field>
            {error && <p className="text-[12.5px] font-semibold text-rose-600">{error}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
