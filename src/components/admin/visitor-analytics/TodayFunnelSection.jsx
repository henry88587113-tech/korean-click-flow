import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Filter } from "lucide-react";

export default function TodayFunnelSection({ funnel }) {
  const max = Math.max(...funnel.filter((f) => f.tracked).map((f) => f.count), 1);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <Filter className="h-4 w-4 text-blue-600" /> 오늘 방문 흐름
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {funnel.map((f, i) => (
            <div key={i}>
              <div className="flex items-center justify-between text-sm">
                <span className={f.tracked ? "font-medium text-slate-700" : "text-slate-400"}>
                  {i + 1}. {f.step}
                  {!f.tracked && <span className="ml-1 text-xs text-slate-400">(이벤트 추적 미연결)</span>}
                </span>
                <span className="tabular-nums text-slate-600">
                  {f.tracked ? `${f.count}명` : "—"}
                </span>
              </div>
              {f.tracked && (
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-500 transition-all"
                    style={{ width: `${(f.count / max) * 100}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}