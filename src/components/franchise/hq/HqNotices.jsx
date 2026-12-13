import React, { useState } from 'react';
import { Loader2, Megaphone, Pin, Send, Trash2 } from 'lucide-react';
import { EmptyState, Field, Pill, SectionCard, Time, inputClass } from '@/components/franchise/ui';
import { saveRow, deleteRow, uid } from '@/lib/franchise/store';

/**
 * HqNotices — 본사 공지 배포
 * 가맹점 화면 첫 탭에 그대로 보인다(고정 공지는 맨 위).
 */
export default function HqNotices({ data, reload }) {
  const notices = (data.notices || []).slice().sort((a, b) => {
    if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
    return String(b.created_date || '').localeCompare(String(a.created_date || ''));
  });
  const [form, setForm] = useState({ title: '', body: '', pinned: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) {
      setError('제목과 내용을 모두 적어 주세요.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await saveRow('notices', {
        id: uid('not'),
        title: form.title.trim(),
        body: form.body.trim(),
        pinned: !!form.pinned,
        author: '말문클릭 본사',
        created_date: new Date().toISOString(),
      });
      setForm({ title: '', body: '', pinned: false });
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (n) => {
    // 확인은 브라우저 기본 확인창 대신 한 번 더 묻는 버튼으로 처리
    if (!window.confirm(`'${n.title}' 공지를 삭제할까요?`)) return;
    await deleteRow('notices', n.id);
    await reload();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <SectionCard className="lg:col-span-2" title="새 공지 쓰기" desc="모든 가맹점 원장님께 바로 보입니다.">
        <form onSubmit={submit} className="space-y-3">
          <Field label="제목" required>
            <input className={inputClass} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="예) 12월 말하기 대회 참가 접수 안내" />
          </Field>
          <Field label="내용" required>
            <textarea className={`${inputClass} min-h-[160px]`} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} placeholder={'가맹점 원장님께 전할 내용을 적어 주세요.\n줄바꿈도 그대로 보입니다.'} />
          </Field>
          <label className="flex items-center gap-2 text-[12.5px] font-semibold text-slate-600">
            <input type="checkbox" checked={form.pinned} onChange={(e) => setForm((f) => ({ ...f, pinned: e.target.checked }))} className="h-4 w-4 rounded border-slate-300" />
            <Pin className="h-3.5 w-3.5 text-slate-400" /> 가맹점 화면 맨 위에 고정
          </label>
          {error && <p className="text-[12.5px] font-semibold text-rose-600">{error}</p>}
          <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-[13px] font-bold text-white hover:bg-blue-700 disabled:bg-slate-300">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} 공지 보내기
          </button>
        </form>
      </SectionCard>

      <SectionCard className="lg:col-span-3" title="보낸 공지" desc={`${notices.length}건`}>
        {notices.length === 0 ? (
          <EmptyState icon={Megaphone} title="보낸 공지가 없습니다" desc="첫 공지를 보내면 가맹점 화면에 바로 나타납니다." />
        ) : (
          <ul className="space-y-2">
            {notices.map((n) => (
              <li key={n.id} className="rounded-xl border border-slate-200 px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-[13.5px] font-bold text-slate-800">
                      {n.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-blue-500" />}
                      <span className="truncate">{n.title}</span>
                    </p>
                    <p className="text-[11.5px] text-slate-400">{n.author || '말문클릭 본사'} · <Time iso={n.created_date} /></p>
                  </div>
                  <button type="button" onClick={() => remove(n)} className="shrink-0 rounded-lg p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-500" aria-label="삭제">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-[12px] leading-relaxed text-slate-600">{n.body}</p>
                {n.demo && <Pill tone="bg-slate-100 text-slate-500 border-slate-200" className="mt-1.5">샘플</Pill>}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </div>
  );
}
