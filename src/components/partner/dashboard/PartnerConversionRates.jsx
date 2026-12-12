import React from "react";
import { TrendingUp, Crown } from "lucide-react";

function RateCard({ icon: Icon, label, rate, color }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2">
        <Icon className={`h-5 w-5 ${color}`} />
        <p className="text-xs text-slate-500">{label}</p>
      </div>
      <p className="mt-2 text-2xl font-bold text-slate-800">{rate}%</p>
    </div>
  );
}

/**
 * 전환율 2종. 분모 0이면 0% 안전 처리(상위에서 계산).
 */
export default function PartnerConversionRates({ clickToSignup, signupToPremium }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <RateCard icon={TrendingUp} label="클릭 → 회원가입 전환율" rate={clickToSignup} color="text-blue-600" />
      <RateCard icon={Crown} label="회원가입 → Premium 전환율" rate={signupToPremium} color="text-amber-600" />
    </div>
  );
}