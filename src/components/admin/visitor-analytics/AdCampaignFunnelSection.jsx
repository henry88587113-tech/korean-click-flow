import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Filter } from "lucide-react";
import { FEATURED_CAMPAIGNS } from "@/lib/attributionStats";

function PctCell({ value }) {
  return (
    <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-700">
      {value === null || value === undefined ? "-" : `${value}%`}
    </td>
  );
}

/**
 * 광고 전환 분석 — 캠페인별 퍼널 (방문 → 게임 시작 → 완료 → 가입 클릭 → 가입).
 * 집계 원본: VisitorSession(방문자) + AttributionEvent(게임/가입 클릭) + UserSignupAttribution(가입).
 */
export default function AdCampaignFunnelSection({ rows }) {
  const list = rows || [];
  const featured = list.filter((r) => FEATURED_CAMPAIGNS.includes(r.campaign));
  const hasFeatured = featured.length > 0;

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <Filter className="h-5 w-5 text-violet-600" /> 광고 전환 분석 (캠페인별)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {list.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            기간 내 UTM 캠페인 유입 기록이 없습니다.
          </p>
        ) : (
          <>
            {hasFeatured && (
              <p className="text-xs text-slate-500">
                주요 캠페인 <span className="font-bold text-violet-600">test01_malmoonclick_50k</span>,{" "}
                <span className="font-bold text-violet-600">test01_battlelingo_50k</span> 우선 표시.
              </p>
            )}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[1280px] text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">Campaign</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Visitors</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Game Starts</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Game Completes</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Signup Page Views</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Signup Clicks</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Signup Submits</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Signups</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Visitor → Game %</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Game → Complete %</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Complete → Signup Click %</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Signup Click → Signup Complete %</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-slate-500">Visitor → Signup %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((r) => {
                    const isFeatured = FEATURED_CAMPAIGNS.includes(r.campaign);
                    return (
                      <tr
                        key={r.campaign}
                        className={isFeatured ? "bg-violet-50/60 font-semibold" : ""}
                      >
                        <td className="px-3 py-2 text-slate-800">
                          {r.campaign}
                          {isFeatured && (
                            <span className="ml-1.5 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                              주요
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">{r.visitors}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">{r.gameStarts}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">{r.gameCompletes}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">{r.signupPageViews}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">{r.signupClicks}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-700">{r.signupSubmits}</td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-emerald-600">
                          {r.signups}
                        </td>
                        <PctCell value={r.visitorToGame} />
                        <PctCell value={r.gameToComplete} />
                        <PctCell value={r.completeToSignupClick} />
                        <PctCell value={r.signupClickToSignupComplete} />
                        <PctCell value={r.visitorToSignup} />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Visitors: 캠페인 UTM 유입 고유 방문자 · Game Starts/Completes·Signup Page Views/Clicks/Submits:
              해당 이벤트를 발생시킨 고유 방문자 수(이벤트의 캠페인 UTM이 비어 있으면 같은 방문자의
              세션 캠페인으로 조인 집계) · Signups: 해당 캠페인을 최초 유입으로 가입한 회원 수
              (회원 ID 기준 unique — 중복 집계 없음). 전환율은 각 단계 고유 방문자 기준입니다.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}