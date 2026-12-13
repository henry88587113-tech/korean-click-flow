import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { HQ_PIN_LENGTH, openHqSession, verifyHqPin } from '@/lib/franchise/hqAuth';

/**
 * HqPinGate — 본사 PIN 입력 화면
 * PIN '88587113' 은 해시로만 비교하고, 통과하면 이 브라우저에 12시간 세션을 남긴다.
 */
export default function HqPinGate({ onSuccess }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const ok = await verifyHqPin(pin);
      if (!ok) {
        setError('접속 번호가 맞지 않습니다. 다시 확인해 주세요.');
        setPin('');
        return;
      }
      openHqSession('pin');
      onSuccess?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <ShieldCheck className="h-6 w-6" />
        </span>
        <h1 className="mt-3 text-center text-[19px] font-bold text-slate-900">본사 관리자 접속</h1>
        <p className="mt-1 text-center text-[12.5px] leading-relaxed text-slate-500">
          말문클릭 본사 접속 번호(8자리)를 입력하면
          <br />
          가맹점 승인·정산 화면으로 바로 들어갑니다.
        </p>

        <form onSubmit={submit} className="mt-5 space-y-3">
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
            <input
              type="password"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={pin}
              maxLength={HQ_PIN_LENGTH}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="● ● ● ● ● ● ● ●"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-9 pr-3 text-center text-[18px] font-bold tracking-[0.5em] text-slate-800 outline-none transition focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-100"
              aria-label="본사 접속 번호"
            />
          </div>
          {error && <p className="text-center text-[12.5px] font-semibold text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={busy || pin.length !== HQ_PIN_LENGTH}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-[14px] font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            본사 들어가기
          </button>
        </form>

        <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-500">
          관리자 계정(henry88587113@gmail.com)으로 로그인한 상태라면 PIN 없이 바로 들어갈 수 있습니다.
        </p>

        <div className="mt-4 flex items-center justify-between text-[12px]">
          <Link to="/" className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600">
            <ArrowLeft className="h-3.5 w-3.5" /> 홈으로
          </Link>
          <Link to="/academy" className="font-semibold text-blue-600 hover:underline">
            가맹점 로그인 →
          </Link>
        </div>
      </div>
    </div>
  );
}
