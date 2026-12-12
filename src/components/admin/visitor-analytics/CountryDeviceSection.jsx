import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Globe, Smartphone, Monitor } from "lucide-react";
import { formatDuration } from "@/lib/visitorAnalyticsStats";

function SimpleTable({ headers, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-xs text-slate-500">
            {headers.map((h) => <th key={h} className="px-2 py-2 text-left">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b last:border-0">
              {r.map((cell) => <td key={cell} className="px-2 py-2 tabular-nums">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CountryDeviceSection({ data }) {
  const { countries, devices, browsers, os } = data;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Globe className="h-4 w-4 text-blue-600" /> 국가별</CardTitle></CardHeader>
        <CardContent>
          {countries.length === 0 ? <p className="py-4 text-center text-sm text-slate-400">데이터 없음</p> : (
            <SimpleTable headers={["국가","고유","로그인","세션","체류"]}
              rows={countries.slice(0, 15).map((c) => [c.country, c.visitors, c.loginVisitors, c.sessions, formatDuration(c.avgDuration)])} />
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2 text-sm"><Smartphone className="h-4 w-4 text-blue-600" /> 기기·브라우저·OS</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div>
            <p className="mb-1 text-xs font-semibold text-slate-500">기기별</p>
            <SimpleTable headers={["기기","고유","세션"]} rows={devices.map((d) => [d.type, d.visitors, d.sessions])} />
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold text-slate-500">브라우저별</p>
            <SimpleTable headers={["브라우저","고유","세션"]} rows={browsers.slice(0, 8).map((b) => [b.name, b.visitors, b.sessions])} />
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold text-slate-500">운영체제별</p>
            <SimpleTable headers={["OS","고유","세션"]} rows={os.slice(0, 8).map((o) => [o.name, o.visitors, o.sessions])} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}