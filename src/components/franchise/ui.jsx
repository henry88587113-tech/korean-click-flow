/**
 * ui.jsx — 가맹점·본사 화면에서 함께 쓰는 작은 부품들
 */
import React, { useEffect, useState } from 'react';
import { Check, Copy, Loader2, RefreshCw, X, Cloud, HardDrive, Info } from 'lucide-react';
import { copyText } from '@/lib/franchise/kakaoTemplates';
import { formatKrw } from '@/lib/franchise/store';

/* ───────────────────────────── 표시 부품 ───────────────────────────── */

const TONES = {
  blue: 'bg-blue-50 text-blue-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  rose: 'bg-rose-50 text-rose-600',
  indigo: 'bg-indigo-50 text-indigo-600',
  slate: 'bg-slate-100 text-slate-600',
};

export function Pill({ children, tone = 'bg-slate-100 text-slate-600 border-slate-200', className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${tone} ${className}`}>
      {children}
    </span>
  );
}

export function KpiCard({ label, value, hint, icon: Icon, tone = 'blue', onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex w-full items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm ${
        onClick ? 'transition hover:border-blue-300 hover:shadow' : ''
      }`}
    >
      {Icon && (
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONES[tone] || TONES.blue}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
      )}
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-slate-500">{label}</p>
        <p className="mt-0.5 truncate text-[22px] font-bold leading-tight text-slate-900">{value}</p>
        {hint && <p className="mt-0.5 text-[11.5px] text-slate-400">{hint}</p>}
      </div>
    </Tag>
  );
}

export function SectionCard({ title, desc, right, children, className = '', bodyClassName = '' }) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(title || right) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
          <div>
            {title && <h2 className="text-[15px] font-bold text-slate-800">{title}</h2>}
            {desc && <p className="mt-0.5 text-[12px] text-slate-500">{desc}</p>}
          </div>
          {right}
        </div>
      )}
      <div className={`px-4 py-4 sm:px-5 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function EmptyState({ icon: Icon = Info, title, desc, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
      {Icon && <Icon className="mb-2 h-6 w-6 text-slate-300" />}
      <p className="text-sm font-semibold text-slate-600">{title}</p>
      {desc && <p className="mt-1 max-w-md text-[12.5px] text-slate-400">{desc}</p>}
      {action}
    </div>
  );
}

export function Field({ label, hint, required, children }) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center gap-1 text-[12.5px] font-semibold text-slate-700">
        {label}
        {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px] text-slate-400">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13.5px] text-slate-800 outline-none transition placeholder:text-slate-300 focus:border-blue-400 focus:ring-2 focus:ring-blue-100';

export function CopyButton({ text, label = '복사', className = '' }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const t = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <button
      type="button"
      onClick={async () => {
        const ok = await copyText(text || '');
        if (ok) setCopied(true);
      }}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 transition hover:border-blue-300 hover:text-blue-600 ${className}`}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? '복사됨' : label}
    </button>
  );
}

export function StorageNote({ cloudOk, localCount, updatedAt, onReload, loading }) {
  const offline = !cloudOk;
  const hasLocal = localCount > 0;
  return (
    <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-slate-500">
      {offline ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">
          <HardDrive className="h-3 w-3" />
          서버 연결 없이 이 브라우저에 저장 중
        </span>
      ) : hasLocal ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
          <Cloud className="h-3 w-3" />
          서버 + 이 브라우저 자료 {localCount}건
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
          <Cloud className="h-3 w-3" />
          서버에 저장 중
        </span>
      )}
      {hasLocal && (
        <span className="text-slate-400">
          샘플·로컬 자료는 이 브라우저에만 있고, 서버에 저장된 자료와 합쳐서 보여 줍니다.
        </span>
      )}
      {updatedAt > 0 && (
        <span className="text-slate-400">
          최근 확인 {new Date(updatedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
        </span>
      )}
      {onReload && (
        <button
          type="button"
          onClick={() => onReload()}
          className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2 py-0.5 font-semibold text-slate-500 hover:border-blue-300 hover:text-blue-600"
        >
          {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
          새로고침
        </button>
      )}
    </div>
  );
}

export function Modal({ open, title, desc, onClose, children, footer, width = 'max-w-lg' }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className={`w-full ${width} max-h-[92vh] overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl`}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-[16px] font-bold text-slate-900">{title}</h3>
            {desc && <p className="mt-0.5 text-[12.5px] text-slate-500">{desc}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="닫기">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Time({ iso }) {
  if (!iso) return <span className="text-slate-400">-</span>;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return <span className="text-slate-400">-</span>;
  return <span>{d.toLocaleDateString('ko-KR')}</span>;
}

export function Money({ value }) {
  return <span>{formatKrw(value)}</span>;
}

export function Progress({ value, tone = 'bg-blue-500' }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
